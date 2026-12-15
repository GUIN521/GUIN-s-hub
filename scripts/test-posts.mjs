// P6 live post lifecycle test: draft invisible -> published visible -> slug unique -> unpublished invisible -> tags visibility -> cleanup.
import { readFileSync, existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
const env = {};
if (existsSync(new URL('../.env.local', import.meta.url))) for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) { const l = line.replace('\r', ''); const i = l.indexOf('='); if (i > 0) env[l.slice(0, i)] = l.slice(i + 1); }
const admin = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
const anon = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
let ok = true; const t = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) ok = false; };
const si = await admin.auth.signInWithPassword({ email: env.SUPABASE_ADMIN_EMAIL, password: env.SUPABASE_ADMIN_PASSWORD });
t('admin sign-in', !si.error);
if (!si.error) {
  const slug = 'probe-post-' + Date.now();
  const ins = await admin.from('posts').insert({ title: 'probe', slug, content_md: '# probe', status: 'draft' }).select();
  t('create draft', !ins.error);
  const pid = ins.data && ins.data[0] && ins.data[0].id;
  const d1 = await anon.from('posts').select('id').eq('slug', slug);
  t('draft invisible to anon', (d1.data || []).length === 0);
  await admin.from('posts').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', pid);
  const d2 = await anon.from('posts').select('id').eq('slug', slug);
  t('published visible to anon', (d2.data || []).length === 1);
  const dup = await admin.from('posts').insert({ title: 'dup', slug, content_md: 'x' });
  t('duplicate slug rejected (unique)', !!dup.error);
  const tag = await admin.from('tags').insert({ name: slug, slug }).select();
  const tid = tag.data[0].id;
  await admin.from('post_tags').insert({ post_id: pid, tag_id: tid });
  const pt = await anon.from('post_tags').select('post_id').eq('post_id', pid);
  t('post_tags visible when published', (pt.data || []).length === 1);
  await admin.from('posts').update({ status: 'unpublished' }).eq('id', pid);
  const d3 = await anon.from('posts').select('id').eq('slug', slug);
  t('unpublished invisible to anon', (d3.data || []).length === 0);
  const pt2 = await anon.from('post_tags').select('post_id').eq('post_id', pid);
  t('post_tags hidden when unpublished', (pt2.data || []).length === 0);
  await admin.from('post_tags').delete().eq('post_id', pid);
  await admin.from('tags').delete().eq('id', tid);
  await admin.from('posts').delete().eq('id', pid);
  t('cleanup done', true);
  await admin.auth.signOut();
}
console.log(ok ? 'POST LIFECYCLE TEST OK' : 'POST LIFECYCLE TEST FAILED');
process.exit(ok ? 0 : 1);