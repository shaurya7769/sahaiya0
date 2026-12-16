"""Convert an OpenUSD asset (local path or http(s) URL) into a single GLB file.

Uses Pixar's official OpenUSD Python package (`usd-core`), so references, payloads,
sublayers, variants and instancing are all composed correctly. Every referenced layer of a
remote asset is downloaded into a local mirror first, keeping its relative path, so the
NVIDIA Isaac Sim / SimReady asset bucket works directly.

Output: a GLB with one node per visible mesh (world transform baked into the node),
PBR base colour taken from UsdPreviewSurface or OmniPBR/MDL constant inputs, and physics
metadata (rigid bodies, mass, joints, colliders) in `asset.extras.sahaiya`.
"""

from __future__ import annotations

import hashlib
import json
import os
import struct
import sys
import urllib.parse
import urllib.request
from pathlib import Path

from pxr import Gf, Sdf, Usd, UsdGeom, UsdPhysics, UsdShade

CACHE = Path(os.environ.get("SAHAIYA_USD_CACHE", Path.home() / ".cache" / "sahaiya-usd"))
MAX_LAYERS = 400


def _mirror_path(url: str) -> Path:
    p = urllib.parse.urlparse(url)
    return CACHE / "mirror" / p.netloc / p.path.lstrip("/")


def _download(url: str) -> Path | None:
    dest = _mirror_path(url)
    if dest.exists():
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    try:
        with urllib.request.urlopen(url, timeout=120) as r:  # noqa: S310 - URLs come from the caller
            data = r.read()
    except Exception as exc:  # missing optional layers are common; keep going
        print(f"  skip {url}: {exc}", file=sys.stderr)
        return None
    dest.write_bytes(data)
    return dest


def fetch_with_dependencies(url: str) -> Path:
    """Download a remote USD layer and, recursively, every layer it composes."""
    root = _download(url)
    if root is None:
        raise RuntimeError(f"could not download {url}")
    queue, seen = [url], {url}
    while queue and len(seen) < MAX_LAYERS:
        cur = queue.pop()
        layer = Sdf.Layer.FindOrOpen(str(_mirror_path(cur)))
        if layer is None:
            continue
        for dep in layer.GetCompositionAssetDependencies():
            if not dep or "://" in dep and not dep.startswith("http"):
                continue
            dep_url = urllib.parse.urljoin(cur, dep.replace("\\", "/"))
            if dep_url in seen:
                continue
            seen.add(dep_url)
            if _download(dep_url) is not None:
                queue.append(dep_url)
    return root


def _color_of(prim: Usd.Prim) -> list[float]:
    mesh = UsdGeom.Gprim(prim)
    dc = mesh.GetDisplayColorAttr().Get() if mesh else None
    material, _ = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()
    if material:
        for shader_prim in Usd.PrimRange(material.GetPrim()):
            shader = UsdShade.Shader(shader_prim)
            if not shader:
                continue
            for name in ("diffuseColor", "diffuse_color_constant", "base_color", "diffuse_tint"):
                inp = shader.GetInput(name)
                if inp and inp.Get() is not None:
                    v = inp.Get()
                    return [float(v[0]), float(v[1]), float(v[2]), 1.0]
    if dc:
        v = dc[0]
        return [float(v[0]), float(v[1]), float(v[2]), 1.0]
    return [0.6, 0.6, 0.62, 1.0]


def _triangulate(counts, indices):
    tris, i = [], 0
    for c in counts:
        for k in range(1, c - 1):
            tris += [indices[i], indices[i + k], indices[i + k + 1]]
        i += c
    return tris


def _is_hidden(prim: Usd.Prim, purposes_ok=("default", "render")) -> bool:
    img = UsdGeom.Imageable(prim)
    if img.ComputeVisibility() == UsdGeom.Tokens.invisible:
        return True
    return img.ComputePurpose() not in purposes_ok


