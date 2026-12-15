import { supabase, isAdmin } from '../../src/js/supabase.js';
export async function signIn(email, password) {
  if (!supabase) return { error: { message: 'Supabase 未配置' } };
  return supabase.auth.signInWithPassword({ email, password });
}
export async function signOut() { if (supabase) await supabase.auth.signOut(); }
export async function guard() {
  if (!supabase) return { ok: false, reason: 'no-client' };
  const { data } = await supabase.auth.getSession();
  if (!data.session) return { ok: false, reason: 'no-session' };
  const admin = await isAdmin();
  return { ok: admin, session: data.session, reason: admin ? null : 'not-admin' };
}