import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { readFileSync, existsSync } from 'node:fs';

// P6: SSG-generated pages (generated/manifest.json) join the multi-page build.
const generated = existsSync('generated/manifest.json') ? JSON.parse(readFileSync('generated/manifest.json', 'utf8')) : [];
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
        devpost: resolve(process.cwd(), 'blog/_dev/index.html'),
        admin: resolve(process.cwd(), 'admin/index.html'),
        ...Object.fromEntries(generated.map((rel, i) => ['g' + i, resolve(process.cwd(), 'generated', rel)])),
      },
    },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});