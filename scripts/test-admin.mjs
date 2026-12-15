// P5 live admin CRUD round-trip test (settings + skills), using admin creds from .env.local.
import { readFileSync, existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
const env = {};
if (existsSync(new URL('../.env.local', import.meta.url))) for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) { const l = line.replace('\r', ''); const i = l.indexOf('='); if (i > 0) env[l.slice(0, i)] = l.slice(i + 1); }
const db = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
let ok = true; const t = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) ok = false; };
const si = await db.auth.signInWithPassword({ email: env.SUPABASE_ADMIN_EMAIL, password: env.SUPABASE_ADMIN_PASSWORD });
t('admin sign-in', !si.error);
if (!si.error) {
  const orig = await db.from('site_settings').select('value').eq('key', 'site_name').single();
  const up = await db.from('site_settings').update({ value: 'PROBE' }).eq('key', 'site_name');
  t('admin update setting', !up.error);
  const back = await db.from('site_settings').select('value').eq('key', 'site_name').single();
  t('setting read-back = PROBE', back.data && back.data.value === 'PROBE');
  await db.from('site_settings').update({ value: orig.data.value }).eq('key', 'site_name');
  const slug = 'probe-skill-' + Date.now();
  const ins = await db.from('skills').insert({ name: slug, level: 'learning', category: 'other' }).select();
  t('admin insert skill', !ins.error);
  if (!ins.error) {
    const upd = await db.from('skills').update({ name: slug + '-x' }).eq('id', ins.data[0].id);
    t('admin update skill', !upd.error);
    const del = await db.from('skills').delete().eq('id', ins.data[0].id);
    t('admin delete skill', !del.error);
  }
  await db.auth.signOut();
}
console.log(ok ? 'ADMIN CRUD TEST OK' : 'ADMIN CRUD TEST FAILED');
process.exit(ok ? 0 : 1);