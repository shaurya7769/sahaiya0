"""Build Sim Studio's NVIDIA SimReady library: bake every catalog item into a web GLB.

    python tools/simready/build_library.py --out apps/studio/public/simready \
        [--meta apps/studio/src/scenarios/simready-library.json] [--only id1,id2]

Each asset's licence is read from its own .simready/cache_data.json; anything that is not
CC-BY or CC0 is skipped, so the public site only serves content NVIDIA allows to be shared.
GLBs go to --out (not committed; the Pages workflow rebuilds them). --meta writes the
measured sizes, triangle counts and attribution that the scenario layouts rely on.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import sys
import time
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import bake  # noqa: E402
import usd2glb  # noqa: E402
from pxr import Usd  # noqa: E402

ROOT = "https://omniverse-content-production.s3-us-west-2.amazonaws.com/Assets/Isaac/6.3/Isaac/SimReady/"


def get(url: str, tries: int = 4) -> bytes:
    for k in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=120) as r:  # noqa: S310 - fixed NVIDIA host
                return r.read()
        except Exception:
            if k == tries - 1:
                raise
            time.sleep(2 * (k + 1))
    raise RuntimeError(url)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--meta")
    ap.add_argument("--only")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    catalog = json.loads((HERE / "catalog.json").read_text())["items"]
    if a.only:
        keep = set(a.only.split(","))
        catalog = [c for c in catalog if c["id"] in keep]
    manifest = [r["path"] for r in csv.DictReader(io.StringIO(get(ROOT + "manifest.csv").decode()))]
    meta, failed = [], []
    for item in catalog:
        depth = item["path"].count("/") + 2
        files = sorted(p for p in manifest if p.startswith(item["path"] + "/") and p.endswith(".usd") and p.count("/") == depth)
        if not files:
            failed.append((item["id"], "not in manifest"))
            continue
        rel = files[-1]  # newest version folder sorts last
        version_dir = rel.rsplit("/", 1)[0]
        try:
            info = json.loads(get(ROOT + version_dir + "/.simready/cache_data.json"))
            lic = str(info.get("asset_license", ""))
            if "CC-BY" not in lic.upper().replace(" ", "-") and "CC0" not in lic.upper():
                failed.append((item["id"], f"licence {lic!r} not shareable"))
                continue
            t0 = time.time()
            glb, side = out / f"{item['id']}.glb", out / f"{item['id']}.json"
            cached = json.loads(side.read_text()) if side.exists() and glb.exists() else None
            if cached and cached.get("usd") == ROOT + rel and "frame" in cached:
                res = cached
            else:
                local = usd2glb.fetch_with_dependencies(ROOT + rel)
                stage = Usd.Stage.Open(str(local), load=Usd.Stage.LoadAll)
                res = bake.bake(stage, glb)
                res["usd"] = ROOT + rel
                side.write_text(json.dumps(res))
            meta.append({
                "id": item["id"], "label": item["label"], "category": item["category"],
                "usd": ROOT + rel, "size": res["size"], "triangles": res["triangles"], "frame": res["frame"],
                "license": "CC-BY-4.0" if "CC-BY" in lic.upper().replace(" ", "-") else lic,
                "author": info.get("author") or "NVIDIA",
            })
            print(f"ok   {item['id']:22} {res['size']} {res['triangles']} tris, {res.get('textures', 0)} tex, {time.time() - t0:.1f}s", flush=True)
        except Exception as exc:  # keep going: one broken asset must not stop the site build
            failed.append((item["id"], str(exc)[:200]))
            print(f"FAIL {item['id']}: {exc}", flush=True)
    if a.meta:
        Path(a.meta).parent.mkdir(parents=True, exist_ok=True)
        Path(a.meta).write_text(json.dumps({
            "source": "NVIDIA SimReady assets, Isaac Sim 6.3 content, baked by tools/simready",
            "license": "CC-BY-4.0, attribution: NVIDIA Corporation",
            "items": meta,
        }, indent=1) + "\n")
    for f in failed:
        print("skipped", *f)
    return 1 if failed and not meta else 0


if __name__ == "__main__":
    sys.exit(main())
