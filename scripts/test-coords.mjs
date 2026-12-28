// 首页海洋坐标测试：格式化函数 / 首页真实模块渲染 / 后台真实面板交互（jsdom + Vite SSR）/ 线上 RLS 与范围约束。
// 管理员实测用 .env.local 的 SUPABASE_ADMIN_EMAIL / SUPABASE_ADMIN_PASSWORD（脚本内部读取，不输出），
// 会临时改写线上 site_settings 的 ocean_coords 一行（含南纬 / 西经值），结束时一律改回原值。
import { readFileSync, existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { COORDS_KEY, DEFAULT_COORDS, normalizeCoords, parseCoordText, coordError, formatCoords, coordsText } from '../src/js/coords.js';

const env = {};
if (existsSync(new URL('../.env.local', import.meta.url))) {
  for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2];
  }
}
const url = env.VITE_SUPABASE_URL, anonKey = env.VITE_SUPABASE_ANON_KEY;
if (!url || !anonKey) { console.log('SKIP: .env.local 未填 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY'); process.exit(2); }
let ok = true;
const t = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) ok = false; };
const skip = (n, why) => console.log('SKIP ' + n + ' — ' + why);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 15000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await fn(); if (v) return v; await sleep(100); } return null; }
const same = (a, b) => JSON.stringify(normalizeCoords(a)) === JSON.stringify(normalizeCoords(b));

// ---------- 1. 格式化与校验（不联网） ----------
console.log('== 1. 坐标格式化与校验');
const fmt = [
  [{ latitude: 28.6833, longitude: 115.8167 }, 'N28°41′ E115°49′'],
  [{ latitude: 31.2304, longitude: 121.4737 }, 'N31°14′ E121°28′'],
  [{ latitude: -33.8688, longitude: 151.2093 }, 'S33°52′ E151°13′'],
  [{ latitude: 40.7128, longitude: -74.006 }, 'N40°43′ W74°00′'],
  [{ latitude: -0.5, longitude: -179.999 }, 'S0°30′ W180°00′'],
  [{ latitude: 0, longitude: 0 }, 'N0°00′ E0°00′'],
  [{ latitude: 90, longitude: 180 }, 'N90°00′ E180°00′'],
  [{ latitude: -90, longitude: -180 }, 'S90°00′ W180°00′'],
  [{ latitude: 28.683300000000001, longitude: 115.8167 }, 'N28°41′ E115°49′'],
];
for (const [v, want] of fmt) t('format ' + JSON.stringify(v) + ' -> ' + want, formatCoords(v) === want);
for (const [n, v] of [['字符串', { latitude: '28.6833', longitude: 115.8167 }], ['null', null], ['undefined', undefined], ['NaN', { latitude: NaN, longitude: 115.8167 }], ['Infinity', { latitude: 28, longitude: Infinity }], ['纬度 90.0001', { latitude: 90.0001, longitude: 115.8167 }], ['经度 -180.5', { latitude: 28, longitude: -180.5 }], ['缺经度', { latitude: 28 }], ['数组', [28, 115]], ['空对象', {}]]) t('非法值 ' + n + ' 不格式化', formatCoords(v) === '' && normalizeCoords(v) === null);
t('缺坐标时用默认值', coordsText(undefined) === 'N28°41′ E115°49′' && coordsText(null) === coordsText(DEFAULT_COORDS) && coordsText({ latitude: 'x' }) === coordsText(DEFAULT_COORDS));
t('默认坐标自身合法', formatCoords(DEFAULT_COORDS) === 'N28°41′ E115°49′');
for (const [s, want] of [['28.6833', 28.6833], ['-33.8688', -33.8688], ['+40.7', 40.7], ['.5', 0.5], [' 28.5 ', 28.5], ['0', 0], ['-0', -0]]) t('parse ' + JSON.stringify(s), parseCoordText(s) === want || (Number.isNaN(want) && Number.isNaN(parseCoordText(s))));
for (const s of ['', '  ', 'abc', '1e2', 'NaN', 'Infinity', '0x10', '28,5', '28 5', '--1', '28.5.1', '28°']) t('parse 拒绝 ' + JSON.stringify(s), Number.isNaN(parseCoordText(s)));
t('coordError 范围提示', coordError('latitude', 90) === '' && coordError('latitude', -90) === '' && coordError('latitude', 90.0001) === '纬度要在 -90 到 90 之间' && coordError('longitude', 180.5) === '经度要在 -180 到 180 之间' && coordError('longitude', NaN).includes('请填写经度'));

