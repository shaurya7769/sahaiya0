import type { Viewport } from '../engine/viewport';

let current: Viewport | null = null;
export function setViewport(v: Viewport | null): void {
  current = v;
}
export function getViewport(): Viewport | null {
  return current;
}
