import { supabase } from '../../../src/js/supabase.js';
import { esc, toast, loading, fail } from '../crud.js';
const TEXT_KEYS = ['site_name', 'slogan', 'copyright', 'beian', 'friend_apply', 'now_block'];
export async function renderSettings(out) {
  loading(out);
  const { data, error } = await supabase.from('site_settings').select('key,value');
  if (error) return fail(out, error);
  const map = Object.fromEntries(data.map((r) => [r.key, r.value]));
  out.innerHTML = '<section class="panel"><h2>网站设置</h2><form data-settings>' +
    TEXT_KEYS.map((k) => '<label class="field"><span>' + k + '</span><input name="' + k + '" value="' + esc(typeof map[k] === 'string' ? map[k] : JSON.stringify(map[k] ?? '')) + '"></label>').join('') +
    '<label class="field"><span>socials (JSON)</span><textarea name="socials" rows="4">' + esc(JSON.stringify(map.socials ?? [], null, 2)) + '</textarea></label>' +
    '<button class="btn" type="submit">保存</button></form></section>';
  out.querySelector('[data-settings]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    let socials;
    try { socials = JSON.parse(fd.get('socials')); } catch { return toast('socials 不是合法 JSON', 'err'); }
    const rows = TEXT_KEYS.map((k) => ({ key: k, value: fd.get(k) })).concat([{ key: 'socials', value: socials }]);
    const { error: upErr } = await supabase.from('site_settings').upsert(rows, { onConflict: 'key' });
    toast(upErr ? '保存失败：' + upErr.message : '设置已保存', upErr ? 'err' : 'ok');
  });
}