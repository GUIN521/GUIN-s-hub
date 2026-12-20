// P2 smoke test: boot dev & preview servers, HTTP-check front + admin, then shut down.
import { spawn } from 'node:child_process';
const VITE = 'node_modules/vite/bin/vite.js';
function start(args) {
  const child = spawn(process.execPath, [VITE, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  return { child, getOut: () => out };
}
async function waitUp(url, ms = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try { const r = await fetch(url); if (r.status === 200) return true; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}
async function check(label, url, needle) {
  const r = await fetch(url);
  const text = await r.text();
  const ok = r.status === 200 && text.includes(needle);
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + label + ' ' + url + ' status=' + r.status);
  return ok;
}
async function stop(s) {
  if (s.child.exitCode !== null || s.child.signalCode !== null) return;
  s.child.kill();
  await Promise.race([
    new Promise((r) => s.child.once('exit', r)),
    new Promise((r) => setTimeout(r, 5000)),
  ]);
}
let all = true;
// The admin source lives at admin/ (dev URL); production builds emit it under ADMIN_BASE (see vite.config.js).
const ADMIN_BASE = (process.env.ADMIN_BASE || 'sea').replace(/^\/+|\/+$/g, '');
console.log('[smoke] starting dev');
const dev = start(['dev', '--port', '5173', '--strictPort']);
if (await waitUp('http://localhost:5173/')) {
  all &= await check('dev front', 'http://localhost:5173/', 'Guinsoo');
  all &= await check('dev admin', 'http://localhost:5173/admin/', 'Guinsoo 后台');
  all &= await check('dev theme module', 'http://localhost:5173/src/js/theme.js', 'initTheme');
  all &= await check('dev about', 'http://localhost:5173/about/', '关于我');
  all &= await check('dev works', 'http://localhost:5173/works/', '项目作品');
  all &= await check('dev blog', 'http://localhost:5173/blog/', '博客');
  all &= await check('dev archive', 'http://localhost:5173/blog/archive/', '归档');
  all &= await check('dev links', 'http://localhost:5173/links/', '友链');
  all &= await check('dev 404', 'http://localhost:5173/404.html', '这里到不了海的那边');
  all &= await check('dev article template', 'http://localhost:5173/blog/_dev/', '目录');
  all &= await check('dev category shell', 'http://localhost:5173/blog/category/', '分类');
  all &= await check('dev tag shell', 'http://localhost:5173/blog/tag/', '标签');
} else { all = false; console.log('FAIL dev did not boot:\n' + dev.getOut().slice(-800)); }
await stop(dev);
console.log('[smoke] starting preview');
const pre = start(['preview', '--port', '4173', '--strictPort']);
if (await waitUp('http://localhost:4173/')) {
  all &= await check('preview front', 'http://localhost:4173/', 'Guinsoo');
  all &= await check('preview admin (relocated)', 'http://localhost:4173/' + ADMIN_BASE + '/', 'Guinsoo 后台');
  all &= await check('preview about', 'http://localhost:4173/about/', '关于我');
  all &= await check('preview works', 'http://localhost:4173/works/', '项目作品');
  all &= await check('preview blog', 'http://localhost:4173/blog/', '博客');
  all &= await check('preview links', 'http://localhost:4173/links/', '友链');
  all &= await check('preview 404', 'http://localhost:4173/404.html', '这里到不了海的那边');
  // vite preview falls back to index.html (200) for unknown paths, so assert on content instead of status.
  const fdv = await (await fetch('http://localhost:4173/blog/_dev/')).text();
  const noDev = !fdv.includes('文章模板自检'); console.log((noDev ? 'PASS' : 'FAIL') + ' preview dev fixture NOT deployed'); all &= noDev;
  all &= await check('preview category', 'http://localhost:4173/blog/category/security/', '分类');
  all &= await check('preview tag-page', 'http://localhost:4173/blog/category/notes/', '分类');
} else { all = false; console.log('FAIL preview did not boot:\n' + pre.getOut().slice(-800)); }
await stop(pre);
console.log('[smoke] done');
console.log(all ? 'SMOKE OK' : 'SMOKE FAILED');
process.exit(all ? 0 : 1);