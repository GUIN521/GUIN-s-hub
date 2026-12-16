// P8 runtime check: admin invokes build-status Edge Function (read-only) to verify deploy + GH link.
import { readFileSync, existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
const env = {};
if (existsSync(new URL('../.env.local', import.meta.url))) for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) { const l = line.replace('\r', ''); const i = l.indexOf('='); if (i > 0) env[l.slice(0, i)] = l.slice(i + 1); }
const db = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
const si = await db.auth.signInWithPassword({ email: env.SUPABASE_ADMIN_EMAIL, password: env.SUPABASE_ADMIN_PASSWORD });
if (si.error) { console.log('FAIL sign-in', si.error.message); process.exit(1); }
const { data, error } = await db.functions.invoke('build-status');
if (error) { let body = ''; try { body = await error.context.text(); } catch {} console.log('FAIL invoke status=' + (error.context && error.context.status) + ' body=' + body.slice(0, 600)); } else { console.log('PASS build-status => ' + JSON.stringify(data)); }
const un = await createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY).functions.invoke('build-status');
console.log(un.error ? 'PASS anon invoke rejected' : 'FAIL anon invoke allowed');
await db.auth.signOut();
process.exit(error || !un.error ? 1 : 0);