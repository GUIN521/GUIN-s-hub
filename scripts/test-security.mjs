// P7 security suite: anon write denial across tables, sensitive reads, upload type/size limits, XSS variants.
import { readFileSync, existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { JSDOM } from 'jsdom';
import createDOMPurify from 'dompurify';
import { createRenderer } from '../src/js/markdown.js';
const env = {};
if (existsSync(new URL('../.env.local', import.meta.url))) for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) { const l = line.replace('\r', ''); const i = l.indexOf('='); if (i > 0) env[l.slice(0, i)] = l.slice(i + 1); }
const anon = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
let ok = true; const t = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) ok = false; };
const tables = ['posts', 'projects', 'skills', 'experiences', 'friends', 'categories', 'tags', 'site_settings', 'profiles', 'site_builds', 'admin_users'];
for (const tb of tables) {
  const r = await anon.from(tb).insert({});
  t('anon insert denied: ' + tb, !!r.error);
}
const su = await anon.from('admin_users').select('*');
t('anon read admin_users denied/empty', !!su.error || (su.data || []).length === 0);
const sb = await anon.from('site_builds').select('*');
t('anon read site_builds denied/empty', !!sb.error || (sb.data || []).length === 0);
const si = await anon.auth.signInWithPassword({ email: env.SUPABASE_ADMIN_EMAIL, password: env.SUPABASE_ADMIN_PASSWORD });
t('admin sign-in', !si.error);
if (!si.error) {
  const badType = await anon.storage.from('post-images').upload('bad.txt', Buffer.from('hello'), { contentType: 'text/plain' });
  t('upload wrong MIME denied', !!badType.error);
  const big = Buffer.alloc(3 * 1024 * 1024, 1);
  const oversize = await anon.storage.from('post-images').upload('big.png', big, { contentType: 'image/png' });
  t('upload oversize denied', !!oversize.error);
  await anon.auth.signOut();
}
const render = createRenderer(createDOMPurify(new JSDOM('').window));
const xss = render('# t\n\n<script>window.x=1</script>\n<img src=x onerror="window.x=1">\n<a href="javascript:alert(1)">x</a>\n<iframe src="https://evil"></iframe>\n<svg onload="window.x=1"></svg>').html;
t('no script/iframe/svg-onload/onerror/javascript:', !/<script|<iframe|onerror|onload|javascript:/i.test(xss));
console.log(ok ? 'SECURITY TEST OK' : 'SECURITY TEST FAILED');
process.exit(ok ? 0 : 1);