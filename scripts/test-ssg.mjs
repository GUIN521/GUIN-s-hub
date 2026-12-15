// P6 SSG round-trip: publish probe -> generate -> assert pages/sitemap/index -> unpublish -> regenerate -> assert gone -> cleanup.
import { readFileSync, existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { runSSG } from './build-ssg.js';
const env = {};
if (existsSync(new URL('../.env.local', import.meta.url))) for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) { const l = line.replace('\r', ''); const i = l.indexOf('='); if (i > 0) env[l.slice(0, i)] = l.slice(i + 1); }
const admin = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
let ok = true; const t = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) ok = false; };
const si = await admin.auth.signInWithPassword({ email: env.SUPABASE_ADMIN_EMAIL, password: env.SUPABASE_ADMIN_PASSWORD });
t('admin sign-in', !si.error);
if (!si.error) {
  const slug = 'probe-ssg-' + Date.now();
  const ins = await admin.from('posts').insert({ title: 'SSG probe', slug, excerpt: 'probe excerpt', content_md: '# H1\n\n## sec\n\nbody **bold**\n\n```python\nprint(1)\n```', status: 'published', published_at: new Date().toISOString() }).select();
  t('publish probe', !ins.error);
  const pid = ins.data[0].id;
  await runSSG();
  const page = new URL('../generated/blog/' + slug + '/index.html', import.meta.url);
  t('generated post page exists', existsSync(page));
  if (existsSync(page)) { const html = readFileSync(page, 'utf8'); t('page has title+canonical+og', html.includes('SSG probe') && html.includes('canonical') && html.includes('og:title')); t('page has highlighted code', html.includes('hljs') || html.includes('language-python')); }
  const sm = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
  t('sitemap includes post', sm.includes('/blog/' + slug + '/'));
  const idx = JSON.parse(readFileSync(new URL('../public/posts-index.json', import.meta.url), 'utf8'));
  t('posts-index includes post', idx.some((p) => p.slug === slug));
  await admin.from('posts').update({ status: 'unpublished' }).eq('id', pid);
  await runSSG();
  t('unpublished page removed', !existsSync(page));
  const sm2 = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
  t('sitemap excludes unpublished', !sm2.includes('/blog/' + slug + '/'));
  await admin.from('posts').delete().eq('id', pid);
  await runSSG();
  t('cleanup regenerated', true);
  await admin.auth.signOut();
}
console.log(ok ? 'SSG TEST OK' : 'SSG TEST FAILED');
process.exit(ok ? 0 : 1);