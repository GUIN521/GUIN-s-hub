// P4 real connection + RLS test against the live Supabase project (needs .env.local).
import { readFileSync, existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
const env = {};
if (existsSync(new URL('../.env.local', import.meta.url))) {
  for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2];
  }
}
const url = env.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const anon = env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
if (!url || !anon) { console.log('SKIP: .env.local 未填 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY'); process.exit(2); }
let ok = true;
const t = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) ok = false; };
const db = createClient(url, anon);
const r1 = await db.from('posts').select('id,status').limit(1);
if (r1.error) console.log('  posts err:', r1.error.message);
t('anon read posts (published-only policy) no error', !r1.error);
const r2 = await db.from('site_settings').select('key');
if (r2.error) console.log('  settings err:', r2.error.message);
t('anon read site_settings', !r2.error && Array.isArray(r2.data));
const r3 = await db.from('posts').insert({ title: 'rls-probe', slug: 'rls-probe-' + Date.now() });
t('anon insert posts DENIED by RLS', !!r3.error);
const r4 = await db.from('posts').select('id').eq('status', 'draft');
t('anon cannot see drafts', !r4.error && (r4.data || []).length === 0);
const r5 = await db.from('admin_users').select('user_id');
t('anon cannot read admin_users', !!r5.error || (r5.data || []).length === 0);
const ae = env.SUPABASE_ADMIN_EMAIL, ap = env.SUPABASE_ADMIN_PASSWORD;
if (ae && ap) {
  const auth = createClient(url, anon);
  const si = await auth.auth.signInWithPassword({ email: ae, password: ap });
  t('admin sign-in', !si.error);
  if (!si.error) {
    const slug = 'rls-admin-probe-' + Date.now();
    const ins = await auth.from('posts').insert({ title: 'admin probe', slug, status: 'draft' }).select();
    t('admin insert draft allowed', !ins.error);
    if (!ins.error) {
      const del = await auth.from('posts').delete().eq('slug', slug);
      t('admin delete own probe allowed', !del.error);
    }
    await auth.auth.signOut();
  }
} else {
  console.log('SKIP admin write test (no SUPABASE_ADMIN_EMAIL/PASSWORD in .env.local)');
}
console.log(ok ? 'DB TEST OK' : 'DB TEST FAILED');
process.exit(ok ? 0 : 1);