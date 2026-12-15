import { supabase } from '../../../src/js/supabase.js';
import { esc, toast, loading, fail } from '../crud.js';
export async function renderProfile(out) {
  loading(out);
  const { data, error } = await supabase.from('profiles').select('*').limit(1);
  if (error) return fail(out, error);
  const p = data[0] || {};
  out.innerHTML = '<section class="panel"><h2>个人资料</h2><form data-profile>' +
    ['display_name', 'slogan', 'avatar_url', 'location', 'coords'].map((k) => '<label class="field"><span>' + k + '</span><input name="' + k + '" value="' + esc(p[k] ?? '') + '"></label>').join('') +
    '<label class="field"><span>bio_md</span><textarea name="bio_md" rows="6">' + esc(p.bio_md ?? '') + '</textarea></label>' +
    '<button class="btn" type="submit">保存</button></form></section>';
  out.querySelector('[data-profile]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const q = p.id ? supabase.from('profiles').update(fd).eq('id', p.id) : supabase.from('profiles').insert(fd);
    const { error: upErr } = await q;
    toast(upErr ? '保存失败：' + upErr.message : '资料已保存', upErr ? 'err' : 'ok');
    if (!upErr) renderProfile(out);
  });
}