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
        about: resolve(process.cwd(), 'about/index.html'),
        works: resolve(process.cwd(), 'works/index.html'),
        blog: resolve(process.cwd(), 'blog/index.html'),
        archive: resolve(process.cwd(), 'blog/archive/index.html'),
        devpost: resolve(process.cwd(), 'blog/_dev/index.html'),
        category: resolve(process.cwd(), 'blog/category/index.html'),
        tag: resolve(process.cwd(), 'blog/tag/index.html'),
        links: resolve(process.cwd(), 'links/index.html'),
        nf: resolve(process.cwd(), '404.html'),
        admin: resolve(process.cwd(), 'admin/index.html'),
      },
    },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});