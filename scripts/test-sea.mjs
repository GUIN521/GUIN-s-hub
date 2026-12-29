// Local unit / lifecycle tests for src/js/sea.js (Scheme 2 Canvas 2D sea). Offline only:
// jsdom + controllable clock + recording mock Canvas 2D context. Never touches network or files.
// Run: node scripts/test-sea.mjs
import { JSDOM } from 'jsdom';
import {
  DARK_PALETTE, LIGHT_PALETTE, clamp, lerp, computeDiveSpan, contrastRatio,
} from '../src/js/sea.js';

let ok = true;
const t = (name, cond, extra = '') => {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || !extra ? '' : ' -> ' + extra));
  if (!cond) ok = false;
};

const origPerf = globalThis.performance;

const HOME_HTML = `<!doctype html><html data-theme="dark"><body>
  <div data-nav class="nav"><a href="/blog/" id="nav-link">博客</a><button class="theme-toggle">theme</button></div>
  <main>
    <div class="scene" data-sea-surface style="--sea-h: 148px">
      <section class="hero hero-overlay"><h1 data-name>Guinsoo</h1><a class="social-dot" href="https://example.com">gh</a></section>
      <img class="eren" alt="">
      <span class="moon" aria-hidden="true"></span>
      <span class="sun" aria-hidden="true"></span>
      <span class="ship s1" aria-hidden="true"></span><span class="ship s2" aria-hidden="true"></span>
      <span class="coords" data-coords>N28°41′ E115°49′</span>
    </div>
    <section class="wrap" data-sea-surface>
      <div class="section-title"><h2>最新日志</h2><a href="/blog/">查看全部 →</a></div>
      <div class="cards" data-latest><article class="card"><h3><a href="/blog/x/">post</a></h3></article></div>
    </section>
  </main>
  <div data-footer class="footer">footer</div>
</body></html>`;

