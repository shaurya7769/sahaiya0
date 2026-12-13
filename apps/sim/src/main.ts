import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { replay } from './engine';
import { parseWorldPack } from './world-pack';
import type { JobRecord, RunResult, Sample, WorldPack } from './types';
import completed from '../jobs/completed.json';
import rework from '../jobs/rework.json';

const packFiles = import.meta.glob('../packs/*.json', { eager: true, import: 'default' });
const packs = Object.values(packFiles)
  .map((p) => parseWorldPack(p))
  .sort((a, b) => (a.id === 'home-cleaning-2bhk' ? -1 : b.id === 'home-cleaning-2bhk' ? 1 : a.id.localeCompare(b.id)));
const samples: Record<string, JobRecord> = { 'sample-completed': completed, 'sample-rework': rework };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const packSelect = $<HTMLSelectElement>('pack');
for (const p of packs) packSelect.add(new Option(`${p.title} (v${p.version})`, p.id));

// ---- Scene -----------------------------------------------------------------------------------
const stage = $<HTMLDivElement>('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xeef4f3);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
const controls = new OrbitControls(camera, renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 2));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(5, 12, 4);
scene.add(sun);

let worldGroup = new THREE.Group();
scene.add(worldGroup);
const actor = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.6, 24), new THREE.MeshStandardMaterial({ color: 0x00796b }));
scene.add(actor);
let trail: THREE.Line | null = null;

function buildWorld(pack: WorldPack) {
  scene.remove(worldGroup);
  worldGroup = new THREE.Group();
  const { w, d } = pack.size;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(w / 2, 0, d / 2);
  worldGroup.add(floor);
  const grid = new THREE.GridHelper(Math.max(w, d), Math.max(w, d), 0xc5d6d3, 0xe0eae8);
  grid.position.set(Math.max(w, d) / 2, 0.001, Math.max(w, d) / 2);
  worldGroup.add(grid);
  for (const o of pack.obstacles) {
    const h = o.h ?? 1;
    const box = new THREE.Mesh(new THREE.BoxGeometry(o.w, h, o.d), new THREE.MeshStandardMaterial({ color: h > 2 ? 0x9fb3b0 : 0xd8b48a }));
    box.position.set(o.x, h / 2, o.z);
    worldGroup.add(box);
  }
  for (const tp of pack.taskPoints) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.28, 32), new THREE.MeshBasicMaterial({ color: 0xf57c00, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(tp.x, 0.01, tp.z);
    worldGroup.add(ring);
  }
  const site = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), new THREE.MeshBasicMaterial({ color: 0x1565c0 }));
  site.rotation.x = -Math.PI / 2;
  site.position.set(pack.site.x, 0.01, pack.site.z);
  worldGroup.add(site);
  scene.add(worldGroup);

  const r = pack.actors[0].radiusM;
  actor.scale.set(r, 1, r);
  actor.position.set(pack.start.x, 0.8, pack.start.z);
  camera.position.set(w / 2, Math.max(w, d) * 1.1, d * 1.4);
  controls.target.set(w / 2, 0, d / 2);
  controls.update();
}

function resize() {
  const { clientWidth: cw, clientHeight: ch } = stage;
  renderer.setSize(cw, ch, false);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  camera.aspect = cw / Math.max(ch, 1);
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

// ---- Playback --------------------------------------------------------------------------------
// Walking plays in real time; a long dwell (minutes of cleaning) plays as a short pause, so a
// whole visit fits in under a minute of viewing while positions stay exact.
let result: RunResult | null = null;
let segments: { from: Sample; to: Sample; start: number; len: number }[] = [];
let playLength = 0;
let playhead = 0;
let playing = false;

function prepareSegments(s: Sample[]) {
  segments = [];
  let acc = 0;
  for (let i = 1; i < s.length; i++) {
    const moved = Math.hypot(s[i].x - s[i - 1].x, s[i].z - s[i - 1].z) > 1e-3;
    const len = moved ? s[i].t - s[i - 1].t : Math.min(1.5, s[i].t - s[i - 1].t);
    segments.push({ from: s[i - 1], to: s[i], start: acc, len });
    acc += len;
  }
  playLength = acc;
}

function show(at: number) {
  if (!result || !segments.length) return;
  const seg = segments.find((g) => at <= g.start + g.len) ?? segments[segments.length - 1];
  const k = seg.len ? Math.min(1, (at - seg.start) / seg.len) : 1;
  actor.position.set(seg.from.x + (seg.to.x - seg.from.x) * k, 0.8, seg.from.z + (seg.to.z - seg.from.z) * k);
  const simT = seg.from.t + (seg.to.t - seg.from.t) * k;
  $('clock').textContent = `${Math.round(simT)} s`;
  $('phase').textContent = seg.to.phase;
  $<HTMLInputElement>('scrub').value = String(Math.round((at / playLength) * 1000));
}

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = (now - last) / 1000;
  last = now;
  if (playing) {
    playhead = Math.min(playLength, playhead + dt);
    show(playhead);
    if (playhead >= playLength) setPlaying(false);
  }
  renderer.render(scene, camera);
});

