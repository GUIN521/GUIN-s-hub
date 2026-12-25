import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { readFileSync, existsSync } from 'node:fs';

// SSG-generated pages (generated/manifest.json) join the multi-page build. blog/_dev/ is a dev-only fixture and is not built.
const generated = existsSync('generated/manifest.json') ? JSON.parse(readFileSync('generated/manifest.json', 'utf8')) : [];
const hasGen = (rel) => generated.includes(rel);
// In production the admin panel is served from ADMIN_BASE instead of the obvious /admin/ (dev keeps /admin/).
const ADMIN_BASE = (process.env.ADMIN_BASE || 'sea').replace(/^\/+|\/+$/g, '');
export default defineConfig({
  publicDir: 'public',
  plugins: [
    {
      name: 'strip-generated-prefix',
      enforce: 'post',
      generateBundle(_, bundle) {
        for (const [k, v] of Object.entries(bundle)) {
          if (k.startsWith('generated/')) {
            const nk = k.slice('generated/'.length);
            v.fileName = nk;
            bundle[nk] = v;
            delete bundle[k];
          }
        }
        const admin = bundle['admin/index.html'];
        if (admin) {
          const nk = ADMIN_BASE + '/index.html';
          admin.fileName = nk;
          bundle[nk] = admin;
          delete bundle['admin/index.html'];
        }
      },
    },
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), 'index.html'),
        about: resolve(process.cwd(), 'about/index.html'),
        works: resolve(process.cwd(), 'works/index.html'),
        links: resolve(process.cwd(), 'links/index.html'),
        nf: resolve(process.cwd(), '404.html'),
        admin: resolve(process.cwd(), 'admin/index.html'),
        ...(hasGen('blog/index.html') ? {} : { blogShell: resolve(process.cwd(), 'blog/index.html') }),
        ...(hasGen('blog/archive/index.html') ? {} : { blogArchiveShell: resolve(process.cwd(), 'blog/archive/index.html') }),
        ...(hasGen('blog/category/index.html') ? {} : { blogCategoryShell: resolve(process.cwd(), 'blog/category/index.html') }),
        ...(hasGen('blog/tag/index.html') ? {} : { blogTagShell: resolve(process.cwd(), 'blog/tag/index.html') }),
        ...Object.fromEntries(generated.map((rel, i) => ['g' + i, resolve(process.cwd(), 'generated', rel)])),
      },
    },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});