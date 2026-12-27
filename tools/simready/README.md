# SimReady asset library

Bakes the NVIDIA SimReady assets used by Sim Studio's scenarios into small web GLBs.

- `catalog.json` lists each asset: our id, label, category and its folder in NVIDIA's Isaac Sim
  6.3 content (`Assets/Isaac/6.3/Isaac/SimReady/...`, the public `omniverse-content-production`
  bucket).
- `build_library.py` picks the newest version of each asset from the bucket's `manifest.csv`,
  reads its licence from `.simready/cache_data.json` and skips anything that is not CC-BY or CC0.
  It composes the USD with `usd-core`, and `bake.py` writes one GLB in Y-up metres with the
  origin at the centre of the footprint on the floor, keeping UVs, normals and the base colour
  texture (from NVIDIA's 256 px thumbnails). It also records the source up axis, units and pivot,
  which the studio's USDA export uses to place the original USD exactly where the GLB was.
- `optimize.mjs` merges, welds, simplifies to a triangle budget, quantizes and meshopt-compresses
  each GLB (a 4.4 MB sofa becomes about 270 KB; all 116 assets are about 35 MB).

```bash
pip install usd-core numpy
python tools/simready/build_library.py --out /tmp/simready --meta apps/studio/src/scenarios/simready-library.json
cp /tmp/simready/*.glb apps/studio/public/simready/
node tools/simready/optimize.mjs apps/studio/public/simready 15000
```

The first run downloads about 3 GB of USD and textures into `~/.cache/sahaiya-usd` and takes
roughly 25 minutes; reruns reuse the cache. `apps/studio/public/simready/` is not committed: the
GitHub Pages workflow bakes it and caches the result until this folder changes.
`simready-library.json` (sizes, licences, source URLs) is committed, so tests and type checks
work without the GLBs; a missing GLB shows as a grey box of the right size.

## Licence

NVIDIA SimReady assets are © NVIDIA Corporation and released under the Creative Commons
Attribution 4.0 licence (https://creativecommons.org/licenses/by/4.0/). The web copies are
modified (simplified and re-encoded). Keep the attribution when you reuse them.
