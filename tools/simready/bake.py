"""Bake a composed OpenUSD stage into a web-ready, textured GLB.

Unlike tools/usd-bridge/usd2glb.py (flat colours, used live by the studio), this keeps UVs,
normals and the base-colour texture of each UsdPreviewSurface material, taking the texture
from NVIDIA's 256 px preview copy (<dir>/.thumbs/256x256/<file>.png) instead of the 20-30 MB
source PNG. Output is Y-up metres with the origin at the centre of the footprint, floor level.
"""

from __future__ import annotations

import json
import math
import struct
import sys
import urllib.parse
from pathlib import Path

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "usd-bridge"))
import usd2glb  # noqa: E402  (shared download cache and mirror)


def mirror_to_url(local: str) -> str | None:
    root = (usd2glb.CACHE / "mirror").resolve()
    try:
        rel = Path(local).resolve().relative_to(root)
    except ValueError:
        return None
    parts = rel.parts
    return f"https://{parts[0]}/" + "/".join(urllib.parse.quote(p) for p in parts[1:])


def _source(inp: UsdShade.Input):
    if inp and inp.HasConnectedSource():
        src = inp.GetConnectedSource()
        if src:
            return UsdShade.Shader(src[0].GetPrim()), src[1]
    return None, None


def _texture_url(tex: UsdShade.Shader) -> str | None:
    attr = tex.GetInput("file").GetAttr()
    val = attr.Get()
    if not val:
        return None
    path = val.path
    for spec in attr.GetPropertyStack(Usd.TimeCode.Default()):
        if spec.default is not None:
            local = Sdf.ComputeAssetPathRelativeToLayer(spec.layer, path)
            url = mirror_to_url(local)
            if url:
                d, name = url.rsplit("/", 1)
                return f"{d}/.thumbs/256x256/{name}.png"
    return None


def material_of(prim: Usd.Prim) -> dict:
    """Base colour (factor or texture + UV transform), roughness and metalness."""
    out = {"color": [0.7, 0.7, 0.72, 1.0], "texture": None, "uv": None, "roughness": 0.6, "metallic": 0.0}
    mat, _ = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()
    if not mat:
        c = usd2glb._color_of(prim)
        out["color"] = c
        return out
    surf = None
    for p in Usd.PrimRange(mat.GetPrim()):
        sh = UsdShade.Shader(p)
        if sh and sh.GetIdAttr().Get() == "UsdPreviewSurface":
            surf = sh
            break
    if surf is None:
        out["color"] = usd2glb._color_of(prim)
        return out
    dc = surf.GetInput("diffuseColor")
    tex, _ = _source(dc)
    if tex is not None and tex.GetIdAttr().Get() == "UsdUVTexture":
        out["texture"] = _texture_url(tex)
        out["color"] = [1.0, 1.0, 1.0, 1.0]
        st, _ = _source(tex.GetInput("st"))
        if st is not None and st.GetIdAttr().Get() == "UsdTransform2d":
            s = st.GetInput("scale").Get() or Gf.Vec2f(1, 1)
            r = st.GetInput("rotation").Get() or 0.0
            t = st.GetInput("translation").Get() or Gf.Vec2f(0, 0)
            out["uv"] = (float(s[0]), float(s[1]), float(r), float(t[0]), float(t[1]))
    elif dc and dc.Get() is not None:
        v = dc.Get()
        out["color"] = [float(v[0]), float(v[1]), float(v[2]), 1.0]
    for name, key in (("roughness", "roughness"), ("metallic", "metallic")):
        inp = surf.GetInput(name)
        if inp and not inp.HasConnectedSource() and inp.Get() is not None:
            out[key] = float(inp.Get())
        elif inp and inp.HasConnectedSource():
            nm = str(mat.GetPath()).lower()
            if key == "metallic":
                out[key] = 0.8 if "metal" in nm or "chrome" in nm or "steel" in nm else 0.0
            else:
                out[key] = 0.35 if "metal" in nm or "chrome" in nm or "glossy" in nm else 0.65
    return out


def _flat(pv: UsdGeom.Primvar | None):
    if not pv or not pv.IsDefined() or not pv.HasValue():
        return None, None
    return pv.ComputeFlattened(), pv.GetInterpolation()


