// P8: front-end data access (anon, RLS-gated) + static posts index.
let _sup = null;
async function sb() { if (!_sup) _sup = (await import('./supabase.js')).supabase; return _sup; }
export const esc = (s) => String(s ?? '').split('&').join('&amp;').split('<').join('&lt;').split('>').join('&gt;').split('"').join('&quot;').split("'").join('&#39;');
export function safeUrl(u) {
  // Browsers drop tab/newline chars before parsing, so "/\t/evil.com" would become protocol-relative: strip them first.
  const s = String(u ?? '').replace(/[\t\n\r]/g, '').trim();
  if (!s) return '';
  // Root-relative is fine; "//" and "/\" both resolve to another origin.
  if (s.startsWith('/')) return /^\/[^/\\]/.test(s) ? s : '';
  try {
    const p = new URL(s);
    if (p.protocol === 'https:' || p.protocol === 'http:') return s;
  } catch { /* invalid URL */ }
  return '';
}
export async function getSettings() {
  const supabase = await sb(); if (!supabase) return {};
  const { data } = await supabase.from('site_settings').select('key,value');
  return Object.fromEntries((data || []).map((r) => [r.key, r.value]));
}
export async function getProfile() {
  const supabase = await sb(); if (!supabase) return null;
  const { data } = await supabase.from('profiles').select('display_name,slogan,avatar_url,bio_md').limit(1);
  return (data || [])[0] || null;
}
export async function getPostsIndex() {
  try { const r = await fetch('/posts-index.json'); if (r.ok) return await r.json(); } catch { /* fall through */ }
  const supabase = await sb(); if (!supabase) return [];
  const { data } = await supabase.from('posts').select('slug,title,excerpt,published_at,is_pinned').eq('status', 'published').order('is_pinned', { ascending: false }).order('published_at', { ascending: false });
  return data || [];
}
export async function getTable(t, order) {
  const supabase = await sb(); if (!supabase) return [];
  let q = supabase.from(t).select('*');
  if (order) q = q.order(order, { ascending: true });
  const { data } = await q;
  return data || [];
}