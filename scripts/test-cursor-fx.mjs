// DOM test: cursor spotlight + background parallax (cursor-fx.js).
// Covers fine-pointer gating, easing to the pointer, parallax CSS vars, the rAF loop stopping when
// settled, fade-out on blur, touch / reduced-motion no-ops, and idempotent init (single glow node + listener).
import { JSDOM } from 'jsdom';

let ok = true;
const t = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) ok = false; };

function setup({ fine = true, reduced = false } = {}) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  const win = dom.window;
  Object.defineProperty(win, 'innerWidth', { value: 1200, configurable: true });
  Object.defineProperty(win, 'innerHeight', { value: 800, configurable: true });
  win.matchMedia = (query) => {
    const matches = /prefers-reduced-motion/.test(query) ? reduced : /pointer:\s*fine/.test(query) ? fine : false;
    return { matches, addEventListener() {}, removeEventListener() {} };
  };
  const counts = { pointermove: 0, blur: 0, mouseleave: 0, resize: 0 };
  const origWinAdd = win.addEventListener.bind(win);
  win.addEventListener = (type, fn, opts) => { if (type in counts) counts[type]++; return origWinAdd(type, fn, opts); };
  const origDocAdd = win.document.addEventListener.bind(win.document);
  win.document.addEventListener = (type, fn, opts) => { if (type in counts) counts[type]++; return origDocAdd(type, fn, opts); };
  let rafSeq = 0;
  const rafQueue = new Map();
  let now = 0;
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.requestAnimationFrame = win.requestAnimationFrame = (cb) => { const id = ++rafSeq; rafQueue.set(id, cb); return id; };
  globalThis.cancelAnimationFrame = win.cancelAnimationFrame = (id) => { rafQueue.delete(id); };
  const tick = (frames = 1, step = 16.7) => {
    for (let i = 0; i < frames; i++) {
      now += step;
      const cbs = [...rafQueue.values()];
      rafQueue.clear();
      for (const cb of cbs) cb(now);
    }
  };
  const move = (x, y, pointerType = 'mouse') => {
    const ev = new win.MouseEvent('pointermove', { clientX: x, clientY: y, bubbles: true });
    Object.defineProperty(ev, 'pointerType', { value: pointerType });
    win.dispatchEvent(ev);
  };
  return { win, doc: win.document, counts, rafQueue, tick, move };
}

// ---------- 1. fine pointer, motion allowed ----------
{
  const env = setup({ fine: true, reduced: false });
  const mod = await import('../src/js/cursor-fx.js?case=fine');
  mod.initCursorFx();
  mod.initCursorFx(); // must be a no-op the second time
  const glow = env.doc.getElementById('cursor-glow');
  t('glow node created (aria-hidden + data-pjax-persist)', !!glow && glow.classList.contains('cursor-glow') && glow.getAttribute('aria-hidden') === 'true' && glow.hasAttribute('data-pjax-persist'));
  t('init twice -> still one glow node', env.doc.querySelectorAll('#cursor-glow').length === 1);
  t('init twice -> one pointermove listener on window', env.counts.pointermove === 1);
  const d = Math.round(Math.max(360, Math.min(1200 * 0.42, 640)) * 2);
  t('--glow-d = 2 x radius (original max(360, min(width*.42, 640)))', env.doc.documentElement.style.getPropertyValue('--glow-d') === d + 'px');
  t('no rAF loop before any pointer input', env.rafQueue.size === 0);

  env.move(900, 300);
  t('pointermove wakes the rAF loop', env.rafQueue.size === 1);
  env.tick(1);
  const op1 = parseFloat(glow.style.opacity);
  t('first frame fades in (0 < opacity < 1)', op1 > 0 && op1 < 1);
  env.tick(120);
  t('glow eases to the pointer', glow.style.transform === 'translate3d(900px, 300px, 0px)');
  t('glow reaches full opacity', parseFloat(glow.style.opacity) === 1);
  t('parallax vars written opposite to pointer',
    env.doc.documentElement.style.getPropertyValue('--ambient-px') === '-9.0px' &&
    env.doc.documentElement.style.getPropertyValue('--ambient-py') === '4.5px');
  t('rAF loop stops once settled', env.rafQueue.size === 0);

  env.move(100, 100, 'touch');
  t('touch pointermove ignored', env.rafQueue.size === 0);

  env.win.dispatchEvent(new env.win.Event('blur'));
  t('blur wakes loop for fade-out', env.rafQueue.size === 1);
  env.tick(140);
  t('after blur: glow faded out', parseFloat(glow.style.opacity) === 0);
  t('after blur: parallax resets to 0',
    env.doc.documentElement.style.getPropertyValue('--ambient-px') === '0.0px' &&
    env.doc.documentElement.style.getPropertyValue('--ambient-py') === '0.0px');
  t('loop stops after fade-out', env.rafQueue.size === 0);
}

// ---------- 2. touch-only device (no fine pointer) ----------
{
  const env = setup({ fine: false, reduced: false });
  const mod = await import('../src/js/cursor-fx.js?case=touch');
  mod.initCursorFx();
  const glow = env.doc.getElementById('cursor-glow');
  env.move(500, 400);
  env.tick(5);
  t('no fine pointer: pointermove does nothing',
    env.rafQueue.size === 0 && parseFloat(glow.style.opacity) === 0 &&
    env.doc.documentElement.style.getPropertyValue('--ambient-px') === '' &&
    glow.style.transform === '');
}

// ---------- 3. prefers-reduced-motion: reduce ----------
{
  const env = setup({ fine: true, reduced: true });
  const mod = await import('../src/js/cursor-fx.js?case=reduced');
  mod.initCursorFx();
  const glow = env.doc.getElementById('cursor-glow');
  env.move(500, 400);
  env.tick(5);
  t('reduced motion: pointermove ignored, no parallax vars',
    env.rafQueue.size === 0 && parseFloat(glow.style.opacity) === 0 &&
    env.doc.documentElement.style.getPropertyValue('--ambient-px') === '' &&
    env.doc.documentElement.style.getPropertyValue('--ambient-py') === '' &&
    glow.style.transform === '');
}

console.log(ok ? 'CURSOR FX TEST OK' : 'CURSOR FX TEST FAILED');
process.exit(ok ? 0 : 1);
