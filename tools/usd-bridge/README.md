# USD bridge

A small local server that opens any OpenUSD file with Pixar's `usd-core`, composes it fully
(references, payloads, variants, instancing, NVIDIA MDL/OmniPBR colours where available) and
returns a GLB the browser can show. It also reports UsdPhysics facts (rigid bodies, mass,
colliders, joints). The studio uses it for NVIDIA Isaac Sim assets, which the browser cannot
compose on its own.

```bash
pip install -r tools/usd-bridge/requirements.txt
python tools/usd-bridge/server.py               # 127.0.0.1:8765
python tools/usd-bridge/usd2glb.py in.usd out.glb   # one-off conversion
```

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | Liveness check the studio polls |
| `GET /convert?url=<https url>` | Download the USD and its dependencies (cached in `~/.cache/sahaiya-usd`), return GLB |
| `POST /convert?name=<file.usd>` | Convert an uploaded USD/USDA/USDC/USDZ (up to 512 MB) |
| `GET /info?url=` | UsdPhysics summary as JSON |

Remote URLs are limited to NVIDIA's public content bucket by default. Set
`SAHAIYA_USD_HOSTS=host1,host2` to allow other hosts. The server only listens on 127.0.0.1.