def bake(stage: Usd.Stage, out: Path, fetch=usd2glb._download) -> dict:
    up = UsdGeom.GetStageUpAxis(stage)
    mpu = UsdGeom.GetStageMetersPerUnit(stage) or 1.0
    fix = Gf.Matrix4d(1.0)
    if up == UsdGeom.Tokens.z:
        fix = Gf.Matrix4d().SetRotate(Gf.Rotation(Gf.Vec3d(1, 0, 0), -90))
    if mpu != 1.0:
        fix = fix * Gf.Matrix4d().SetScale(Gf.Vec3d(mpu, mpu, mpu))
    xc = UsdGeom.XformCache()
    # material key -> lists of numpy arrays (positions, normals, uvs), one entry per mesh part
    groups: dict[str, dict] = {}

    def interp_values(vals, interp, corner_idx, vert_idx, face_of_corner):
        if vals is None:
            return None
        a = np.asarray(vals, dtype=np.float64)
        if interp == UsdGeom.Tokens.faceVarying:
            return a[corner_idx] if len(a) > corner_idx.max() else None
        if interp in (UsdGeom.Tokens.vertex, UsdGeom.Tokens.varying):
            return a[vert_idx] if len(a) > vert_idx.max() else None
        if interp == UsdGeom.Tokens.uniform:
            return a[face_of_corner] if len(a) > face_of_corner.max() else None
        if interp == UsdGeom.Tokens.constant and len(a):
            return np.repeat(a[:1], len(corner_idx), axis=0)
        return None

    for prim in stage.Traverse(Usd.TraverseInstanceProxies()):
        if not prim.IsA(UsdGeom.Mesh) or usd2glb._is_hidden(prim):
            continue
        m = UsdGeom.Mesh(prim)
        pts = m.GetPointsAttr().Get()
        counts = m.GetFaceVertexCountsAttr().Get()
        idx = m.GetFaceVertexIndicesAttr().Get()
        if not pts or not counts or not idx:
            continue
        counts = np.asarray(counts, dtype=np.int64)
        idx = np.asarray(idx, dtype=np.int64)
        world = np.array(xc.GetLocalToWorldTransform(prim) * fix, dtype=np.float64)  # row-vector convention
        P = np.asarray(pts, dtype=np.float64)
        P = P @ world[:3, :3] + world[3, :3]
        # fan triangulation, vectorised: for a face starting at corner s with c corners -> (s, s+k, s+k+1)
        starts = np.concatenate([[0], np.cumsum(counts)[:-1]])
        ntri = np.clip(counts - 2, 0, None)
        face_of_tri = np.repeat(np.arange(len(counts)), ntri)
        k = np.arange(ntri.sum()) - np.repeat(np.cumsum(ntri) - ntri, ntri) + 1
        s0 = starts[face_of_tri]
        tri = np.stack([s0, s0 + k, s0 + k + 1], axis=1)
        if m.GetOrientationAttr().Get() == UsdGeom.Tokens.leftHanded:
            tri = tri[:, [0, 2, 1]]
        pvapi = UsdGeom.PrimvarsAPI(prim)
        st, st_i = _flat(pvapi.GetPrimvar("st"))
        nrm = m.GetNormalsAttr().Get()
        n_i = m.GetNormalsInterpolation() if nrm else None
        if not nrm:
            nrm, n_i = _flat(pvapi.GetPrimvar("normals"))
        face_mat = np.full(len(counts), -1, dtype=np.int64)
        keys, mats = [], []
        for sub in UsdGeom.Subset.GetAllGeomSubsets(m):
            if sub.GetElementTypeAttr().Get() != UsdGeom.Tokens.face:
                continue
            f = np.asarray(sub.GetIndicesAttr().Get() or [], dtype=np.int64)
            f = f[(f >= 0) & (f < len(counts))]
            face_mat[f] = len(mats)
            mats.append(material_of(sub.GetPrim()))
        base = len(mats)
        mats.append(material_of(prim))
        face_mat[face_mat < 0] = base
        for mi, mt in enumerate(mats):
            sel = tri[face_mat[face_of_tri] == mi]
            if not len(sel):
                continue
            corners = sel.reshape(-1)
            fcorner = face_of_tri[face_mat[face_of_tri] == mi].repeat(3)
            verts = idx[corners]
            pos = P[verts]
            nn = interp_values(nrm, n_i, corners, verts, fcorner)
            if nn is not None:
                nn = nn @ world[:3, :3]
                ln = np.linalg.norm(nn, axis=1, keepdims=True)
                ln[ln == 0] = 1.0
                nn = nn / ln
            uv = interp_values(st, st_i, corners, verts, fcorner)
            if uv is not None:
                uv = uv[:, :2].copy()
                if mt["uv"]:
                    sx, sy, r, tx, ty = mt["uv"]
                    uv *= (sx, sy)
                    if r:
                        a = math.radians(r)
                        c, sn = math.cos(a), math.sin(a)
                        uv = np.stack([uv[:, 0] * c - uv[:, 1] * sn, uv[:, 0] * sn + uv[:, 1] * c], axis=1)
                    uv += (tx, ty)
                uv[:, 1] = 1.0 - uv[:, 1]
            mkey = json.dumps([mt["texture"], [round(x, 3) for x in mt["color"]], mt["uv"], round(mt["roughness"], 2), round(mt["metallic"], 2)])
            g = groups.setdefault(mkey, {"mat": mt, "p": [], "n": [], "t": []})
            g["p"].append(pos)
            g["n"].append(nn)
            g["t"].append(uv)

    if not groups:
        raise RuntimeError("no visible meshes")
    allp = np.concatenate([np.concatenate(g["p"]) for g in groups.values()])
    mn, mx = allp.min(axis=0), allp.max(axis=0)
    off = np.array([(mn[0] + mx[0]) / 2, mn[1], (mn[2] + mx[2]) / 2])

    chunks, views, accessors, prims, materials, textures, images = [], [], [], [], [], [], []
    offset = 0
    img_index: dict[str, int] = {}

    def view(data: bytes, target: int | None) -> int:
        nonlocal offset
        pad = (4 - len(data) % 4) % 4
        v = {"buffer": 0, "byteOffset": offset, "byteLength": len(data)}
        if target:
            v["target"] = target
        views.append(v)
        chunks.append(data + b"\0" * pad)
        offset += len(data) + pad
        return len(views) - 1

    def acc(arr: np.ndarray, typ: str, minmax: bool = False) -> int:
        a = np.ascontiguousarray(arr, dtype="<f4")
        entry = {"bufferView": view(a.tobytes(), 34962), "componentType": 5126, "count": len(a), "type": typ}
        if minmax:
            entry["min"] = a.min(axis=0).tolist()
            entry["max"] = a.max(axis=0).tolist()
        accessors.append(entry)
        return len(accessors) - 1

    tris = 0
    for g in groups.values():
        pos = np.concatenate(g["p"]) - off
        count = len(pos)
        tris += count // 3
        attrs = {"POSITION": acc(pos, "VEC3", True)}
        if all(n is not None for n in g["n"]):
            attrs["NORMAL"] = acc(np.concatenate(g["n"]), "VEC3")
        mt = g["mat"]
        material = {"pbrMetallicRoughness": {"baseColorFactor": [round(x, 4) for x in mt["color"]], "metallicFactor": round(mt["metallic"], 3), "roughnessFactor": round(mt["roughness"], 3)}, "doubleSided": True}
        has_uv = all(t is not None for t in g["t"])
        if mt["texture"]:
            if has_uv and mt["texture"] not in img_index:
                local = fetch(mt["texture"])
                if local is not None:
                    images.append({"bufferView": view(Path(local).read_bytes(), None), "mimeType": "image/png"})
                    textures.append({"source": len(images) - 1, "sampler": 0})
                    img_index[mt["texture"]] = len(textures) - 1
            if has_uv and mt["texture"] in img_index:
                attrs["TEXCOORD_0"] = acc(np.concatenate(g["t"]), "VEC2")
                material["pbrMetallicRoughness"]["baseColorTexture"] = {"index": img_index[mt["texture"]]}
            else:
                material["pbrMetallicRoughness"]["baseColorFactor"] = [0.7, 0.7, 0.72, 1.0]
        materials.append(material)
        prims.append({"attributes": attrs, "material": len(materials) - 1})

    gltf = {
        "asset": {"version": "2.0", "generator": "sahaiya simready bake (usd-core)"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"name": "asset", "mesh": 0}],
        "meshes": [{"name": "asset", "primitives": prims}],
        "materials": materials,
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": offset}],
    }
    if images:
        gltf["images"] = images
        gltf["textures"] = textures
        gltf["samplers"] = [{"wrapS": 10497, "wrapT": 10497, "magFilter": 9729, "minFilter": 9987}]
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * ((4 - len(js) % 4) % 4)
    binary = b"".join(chunks)
    out.write_bytes(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binary))
                    + struct.pack("<II", len(js), 0x4E4F534A) + js
                    + struct.pack("<II", len(binary), 0x004E4942) + binary)
    size = (mx - mn).tolist()
    return {
        "size": [round(float(v), 3) for v in size], "triangles": tris, "textures": len(images),
        # How to place the original USD so it matches the GLB: source up axis and units, and the
        # GLB origin (footprint centre, floor) in Y-up metres of the source frame.
        "frame": {"up": str(up), "mpu": float(mpu), "pivot": [round(float(v), 4) for v in off]},
    }