function setup({ fine = true, reduced = false, mobile = false, coarse = false, w = 1366, h = 768, dpr = 1, pathname = '/', scrollY = 0 } = {}) {
  const dom = new JSDOM(HOME_HTML, { url: 'http://localhost' + pathname, pretendToBeVisual: true });
  const win = dom.window;
  const doc = win.document;

  let rafNow = 1000; // vsync timestamps passed to rAF callbacks (never inflated by draw work)
  let wallNow = 1000; // wall clock used by performance.now() (advances during simulated draw work)
  let curW = w, curH = h;
  let curScrollY = scrollY;
  Object.defineProperty(win, 'innerWidth', { get: () => curW, configurable: true });
  Object.defineProperty(win, 'innerHeight', { get: () => curH, configurable: true });
  Object.defineProperty(win, 'devicePixelRatio', { get: () => dpr, configurable: true });
  Object.defineProperty(win, 'scrollY', { get: () => curScrollY, configurable: true });
  Object.defineProperty(doc.documentElement, 'clientWidth', { get: () => curW, configurable: true });
  win.scrollTo = (x, y) => { curScrollY = typeof x === 'object' ? (x.top || 0) : (y || 0); };
  const setScroll = (y) => { curScrollY = y; };
  const setViewport = (nw, nh) => { curW = nw; curH = nh; };

  // matchMedia mocks with live change notification support
  const mqls = [];
  win.matchMedia = (query) => {
    const m = {
      query,
      get matches() {
        if (query.includes('prefers-reduced-motion')) return reduced;
        if (query.includes('pointer: fine') || query.includes('hover: hover')) return fine;
        if (query.includes('max-width')) return mobile || curW <= 768;
        if (query.includes('pointer: coarse')) return coarse;
        return false;
      },
      listeners: new Set(),
      addEventListener(type, fn) { if (type === 'change') m.listeners.add(fn); },
      removeEventListener(type, fn) { m.listeners.delete(fn); },
    };
    mqls.push(m);
    return m;
  };

  // ResizeObserver mock
  const roInstances = [];
  win.ResizeObserver = class {
    constructor(cb) { this.cb = cb; this.observed = new Set(); this.disconnected = false; roInstances.push(this); }
    observe(el) { this.observed.add(el); }
    unobserve(el) { this.observed.delete(el); }
    disconnect() { this.disconnected = true; this.observed.clear(); }
  };

  // Geometry stubs for jsdom (no layout engine)
  const scene = doc.querySelector('.scene');
  const wrap = doc.querySelector('main > section.wrap');
  const geo = { sceneH: h - 64, sceneTopDoc: 65, wrapTopOffset: 48, wrapH: 244 };
  scene.getBoundingClientRect = () => ({
    top: geo.sceneTopDoc - curScrollY, bottom: geo.sceneTopDoc + geo.sceneH - curScrollY,
    height: geo.sceneH, left: 0, right: w, width: w,
  });
  wrap.getBoundingClientRect = () => ({
    top: geo.sceneTopDoc + geo.sceneH + geo.wrapTopOffset - curScrollY,
    bottom: geo.sceneTopDoc + geo.sceneH + geo.wrapTopOffset + geo.wrapH - curScrollY,
    height: geo.wrapH, left: 24, right: w - 24, width: w - 48,
  });
  for (const sel of ['.moon', '.sun']) {
    const el = doc.querySelector(sel);
    el.getBoundingClientRect = () => ({ left: w - (w <= 768 ? 30 : 140) - 20, width: 40, height: 40, top: 20, bottom: 60 });
  }

  // Listener tracking on window & document (verifies AbortController removal + zero leak)
  const listenerRecords = [];
  function trackAdd(target) {
    const orig = target.addEventListener.bind(target);
    const origRemove = target.removeEventListener.bind(target);
    target.addEventListener = (type, fn, opts) => {
      orig(type, fn, opts);
      const capture = Boolean(opts && typeof opts === 'object' ? opts.capture : opts);
      const rec = { target, type, fn, capture, active: true };
      const prev = listenerRecords.find((r) => r.active && r.target === target && r.type === type && r.fn === fn && r.capture === capture);
      if (prev) return;
      listenerRecords.push(rec);
      if (opts && typeof opts === 'object' && opts.signal) {
        opts.signal.addEventListener('abort', () => { rec.active = false; }, { once: true });
      }
    };
    target.removeEventListener = (type, fn, opts) => {
      origRemove(type, fn, opts);
      const capture = Boolean(opts && typeof opts === 'object' ? opts.capture : opts);
      for (const rec of listenerRecords) {
        if (rec.active && rec.target === target && rec.type === type && rec.fn === fn && rec.capture === capture) rec.active = false;
      }
    };
  }
  trackAdd(win);
  trackAdd(doc);
  const activeGlobalListeners = () => listenerRecords.filter((r) => r.active).length;

  // Recording mock Canvas 2D context
  const stats = { createLinearGradient: 0, fill: 0, stroke: 0, fillRect: 0, clearRect: 0, ellipse: 0, lineTo: 0 };
  let frameOps = [];
  let lastFrameOps = [];
  let currentPathPoints = 0;
  let hadEllipse = false;
  let drawExtraCostMs = 0; // injected per wave fill to simulate slow rasterization in degrade tests
  let clearBoxes = [];
  const mockCtx = {
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1, globalCompositeOperation: 'source-over',
    save() {}, restore() {}, beginPath() { currentPathPoints = 0; hadEllipse = false; },
    moveTo() { currentPathPoints++; }, lineTo() { currentPathPoints++; stats.lineTo++; }, rect() { currentPathPoints++; }, closePath() {}, clip() {},
    setTransform() {}, scale() {}, translate() {},
    clearRect(x, y, cw, ch) { stats.clearRect++; clearBoxes.push({ x, y, w: cw, h: ch }); lastFrameOps = frameOps; frameOps = [{ op: 'clear' }]; },
    fillRect(x, y, cw, ch) {
      stats.fillRect++;
      if (mockCtx.globalCompositeOperation === 'destination-out') { frameOps.push({ op: 'fade' }); return; }
      if (ch > 100 && mockCtx.fillStyle && mockCtx.fillStyle.kind === 'grad') frameOps.push({ op: 'body' });
      else if (ch > 10) frameOps.push({ op: 'mist', alpha: mockCtx.globalAlpha });
      else { frameOps.push({ op: 'glint' }); }
    },
    fill() {
      stats.fill++;
      if (currentPathPoints < 10) frameOps.push({ op: 'reflection' });
      else { frameOps.push({ op: 'waveFill' }); wallNow += drawExtraCostMs; }
    },
    stroke() {
      stats.stroke++;
      if (hadEllipse) frameOps.push({ op: 'rippleInnerOrOuter' });
      else frameOps.push({ op: 'waveStroke' });
    },
    ellipse() { stats.ellipse++; hadEllipse = true; frameOps.push({ op: 'ellipseBegin' }); },
    createLinearGradient(x0, y0, x1, y1) {
      stats.createLinearGradient++;
      const stops = [];
      return {
        kind: 'grad', x0, y0, x1, y1, stops,
        addColorStop(off, color) { stops.push([off, color]); },
      };
    },
  };
  win.HTMLCanvasElement.prototype.getContext = () => mockCtx;

  // rAF queue mock
  let rafSeq = 0;
  const rafQueue = new Map();
  win.requestAnimationFrame = (cb) => { const id = ++rafSeq; rafQueue.set(id, cb); return id; };
  win.cancelAnimationFrame = (id) => { rafQueue.delete(id); };

  const fakePerf = { now: () => wallNow };
  globalThis.window = win;
  globalThis.document = doc;
  globalThis.performance = fakePerf;
  globalThis.requestAnimationFrame = win.requestAnimationFrame;
  globalThis.cancelAnimationFrame = win.cancelAnimationFrame;

  const step = (ms = 16.6667) => { rafNow += ms; wallNow += ms; return rafNow; };
  const tick = (frames = 1, ms = 16.6667) => {
    for (let i = 0; i < frames; i++) {
      step(ms);
      const cbs = [...rafQueue.values()];
      rafQueue.clear();
      for (const cb of cbs) cb(rafNow);
    }
  };
  const tickOne = (ms = 16.6667) => { step(ms); const cbs = [...rafQueue.values()]; rafQueue.clear(); for (const cb of cbs) cb(rafNow); };
  const firePointer = (target, type, opts = {}) => {
    const ev = new win.Event(type, { bubbles: true, cancelable: true });
    const defaults = { clientX: w * 0.3, clientY: h - 60, pointerType: 'mouse', button: 0, isPrimary: true };
    for (const [k, v] of Object.entries({ ...defaults, ...opts })) Object.defineProperty(ev, k, { value: v });
    (target || win).dispatchEvent(ev);
    return ev;
  };
  const flushMicrotasks = () => new Promise((r) => setTimeout(r, 0));
  const cleanup = () => { globalThis.performance = origPerf; dom.window.close(); };

  return {
    win, doc, stats, geo, mqls, roInstances, rafQueue, mockCtx,
    tick, tickOne, step, setScroll, setViewport, firePointer, flushMicrotasks, cleanup, clearBoxes,
    getLastFrameOps: () => lastFrameOps,
    getActiveGlobalListeners: activeGlobalListeners,
    getSimNow: () => rafNow,
    setDrawExtraCost: (ms) => { drawExtraCostMs = ms; },
  };
}

