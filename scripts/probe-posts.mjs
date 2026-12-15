// List posts and remove leftover test probes (probe-* slugs) created by interrupted test runs.
import { readFileSync, existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
const env = {};
if (existsSync(new URL('../.env.local', import.meta.url))) for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) { const l = line.replace('\r', ''); const i = l.indexOf('='); if (i > 0) env[l.slice(0, i)] = l.slice(i + 1); }
const db = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
const all = await db.from('posts').select('id,slug,title,status');
console.log('posts:', JSON.stringify(all.data));
const si = await db.auth.signInWithPassword({ email: env.SUPABASE_ADMIN_EMAIL, password: env.SUPABASE_ADMIN_PASSWORD });
if (si.error) { console.log('sign-in fail', si.error.message); process.exit(1); }
const probes = (all.data || []).filter((p) => p.slug.startsWith('probe-'));
for (const p of probes) { const r = await db.from('posts').delete().eq('id', p.id); console.log('delete', p.slug, r.error ? r.error.message : 'ok'); }
const left = await db.from('posts').select('slug,status');
console.log('remaining:', JSON.stringify(left.data));
await db.auth.signOut();