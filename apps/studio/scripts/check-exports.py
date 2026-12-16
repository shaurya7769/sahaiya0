"""Validates studio exports with the real tools: MuJoCo (MJCF + URDF), OpenUSD (UsdPhysics),
an XML parser (SDF), and the exported Python env against the TypeScript reference trajectory.

    SAHAIYA_EXPORT_DIR=/tmp/sx npx vitest run test/export.test.ts
    python scripts/check-exports.py /tmp/sx
"""
import json, math, sys, importlib.util, xml.etree.ElementTree as ET
from pathlib import Path

d = Path(sys.argv[1])
ok = True

def check(name, fn):
    global ok
    try:
        msg = fn()
        print(f"PASS {name}: {msg}")
    except Exception as e:  # noqa: BLE001
        ok = False
        print(f"FAIL {name}: {e}")

try:
    import mujoco
    def mj(path):
        def run():
            m = mujoco.MjModel.from_xml_path(str(d / path))
            data = mujoco.MjData(m)
            for _ in range(500):
                mujoco.mj_step(m, data)
            assert all(math.isfinite(v) for v in data.qpos), "simulation blew up"
            return f"{m.nbody} bodies, {m.njnt} joints, {m.nu} actuators, {m.nsensor} sensors, stable for 1 s"
        return run
    check("robot MJCF loads and simulates", mj("robot.mjcf.xml"))
    check("scene MJCF loads and simulates", mj("scene.mjcf.xml"))
    check("URDF (arm robot) loads in MuJoCo", mj("robot.urdf"))
    check("URDF (differential robot) loads in MuJoCo", mj("diff.urdf"))
except ImportError:
    print("SKIP mujoco not installed")

def sdf(path):
    def run():
        root = ET.parse(d / path).getroot()
        assert root.tag == "sdf"
        return f"{len(root.findall('.//model'))} models, {len(root.findall('.//joint'))} joints"
    return run
check("robot SDF parses", sdf("robot.sdf"))
check("world SDF parses", sdf("scene.sdf"))

try:
    from pxr import Usd, UsdPhysics, UsdGeom
    def usd():
        stage = Usd.Stage.Open(str(d / "scene.usda"))
        assert stage, "stage did not open"
        assert UsdGeom.GetStageUpAxis(stage) == "Z"
        bodies = [p for p in stage.Traverse() if p.HasAPI(UsdPhysics.RigidBodyAPI)]
        cols = [p for p in stage.Traverse() if p.HasAPI(UsdPhysics.CollisionAPI)]
        arts = [p for p in stage.Traverse() if p.HasAPI(UsdPhysics.ArticulationRootAPI)]
        joints = [p for p in stage.Traverse() if p.IsA(UsdPhysics.Joint)]
        for j in joints:
            b1 = UsdPhysics.Joint(j).GetBody1Rel().GetTargets()
            assert b1 and stage.GetPrimAtPath(b1[0]), f"{j.GetPath()} body1 missing"
        return f"{len(bodies)} rigid bodies, {len(cols)} colliders, {len(arts)} articulations, {len(joints)} joints"
    check("USDA opens with UsdPhysics schemas", usd)
except ImportError:
    print("SKIP usd-core not installed")

def py_env():
    spec = importlib.util.spec_from_file_location("sahaiya_nav", d / "sahaiya_nav.py")
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
    ref = json.loads((d / "reference.json").read_text())
    r = mod.mulberry32(123)
    seq = [r() for _ in range(5)]
    assert all(abs(a - b) < 1e-12 for a, b in zip(seq, ref["randSeq"])), f"rng differs {seq} vs {ref['randSeq']}"
    core = mod.NavCore(mod.SPEC, seed=5)
    obs = core.reset()
    assert max(abs(a - b) for a, b in zip(obs[:4], ref["traj"][0])) < 1e-9, "first observation differs"
    for a, row in zip(ref["actions"], ref["traj"][1:]):
        _, rew, done, *_ = core.step(a)
        got = [core.x, core.z, core.yaw, rew]
        assert max(abs(x - y) for x, y in zip(got, row)) < 1e-9, f"diverged: {got} vs {row}"
        if done: break
    pol = mod.NumpyPolicy()
    pol.act(obs)
    if mod.SahaiyaNavEnv:
        env = mod.SahaiyaNavEnv(); o, _ = env.reset(seed=1); env.step(env.action_space.sample())
    return f"{len(ref['actions'])} steps identical to TypeScript; NumPy policy and Gymnasium env run"
check("Python RL env matches the browser env", py_env)

sys.exit(0 if ok else 1)