function setPlaying(on: boolean) {
  playing = on && !!result;
  $('play').textContent = playing ? '❚❚' : '▶';
  $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
}
$('play').onclick = () => {
  if (playhead >= playLength) playhead = 0;
  setPlaying(!playing);
};
$<HTMLInputElement>('scrub').oninput = (e) => {
  playhead = (Number((e.target as HTMLInputElement).value) / 1000) * playLength;
  show(playhead);
};

// ---- Job sources -----------------------------------------------------------------------------
let token = '';
const source = () => (document.querySelector('input[name=src]:checked') as HTMLInputElement).value;

$('login').onclick = async () => {
  setError('');
  try {
    const base = $<HTMLInputElement>('apiUrl').value.replace(/\/$/, '');
    const res = await fetch(`${base}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: $<HTMLInputElement>('email').value, password: $<HTMLInputElement>('password').value }),
    });
    if (!res.ok) throw new Error(`Sign-in failed (${res.status})`);
    token = (await res.json()).accessToken;
    const jobs = (await (await fetch(`${base}/api/v1/me/jobs`, { headers: { authorization: `Bearer ${token}` } })).json()) as { id: string; status: string }[];
    const sel = $<HTMLSelectElement>('jobId');
    sel.replaceChildren(...jobs.map((j) => new Option(`${j.id.slice(0, 8)} · ${j.status}`, j.id)));
    (document.querySelector('input[value=api]') as HTMLInputElement).checked = true;
  } catch (e) {
    setError((e as Error).message);
  }
};

async function loadJob(): Promise<JobRecord> {
  const src = source();
  if (src in samples) return samples[src];
  if (src === 'file') {
    const f = $<HTMLInputElement>('file').files?.[0];
    if (!f) throw new Error('Choose a job JSON file first');
    return JSON.parse(await f.text());
  }
  if (!token) throw new Error('Sign in to the API first');
  const base = $<HTMLInputElement>('apiUrl').value.replace(/\/$/, '');
  const res = await fetch(`${base}/api/v1/jobs/${$<HTMLSelectElement>('jobId').value}`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Could not load the job (${res.status})`);
  return res.json();
}

// ---- Run + report ----------------------------------------------------------------------------
function setError(msg: string) {
  $('error').textContent = msg;
}

function renderReport(r: RunResult) {
  const { report } = r;
  $('report').hidden = false;
  $('verdict').className = `badge ${report.passed ? 'pass' : 'fail'}`;
  $('verdict').textContent = report.passed ? 'PASS' : 'FAIL';
  const m = report.metrics;
  const rows: [string, string][] = [
    ['Scenario', `${report.scenario.id} v${report.scenario.version}`],
    ['Seed', String(report.seed)],
    ['Job', report.jobId],
    ['Events', String(report.eventsReplayed)],
    ['Path', `${m.pathLengthM} m`],
    ['Travel', `${m.travelTimeS} s`],
    ['On-site work', `${Math.round(m.taskTimeS / 60)} min`],
    ['Min clearance', `${m.minClearanceM} m`],
    ['Contacts', String(m.contacts)],
  ];
  $('metrics').replaceChildren(...rows.flatMap(([k, v]) => [Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: v })]));
  $('checks').replaceChildren(...report.checks.map((c) => Object.assign(document.createElement('li'), { className: c.passed ? 'pass' : 'fail', textContent: `${c.name}: ${c.detail}` })));
  $('digest').textContent = report.digest;
}

$('run').onclick = async () => {
  setError('');
  setPlaying(false);
  try {
    const pack = packs.find((p) => p.id === packSelect.value)!;
    const seedText = $<HTMLInputElement>('seed').value;
    result = await replay(pack, await loadJob(), seedText ? Number(seedText) : undefined);
    buildWorld(pack);
    if (trail) scene.remove(trail);
    trail = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(result.samples.map((s) => new THREE.Vector3(s.x, 0.02, s.z))),
      new THREE.LineBasicMaterial({ color: 0x00796b }),
    );
    scene.add(trail);
    prepareSegments(result.samples);
    renderReport(result);
    playhead = 0;
    show(0);
    setPlaying(true);
  } catch (e) {
    setError((e as Error).message);
  }
};

$('export').onclick = () => {
  if (!result) return;
  const blob = new Blob([JSON.stringify(result.report, null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `run-${result.report.scenario.id}-${result.report.seed}.json` });
  a.click();
  URL.revokeObjectURL(a.href);
};

packSelect.onchange = () => buildWorld(packs.find((p) => p.id === packSelect.value)!);
buildWorld(packs[0]);
resize();
