# SAHAIYA Sim Studio

A browser app for building simulation environments and robots, pulling in NVIDIA assets,
training robots with reinforcement learning, and exporting every part to the formats robotics
tools use. It runs on any Windows, macOS or Linux PC with a recent Chrome or Edge.

**Open it: https://shaurya7769.github.io/sahaiya0/** (Chrome or Edge can install it as an app with the "Install app" button; it then
works offline). Projects autosave in your browser.

### Local helper (optional)

Full NVIDIA Isaac Sim assets (USD with references, payloads and instancing) and NVIDIA NIM prompts
need a small helper on your PC, because browsers cannot compose USD and NIM does not accept browser
calls. Install Python 3.10+, then:

- **Windows:** double-click `tools/usd-bridge/start-bridge.bat`
- **macOS / Linux:** `tools/usd-bridge/start-bridge.sh`

It sets itself up on first run and listens on 127.0.0.1:8765 only. The toolbar shows "Helper on"
once the studio finds it. Claude, OpenAI-compatible endpoints and the offline templates need no helper;
Ollama needs `OLLAMA_ORIGINS=https://shaurya7769.github.io` set before it starts.

### Develop

```bash
npm install
npm run studio:dev          # http://127.0.0.1:5190
npm run studio:test         # unit tests
npm run studio:build        # production build in apps/studio/dist
```

Every push to `main` that touches `apps/studio` publishes the site with
`.github/workflows/studio-pages.yml` (GitHub Pages, base path set by `STUDIO_BASE`).

![Sim Studio with a trained policy driving the robot](../../docs/screenshots/studio.png)

## What you can do

| Area | Where | Details |
| --- | --- | --- |
| Environment catalogue | Scenarios button, welcome screen | 23 real-life worlds in 6 classes and 15 subclasses, laid out to real dimensions with NVIDIA SimReady assets (table below). Each has its own robot, dock, timed task points and notes citing the standard it follows (NBC 2016, AICTE, HBN 26, ADA 2010, NKBA, ISO 3691-4 and others). |
| Instances | Welcome screen, Instance row | Standard, Busy (people), Cluttered (bags and boxes on the floor) and Night shift (dim light, two staff), with Shuffle for new arrangements. An added person or item is kept only if every design check still passes, so every instance is a valid, solvable task. |
| Real-world grounding | Welcome cards ("Based on"), World tab | Every world names the real robot deployment it mirrors, with place, year and a public source: Karmi-Bot in the Ernakulam COVID ward (2020), Chennai's robot-waiter restaurant (2017), Kerala's Iris classroom robot (2024), Stanley Robotics at Lyon airport car park (2019), A*STAR's AuRoSS library robot (2016), Ocado Erith (2021), VW Baunatal robot cell (2015), Starship on UK and Pittsburgh footpaths, UVD Robots in operating theatres (2020), Spot at National Grid, and more. Six problems (marked ★) recreate documented incidents: the 2018 Amazon Robbinsville bear-spray puncture, the 2019 Pittsburgh kerb-ramp block, Starship stuck in Milton Keynes floodwater, the 2016 Roomba pet-mess case, Marty spill patrols at Giant Food (2019) and AuRoSS misplaced books. |
| Real-life problems | Welcome screen ("With a problem"), World tab | 62 incidents across the 23 worlds, 2-4 per world: spills with wet-floor cones (tea in the canteen, oil in the workshop, a leak in the car park), blockages (a wheelchair in the ward, a ladder in a library aisle, road works on the footpath), dropped items (a book, a parcel, a plate) and hazards (a heater left on). Each is placed at the first spot near its part of the world where every design check still passes, and adds a task the robot must reach. |
| Start from a requirement | Welcome screen | Type the job ("clear tables in our college canteen"); the closest worlds are ranked offline and "Open and train" opens one in the Learn tab. |
| Object functions | Inspector, World tab | Every NVIDIA asset has a function profile: role, what it does, physics body and mass, and how the robot uses it (from the front, from any free side, or by reaching). Small items (plates, mugs, books, totes, parcels) are dynamic bodies with mass. |
| Design checks and maps | World tab | For a scenario: an occupancy map as the robot's lidar sees it, and checks that rerun as you edit: robot fits, dock clear, every task reachable with the required clearance (path length and tightest gap), no furniture overlaps, every object usable (the robot can reach a stand point for each one). |
| Build a scene from a prompt | Prompt tab | Claude, NVIDIA NIM, any OpenAI-compatible endpoint, or Ollama return a checked layout (room, objects, sizes, physics, RL roles, robot). Offline keyword templates work without a key. NVIDIA catalogue items and HDRI lighting are pulled in by name. |
| Edit by hand | Scene tab, viewport, Inspect tab | Primitives, lights, goals, media screens; move/rotate/scale gizmo (W/E/R), undo/redo, duplicate, hide; materials, textures from imported images or videos. |
| NVIDIA assets | NVIDIA tab | Featured robots and props (Jackal, Franka, Spot, Unitree G1, KLT bin, ...), and a browser over NVIDIA's public Omniverse / Isaac Sim 6.3 and 5.1 library (Robots, Props, SimReady, Environments, People, Sensors, Skies) with thumbnails. Streamed on demand, never copied into the repo. |
| Import | Library tab or drop on the viewport | GLB, glTF (+bin and textures), OBJ (+MTL), FBX, STL, PLY, Collada, USD/USDA/USDC/USDZ, URDF with its meshes, zips of these, URLs. Media: PNG/JPG/WebP, HDR/EXR (lighting), MP4/WebM (background or screens), audio. Projects, `.sahaiya.zip` bundles, World Packs from `apps/sim`, policy JSON. |
| Robots | Inspect tab with a robot selected | Differential or static base, 2 or 4 wheels, lidar, camera, IMU, an arm with 1 to 6 links and joint sliders. Edit by prompt too ("warehouse AMR with a 4-link arm"). |
| Physics | ▶ Simulate | Rapier physics, dynamic objects fall and get pushed, drive the selected robot with W A S D. |
| Reinforcement learning | Learn tab | PPO in a Web Worker, no GPU: the robot learns to reach the goal from lidar while avoiding obstacles, guided by a grid path planner so it learns to go around furniture (96% success in the starter room after 120 iterations). Live learning curve, greedy evaluation, ▶ Policy shows it driving with its lidar rays. |
| Export | Export tab | See below. "Export every part in every format" writes one zip with all of it. |
| API keys | Settings | Kept in this browser only (this tab unless you tick Remember). Sent only to the provider you choose, never written into projects or exports. |

