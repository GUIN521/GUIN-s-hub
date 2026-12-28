// 网站设置 → 首页配置 → 海洋坐标：首页海边那行坐标文字，存在 site_settings 表的 ocean_coords 一行里。
// 读取对所有访客开放，修改只有管理员可以（数据库 RLS + 范围约束兜底，见 migrations/0008_ocean_coords.sql）。
import { supabase } from '../../../src/js/supabase.js';
import { esc, toast } from '../crud.js';
import { fld } from '../labels.js';
import { COORDS_KEY, DEFAULT_COORDS, normalizeCoords, parseCoordText, coordError, formatCoords } from '../../../src/js/coords.js';

const when = (s) => esc(String(s || '').slice(0, 16).replace('T', ' '));
const decimal = (c) => String(c.latitude) + ', ' + String(c.longitude);
// Raw Supabase result of the ocean_coords row; data is null when it has never been saved.
export const loadCoords = () => supabase.from('site_settings').select('value,updated_at').eq('key', COORDS_KEY).maybeSingle();

export function coordsPanelHtml(row) {
  const current = (row && !row.error && row.data && normalizeCoords(row.data.value)) || DEFAULT_COORDS;
  const saved = row && row.error ? '，读取失败，先显示默认值' : row && row.data ? '，更新于 ' + when(row.data.updated_at) : '，默认值，还没有保存过';
  const input = (name, label, hint, value) => fld(label,
    '<input name="' + name + '" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" value="' + esc(value) + '">', hint);
  return '<section class="panel coords-panel"><h2>首页配置</h2>' +
    '<p class="muted intro">这里控制首页第一屏显示的内容。保存后刷新首页就能看到，不需要重新生成或部署网站。</p>' +
    '<h3>海洋坐标</h3>' +
    '<p class="muted coords-current-line">当前坐标：<b class="coords-text" data-coords-current>' + esc(formatCoords(current) + '（' + decimal(current) + '）') + '</b><span data-coords-saved>' + esc(saved) + '</span></p>' +
    '<form data-coords-form class="form-grid">' +
    input('latitude', '纬度', '范围 -90 到 90。北纬填正数，南纬填负数（前面加一个 -）。', current.latitude) +
    input('longitude', '经度', '范围 -180 到 180。东经填正数，西经填负数（前面加一个 -）。', current.longitude) +
    '<div class="wide coords-preview"><span class="muted">首页显示效果：</span><span class="coords-text" data-coords-preview></span><span class="muted" data-coords-decimal></span></div>' +
    '<p class="err-text wide" data-coords-error hidden></p>' +
    '<div class="form-actions"><button class="btn" type="submit" data-coords-save>保存坐标</button></div>' +
    '</form></section>';
}

export function bindCoordsPanel(out) {
  const form = out.querySelector('[data-coords-form]');
  if (!form) return;
  const latEl = form.querySelector('[name="latitude"]');
  const lonEl = form.querySelector('[name="longitude"]');
  const saveBtn = form.querySelector('[data-coords-save]');
  const errEl = form.querySelector('[data-coords-error]');
  const previewEl = form.querySelector('[data-coords-preview]');
  const decimalEl = form.querySelector('[data-coords-decimal]');
  let busy = false;

  const paintCurrent = (row) => {
    const current = (row && !row.error && row.data && normalizeCoords(row.data.value)) || DEFAULT_COORDS;
    out.querySelector('[data-coords-current]').textContent = formatCoords(current) + '（' + decimal(current) + '）';
    out.querySelector('[data-coords-saved]').textContent = row && row.error ? '，读取失败，先显示默认值' : '，更新于 ' + when(row.data.updated_at);
  };
  const read = () => ({ latitude: parseCoordText(latEl.value), longitude: parseCoordText(lonEl.value) });
  // Runs on every keystroke: inline error + live preview; the save button is only usable with two valid numbers.
  const validate = () => {
    const v = read();
    const err = coordError('latitude', v.latitude) || coordError('longitude', v.longitude);
    saveBtn.disabled = busy || Boolean(err);
    errEl.hidden = !err;
    errEl.textContent = err;
    previewEl.textContent = err ? '先填写正确的纬度和经度' : formatCoords(v);
    decimalEl.textContent = err ? '' : '（' + decimal(v) + '）';
    return err;
  };
  form.addEventListener('input', validate);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const err = validate(); // Enter can submit even while the button is disabled
    if (err) { toast(err, 'err'); return; }
    busy = true; validate(); saveBtn.textContent = '保存中…';
    const { error } = await supabase.from('site_settings').upsert({ key: COORDS_KEY, value: read() }, { onConflict: 'key' });
    busy = false; saveBtn.textContent = '保存坐标'; validate();
    if (error) {
      const why = error.code === '23514' ? '坐标超出范围或格式不对，数据库拒绝保存' : error.code === '42501' ? '当前账号没有修改权限' : error.message;
      return toast('保存失败：' + why, 'err');
    }
    // Read back so 当前坐标 shows what the database really holds now.
    const row = await loadCoords();
    if (row.error || !normalizeCoords(row.data && row.data.value)) return toast('已保存，但读回失败：' + (row.error ? row.error.message : '数据库里的坐标不合法'), 'err');
    paintCurrent(row);
    toast('坐标已保存，刷新首页即可看到', 'ok');
  });
  validate();
}
