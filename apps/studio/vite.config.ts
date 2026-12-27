import { defineConfig } from 'vite';

// NVIDIA NIM (build.nvidia.com) does not send CORS headers, so the dev and preview servers
// forward /proxy/nim/* to it. Anthropic and NVIDIA's asset bucket are called directly.
const proxy = {
  '/proxy/nim': {
    target: 'https://integrate.api.nvidia.com',
    changeOrigin: true,
    rewrite: (p: string) => p.replace(/^\/proxy\/nim/, ''),
  },
};

// STUDIO_BASE sets the public path when hosted under a sub-folder (GitHub Pages: /<repo>/).
export default defineConfig({
  base: process.env.STUDIO_BASE ?? '/',
  esbuild: { jsx: 'automatic' },
  optimizeDeps: { exclude: ['tinyusdz', '@dimforge/rapier3d-compat'] },
  server: { proxy },
  preview: { proxy },
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 6000, target: 'es2022' },
  test: { environment: 'node', include: ['test/**/*.test.ts'] },
} as never);
