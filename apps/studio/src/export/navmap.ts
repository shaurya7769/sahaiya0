// ROS 2 Nav2 map bundle: map.pgm + map.yaml for map_server, waypoints.yaml for the task points,
// a PNG preview and a README with the scenario's design checks.

import { zipSync, strToU8 } from 'fflate';
import type { Project } from '../types';
import { occupancyGrid, toPgm, mapYaml, waypointsYaml, type OccGrid } from '../scenarios/maps';
import { checkScenario } from '../scenarios/checks';

/** Draw the occupancy grid (plus task points and the dock) onto a canvas, north up. */
export function drawMap(canvas: HTMLCanvasElement, p: Project, g: OccGrid = occupancyGrid(p)): void {
  canvas.width = g.width;
  canvas.height = g.height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(g.width, g.height);
  for (let k = 0; k < g.occ.length; k++) {
    const v = g.occ[k] ? 40 : 246;
    img.data[k * 4] = v; img.data[k * 4 + 1] = v; img.data[k * 4 + 2] = v; img.data[k * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const px = (x: number) => (x - g.minX) / g.res;
  const pz = (z: number) => (z - g.minZ) / g.res;
  const r = Math.max(3, 0.18 / g.res);
  const sc = p.scenario;
  if (!sc) return;
  sc.taskPoints.forEach((t, i) => {
    ctx.fillStyle = i === 0 ? '#16a34a' : '#ea580c';
    ctx.beginPath(); ctx.arc(px(t.x), pz(t.z), r, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(px(sc.start.x) - r, pz(sc.start.z) - r, r * 2, r * 2);
}

export async function navMapZip(p: Project): Promise<Blob> {
  const g = occupancyGrid(p);
  const canvas = document.createElement('canvas');
  drawMap(canvas, p, g);
  const png = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('could not draw the map'))), 'image/png'));
  const checks = p.scenario ? checkScenario(p) : [];
  const readme = [
    `# ${p.name}: navigation map`,
    '',
    'Load with Nav2: `ros2 run nav2_map_server map_server --ros-args -p yaml_filename:=map.yaml`',
    '',
    `Frame: map x = scene X (east), map y = -scene Z (north). ${g.res} m per cell, ${g.width} x ${g.height} cells.`,
    'waypoints.yaml lists the scenario task points as poses in the map frame (for nav2_waypoint_follower).',
    '',
    ...(checks.length ? ['## Design checks', '', ...checks.map((c) => `- ${c.ok ? 'PASS' : 'FAIL'} ${c.name}: ${c.detail}`), ''] : []),
    ...(p.scenario?.notes.length ? ['## Design notes', '', ...p.scenario.notes.map((n) => `- ${n}`), ''] : []),
  ].join('\n');
  const files: Record<string, Uint8Array> = {
    'map.pgm': toPgm(g),
    'map.yaml': strToU8(mapYaml(g)),
    'waypoints.yaml': strToU8(waypointsYaml(p)),
    'map.png': new Uint8Array(await png.arrayBuffer()),
    'README.md': strToU8(readme),
  };
  return new Blob([zipSync(files, { level: 6 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}