// ---------- 2. 首页真实模块：读不到配置时显示默认坐标 ----------
console.log('== 2. 首页渲染（Supabase 未配置 / 读不到时）');
{
  const dom = new JSDOM('<body><main><div class="scene"><span class="coords" data-coords></span></div></main></body>');
  globalThis.document = dom.window.document;
  const vite = await createServer({
    server: { middlewareMode: true }, appType: 'custom', logLevel: 'error',
    define: { 'import.meta.env.VITE_SUPABASE_URL': 'undefined', 'import.meta.env.VITE_SUPABASE_ANON_KEY': 'undefined' },
  });
  try {
    const front = await vite.ssrLoadModule('/src/js/front.js');
    await front.initFront();
    const txt = document.querySelector('[data-coords]').textContent;
    t('读不到配置时首页显示默认坐标，不含 undefined/null', txt === 'N28°41′ E115°49′' && !/undefined|null/.test(txt));
  } finally { await vite.close(); delete globalThis.document; }
}

// ---------- 3. 线上数据库：访客读取 / 越权 / 管理员保存 / 非法值 ----------
console.log('== 3. 线上数据库与权限');
const anon = createClient(url, anonKey);
// { error, value, updated_at }；行不存在时 value 为 undefined。
const readRow = async () => {
  const r = await anon.from('site_settings').select('value,updated_at').eq('key', COORDS_KEY).maybeSingle();
  return { error: r.error || null, value: r.data ? r.data.value : undefined, updated_at: r.data ? r.data.updated_at : undefined };
};
const first = await readRow();
if (first.error || !normalizeCoords(first.value)) {
  t('访客可以读取 ocean_coords 行', false);
  console.log('  原因：' + (first.error ? first.error.message : '行不存在或内容不合法') + '。请先在 Supabase SQL Editor 执行 supabase/migrations/0008_ocean_coords.sql，再重跑本测试。');
  skip('3b 访客越权 / 3c 管理员保存 / 4 后台面板', '迁移还没执行');
} else {
  const original = first.value, originalAt = first.updated_at;
  t('访客可以读取 ocean_coords 行', true);
  // 3b. 直接调 Supabase REST API（anon key，没有登录），改 / 增 / 删 都要被拒
  const bad = { latitude: 0, longitude: 0 };
  const H = { apikey: anonKey, Authorization: 'Bearer ' + anonKey, 'Content-Type': 'application/json' };
  const rest = url + '/rest/v1/site_settings';
  const patch = await fetch(rest + '?key=eq.' + COORDS_KEY, { method: 'PATCH', headers: H, body: JSON.stringify({ value: bad }) });
  t('访客直接 PATCH /rest/v1/site_settings 被拒（HTTP ' + patch.status + '）', !patch.ok);
  const post = await fetch(rest, { method: 'POST', headers: { ...H, Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ key: COORDS_KEY, value: bad }) });
  t('访客直接 POST（upsert）被拒（HTTP ' + post.status + '）', !post.ok);
  const del = await fetch(rest + '?key=eq.' + COORDS_KEY, { method: 'DELETE', headers: H });
  t('访客直接 DELETE 被拒（HTTP ' + del.status + '）', !del.ok);
  const sdk = await anon.from('site_settings').upsert({ key: COORDS_KEY, value: bad }, { onConflict: 'key' });
  t('访客用 SDK upsert 被拒（' + (sdk.error ? sdk.error.code : 'no error') + '）', !!sdk.error);
  t('访客越权尝试后坐标没变', same((await readRow()).value, original));
  console.log('  NOTE  “已登录但不是管理员”的账号无法实测（网站关闭了注册）：该路径由线上策略 site_settings_admin_write（using / with check 均为 is_admin()）在数据库端拦截。');

  // 3c. 管理员
  const adminEmail = env.SUPABASE_ADMIN_EMAIL, adminPass = env.SUPABASE_ADMIN_PASSWORD;
  if (!adminEmail || !adminPass) {
    skip('3c 管理员保存 / 4 后台面板', '.env.local 没有 SUPABASE_ADMIN_EMAIL / SUPABASE_ADMIN_PASSWORD');
  } else {
    const admin = createClient(url, anonKey);
    const si = await admin.auth.signInWithPassword({ email: adminEmail, password: adminPass });
    t('管理员登录', !si.error);
    if (si.error) {
      skip('3c 管理员保存 / 4 后台面板', '登录失败');
    } else {
      const save = (value) => admin.from('site_settings').upsert({ key: COORDS_KEY, value }, { onConflict: 'key' });
      const SE = { latitude: -33.8688, longitude: 151.2093 }, NW = { latitude: 40.7128, longitude: -74.006 };
      try {
        const who = await admin.rpc('is_admin');
        t('数据库端 is_admin() 认定为管理员', !who.error && who.data === true);
        const cur = await admin.from('site_settings').select('value,updated_at').eq('key', COORDS_KEY).single();
        t('管理员可以读取当前坐标', !cur.error && same(cur.data.value, original));

        const s1 = await save(SE);
        t('管理员保存 南纬 / 东经 坐标', !s1.error);
        let back = await readRow();
        t('数据库记录确实变化（访客读回 = 新值）', same(back.value, SE) && back.updated_at !== originalAt);
        t('新值格式化为 S / E：' + coordsText(back.value), coordsText(back.value) === 'S33°52′ E151°13′');

        // 首页真实模块：此刻数据库是南纬 / 东经值，页面应当显示它
        {
          const dom = new JSDOM('<body><main><div class="scene"><span class="coords" data-coords></span></div></main></body>');
          globalThis.document = dom.window.document;
          const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
          try {
            const front = await vite.ssrLoadModule('/src/js/front.js');
            await front.initFront();
            const txt = document.querySelector('[data-coords]').textContent;
            t('刷新首页后显示修改后的坐标：' + txt, txt === 'S33°52′ E151°13′');
          } finally { await vite.close(); delete globalThis.document; }
        }

        const s2 = await save(NW);
        t('管理员保存 北纬 / 西经 坐标', !s2.error);
        back = await readRow();
        t('新值格式化为 N / W：' + coordsText(back.value), same(back.value, NW) && coordsText(back.value) === 'N40°43′ W74°00′');

        const BAD = [
          ['纬度 90.0001', { latitude: 90.0001, longitude: 115.8167 }],
          ['纬度 -91', { latitude: -91, longitude: 115.8167 }],
          ['纬度 91', { latitude: 91, longitude: 0 }],
          ['经度 180.5', { latitude: 28.6833, longitude: 180.5 }],
          ['经度 -180.5', { latitude: 28.6833, longitude: -180.5 }],
          ['纬度是字符串', { latitude: '28.6833', longitude: 115.8167 }],
          ['经度是字符串', { latitude: 28.6833, longitude: 'abc' }],
          ['纬度 null', { latitude: null, longitude: 115.8167 }],
          ['缺经度', { latitude: 28.6833 }],
          ['值不是对象', 'abc'],
          ['空对象', {}],
        ];
        for (const [n, v] of BAD) {
          const r = await save(v);
          t('管理员直接写非法值被数据库拒绝：' + n + '（' + (r.error ? r.error.code : 'no error') + '）', !!r.error && r.error.code === '23514');
        }
        t('非法值尝试后坐标没变', same((await readRow()).value, NW));

        // ---------- 4. 后台真实面板（admin/src/views/settings.js）----------
        console.log('== 4. 后台面板（真实视图模块）');
        {
          const dom = new JSDOM('<body><div id="app"><div data-route-outlet></div></div></body>');
          globalThis.document = dom.window.document;
          const out = document.querySelector('[data-route-outlet]');
          const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
          try {
            const sb = await vite.ssrLoadModule('/src/js/supabase.js');
            const si2 = await sb.supabase.auth.signInWithPassword({ email: adminEmail, password: adminPass });
            t('后台面板：管理员会话', !si2.error);
            const view = await vite.ssrLoadModule('/admin/src/views/settings.js');
            await view.renderSettings(out);
            const q = (s) => out.querySelector(s);
            const curText = q('[data-coords-current]').textContent;
            t('后台显示当前坐标：' + curText, curText === 'N40°43′ W74°00′（40.7128, -74.006）' && q('[data-coords-saved]').textContent.includes('更新于'));
            const form = q('[data-coords-form]'), lat = q('[name="latitude"]'), lon = q('[name="longitude"]'), btn = q('[data-coords-save]'), err = q('[data-coords-error]'), prev = q('[data-coords-preview]');
            const type = async (el, v) => { el.value = v; el.dispatchEvent(new dom.window.Event('input', { bubbles: true })); await sleep(0); };
            t('初始：输入框预填当前值，保存可用，无错误', lat.value === '40.7128' && lon.value === '-74.006' && !btn.disabled && err.hidden);
            await type(lat, '95');
            t('输入 95 时行内报错并禁用保存', !err.hidden && err.textContent === '纬度要在 -90 到 90 之间' && btn.disabled && prev.textContent === '先填写正确的纬度和经度');
            await type(lat, 'abc');
            t('输入 abc 时提示填数字', !err.hidden && err.textContent.includes('请填写纬度') && btn.disabled);
            await type(lat, '28,5');
            t('输入 28,5（中文逗号式写法）被拒', !err.hidden && btn.disabled);
            await type(lat, '');
            t('留空时提示填写', !err.hidden && err.textContent.includes('请填写纬度') && btn.disabled);
            await type(lat, '-33.8688'); await type(lon, '200');
            t('经度 200 时行内报错', !err.hidden && err.textContent === '经度要在 -180 到 180 之间' && btn.disabled);
            await type(lon, '151.2093');
            t('输入合法时实时预览：' + prev.textContent, err.hidden && !btn.disabled && prev.textContent === 'S33°52′ E151°13′' && q('[data-coords-decimal]').textContent === '（-33.8688, 151.2093）');
            const submit = () => form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
            const clearToasts = () => waitFor(() => { document.querySelectorAll('.toast').forEach((n) => n.remove()); return true; });
            // 回车提交非法值：按钮禁用也不能绕过
            await type(lat, '123'); submit();
            const badToast = await waitFor(() => document.querySelector('.toast') && document.querySelector('.toast').textContent);
            t('非法值提交被拦下并提示', badToast === '纬度要在 -90 到 90 之间' && same((await readRow()).value, NW));
            await clearToasts();
            await type(lat, '-33.8688');
            submit();
            const goodToast = await waitFor(() => document.querySelector('.toast') && document.querySelector('.toast').textContent);
            back = await readRow();
            t('点保存：数据库已更新', same(back.value, SE));
            t('保存成功提示：' + goodToast, goodToast === '坐标已保存，刷新首页即可看到');
            t('保存后当前坐标与更新时间已刷新：' + q('[data-coords-current]').textContent, q('[data-coords-current]').textContent === 'S33°52′ E151°13′（-33.8688, 151.2093）' && q('[data-coords-saved]').textContent.includes('更新于'));
            await clearToasts();
            // 原有的页脚表单仍在且可用（保存原值，不改数据）
            const footerForm = q('[data-settings]');
            t('原有页脚设置表单仍在同一页', !!footerForm && out.querySelectorAll('section.panel').length === 2 && footerForm.querySelector('[name="copyright"]'));
            // 通过面板把原值填回去
            await type(lat, String(original.latitude)); await type(lon, String(original.longitude));
            submit();
            const restoreToast = await waitFor(() => document.querySelector('.toast') && document.querySelector('.toast').textContent);
            t('通过面板改回原值', restoreToast === '坐标已保存，刷新首页即可看到' && same((await readRow()).value, original));
          } finally { await vite.close(); delete globalThis.document; }
        }
      } finally {
        // 无论如何都把原值写回去（上面若已通过面板恢复，这里是幂等的再写一次）
        const r = await save(original);
        const fin = await readRow();
        t('测试结束：线上坐标已恢复为原值', !r.error && same(fin.value, original));
        console.log('  恢复后的坐标：' + coordsText(fin.value));
        await admin.auth.signOut();
      }
    }
  }
}
console.log(ok ? 'COORDS TEST OK' : 'COORDS TEST FAILED');
process.exit(ok ? 0 : 1);
