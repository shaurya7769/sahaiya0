import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import type { MediaRecord, MediaType } from '../types';
import { blobUrl } from '../lib/storage';
import { ext } from '../lib/files';

export const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'];
export const HDRI_EXT = ['hdr', 'exr'];
export const VIDEO_EXT = ['mp4', 'webm', 'mov', 'ogv'];
export const AUDIO_EXT = ['mp3', 'wav', 'ogg', 'm4a'];

export function mediaTypeOf(name: string): MediaType | undefined {
  const e = ext(name);
  if (IMAGE_EXT.includes(e)) return 'image';
  if (HDRI_EXT.includes(e)) return 'hdri';
  if (VIDEO_EXT.includes(e)) return 'video';
  if (AUDIO_EXT.includes(e)) return 'audio';
  return undefined;
}

export async function mediaUrl(m: MediaRecord): Promise<string> {
  if (m.blobKey) {
    const u = await blobUrl(m.blobKey);
    if (u) return u;
  }
  if (m.url) return m.url;
  throw new Error(`No file stored for ${m.name}`);
}

const textures = new Map<string, Promise<THREE.Texture>>();
const videos = new Map<string, HTMLVideoElement>();

export function loadMediaTexture(m: MediaRecord): Promise<THREE.Texture> {
  let p = textures.get(m.id);
  if (!p) {
    p = (async () => {
      const url = await mediaUrl(m);
      if (m.type === 'hdri') {
        const isExr = ext(m.name) === 'exr' || ext(m.url ?? '') === 'exr';
        const t = isExr ? await new EXRLoader().loadAsync(url) : await new HDRLoader().loadAsync(url);
        t.mapping = THREE.EquirectangularReflectionMapping;
        return t;
      }
      if (m.type === 'video') {
        const v = document.createElement('video');
        v.src = url;
        v.crossOrigin = 'anonymous';
        v.loop = true;
        v.muted = true;
        v.playsInline = true;
        void v.play().catch(() => undefined);
        videos.set(m.id, v);
        const t = new THREE.VideoTexture(v);
        t.colorSpace = THREE.SRGBColorSpace;
        return t;
      }
      const t = await new THREE.TextureLoader().loadAsync(url);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    })();
    textures.set(m.id, p);
    p.catch(() => textures.delete(m.id));
  }
  return p;
}

export function videoElement(id: string): HTMLVideoElement | undefined {
  return videos.get(id);
}
