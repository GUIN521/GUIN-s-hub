// DOM test: ambient waves injected, pointer ripple spawns, reduced-motion disables both.
import { JSDOM } from 'jsdom';
function boot(reduce) {
  const dom = new JSDOM('<body><div class="sea"></div></body>');
  global.document = dom.window.document;
  global.window = dom.window;
  dom.window.matchMedia = () => ({ matches: reduce });
  return dom;
}
let ok = true;
const t = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) ok = false; };
const d1 = boot(false);
const { initWater } = await import('../src/js/ripple.js');
initWater();
const sea = d1.window.document.querySelector('.sea');
t('two ambient wave layers', sea.querySelectorAll('.wave').length === 2);
t('sea marked live', sea.classList.contains('sea-live'));
sea.dispatchEvent(new d1.window.MouseEvent('pointerdown', { clientX: 40, clientY: 20, bubbles: true }));
t('pointer ripple spawned', sea.querySelectorAll('.ripple').length === 1);
for (let i = 0; i < 9; i++) sea.dispatchEvent(new d1.window.MouseEvent('pointerdown', { clientX: i, clientY: 5, bubbles: true }));
t('ripple concurrency capped <=7', sea.querySelectorAll('.ripple').length <= 7);
const d2 = boot(true);
const mod2 = await import('../src/js/ripple.js?reduce');
mod2.initWater();
const sea2 = d2.window.document.querySelector('.sea');
t('reduced-motion flag set', sea2.classList.contains('no-motion'));
sea2.dispatchEvent(new d2.window.MouseEvent('pointerdown', { clientX: 10, clientY: 10, bubbles: true }));
t('no ripple under reduced-motion', sea2.querySelectorAll('.ripple').length === 0);
console.log(ok ? 'WATER TEST OK' : 'WATER TEST FAILED');
process.exit(ok ? 0 : 1);