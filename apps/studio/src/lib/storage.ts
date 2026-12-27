import { createStore, del, get, keys, set } from 'idb-keyval';
import type { Project } from '../types';

// Imported files (assets, media, converted GLBs) live in IndexedDB so projects survive reloads
// and work offline. The project JSON is saved under a separate key.
const files = createStore('sahaiya-studio', 'files');
const projects = createStore('sahaiya-studio-projects', 'projects');

export async function putBlob(key: string, blob: Blob): Promise<void> {
  await set(key, blob, files);
}

export async function getBlob(key: string): Promise<Blob | undefined> {
  return (await get(key, files)) as Blob | undefined;
}

export async function deleteBlob(key: string): Promise<void> {
  await del(key, files);
}

export async function saveProject(p: Project): Promise<void> {
  await set('current', p, projects);
  await set(`project:${p.id}`, p, projects);
}

export async function loadCurrentProject(): Promise<Project | undefined> {
  return (await get('current', projects)) as Project | undefined;
}

export async function listProjects(): Promise<Project[]> {
  const ks = (await keys(projects)).filter((k) => String(k).startsWith('project:'));
  const list = await Promise.all(ks.map((k) => get(k, projects) as Promise<Project>));
  return list.filter(Boolean).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function deleteProject(id: string): Promise<void> {
  await del(`project:${id}`, projects);
}

/** Object URLs for stored blobs, created once per key. */
const urlCache = new Map<string, string>();
export async function blobUrl(key: string): Promise<string | undefined> {
  const hit = urlCache.get(key);
  if (hit) return hit;
  const b = await getBlob(key);
  if (!b) return undefined;
  const url = URL.createObjectURL(b);
  urlCache.set(key, url);
  return url;
}