## Environment classes

| Class | Subclasses and worlds |
|---|---|
| Residential | Apartment: studio flat (1RK), 2BHK flat cleaning, corridor delivery. Kitchen: galley, L-shaped, island. Washroom: Indian wet bath, accessible washroom |
| Road and outdoor | Street: zebra crossing with bus stop and road works, residential footpath. Parking: surface car park |
| Campus | Teaching: classroom (66 m2, 30 bench-desks), computer lab. Library: stacks. Amenities: canteen, restroom block |
| Healthcare | Ward: six-bed bay. Theatre: operating theatre with scrub bay |
| Commercial | Office: open-plan office. Retail: convenience store |
| Industrial | Warehouse: pick and pack. Manufacturing: assembly line and robot cell. Maintenance: workshop |

### RL in every world

The Learn tab trains a navigation policy in any world. Its goals are every task point plus one
stand point for every usable object, and a stand point is picked only where the robot can reach
it from the dock. Path guidance plans on a weighted grid that keeps the robot off walls where the
space allows and still uses narrow doors. `test/rl-worlds.test.ts` drives to every goal in all 23
worlds with a simple path-following driver, and `test/instances.test.ts` rebuilds every world as
each instance and reruns the checks.

Short training runs with the default PPO settings (80 iterations, 164k steps, one CPU core,
`npx vite-node scripts/train-worlds.ts 80 <ids>`), success over 40 random-goal episodes:

| World | Goals | Untrained | Trained | Collisions | Time |
|---|---|---|---|---|---|
| washroom-accessible | 3 | 35% | 100% | 0% | 83 s |
| studio-flat | 13 | 5% | 90% | 10% | 93 s |
| kitchen-l | 11 | 5% | 85% | 15% | 76 s |
| campus-canteen | 24 | 5% | 85% | 15% | 115 s |
| maintenance-workshop | 17 | 18% | 85% | 15% | 87 s |
| convenience-store | 37 | 5% | 65% | 35% | 104 s |
| campus-classroom | 9 | 0% | 62% | 38% | 108 s |
| hospital-ward | 24 | 5% | 52% | 45% | 110 s |
| campus-library | 42 | 8% | 38% | 62% | 110 s |

