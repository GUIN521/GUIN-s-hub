import { supabase } from '../../../src/js/supabase.js';
import { esc, toast, loading, fail } from '../crud.js';
import { fld } from '../labels.js';
import { loadCoords, coordsPanelHtml, bindCoordsPanel } from './coords.js';
// site_name / slogan / now_block also exist in the table but the site never displays them, so they are not edited here.
const DEFAULT_GITHUB = 'https://github.com/GUIN521';
const TEXT = [
  { key: 'copyright', label: '页脚版权文字', placeholder: '© 2026 Guinsoo · 保留所有权利', hint: '显示在每个页面的最底部。留空则显示默认的“© 年份 Guinsoo · 保留所有权利”。' },
  { key: 'beian', label: '备案号', placeholder: '留空则不显示', hint: '可选。网站没有备案就留空，页脚不会出现这一项。' },
];
export async function renderSettings(out) {
  loading(out);
  const [{ data, error }, coordsRow] = await Promise.all([supabase.from('site_settings').select('key,value'), loadCoords()]);
  if (error) return fail(out, error);
  const map = Object.fromEntries(data.map((r) => [r.key, r.value]));
  const text = (k) => (typeof map[k] === 'string' ? map[k] : '');
  const github = (((Array.isArray(map.socials) ? map.socials : []).find((s) => s && s.kind === 'github')) || {}).url || '';
  out.innerHTML = coordsPanelHtml(coordsRow) + '<section class="panel"><h2>网站设置</h2><p class="muted intro">这里控制页脚显示的文字，以及首页、页脚的 GitHub 图标。保存后刷新网站即可看到。</p><form data-settings class="form-grid">' +
    TEXT.map((f) => fld(f.label,
      f.textarea ? '<textarea class="plain" name="' + f.key + '" rows="3">' + esc(text(f.key)) + '</textarea>' : '<input name="' + f.key + '" value="' + esc(text(f.key)) + '" placeholder="' + esc(f.placeholder) + '">',
      f.hint, f.textarea)).join('') +
    fld('GitHub 主页地址', '<input name="github" value="' + esc(github) + '" placeholder="' + DEFAULT_GITHUB + '">', '首页和页脚的圆形 GitHub 图标会跳转到这个地址。留空则使用默认的 ' + DEFAULT_GITHUB + '。', true) +
    '<div class="form-actions"><button class="btn" type="submit">保存</button></div></form></section>';
  bindCoordsPanel(out);
  out.querySelector('[data-settings]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const gh = String(fd.get('github') || '').trim();
    const rows = TEXT.map((f) => ({ key: f.key, value: String(fd.get(f.key) || '').trim() })).concat([{ key: 'socials', value: gh ? [{ kind: 'github', url: gh }] : [] }]);
    const { error: upErr } = await supabase.from('site_settings').upsert(rows, { onConflict: 'key' });
    toast(upErr ? '保存失败：' + upErr.message : '设置已保存，刷新网站即可看到', upErr ? 'err' : 'ok');
  });
}
