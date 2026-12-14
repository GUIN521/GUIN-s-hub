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
async function waitUp(url, ms = 30000) {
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
const dev = start(['dev', '--port', '5173', '--strictPort']);
if (await waitUp('http://localhost:5173/')) {
  all &= await check('dev front', 'http://localhost:5173/', 'Guinsoo');
  all &= await check('dev admin', 'http://localhost:5173/admin/', 'Guinsoo 后台');
  all &= await check('dev theme module', 'http://localhost:5173/src/js/theme.js', 'initTheme');
} else { all = false; console.log('FAIL dev did not boot:\n' + dev.getOut().slice(-800)); }
await stop(dev);
const pre = start(['preview', '--port', '4173', '--strictPort']);
if (await waitUp('http://localhost:4173/')) {
  all &= await check('preview front', 'http://localhost:4173/', 'Guinsoo');
  all &= await check('preview admin', 'http://localhost:4173/admin/', 'Guinsoo 后台');
} else { all = false; console.log('FAIL preview did not boot:\n' + pre.getOut().slice(-800)); }
await stop(pre);
console.log(all ? 'SMOKE OK' : 'SMOKE FAILED');
process.exit(all ? 0 : 1);