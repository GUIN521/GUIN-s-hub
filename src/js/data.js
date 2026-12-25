// P8: front-end data access (anon, RLS-gated) + static posts index with short TTL cache & request dedup.
const CACHE_TTL_MS = 45_000;
const _cache = new Map(); // key -> { value, at }
const _inflight = new Map(); // key -> Promise

async function cached(key, loader, ttl = CACHE_TTL_MS) {
  const hit = _cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value;
  if (_inflight.has(key)) return _inflight.get(key);
  const p = Promise.resolve()
    .then(loader)
    .then((value) => {
      _cache.set(key, { value, at: Date.now() });
      return value;
    })
    .finally(() => { _inflight.delete(key); });
  _inflight.set(key, p);
  return p;
}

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
  return cached('settings', async () => {
    const supabase = await sb(); if (!supabase) return {};
    const { data, error } = await supabase.from('site_settings').select('key,value');
    if (error) { console.warn('getSettings failed:', error.message); return {}; }
    return Object.fromEntries((data || []).map((r) => [r.key, r.value]));
  });
}
export async function getProfile() {
  return cached('profile', async () => {
    const supabase = await sb(); if (!supabase) return null;
    const { data, error } = await supabase.from('profiles').select('display_name,slogan,avatar_url,bio_md').limit(1);
    if (error) { console.warn('getProfile failed:', error.message); return null; }
    return (data || [])[0] || null;
  });
}
export async function getPostsIndex() {
  return cached('posts-index', async () => {
    try { const r = await fetch('/posts-index.json'); if (r.ok) return await r.json(); } catch { /* fall through */ }
    const supabase = await sb(); if (!supabase) return [];
    const { data, error } = await supabase.from('posts').select('slug,title,excerpt,published_at,is_pinned').eq('status', 'published').order('is_pinned', { ascending: false }).order('published_at', { ascending: false });
    if (error) { console.warn('getPostsIndex fallback failed:', error.message); return []; }
    return data || [];
  });
}
export async function getTable(t, order) {
  return cached('table:' + t + ':' + (order || ''), async () => {
    const supabase = await sb(); if (!supabase) return [];
    let q = supabase.from(t).select('*');
    if (order) q = q.order(order, { ascending: true });
    const { data, error } = await q;
    if (error) { console.warn('getTable failed (' + t + '):', error.message); return []; }
    return data || [];
  });
}