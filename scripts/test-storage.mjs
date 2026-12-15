// P5 live Storage round-trip: admin upload -> public read -> delete.
import { readFileSync, existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
const env = {};
if (existsSync(new URL('../.env.local', import.meta.url))) for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) { const l = line.replace('\r', ''); const i = l.indexOf('='); if (i > 0) env[l.slice(0, i)] = l.slice(i + 1); }
const db = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
let ok = true; const t = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) ok = false; };
const si = await db.auth.signInWithPassword({ email: env.SUPABASE_ADMIN_EMAIL, password: env.SUPABASE_ADMIN_PASSWORD });
t('admin sign-in', !si.error);
if (!si.error) {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const path = 'probe-' + Date.now() + '.png';
  const up = await db.storage.from('post-images').upload(path, png, { contentType: 'image/png' });
  t('admin upload to post-images', !up.error);
  const pub = db.storage.from('post-images').getPublicUrl(path).data.publicUrl;
  const res = await fetch(pub);
  t('public read of uploaded object (200)', res.status === 200);
  const del = await db.storage.from('post-images').remove([path]);
  t('admin delete object', !del.error);
  const anon = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
  const bad = await anon.storage.from('post-images').upload('anon-probe.png', png, { contentType: 'image/png' });
  t('anon upload DENIED', !!bad.error);
  await db.auth.signOut();
}
console.log(ok ? 'STORAGE TEST OK' : 'STORAGE TEST FAILED');
process.exit(ok ? 0 : 1);