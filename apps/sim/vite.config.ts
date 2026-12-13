import { defineConfig } from 'vite';

// Rapier ships its WASM inlined, so the bundle is large by design.
export default defineConfig({ build: { chunkSizeWarningLimit: 4000 } });