Longer runs (more iterations in the Learn tab) raise the larger worlds further; these figures
are what a few minutes in a browser gives.

## Export formats

| Part | Formats |
| --- | --- |
| Whole scene (meshes) | GLB, glTF, OBJ, STL, PLY, USDZ |
| Simulators | OpenUSD `.usda` with UsdPhysics (rigid bodies, colliders, mass, physics materials, robot articulations with joints and drives) for NVIDIA Isaac Sim / Omniverse; SDF world for Gazebo; MJCF for MuJoCo; World Pack JSON for `apps/sim` |
| Each robot | URDF (ROS 2, Isaac Sim URDF importer), SDF model with Gazebo sensors and diff-drive plugin, MJCF with actuators, rangefinder lidar, IMU and camera, USDA articulation, GLB, spec JSON |
| Selected object | GLB, glTF, OBJ, STL, PLY, USDZ, USDA |
| Reinforcement learning | Policy JSON (MLP weights), training CSV, environment spec JSON, `sahaiya_nav.py` (Gymnasium env identical to the browser one, NumPy policy runner, ONNX export with PyTorch, Stable-Baselines3 training) |
| Navigation | ROS 2 Nav2 map bundle: `map.pgm` + `map.yaml` for map_server, `waypoints.yaml` with the task points, PNG preview, README with the design checks |
| Project | Project JSON, `.sahaiya.zip` bundle with every imported file |
| Capture | PNG screenshot, WebM video recording, original media files |

Simulator formats are Z-up in metres with REP 103 axes (robots face +X); the studio itself is
Y-up like three.js and converts on export.

## How the pieces fit

```
prompt ──> model (your key) ──> SceneSpec / RobotPatch ──> validate + clamp ──> entities
NVIDIA bucket (S3, CORS) ──> USD bridge (usd-core -> GLB) or TinyUSDZ / three.js ──> viewport
entities ──> three.js viewport ── Rapier physics (Simulate)
         └─> top-down NavEnv (rl/env.ts) ──> PPO worker ──> policy ──> playback / exports
         └─> exporters (export/*.ts) ──> URDF, SDF, MJCF, USDA, World Pack, meshes, Python
```

Source map: `src/engine` (viewport, physics), `src/assets` (loaders, NVIDIA, USD bridge client,
media), `src/robot` (link model shared by viewport and exporters), `src/rl` (env, PPO, worker,
playback, scene-to-env), `src/ai` (schemas, providers, offline templates, apply), `src/export`,
`src/ui`.

## Tests

```bash
npm run studio:test                                     # RL env, PPO learns, exporters, World Pack round trip
SAHAIYA_EXPORT_DIR=/tmp/sx npx vitest run test/export.test.ts   # in apps/studio
pip install mujoco usd-core numpy gymnasium
python apps/studio/scripts/check-exports.py /tmp/sx     # MuJoCo loads + steps MJCF/URDF, OpenUSD reads UsdPhysics, SDF parses,
                                                        # Python env replays the TypeScript trajectory exactly
```

CI runs both.

## Notes and limits

- NVIDIA NIM's API does not allow direct browser calls, so the dev server proxies `/proxy/nim`
  to `integrate.api.nvidia.com`. A static deployment needs the same proxy.
- Without the USD bridge, URDF, HDRI, USDZ and simple USD files load in the browser; most Isaac
  Sim robots and props need the bridge because they compose many files.
- The RL task is 2D navigation on the floor plan (the same model the robot uses in Simulate).
  For contact-rich manipulation, export to MJCF or USD and train in MuJoCo or Isaac Lab.
- NVIDIA content from the NVIDIA tab is used under NVIDIA's Omniverse content license and is
  streamed, not redistributed.
- The scenario furniture is NVIDIA SimReady content released under CC-BY 4.0 (attribution:
  NVIDIA Corporation, licence recorded per asset in `.simready/cache_data.json`). The site serves
  web copies baked by `tools/simready` (see its README); only assets whose licence is CC-BY or
  CC0 are baked. The USDA export references the original NVIDIA USD files at their public URLs,
  lined up with the web copies, so Isaac Sim loads the full-quality assets with their physics.
- Scenario walls are drawn cut away to 1.2 m by default (World tab, Cutaway walls); physics,
  sensors, maps and exports use their full height.
