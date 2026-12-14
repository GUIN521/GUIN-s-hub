import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// P2: multi-page entry (public front + /admin SPA).
// SSG engine (scripts/build-ssg.js) lands in P6 and will feed templates into this build.
export default defineConfig({
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), 'index.html'),
        admin: resolve(process.cwd(), 'admin/index.html'),
      },
    },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});