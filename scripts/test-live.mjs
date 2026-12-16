// P8 live end-to-end (run-aware): publish -> new run success -> visible -> unpublish -> new run success -> gone -> cleanup.
import { readFileSync, existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
const env = {};
if (existsSync(new URL('../.env.local', import.meta.url))) for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) { const l = line.replace('\r', ''); const i = l.indexOf('='); if (i > 0) env[l.slice(0, i)] = l.slice(i + 1); }
const db = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
let ok = true; const t = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) ok = false; };
const si = await db.auth.signInWithPassword({ email: env.SUPABASE_ADMIN_EMAIL, password: env.SUPABASE_ADMIN_PASSWORD });
t('admin sign-in', !si.error);
async function latest() { const { data } = await db.functions.invoke('build-status'); return data || {}; }
async function waitNewRun(prevUrl, maxMs = 300000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    const d = await latest();
    if (d.run_url && d.run_url !== prevUrl && (d.status === 'success' || d.status === 'failed')) return d;
    await new Promise((r) => setTimeout(r, 8000));
  }
  return { status: 'timeout' };
}
async function probeUntil(url, want, maxMs = 45000) {
  const t0 = Date.now(); let last = 0;
  while (Date.now() - t0 < maxMs) {
    try { last = (await fetch(url, { cache: 'no-store' })).status; } catch { last = 0; }
    if (last === want) return last;
    await new Promise((r) => setTimeout(r, 5000));
  }
  return last;
}
if (!si.error) {
  const slug = 'live-probe-' + Date.now();
  const prev0 = (await latest()).run_url;
  const ins = await db.from('posts').insert({ title: 'Live probe', slug, excerpt: 'live e2e', content_md: '# live probe\n\nhello **sea**', status: 'published', published_at: new Date().toISOString() }).select();
  t('publish probe', !ins.error);
  const pid = ins.data[0].id;
  const rb = await db.functions.invoke('rebuild', { body: { trigger: 'publish' } });
  t('rebuild invoked', !rb.error);
  const d1 = await waitNewRun(prev0);
  t('new run success after publish (' + d1.status + ')', d1.status === 'success');
  const s1 = await probeUntil('https://losseaist.cn/blog/' + slug + '/', 200);
  t('live post visible (' + s1 + ')', s1 === 200);
  const prev1 = d1.run_url;
  await db.from('posts').update({ status: 'unpublished' }).eq('id', pid);
  await db.functions.invoke('rebuild', { body: { trigger: 'unpublish' } });
  const d2 = await waitNewRun(prev1);
  t('new run success after unpublish (' + d2.status + ')', d2.status === 'success');
  const s2 = await probeUntil('https://losseaist.cn/blog/' + slug + '/', 404);
  t('live post gone (' + s2 + ')', s2 === 404);
  const prev2 = d2.run_url;
  await db.from('posts').delete().eq('id', pid);
  await db.functions.invoke('rebuild', { body: { trigger: 'manual' } });
  const d3 = await waitNewRun(prev2);
  t('cleanup run (' + d3.status + ')', d3.status === 'success');
  await db.auth.signOut();
}
console.log(ok ? 'LIVE E2E OK' : 'LIVE E2E FAILED');
process.exit(ok ? 0 : 1);