def stage_to_glb(stage: Usd.Stage, out: Path) -> dict:
    up = UsdGeom.GetStageUpAxis(stage)
    mpu = UsdGeom.GetStageMetersPerUnit(stage) or 1.0
    # glTF is Y-up metres. USD assets from Isaac are Z-up metres.
    fix = Gf.Matrix4d(1.0)
    if up == UsdGeom.Tokens.z:
        fix = Gf.Matrix4d().SetRotate(Gf.Rotation(Gf.Vec3d(1, 0, 0), -90))
    fix = fix * Gf.Matrix4d().SetScale(Gf.Vec3d(mpu, mpu, mpu)) if mpu != 1.0 else fix

    bin_chunks: list[bytes] = []
    offset = 0
    accessors, views, meshes, nodes, materials = [], [], [], [], []
    mat_index: dict[tuple, int] = {}
    xcache = UsdGeom.XformCache()

    def add_view(data: bytes, target: int) -> int:
        nonlocal offset
        pad = (4 - len(data) % 4) % 4
        views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(data), "target": target})
        bin_chunks.append(data + b"\0" * pad)
        offset += len(data) + pad
        return len(views) - 1

    for prim in stage.Traverse(Usd.TraverseInstanceProxies()):
        if not prim.IsA(UsdGeom.Mesh) or _is_hidden(prim):
            continue
        m = UsdGeom.Mesh(prim)
        pts = m.GetPointsAttr().Get()
        counts = m.GetFaceVertexCountsAttr().Get()
        idx = m.GetFaceVertexIndicesAttr().Get()
        if not pts or not counts or not idx:
            continue
        world = xcache.GetLocalToWorldTransform(prim) * fix
        wp = [world.Transform(Gf.Vec3d(p)) for p in pts]
        tris = _triangulate(list(counts), list(idx))
        if not tris:
            continue
        if m.GetOrientationAttr().Get() == UsdGeom.Tokens.leftHanded:
            for t in range(0, len(tris), 3):
                tris[t + 1], tris[t + 2] = tris[t + 2], tris[t + 1]
        flat = [c for v in wp for c in (v[0], v[1], v[2])]
        mn = [min(flat[i::3]) for i in range(3)]
        mx = [max(flat[i::3]) for i in range(3)]
        pv = add_view(struct.pack(f"<{len(flat)}f", *flat), 34962)
        accessors.append({"bufferView": pv, "componentType": 5126, "count": len(wp), "type": "VEC3", "min": mn, "max": mx})
        pa = len(accessors) - 1
        iv = add_view(struct.pack(f"<{len(tris)}I", *tris), 34963)
        accessors.append({"bufferView": iv, "componentType": 5125, "count": len(tris), "type": "SCALAR"})
        ia = len(accessors) - 1
        color = tuple(round(c, 4) for c in _color_of(prim))
        if color not in mat_index:
            mat_index[color] = len(materials)
            materials.append({"pbrMetallicRoughness": {"baseColorFactor": list(color), "metallicFactor": 0.1, "roughnessFactor": 0.7}, "doubleSided": True})
        meshes.append({"name": prim.GetName(), "primitives": [{"attributes": {"POSITION": pa}, "indices": ia, "material": mat_index[color]}]})
        nodes.append({"name": str(prim.GetPath()), "mesh": len(meshes) - 1})

    physics = describe_physics(stage)
    gltf = {
        "asset": {"version": "2.0", "generator": "sahaiya usd-bridge (usd-core)", "extras": {"sahaiya": physics}},
        "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": materials or [{}],
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": offset}],
    }
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * ((4 - len(js) % 4) % 4)
    binary = b"".join(bin_chunks)
    total = 12 + 8 + len(js) + 8 + len(binary)
    out.write_bytes(
        struct.pack("<III", 0x46546C67, 2, total)
        + struct.pack("<II", len(js), 0x4E4F534A) + js
        + struct.pack("<II", len(binary), 0x004E4942) + binary
    )
    return {"meshes": len(meshes), "triangles": sum(a["count"] for a in accessors[1::2]) // 3, "physics": physics}


def describe_physics(stage: Usd.Stage) -> dict:
    bodies, joints, colliders, total_mass = [], [], 0, 0.0
    for prim in stage.Traverse(Usd.TraverseInstanceProxies()):
        if prim.HasAPI(UsdPhysics.RigidBodyAPI):
            mass = UsdPhysics.MassAPI(prim).GetMassAttr().Get() if prim.HasAPI(UsdPhysics.MassAPI) else None
            bodies.append({"path": str(prim.GetPath()), "mass": mass})
            total_mass += mass or 0.0
        if prim.HasAPI(UsdPhysics.CollisionAPI):
            colliders += 1
        if prim.IsA(UsdPhysics.Joint):
            j = UsdPhysics.Joint(prim)
            kind = prim.GetTypeName()
            info = {"path": str(prim.GetPath()), "type": kind,
                    "body0": [str(t) for t in j.GetBody0Rel().GetTargets()],
                    "body1": [str(t) for t in j.GetBody1Rel().GetTargets()]}
            if prim.IsA(UsdPhysics.RevoluteJoint) or prim.IsA(UsdPhysics.PrismaticJoint):
                rj = UsdPhysics.RevoluteJoint(prim) if prim.IsA(UsdPhysics.RevoluteJoint) else UsdPhysics.PrismaticJoint(prim)
                info.update(axis=rj.GetAxisAttr().Get(), lower=rj.GetLowerLimitAttr().Get(), upper=rj.GetUpperLimitAttr().Get())
            joints.append(info)
    return {"rigidBodies": len(bodies), "bodies": bodies[:200], "joints": joints[:200], "colliders": colliders,
            "totalMassKg": round(total_mass, 4) if total_mass else None,
            "upAxis": str(UsdGeom.GetStageUpAxis(stage)), "metersPerUnit": UsdGeom.GetStageMetersPerUnit(stage)}


def convert(src: str, out: Path | None = None) -> tuple[Path, dict]:
    if src.startswith("http://") or src.startswith("https://"):
        local = fetch_with_dependencies(src)
    else:
        local = Path(src)
    key = hashlib.sha1(src.encode()).hexdigest()[:16]
    out = out or CACHE / "glb" / f"{key}.glb"
    out.parent.mkdir(parents=True, exist_ok=True)
    stage = Usd.Stage.Open(str(local), load=Usd.Stage.LoadAll)
    if stage is None:
        raise RuntimeError(f"could not open {src}")
    info = stage_to_glb(stage, out)
    return out, info


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("usage: python usd2glb.py <usd path or url> [out.glb]")
        sys.exit(2)
    path, info = convert(sys.argv[1], Path(sys.argv[2]) if len(sys.argv) > 2 else None)
    print(json.dumps({"glb": str(path), **{k: v for k, v in info.items() if k != "physics"},
                      "rigidBodies": info["physics"]["rigidBodies"], "joints": len(info["physics"]["joints"])}))
