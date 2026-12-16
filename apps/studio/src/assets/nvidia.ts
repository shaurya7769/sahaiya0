// Browser for NVIDIA's public Omniverse / Isaac Sim content bucket. The bucket allows
// anonymous listing and sends CORS headers, so the studio lists folders and thumbnails live.

export const NVIDIA_BUCKET = 'https://omniverse-content-production.s3-us-west-2.amazonaws.com';

export interface NvRoot {
  label: string;
  prefix: string;
  note: string;
}

export const NVIDIA_ROOTS: NvRoot[] = [
  { label: 'Isaac Sim 6.3: Robots', prefix: 'Assets/Isaac/6.3/Isaac/Robots/', note: 'Arms, mobile bases, quadrupeds and humanoids with joints and physics' },
  { label: 'Isaac Sim 6.3: Props', prefix: 'Assets/Isaac/6.3/Isaac/Props/', note: 'Blocks, bins, pallets, conveyors, tools' },
  { label: 'Isaac Sim 6.3: SimReady', prefix: 'Assets/Isaac/6.3/Isaac/SimReady/', note: 'Physics-ready residential, hospital and industrial objects' },
  { label: 'Isaac Sim 6.3: Environments', prefix: 'Assets/Isaac/6.3/Isaac/Environments/', note: 'Warehouses, hospital, office, simple rooms, terrains (large files)' },
  { label: 'Isaac Sim 6.3: People', prefix: 'Assets/Isaac/6.3/Isaac/People/', note: 'Animated characters' },
  { label: 'Isaac Sim 6.3: Sensors', prefix: 'Assets/Isaac/6.3/Isaac/Sensors/', note: 'Cameras and lidars' },
  { label: 'SimReady content', prefix: 'Assets/simready_content/common_assets/', note: 'SimReady props and prototypes' },
  { label: 'Skies (HDRI lighting)', prefix: 'Assets/Skies/', note: 'HDR environment maps: indoor, clear, cloudy, evening, night, studio' },
  { label: 'Isaac Sim 5.1 (all)', prefix: 'Assets/Isaac/5.1/Isaac/', note: 'Previous release, includes Isaac Lab URDFs' },
];

export interface NvEntry {
  kind: 'folder' | 'file';
  key: string;
  name: string;
  size?: number;
  thumb?: string;
}

const listCache = new Map<string, Promise<NvEntry[]>>();

export const LOADABLE = /\.(usd|usda|usdc|usdz|urdf|glb|gltf|obj|stl|fbx|dae|hdr|exr)$/i;

export function nvUrl(key: string): string {
  return `${NVIDIA_BUCKET}/${key.split('/').map(encodeURIComponent).join('/')}`;
}

/** Thumbnail convention in the bucket: <dir>/.thumbs/256x256/<file>.png */
export function nvThumb(key: string): string {
  const i = key.lastIndexOf('/');
  return nvUrl(`${key.slice(0, i)}/.thumbs/256x256/${key.slice(i + 1)}.png`);
}

export async function listNvidia(prefix: string): Promise<NvEntry[]> {
  let p = listCache.get(prefix);
  if (!p) {
    p = fetchListing(prefix);
    listCache.set(prefix, p);
    p.catch(() => listCache.delete(prefix));
  }
  return p;
}

async function fetchListing(prefix: string): Promise<NvEntry[]> {
  const out: NvEntry[] = [];
  let marker = '';
  for (let page = 0; page < 10; page++) {
    const q = new URLSearchParams({ prefix, delimiter: '/', 'max-keys': '1000' });
    if (marker) q.set('marker', marker);
    const r = await fetch(`${NVIDIA_BUCKET}/?${q}`);
    if (!r.ok) throw new Error(`NVIDIA bucket returned ${r.status}`);
    const xml = new DOMParser().parseFromString(await r.text(), 'application/xml');
    const thumbs = new Set<string>();
    xml.querySelectorAll('CommonPrefixes > Prefix').forEach((n) => {
      const key = n.textContent ?? '';
      const name = key.slice(prefix.length).replace(/\/$/, '');
      if (!name || name.startsWith('.')) return;
      out.push({ kind: 'folder', key, name });
    });
    xml.querySelectorAll('Contents').forEach((c) => {
      const key = c.querySelector('Key')?.textContent ?? '';
      const name = key.slice(prefix.length);
      if (!name || name.includes('/') || name.startsWith('.')) return;
      if (!LOADABLE.test(name)) return;
      out.push({ kind: 'file', key, name, size: Number(c.querySelector('Size')?.textContent ?? 0) });
      thumbs.add(key);
    });
    const truncated = xml.querySelector('IsTruncated')?.textContent === 'true';
    const last = xml.querySelector('NextMarker')?.textContent ?? [...xml.querySelectorAll('Contents > Key, CommonPrefixes > Prefix')].pop()?.textContent ?? '';
    if (!truncated || !last) break;
    marker = last;
  }
  for (const e of out) if (e.kind === 'file' && /\.(usd|usda|usdc|usdz|hdr|exr)$/i.test(e.name)) e.thumb = nvThumb(e.key);
  return out.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'folder' ? -1 : 1));
}

/** Curated picks that load quickly and are useful for service and logistics scenes. */
export const NVIDIA_FEATURED: { name: string; key: string; category: string; note: string }[] = [
  { name: 'Clearpath Jackal', key: 'Assets/Isaac/6.3/Isaac/Robots/Clearpath/Jackal/jackal.usd', category: 'Robot', note: 'Small outdoor mobile base' },
  { name: 'Franka Panda arm', key: 'Assets/Isaac/6.3/Isaac/Robots/FrankaRobotics/FrankaPanda/franka.usd', category: 'Robot', note: '7-DoF arm with gripper' },
  { name: 'Boston Dynamics Spot', key: 'Assets/Isaac/6.3/Isaac/Robots/BostonDynamics/spot/spot.usd', category: 'Robot', note: 'Quadruped' },
  { name: 'Unitree G1 (URDF)', key: 'Assets/Isaac/5.1/Isaac/IsaacLab/Arena/wbc_policy/robot_model/g1/g1_29dof_with_hand.urdf', category: 'Robot', note: 'Humanoid, loads straight in the browser' },
  { name: 'Small KLT bin', key: 'Assets/Isaac/6.3/Isaac/Props/KLT_Bin/small_KLT.usd', category: 'Prop', note: 'Industrial tote' },
  { name: 'Beaker 500 ml', key: 'Assets/Isaac/6.3/Isaac/Props/Beaker/beaker_500ml.usd', category: 'Prop', note: 'Lab glassware' },
  { name: 'Red block', key: 'Assets/Isaac/6.3/Isaac/Props/Blocks/red_block.usd', category: 'Prop', note: 'Pick-and-place cube' },
  { name: 'Hospital room sky', key: 'Assets/Skies/Indoor/hospital_room_4k.hdr', category: 'Lighting', note: 'HDRI for indoor lighting' },
  { name: 'Warehouse interior sky', key: 'Assets/Skies/Indoor/ZetoCG_com_WarehouseInterior2b.hdr', category: 'Lighting', note: 'HDRI for warehouse lighting' },
];