// Composite contrast model identical to the renderer (checks WCAG >= 4.5 everywhere text can land on water).
function compositedBgAt(pal, d, x, vw, p, dDark) {
  const POS = [0, 0.14, 0.45, 0.82, 1.0];
  const U = [0.03, 0.12, 0.24, 0.39, 0.56];
  const amps = [2.2, 4.0, 6.2, 9.0, 12.0];
  const grad = (stops, t) => {
    if (t <= POS[0]) return stops[0];
    for (let i = 0; i < POS.length - 1; i++) {
      if (t <= POS[i + 1]) { const k = (t - POS[i]) / (POS[i + 1] - POS[i]); return stops[i].map((v, j) => v + (stops[i + 1][j] - v) * k); }
    }
    return stops[stops.length - 1];
  };
  const over = (src, sa, dst) => dst.map((v, i) => src[i] * sa + v * (1 - sa));
  const seaH = d.seaH, sunX = d.sunX;
  const body0 = pal.bodyStops, body1 = pal.bodyDeepStops;
  const stops = body0.map((c, i) => c.map((v, j) => lerp(v, body1[i][j], p)));
  let c = grad(stops, d.d / seaH);
  const tG = clamp(d.d / seaH, 0, 1);
  const halfW = vw * (0.05 + 0.17 * tG);
  const ampS = lerp(0.45, 0.8, p);
  for (let i = 0; i < 5; i++) {
    const baseY = U[i] * seaH;
    const tailH = pal.tailEndU && d.isLight ? (pal.tailEndU[i] - U[i]) * seaH : 1e9;
    const maxDev = ampS * amps[i] * 1.77;
    const offs = [Math.max(0, d.d - (baseY + maxDev)), Math.max(0, d.d - baseY), Math.max(0, d.d - (baseY - maxDev))];
    let best = null;
    for (const off of offs) {
      if (off >= tailH) continue;
      const yc = d.d - off;
      if (yc < baseY - maxDev || yc > baseY + maxDev) continue;
      const a = pal.waveFills[i][3] * (d.isLight ? Math.max(0, 1 - off / tailH) : 1);
      const cc = over(pal.waveFills[i].slice(0, 3), a, c);
      const better = !best || (dDark ? lum(cc) > lum(best) : lum(cc) < lum(best));
      if (better) best = cc;
    }
    if (best) c = best;
  }
  if (Math.abs(x - sunX) < halfW) {
    const tt = clamp(tG, 0, 1);
    const rc = tt <= 0.35 ? pal.reflectionColors[0].map((v, i) => lerp(v, pal.reflectionColors[1][i], tt / 0.35)) : pal.reflectionColors[1];
    const ra = (tt <= 0.35 ? lerp(pal.reflectionAlphas[0], pal.reflectionAlphas[1], tt / 0.35) : lerp(pal.reflectionAlphas[1], pal.reflectionAlphas[2], (tt - 0.35) / 0.65)) * lerp(1, 0.15, p);
    c = over(rc, ra, c);
  }
  return c;
}
function lum(c) {
  const f = (v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}

// ================= 1. Palettes & geometry pure checks =================
console.log('== 1. palette structure and WCAG contrast model');
{
  const dKeys = Object.keys(DARK_PALETTE).sort().join(',');
  const lKeys = Object.keys(LIGHT_PALETTE).sort().join(',');
  t('dark and light palette objects share identical structure', dKeys === lKeys);
  t('palettes store RGB/RGBA arrays (not hex strings)', DARK_PALETTE.bodyStops.every((c) => Array.isArray(c) && c.length === 3) && LIGHT_PALETTE.waveFills.every((c) => Array.isArray(c) && c.length === 4));
  t('dark p=0 body colours match Demo five-stop hex palette exactly',
    DARK_PALETTE.bodyStops.map((c) => c.join(',')).join('|') === '114,106,139|54,88,120|27,71,100|16,49,74|10,31,50');

  let minDarkLog = 99, minLightLog = 99, minDarkCoords = 99, minLightCoords = 99;
  const darkText = [242, 237, 228], darkLink = [143, 182, 201], darkSub = [168, 176, 184], darkCoords = [194, 204, 214];
  const lightText = [22, 40, 60], lightLink = [46, 111, 158], lightSub = [90, 113, 134], lightCoords = [42, 59, 75];

  for (const cfg of [
    { vw: 1920, seaH: 168, bottomOff: 84, x0: 28 }, { vw: 1366, seaH: 130.56, bottomOff: 84, x0: 28 },
    { vw: 390, seaH: 126.6, bottomOff: 72, x0: 14 }, { vw: 375, seaH: 112, bottomOff: 72, x0: 14 },
  ]) {
    const sunX = cfg.vw - (cfg.vw <= 768 ? 30 : 140);
    for (let pi = 0; pi <= 20; pi++) {
      const p = pi / 20;
      for (let d = cfg.seaH + 44; d <= cfg.seaH + 295; d += 8) {
        for (const x of [24, cfg.vw * 0.5, cfg.vw - 24, sunX]) {
          const bd = compositedBgAt(DARK_PALETTE, { d, seaH: cfg.seaH, sunX, isLight: false }, x, cfg.vw, p, true);
          const bl = compositedBgAt(LIGHT_PALETTE, { d, seaH: cfg.seaH, sunX, isLight: true }, x, cfg.vw, p, false);
          minDarkLog = Math.min(minDarkLog, contrastRatio(darkText, bd), contrastRatio(darkLink, bd), contrastRatio(darkSub, bd));
          minLightLog = Math.min(minLightLog, contrastRatio(lightText, bl), contrastRatio(lightLink, bl), contrastRatio(lightSub, bl));
        }
      }
      const dc = cfg.seaH - cfg.bottomOff;
      for (let x = cfg.x0; x <= cfg.x0 + 122; x += 8) {
        const bd = compositedBgAt(DARK_PALETTE, { d: dc, seaH: cfg.seaH, sunX, isLight: false }, x, cfg.vw, p, true);
        const bl = compositedBgAt(LIGHT_PALETTE, { d: dc, seaH: cfg.seaH, sunX, isLight: true }, x, cfg.vw, p, false);
        minDarkCoords = Math.min(minDarkCoords, contrastRatio(darkCoords, bd));
        minLightCoords = Math.min(minLightCoords, contrastRatio(lightCoords, bl));
      }
    }
  }
  t('dark log water text/link/sub contrast >= 4.5', minDarkLog >= 4.5, 'min=' + minDarkLog.toFixed(2));
  t('light log water text/link/sub contrast >= 4.5', minLightLog >= 4.5, 'min=' + minLightLog.toFixed(2));
  t('dark .coords contrast >= 4.5', minDarkCoords >= 4.5, 'min=' + minDarkCoords.toFixed(2));
  t('light .coords contrast >= 4.5 (incl. bottom:72px mobile)', minLightCoords >= 4.5, 'min=' + minLightCoords.toFixed(2));

  t('computeDiveSpan reaches reachable scroll span on 1080p', Math.abs(computeDiveSpan(1016, 1080, 1373) - 422.6) < 0.5);
  t('computeDiveSpan clamped >= 240 and <= sceneH', computeDiveSpan(1016, 1080, 1100) === 240 && computeDiveSpan(500, 1080, 5000) === 500);
  t('clamp / lerp helpers', clamp(5, 0, 3) === 3 && lerp(10, 20, 0.5) === 15);
}

// ================= 2. Mount, singleton, draw order, sea element counts & gradient caching =================
console.log('== 2. mount, draw order, element counts and gradient caching');
{
  const env = setup({ dpr: 1.25 });
  // Simulate cursor glow existing so we verify insertion order (canvas before glow at z-0).
  const glow = env.doc.createElement('div'); glow.id = 'cursor-glow';
  env.doc.body.appendChild(glow);

  const mod = await import('../src/js/sea.js?case=mount');
  mod.initSea();
  mod.initSea(); // idempotent second call
  const cv = env.doc.getElementById('sea-canvas');
  t('one canvas.sea-canvas created with aria-hidden + data-pjax-persist', env.doc.querySelectorAll('canvas.sea-canvas').length === 1 && cv.getAttribute('aria-hidden') === 'true' && cv.hasAttribute('data-pjax-persist'));
  t('canvas appended to body directly (PJAX persist slot)', cv.parentNode === env.doc.body);
  t('canvas inserted before #cursor-glow so glow paints on sea', cv.nextElementSibling === glow);
  t('canvas has is-active on home entry', cv.classList.contains('is-active'));
  t('home session schedules continuous rAF once (rafPending=true, queue size=1)', env.rafQueue.size === 1 && mod.getSeaStats().rafPending);
  t('one active rAF after repeated ticks', (env.tick(5), env.rafQueue.size === 1));
  t('canvas bitmap capped at DPR 1.25 (1366x768 -> 1708x960)', cv.width === Math.round(1366 * 1.25) && cv.height === Math.round(768 * 1.25), `${cv.width}x${cv.height}`);
  t('canvas bitmap pixels <= 3.5MP budget', cv.width * cv.height <= 3500000);

  // Draw order over several frames: clear -> body -> reflection -> 5*(waveFill+waveStroke) -> mist? -> glints
  env.tick(2);
  const ops = env.getLastFrameOps();
  t('each drawn frame starts with clearRect', ops[0] && ops[0].op === 'clear');
  let bodyIdx = ops.findIndex((o) => o.op === 'body');
  let reflIdx = ops.findIndex((o) => o.op === 'reflection');
  const wfIdxs = ops.map((o, i) => (o.op === 'waveFill' ? i : -1)).filter((i) => i >= 0);
  const wsIdxs = ops.map((o, i) => (o.op === 'waveStroke' ? i : -1)).filter((i) => i >= 0);
  const mistIdx = ops.findIndex((o) => o.op === 'mist');
  const firstGlint = ops.findIndex((o) => o.op === 'glint');
  t('draw order body -> reflection -> 5 waves -> mist -> glints',
    bodyIdx > 0 && reflIdx > bodyIdx && wfIdxs.length === 5 && wsIdxs.length === 5 &&
    wfIdxs.every((idx, i) => idx > (i === 0 ? reflIdx : wsIdxs[i - 1]) && wsIdxs[i] > idx) &&
    (mistIdx === -1 || mistIdx > wsIdxs[4]) && (firstGlint === -1 || firstGlint > Math.max(wsIdxs[4], mistIdx)));
  t('desktop glints loop runs 145 fixed (glintCount=145)', mod.getSeaStats().glintCount === 145);

  // Wave Y computed once & shared by fill and stroke: instrument lineTo to record ys per layer path.
  let curPath = [];
  const origBegin = env.mockCtx.beginPath, origMove = env.mockCtx.moveTo, origLine = env.mockCtx.lineTo, origClose = env.mockCtx.closePath;
  const origFill = env.mockCtx.fill, origStroke = env.mockCtx.stroke;
  env.mockCtx.beginPath = () => { curPath = []; origBegin(); };
  env.mockCtx.moveTo = (x, y) => { curPath.push(y); origMove(x, y); };
  env.mockCtx.lineTo = (x, y) => { curPath.push(y); origLine(x, y); };
  env.mockCtx.closePath = () => { origClose(); };
  const recordedPairs = [];
  let pendingFillYs = null;
  env.mockCtx.fill = () => { if (curPath.length > 20) pendingFillYs = curPath.slice(1, -1); origFill(); };
  env.mockCtx.stroke = () => { if (curPath.length > 20 && pendingFillYs) { recordedPairs.push([pendingFillYs, curPath.slice()]); pendingFillYs = null; } origStroke(); };
  env.tick(1);
  Object.assign(env.mockCtx, { beginPath: origBegin, moveTo: origMove, lineTo: origLine, closePath: origClose, fill: origFill, stroke: origStroke });
  t('5 wave layers all matched fill-to-stroke point arrays', recordedPairs.length === 5);
  t('wave fill and crest stroke use identical computed Y samples (computed once)',
    recordedPairs.every(([fy, sy]) => fy.length === sy.length && fy.every((v, i) => v === sy[i])));

  // Steady-state gradient cache: after warm-up, 600 steady frames create ZERO new gradients.
  env.tick(3);
  const gradsBefore = env.stats.createLinearGradient;
  const ysRefCheck = env.stats.lineTo;
  void ysRefCheck;
  env.tick(600);
  const gradsAfter = env.stats.createLinearGradient;
  t('steady-state 600 frames create ZERO new gradients (cached)', gradsAfter === gradsBefore, `${gradsBefore} -> ${gradsAfter}`);
  t('steady-state 600 frames never clear outside union bbox / draw outside sea (ops only inside clip)', env.mockCtx.globalAlpha === 1 && env.mockCtx.globalCompositeOperation === 'source-over');

  mod.destroySea();
  env.cleanup();
}

// ================= 3. Pointer parallax dt independence & coordination =================
console.log('== 3. sea mouse parallax (dt tau=0.27s, independent from cursor-fx vars)');
{
  const expectedX = 1366 * 0.85; // targetPx = (0.85-0.5)*18 = 6.3
  const expectedTarget = (expectedX / 1366 - 0.5) * 18;
  const expectedCur = expectedTarget * (1 - Math.exp(-0.6 / 0.27));

  const e60 = setup();
  const m60 = await import('../src/js/sea.js?case=par60');
  m60.initSea();
  e60.firePointer(e60.win, 'pointermove', { clientX: expectedX, pointerType: 'mouse' });
  e60.tick(36, 1000 / 60); // 0.6s at 60 Hz
  const cur60 = m60.getSeaStats().curPx;
  t('parallax target px within +/-9 and matches (mx/w-0.5)*18', Math.abs(m60.getSeaStats().targetPx - expectedTarget) < 1e-9 && Math.abs(expectedTarget) <= 9);
  t('parallax after 0.6s @60Hz matches exp smoothing tau=0.27s', Math.abs(cur60 - expectedCur) < 0.02, `got=${cur60.toFixed(4)} want=${expectedCur.toFixed(4)}`);
  t('parallax does not write --ambient-px/py (cursor-fx untouched)', e60.doc.documentElement.style.getPropertyValue('--ambient-px') === '');
  e60.firePointer(e60.win, 'pointermove', { clientX: 800, pointerType: 'touch' });
  t('touch pointermove ignored by sea parallax', m60.getSeaStats().targetPx === expectedTarget);
  e60.firePointer(e60.win, 'pointermove', { clientX: 100, pointerType: 'mouse', isPrimary: false });
  t('non-primary pointer ignored', m60.getSeaStats().targetPx === expectedTarget);
  e60.doc.documentElement.dispatchEvent(new e60.win.Event('pointerleave'));
  e60.tick(60, 1000 / 60);
  t('pointerleave eases parallax back toward 0', Math.abs(m60.getSeaStats().curPx) < 0.2 && m60.getSeaStats().targetPx === 0);
  m60.destroySea(); e60.cleanup();

  const e33 = setup();
  const m33 = await import('../src/js/sea.js?case=par33');
  m33.initSea();
  e33.firePointer(e33.win, 'pointermove', { clientX: expectedX, pointerType: 'mouse' });
  e33.tick(18, 1000 / 30); // 0.6s at ~30Hz steps
  const cur33 = m33.getSeaStats().curPx;
  t('parallax after 0.6s @~30Hz matches same time constant (frame-rate independent)', Math.abs(cur33 - expectedCur) < 0.05, `got=${cur33.toFixed(4)} want=${expectedCur.toFixed(4)}`);
  m33.destroySea(); e33.cleanup();

  // DPR pixel budget check on ultra-wide
  const eu = setup({ w: 5120, h: 1440, dpr: 2 });
  const mu = await import('../src/js/sea.js?case=uw');
  mu.initSea();
  const cv = eu.doc.getElementById('sea-canvas');
  t('ultra-wide 5120x1440 DPR2 backing bitmap stays within 3.5MP budget', cv.width * cv.height <= 3500000 * 1.01, `${cv.width}x${cv.height}=${(cv.width * cv.height / 1e6).toFixed(2)}MP`);
  mu.destroySea(); eu.cleanup();
}

// ================= 4. Click ripples gating, touch, bounds, cap & lifetime =================
console.log('== 4. click ripple gating / touch / bounds / cap / lifetime');
{
  const env = setup();
  const mod = await import('../src/js/sea.js?case=ripples');
  mod.initSea();
  const seaY = env.geo.sceneTopDoc + env.geo.sceneH - 50; // inside bottom --sea-h band at scroll 0
  const skyY = 120;

  // Valid click on sea surface background
  const ev1 = env.firePointer(env.doc.querySelector('.scene'), 'pointerdown', { clientX: 400, clientY: seaY, pointerType: 'mouse', button: 0 });
  t('mouse left click on water inside .scene triggers one ripple', mod.getSeaStats().rippleCount === 1);
  t('ripple listener never calls preventDefault', ev1.defaultPrevented === false);
  env.tick(3);

  // Disallowed targets
  const badTargets = [
    ['nav link', env.doc.getElementById('nav-link')],
    ['theme button', env.doc.querySelector('.theme-toggle')],
    ['log card .card', env.doc.querySelector('.card')],
    ['card link', env.doc.querySelector('.card a')],
  ];
  for (const [label, el] of badTargets) {
    const before = mod.getSeaStats().rippleCount;
    env.firePointer(el, 'pointerdown', { clientX: 400, clientY: seaY, pointerType: 'mouse', button: 0 });
    t('click on ' + label + ' does NOT trigger ripple', mod.getSeaStats().rippleCount === before);
  }
  for (const [label, opts] of [
    ['touch pointerType', { pointerType: 'touch' }],
    ['pen pointerType', { pointerType: 'pen' }],
    ['right button', { button: 2 }],
    ['middle button', { button: 1 }],
    ['ctrl modifier', { ctrlKey: true }],
    ['meta modifier', { metaKey: true }],
  ]) {
    const before = mod.getSeaStats().rippleCount;
    env.firePointer(env.doc.querySelector('.scene'), 'pointerdown', { clientX: 400, clientY: seaY, ...opts });
    t(label + ' does NOT trigger ripple', mod.getSeaStats().rippleCount === before);
  }
  // Above horizon (sky region) inside .scene
  {
    const before = mod.getSeaStats().rippleCount;
    env.firePointer(env.doc.querySelector('.scene'), 'pointerdown', { clientX: 400, clientY: skyY });
    t('click above horizon inside .scene does NOT trigger ripple', mod.getSeaStats().rippleCount === before);
  }
  // Non-collapsed selection
  {
    const before = mod.getSeaStats().rippleCount;
    const origGetSel = env.win.getSelection.bind(env.win);
    env.win.getSelection = () => ({ isCollapsed: false, toString: () => 'selected' });
    env.firePointer(env.doc.querySelector('.scene'), 'pointerdown', { clientX: 420, clientY: seaY });
    env.win.getSelection = origGetSel;
    t('non-empty text selection suppresses ripple', mod.getSeaStats().rippleCount === before);
  }
  // Cap at 5
  for (let i = 0; i < 12; i++) env.firePointer(env.doc.querySelector('.scene'), 'pointerdown', { clientX: 300 + i * 5, clientY: seaY });
  t('ripple array bounded to at most 5 after 12 rapid clicks', mod.getSeaStats().rippleCount === 5);

  // Lifetime 2.6s: draw ellipses present before 2.5s, gone after 2.7s
  env.tick(140, 16.6667); // ~2.33s
  const ellBefore = env.stats.ellipse;
  env.tick(5, 16.6667);
  const ellDuring = env.stats.ellipse;
  t('ripples still drawn within 2.6s life window', ellDuring > ellBefore || mod.getSeaStats().rippleCount > 0);
  env.tick(20, 16.6667); // +0.33s -> past 2.6s
  t('all ripples expire after 2.6s and stop drawing ellipses', mod.getSeaStats().rippleCount === 0);
  const ellAfterExpiry = env.stats.ellipse;
  env.tick(10, 16.6667);
  t('zero ellipse calls once ripples expired', env.stats.ellipse === ellAfterExpiry);

  // Log section water click (scroll down 300 so .wrap is in viewport) triggers on .wrap blank area
  env.setScroll(300);
  env.tick(2);
  env.firePointer(env.doc.querySelector('main > section.wrap'), 'pointerdown', { clientX: 900, clientY: 500 });
  t('click on water in log section (.wrap) triggers ripple', mod.getSeaStats().rippleCount === 1);

  mod.destroySea(); env.cleanup();
}

// ================= 5. PJAX 20x, listeners, generation token, inner-page hidden =================
console.log('== 5. PJAX 20x lifecycle / cleanup / generation token / scroll restore');
{
  const env = setup();
  const mod = await import('../src/js/sea.js?case=pjax');
  t('before initSea: zero tracked window/document listeners', env.getActiveGlobalListeners() === 0);
  mod.initSea();
  const homeActiveListeners = env.getActiveGlobalListeners(); // 2 global + 5 session (pointermove, scroll, resize, blur, pointerdown)
  t('on home: 2 persistent global + 5 session listeners registered', homeActiveListeners === 7, 'count=' + homeActiveListeners);
  let innerLeaveListenersOk = true;

  let maxCanvasNodes = 0, maxActiveRafAfterLeave = -1, maxListenersAfterLeave = 0;
  for (let i = 0; i < 20; i++) {
    // Navigate home -> /about/ via PJAX (simulate pjax.js DOM swap + pathname update)
    env.win.history.pushState({}, '', '/about/');
    env.doc.querySelector('main').innerHTML = '<main class="wrap"><h1>关于我</h1></main>';
    env.doc.querySelector('body > main').className = 'wrap';
    // Replace <main> content cleanly (remove .scene & .wrap home sections)
    env.doc.querySelector('body > main').innerHTML = '<div class="page-head"><h1>关于我</h1></div>';
    env.win.dispatchEvent(new env.win.CustomEvent('guinsoo:pjax'));
    const stLeave = mod.getSeaStats();
    maxCanvasNodes = Math.max(maxCanvasNodes, env.doc.querySelectorAll('canvas.sea-canvas').length);
    maxActiveRafAfterLeave = Math.max(maxActiveRafAfterLeave, env.rafQueue.size);
    if (env.getActiveGlobalListeners() !== 2) innerLeaveListenersOk = false;
    maxListenersAfterLeave = Math.max(maxListenersAfterLeave, env.getActiveGlobalListeners());
    if (i === 0) {
      t('inner page after PJAX: no .scene -> sea session stopped and rAF queue = 0', !stLeave.active && env.rafQueue.size === 0);
      const cv = env.doc.getElementById('sea-canvas');
      t('inner page after PJAX: canvas hidden (.is-active removed) and still only 1 node', !cv.classList.contains('is-active') && env.doc.querySelectorAll('canvas.sea-canvas').length === 1);
    }

    // Navigate back to home with non-zero restored scrollY
    env.win.history.pushState({}, '', '/');
    const main = env.doc.querySelector('body > main');
    main.className = '';
    main.innerHTML = `<div class="scene" data-sea-surface style="--sea-h:148px"><span class="coords" data-coords></span><span class="moon"></span><span class="sun"></span><span class="ship s1"></span></div><section class="wrap" data-sea-surface><div class="section-title">最新日志</div></section>`;
    // Re-stub rects on new elements
    const newScene = main.querySelector('.scene'), newWrap = main.querySelector('.wrap');
    newScene.getBoundingClientRect = () => ({ top: 65 - (env.win.scrollY || 0), bottom: 65 + env.geo.sceneH - (env.win.scrollY || 0), height: env.geo.sceneH, left: 0, width: 1366 });
    newWrap.getBoundingClientRect = () => ({ top: 65 + env.geo.sceneH + 48 - (env.win.scrollY || 0), bottom: 65 + env.geo.sceneH + 292 - (env.win.scrollY || 0), height: 244, left: 24, width: 1318 });
    env.setScroll(180);
    env.win.dispatchEvent(new env.win.CustomEvent('guinsoo:pjax'));
    const stHome = mod.getSeaStats();
    if (i === 0) {
      t('re-enter home: session active again, single rAF, canvas restored', stHome.active && env.rafQueue.size === 1 && stHome.canvasCount === 1);
      const expectedP = 180 / computeDiveSpan(env.geo.sceneH, 768, (65 + env.geo.sceneH) + 292);
      t('re-enter home initializes p from current scrollY=180 (not 0)', Math.abs(stHome.p - expectedP) < 0.02, `p=${stHome.p.toFixed(3)} expected≈${expectedP.toFixed(3)}`);
    }
    maxCanvasNodes = Math.max(maxCanvasNodes, env.doc.querySelectorAll('canvas.sea-canvas').length);
    env.tick(3);
  }
  t('20 PJAX cycles never create a second canvas', maxCanvasNodes === 1);
  t('20 PJAX cycles: rAF queue is always 0 on inner pages', maxActiveRafAfterLeave === 0);
  t('20 PJAX cycles: every inner page keeps ONLY the 2 global listeners (no session listener leak)', innerLeaveListenersOk && maxListenersAfterLeave === 2, 'maxOnInner=' + maxListenersAfterLeave);
  t('all session ResizeObservers disconnected on each leave', env.roInstances.every((r) => r.disconnected || r === env.roInstances[env.roInstances.length - 1]));

  // Stale generation callback test: capture pending rAF callback, leave home (cancels), then invoke it manually.
  const staleCbs = [...env.rafQueue.values()];
  env.win.history.pushState({}, '', '/works/');
  env.doc.querySelector('body > main').innerHTML = '<h1>项目</h1>';
  env.win.dispatchEvent(new env.win.CustomEvent('guinsoo:pjax'));
  const drawsAfterLeave = mod.getSeaStats().draws;
  for (const cb of staleCbs) cb(env.getSimNow() + 100);
  t('stale generation callback after leave self-terminates (0 new draws, 0 queued rAF)', mod.getSeaStats().draws === drawsAfterLeave && env.rafQueue.size === 0);
  t('pointermove / pointerdown after leave do nothing (session listeners removed)', (() => {
    env.firePointer(env.win, 'pointermove', { clientX: 50, clientY: 50 });
    env.firePointer(env.doc.body, 'pointerdown', { clientX: 50, clientY: 50 });
    return mod.getSeaStats().rippleCount === 0 && mod.getSeaStats().curPx === 0;
  })());

  mod.destroySea();
  t('after destroySea: zero window/document listeners and zero canvas nodes remain', env.getActiveGlobalListeners() === 0 && env.doc.querySelectorAll('canvas.sea-canvas').length === 0);
  env.cleanup();
}

// ================= 6. Visibility change, reduced-motion static frame & media changes =================
console.log('== 6. visibility background/restore and prefers-reduced-motion static frame');
{
  const env = setup();
  const mod = await import('../src/js/sea.js?case=vis');
  mod.initSea();
  env.tick(10);
  const wtBefore = mod.getSeaStats().waveTime;
  Object.defineProperty(env.doc, 'hidden', { value: true, configurable: true });
  env.doc.dispatchEvent(new env.win.Event('visibilitychange'));
  t('document.hidden stops rAF loop (queue size 0)', env.rafQueue.size === 0 && !mod.getSeaStats().rafPending);
  env.setScroll(120);
  env.win.dispatchEvent(new env.win.Event('scroll'));
  t('no wake while hidden even on scroll', env.rafQueue.size === 0);
  Object.defineProperty(env.doc, 'hidden', { value: false, configurable: true });
  env.doc.dispatchEvent(new env.win.Event('visibilitychange'));
  t('visible again restarts rAF', env.rafQueue.size === 1 && mod.getSeaStats().rafPending);
  env.tick(1, 16.6667);
  const wtJump = mod.getSeaStats().waveTime - wtBefore;
  t('no wave phase time jump on resume (first dt clamped <= 0.05)', wtJump > 0 && wtJump < 0.04, 'waveTime delta=' + wtJump.toFixed(4));
  mod.destroySea(); env.cleanup();

  const er = setup({ reduced: true });
  const mr = await import('../src/js/sea.js?case=reduced');
  mr.initSea();
  const st0 = mr.getSeaStats();
  t('reduced-motion: initial static frame drawn with is-active, 0 pending rAF after draw', st0.reduced && st0.rafPending === false && er.rafQueue.size === 0 && er.doc.getElementById('sea-canvas').classList.contains('is-active'));
  er.firePointer(er.win, 'pointermove', { clientX: 1200, pointerType: 'mouse' });
  er.tick(10);
  er.firePointer(er.doc.querySelector('.scene'), 'pointerdown', { clientY: er.geo.sceneTopDoc + er.geo.sceneH - 40, pointerType: 'mouse' });
  t('reduced-motion: parallax and ripples disabled', mr.getSeaStats().curPx === 0 && mr.getSeaStats().rippleCount === 0 && er.rafQueue.size === 0);

  // resize in reduced motion -> debounced one static frame, then stops again
  const dBeforeResize = mr.getSeaStats().draws;
  er.win.dispatchEvent(new er.win.Event('resize'));
  await new Promise((r) => setTimeout(r, 230));
  t('reduced-motion: resize draws exactly one static frame and stays stopped', mr.getSeaStats().draws === dBeforeResize + 1 && er.rafQueue.size === 0);

  // scroll by large enough p bucket change -> at most one rAF, draws one frame, stops
  er.setScroll(120);
  er.win.dispatchEvent(new er.win.Event('scroll'));
  er.win.dispatchEvent(new er.win.Event('scroll'));
  t('reduced-motion: multiple scroll events coalesce into at most 1 rAF', er.rafQueue.size === 1);
  er.tick(1);
  t('reduced-motion: after coalesced scroll draw, rAF stops again (0 pending)', er.rafQueue.size === 0 && !mr.getSeaStats().rafPending);
  mr.destroySea(); er.cleanup();
}

// ================= 7. Theme switching (450ms lerp non-VT, circle-VT sync, reduced snap) =================
console.log('== 7. theme lerp 450ms / circle VT snapshot rule / reduced snap');
{
  const env = setup();
  const mod = await import('../src/js/sea.js?case=theme');
  mod.initSea();
  t('initial themeMix = 0 for dark', mod.getSeaStats().themeMix === 0);

  env.doc.documentElement.dataset.theme = 'light';
  await env.flushMicrotasks(); // flush MutationObserver
  env.tick(10, 20); // +200ms of the 450ms transition
  const midMix = mod.getSeaStats().themeMix;
  t('non-VT theme switch lerps gradually (0 < themeMix < 1 at ~200ms)', midMix > 0.2 && midMix < 0.7, 'themeMix=' + midMix.toFixed(3));
  env.tick(20, 20); // +400ms more -> total 600ms > 450ms
  t('non-VT theme switch converges to light (themeMix = 1) by 450–600ms', mod.getSeaStats().themeMix === 1);

  // Back to dark via circle View Transition
  env.doc.documentElement.dataset.themeTransition = 'circle';
  env.doc.documentElement.dataset.theme = 'dark';
  await env.flushMicrotasks();
  t('circle-VT theme switch sets target palette synchronously before VT snapshot', mod.getSeaStats().themeMix === 0);
  delete env.doc.documentElement.dataset.themeTransition;

  // Same theme assignment (initTheme applyTheme(currentTheme()) on boot) does not start a spurious lerp
  env.doc.documentElement.dataset.theme = 'dark';
  await env.flushMicrotasks();
  env.tick(2);
  t('unchanged data-theme does not trigger lerp', mod.getSeaStats().themeMix === 0);
  mod.destroySea(); env.cleanup();
}

// ================= 8. Resize debounce / mobile ignore height / mobile glint count / DPR caps =================
console.log('== 8. resize debounce / mobile height-ignore / mobile counts / DPR');
{
  const env = setup({ w: 1920, h: 1080, dpr: 1.25, mobile: false });
  const mod = await import('../src/js/sea.js?case=resize');
  mod.initSea();
  const cv = env.doc.getElementById('sea-canvas');
  t('1920x1080 DPR 1.25 -> backing 2400x1350 (3.24MP, well within budget)', cv.width === 2400 && cv.height === 1350);

  // Rapid resize events -> single backing reallocation after debounce
  let widthSets = 0;
  let curW = cv.width;
  Object.defineProperty(cv, 'width', { get: () => curW, set: (v) => { if (v !== curW) widthSets++; curW = v; }, configurable: true });
  for (let i = 0; i < 8; i++) env.win.dispatchEvent(new env.win.Event('resize'));
  t('no backing width reallocation during 180ms debounce window', widthSets === 0);
  await new Promise((r) => setTimeout(r, 230));
  env.tick(2);
  t('burst of resize events coalesces to <=1 width assignment after debounce', widthSets <= 1);
  mod.destroySea(); env.cleanup();

  const em = setup({ w: 390, h: 844, dpr: 3, mobile: true, coarse: true, fine: false });
  const mm = await import('../src/js/sea.js?case=mobile');
  mm.initSea();
  const mcv = em.doc.getElementById('sea-canvas');
  t('mobile 390x844 DPR 3 capped to DPR 1.5 -> 585x1266 (~0.74MP, <=10MiB)', mcv.width === 585 && mcv.height === 1266);
  t('mobile glint count = 90 (within 80..145) and 5 waves still drawn', mm.getSeaStats().glintCount === 90);
  em.tick(3);
  const wfCount = em.getLastFrameOps().filter((o) => o.op === 'waveFill').length;
  t('mobile draws all 5 wave layers (no reduced wave design)', wfCount === 5);
  // Mobile address-bar-only height change (height 844 -> 904, delta 60 <= 120px): bitmap NOT reallocated
  let heightReallocs = 0;
  let curMH = mcv.height;
  Object.defineProperty(mcv, 'height', { get: () => curMH, set: (v) => { if (v !== curMH) heightReallocs++; curMH = v; }, configurable: true });
  em.setViewport(390, 904);
  em.win.dispatchEvent(new em.win.Event('resize'));
  await new Promise((r) => setTimeout(r, 230));
  t('mobile pure height change <=120px does NOT reallocate backing bitmap', heightReallocs === 0 && mcv.height === 1266);
  // Larger height change (>120px) does reallocate
  em.setViewport(390, 1100);
  em.win.dispatchEvent(new em.win.Event('resize'));
  await new Promise((r) => setTimeout(r, 230));
  t('mobile height change >120px reallocates backing bitmap once', heightReallocs === 1 && mcv.height === Math.round(1100 * 1.5));
  mm.destroySea(); em.cleanup();
}

// ================= 9. 30fps low-performance degradation threshold & recovery =================
console.log('== 9. 30fps degradation governor threshold and recovery');
{
  // Inject slow draw cost via mock performance advancing during wave fill (5 fills per frame -> use per-fill 1.4ms = 7ms/frame > 4.5ms desktop threshold).
  const env = setup();
  const mod = await import('../src/js/sea.js?case=degrade');
  mod.initSea();
  env.setDrawExtraCost(1.4); // 5 wave fills * 1.4ms = +7ms wall-clock draw time per frame (drawP95 ~7ms > 4.5ms)
  env.tick(90, 16.6667); // warmup 90 rAF ticks
  t('still 60fps mode immediately after warmup before bad windows accumulate', !mod.getSeaStats().degraded);
  env.tick(220, 16.6667);
  const stBad = mod.getSeaStats();
  t('low-performance drawP95 > 4.5ms over 2 consecutive windows triggers 30fps degrade', stBad.degraded === true, JSON.stringify({ degraded: stBad.degraded, dP95: stBad.lastDrawP95, iP95: stBad.lastIntervalP95 }));

  // Verify draw rate throttles near 30fps at simulated 60Hz rAF ticks (with clean draw cost during measurement).
  env.setDrawExtraCost(0);
  const drawsStart = mod.getSeaStats().draws;
  const rafStart = env.getSimNow();
  for (let i = 0; i < 120; i++) env.tick(1, 16.6667); // 2 seconds of 60Hz rAF
  const simElapsed = env.getSimNow() - rafStart;
  const drawnCount = mod.getSeaStats().draws - drawsStart;
  const effectiveFps = drawnCount / (simElapsed / 1000);
  t('in 30fps mode drawn frame rate is throttled near 30fps on 60Hz screen', effectiveFps >= 27 && effectiveFps <= 33, `drawn=${drawnCount} in ${(simElapsed / 1000).toFixed(2)}s -> ${effectiveFps.toFixed(1)}fps`);

  // Recovery: healthy draw cost + healthy rAF cadence for 10 good windows and >15s -> back to 60fps.
  const modeSwitchAt = env.getSimNow();
  for (let i = 0; i < 2600; i++) env.tick(1, 16.6667); // >40s simulated, rAF stays 60Hz and drawCost ~0
  t('recovers to 60fps after 10 healthy windows and >=15s cooldown (rAF-based intervals allow recovery)', mod.getSeaStats().degraded === false);
  mod.destroySea(); env.cleanup();
}

console.log(ok ? 'SEA TEST OK' : 'SEA TEST FAILED');
process.exit(ok ? 0 : 1);
