// Home sea (Scheme 2, Canvas 2D) — replaces the old inline SVG waves with ONE transparent fixed canvas.
// Scope is strictly the water: no Demo sky (no dusk sky gradient, sun halo, 65 stars, crescent moon or 4 clouds).
// The site's sky gradient (.scene::before, clipped at the horizon), character art, moon/sun, boats and coords
// stay in DOM untouched. Sea draw order is fixed: body -> reflection -> 5 waves -> mist -> glints -> ripples.
//
// Geometry: horizon is anchored in document space (sceneDocBottom - seaH), so Eren's feet, boats and horizon
// move together on scroll. Sea clip region on screen is [max(0, horizonVp), min(vh, wrapBottomDoc + 48 - s)],
// which always contains the whole latest-posts section (.wrap starts 48px below .scene bottom) and stops above
// the footer. Dive progress p = clamp(scrollY / diveSpan, 0, 1) interpolates colour/alpha multipliers only.
//
// Lifecycle: initSea() runs once from main.js (never inside enhanceMain) and listens once for guinsoo:pjax.
// One <canvas data-pjax-persist> lives outside main, kept before #cursor-glow (both z-index:0, so glow paints
// over sea while main z-index:1 paints above both). Home sessions own their listeners via an AbortController
// plus observers and a generation token; leaving home cancels rAF and releases per-session resources.

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const FINE_POINTER = '(hover: hover) and (pointer: fine)';
const MOBILE_MQ = '(max-width: 768px)';
const COARSE_MQ = '(pointer: coarse)';
const TAU = Math.PI * 2;

const DPR_CAP_DESKTOP = 1.25;
const DPR_CAP_MOBILE = 1.5;
const PIXEL_BUDGET = 3500000; // ~3.5 MP backing-store budget (ultra-wide lowers effective DPR automatically)
const THEME_LERP_MS = 450; // approved 300–600ms window
const POINTER_TAU_S = 0.27; // mouse parallax time constant (1-exp(-dt/tau) ~= 0.06 per frame at 60 Hz)
const PARALLAX_RANGE = 18; // px = (mouseX/w - 0.5)*18 in [-9, 9], same as Demo
const RESIZE_DEBOUNCE_MS = 180; // approved 150–250ms window
const MOBILE_HEIGHT_IGNORE_PX = 120; // ignore mobile address-bar-only height changes up to 120 CSS px
const RIPPLE_MAX_AGE = 2.6;
const RIPPLE_MAX_COUNT = 5;
const GLINT_COUNT_DESKTOP = 145;
const GLINT_COUNT_MOBILE = 90;
const FPS60_MIN_GAP_MS = 14.17; // 16.67 - 1.5: 60Hz draws every frame, 120Hz draws every other frame
const FPS30_MIN_GAP_MS = 31.83; // 33.33 - 1.5

// Approved palettes — identical structure for dark and light, RGB / RGBA arrays so colours can lerp numerically.
export const DARK_PALETTE = Object.freeze({
  bodyStops: Object.freeze([[114, 106, 139], [54, 88, 120], [27, 71, 100], [16, 49, 74], [10, 31, 50]]), // #726a8b #365878 #1b4764 #10314a #0a1f32
  bodyDeepStops: Object.freeze([[69, 63, 97], [35, 63, 91], [19, 52, 77], [11, 38, 60], [7, 24, 38]]), // #453f61 #233f5b #13344d #0b263c #071826
  waveFills: Object.freeze([[116, 118, 152, 0.42], [54, 92, 126, 0.55], [30, 72, 102, 0.66], [18, 56, 82, 0.78], [10, 34, 54, 0.86]]),
  waveHighlights: Object.freeze([[255, 220, 198, 0.26], [240, 210, 200, 0.22], [182, 224, 240, 0.18], [148, 214, 232, 0.16], [128, 204, 224, 0.15]]),
  tailEndU: Object.freeze([0.25, 0.38, 0.52, 0.66, 0.80]), // not used when themeBucket === 0 (dark uses flat fills)
  reflectionColors: Object.freeze([[255, 224, 192], [244, 190, 160]]),
  reflectionAlphas: Object.freeze([0.52, 0.18, 0.02]),
  mistColors: Object.freeze([[244, 210, 198], [244, 216, 206], [130, 152, 186]]),
  mistPeakAlpha: 0.192, // Demo: 0.24 * DEFAULTS.mist(0.8)
  rippleOuter: Object.freeze([225, 240, 255]),
  rippleInner: Object.freeze([255, 226, 200]),
});

export const LIGHT_PALETTE = Object.freeze({
  bodyStops: Object.freeze([[248, 251, 250], [243, 250, 250], [240, 249, 250], [238, 249, 251], [238, 249, 251]]),
  bodyDeepStops: Object.freeze([[244, 250, 249], [239, 248, 249], [237, 248, 250], [236, 248, 250], [236, 248, 250]]),
  waveFills: Object.freeze([[124, 188, 214, 0.22], [108, 176, 206, 0.26], [92, 164, 198, 0.30], [78, 152, 188, 0.34], [66, 140, 178, 0.38]]),
  waveHighlights: Object.freeze([[255, 255, 255, 0.88], [255, 255, 255, 0.82], [252, 254, 255, 0.76], [246, 252, 255, 0.70], [240, 250, 255, 0.64]]),
  tailEndU: Object.freeze([0.25, 0.38, 0.52, 0.66, 0.80]),
  reflectionColors: Object.freeze([[255, 236, 214], [255, 240, 220]]),
  reflectionAlphas: Object.freeze([0.38, 0.12, 0]),
  mistColors: Object.freeze([[246, 244, 240], [246, 244, 240], [235, 242, 246]]),
  mistPeakAlpha: 0.10,
  rippleOuter: Object.freeze([64, 130, 168]),
  rippleInner: Object.freeze([255, 214, 170]),
});

const BODY_STOP_POS = Object.freeze([0, 0.14, 0.45, 0.82, 1.0]);
// Compressed wave baselines relative to seaH below horizon (approved U values: far layers kept near horizon,
// L2 raised to 0.24 so .coords on narrow screens sits over L2+ fills rather than the pale L0 veil).
const WAVE_U = Object.freeze([0.03, 0.12, 0.24, 0.39, 0.56]);
const WAVES = Object.freeze([
  Object.freeze({ amp: 2.2, freq: 0.011, speed: 0.35, parallax: 0.18 }),
  Object.freeze({ amp: 4.0, freq: 0.0088, speed: 0.52, parallax: 0.35 }),
  Object.freeze({ amp: 6.2, freq: 0.0072, speed: 0.72, parallax: 0.58 }),
  Object.freeze({ amp: 9.0, freq: 0.0056, speed: 0.96, parallax: 0.85 }),
  Object.freeze({ amp: 12.0, freq: 0.0044, speed: 1.24, parallax: 1.15 }),
]);

const rgba = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)].map(Math.round);

const GLINT_WARM_CSS = 'rgb(255,232,204)';
const GLINT_COLD_CSS = 'rgb(186,228,255)';

// 145 glints generated once (same distribution formulas as Demo glints2d). Positions in px are resolved at
// draw time against current width and moon/sun axis so resize never leaves stale normalized ratios behind.
const GLINT_POOL = Array.from({ length: GLINT_COUNT_DESKTOP }, () => ({
  u: (Math.random() - 0.5) * 0.36, // even indices cluster around the reflection axis (±0.18w, Demo's half-cluster width)
  x: Math.random(), // odd indices spread over full width
  t: Math.pow(Math.random(), 1.45), // power 1.45 packs glints toward the horizon, same as Demo
  w: 8 + Math.random() * 30,
  phase: Math.random() * Math.PI * 2,
  freq: 1.2 + Math.random() * 2.5,
}));

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;

// Pure geometry & contrast helpers (exported for unit tests).
export function computeDiveSpan(sceneH, vh, wrapBottomDoc) {
  return clamp(wrapBottomDoc - 0.88 * vh, 240, sceneH);
}
export function relativeLuminance(rgb) {
  const lin = (v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
}
export function contrastRatio(rgbA, rgbB) {
  const a = relativeLuminance(rgbA), b = relativeLuminance(rgbB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

let started = false;
let globalAc = null;
let canvas = null;
let ctx = null;
let rafId = 0;
let session = null; // non-null only while a home session is alive
let genSeq = 0;
let mqReduce = null, mqFine = null, mqMobile = null, mqCoarse = null;

const state = {
  w: 1, h: 1, effDpr: 1,
  lastBackingCssW: -1, lastBackingCssH: -1,
  seaH: 148, sceneH: 800, sceneDocTop: 65, sceneDocBottom: 865, horizonDoc: 717, wrapBottomDoc: 1100,
  sunBaseX: 100,
  p: 0, waveTime: 0, lastSimTime: 0, lastDrawTime: 0, lastRafTs: 0,
  curPx: 0, targetPx: 0,
  themeMix: 0, themeFrom: 0, themeTo: 0, themeStart: 0,
  ripples: [],
  staticT: 2.4, staticTReady: false, lastStaticPBucket: -1,
  reduced: false, fine: false, mobileLoad: false, narrow: false,
  degrade: false, badWindows: 0, goodWindows: 0, lastModeSwitch: 0, warmupLeft: 90,
  intervalRing: new Float32Array(120), drawRing: new Float32Array(120), sortScratch: new Float32Array(120),
  ringIdx: 0, ringCount: 0, drawSlot: 0, drawCount: 0, evalAccum: 0,
  lastIntervalP95: 0, lastDrawP95: 0, degradedCount: 0,
  xs: null, ys: null, nPts: 0, step: 10,
  prevClearTop: 0, prevClearBottom: 0, hasPrevClear: false,
  draws: 0, gradientBuilds: 0,
};

// Bounded gradient caches. Every cache is cleared on session stop so inner pages retain zero sea resources.
const bodyGradCache = new Map(); // (pBucket, themeBucket, seaH) packed int -> CanvasGradient
const reflGradCache = new Map(); // (themeBucket, round(RH)) packed int -> CanvasGradient
let bottomFadeGrad = null;
let bottomFadeKey = -1;

// 33 prebuilt theme-bucket entries (themeBucket = round(themeMix*32), so 0 is pure dark and 32 is pure light).
// Colour strings are built at most once per bucket, and wave/mist gradients once per bucket per seaH — never
// recreated per frame. This gives smooth 450ms theme lerp AND zero steady-state string/gradient allocations.
const themeBuckets = new Array(33).fill(null);

function getThemeBucketData(ctx2d, themeBucket, seaH) {
  let b = themeBuckets[themeBucket];
  const seaHKey = Math.round(seaH * 4);
  if (!b) {
    const t = themeBucket / 32;
    const d = DARK_PALETTE, l = LIGHT_PALETTE;
    b = {
      t,
      isFlatDark: themeBucket === 0,
      hiCss: new Array(5),
      waveSolidCss: themeBucket === 0 ? new Array(5) : null,
      reflStops: [
        rgba(mix3(d.reflectionColors[0], l.reflectionColors[0], t), +lerp(d.reflectionAlphas[0], l.reflectionAlphas[0], t).toFixed(3)),
        rgba(mix3(d.reflectionColors[1], l.reflectionColors[1], t), +lerp(d.reflectionAlphas[1], l.reflectionAlphas[1], t).toFixed(3)),
        rgba(mix3(d.reflectionColors[1], l.reflectionColors[1], t), +lerp(d.reflectionAlphas[2], l.reflectionAlphas[2], t).toFixed(3)),
      ],
      mistStops: [
        rgba(mix3(d.mistColors[0], l.mistColors[0], t), 0),
        rgba(mix3(d.mistColors[1], l.mistColors[1], t), +lerp(d.mistPeakAlpha, l.mistPeakAlpha, t).toFixed(4)),
        rgba(mix3(d.mistColors[2], l.mistColors[2], t), 0),
      ],
      waveFillSpec: new Array(5), // [rgbArray, alphaAtCrest, alphaAtEnd, tailEndU] for gradient buckets
      waveGrads: null,
      waveGradsSeaHKey: -1,
      mistGrad: null,
      mistGradSeaHKey: -1,
    };
    for (let i = 0; i < 5; i++) {
      b.hiCss[i] = rgba(mix3(d.waveHighlights[i], l.waveHighlights[i], t), +lerp(d.waveHighlights[i][3], l.waveHighlights[i][3], t).toFixed(3));
      if (themeBucket === 0) {
        b.waveSolidCss[i] = rgba(d.waveFills[i].slice(0, 3), d.waveFills[i][3]);
      } else {
        // Blend crest alpha from dark to light; end alpha blends dark's solid alpha to light's 0 fade, while
        // tail end position moves from well below the visible band to light's approved tailEndU.
        const rgb = mix3(d.waveFills[i], l.waveFills[i], t);
        const aCrest = lerp(d.waveFills[i][3], l.waveFills[i][3], t);
        const aEnd = lerp(d.waveFills[i][3], 0, t);
        const tailEnd = lerp(2.5, l.tailEndU[i], t); // at t->0 tail is way below seaBottom -> behaves like flat fill
        b.waveFillSpec[i] = { rgb, aCrest, aEnd, tailSpan: Math.max(0.02, tailEnd - WAVE_U[i]) * seaH };
      }
    }
    themeBuckets[themeBucket] = b;
  }
  if (!b.isFlatDark && (!b.waveGrads || b.waveGradsSeaHKey !== seaHKey)) {
    b.waveGrads = new Array(5);
    for (let i = 0; i < 5; i++) {
      const s = b.waveFillSpec[i];
      const g = ctx2d.createLinearGradient(0, 0, 0, Math.max(1, s.tailSpan));
      g.addColorStop(0, rgba(s.rgb, +s.aCrest.toFixed(3)));
      g.addColorStop(1, rgba(s.rgb, +s.aEnd.toFixed(3)));
      b.waveGrads[i] = g;
    }
    b.waveGradsSeaHKey = seaHKey;
    state.gradientBuilds += 5;
  }
  if (!b.mistGrad || b.mistGradSeaHKey !== seaHKey) {
    const g = ctx2d.createLinearGradient(0, -0.12 * seaH, 0, 0.16 * seaH);
    g.addColorStop(0, b.mistStops[0]);
    g.addColorStop(0.48, b.mistStops[1]);
    g.addColorStop(1, b.mistStops[2]);
    b.mistGrad = g;
    b.mistGradSeaHKey = seaHKey;
    state.gradientBuilds++;
  }
  return b;
}

function mqlMatches(mql) { return Boolean(mql && mql.matches); }

function isHomeNow() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const path = window.location ? window.location.pathname : '/';
  if (path !== '/' && path !== '/index.html') return false;
  return Boolean(document.querySelector('body > main .scene'));
}

function currentThemeIsLight() {
  return document.documentElement.dataset.theme === 'light';
}

function ensureCanvas() {
  if (canvas && canvas.parentNode === document.body && (!document.getElementById || document.getElementById('sea-canvas') === canvas)) {
    const glow0 = document.getElementById('cursor-glow');
    if (!glow0 || canvas.nextElementSibling === glow0) { if (!ctx) ctx = canvas.getContext('2d', { alpha: true }); return canvas; }
  }
  let c = (typeof document.getElementById === 'function' && document.getElementById('sea-canvas')) || null;
  if (!c) {
    c = document.createElement('canvas');
    c.id = 'sea-canvas';
    c.className = 'sea-canvas';
    c.setAttribute('aria-hidden', 'true');
    c.setAttribute('data-pjax-persist', '');
  }
  const glow = document.getElementById('cursor-glow');
  const parent = document.body;
  // Insert before glow (z-0 sibling order puts glow over sea); fallback to end of body.
  if (c.parentNode !== parent || (glow && c.nextElementSibling !== glow) || (!glow && c !== parent.lastElementChild)) {
    parent.insertBefore(c, glow || null);
  }
  canvas = c;
  ctx = canvas.getContext('2d', { alpha: true }) || null;
  state.hasPrevClear = false;
  return canvas;
}

function readSeaH(sceneEl) {
  try {
    const raw = window.getComputedStyle(sceneEl).getPropertyValue('--sea-h');
    if (raw && raw.indexOf('clamp') === -1) {
      const n = parseFloat(raw);
      if (Number.isFinite(n) && n > 0) return n;
    }
  } catch { /* fall back to CSS formula below */ }
  const vh = state.h || window.innerHeight || 800;
  return state.narrow ? clamp(112, vh * 0.15, 136) : clamp(128, vh * 0.17, 168);
}

function computeSunBaseX() {
  const vw = state.w || window.innerWidth || 1;
  const narrow = state.narrow || mqlMatches(mqMobile);
  const fallback = narrow ? vw - 30 : vw - 140;
  try {
    const el = document.querySelector(currentThemeIsLight() ? '.sun' : '.moon');
    if (el && typeof el.getBoundingClientRect === 'function') {
      const r = el.getBoundingClientRect();
      if (r.width > 0) return r.left + r.width / 2;
    }
  } catch { /* fallback below */ }
  return fallback;
}

function refreshDocGeometry() {
  if (!session || !session.sceneEl) return;
  const sceneEl = session.sceneEl;
  const wrapEl = session.wrapEl;
  const sy = window.scrollY || 0;
  const vh = state.h || window.innerHeight || 1;
  if (typeof sceneEl.getBoundingClientRect === 'function') {
    const r = sceneEl.getBoundingClientRect();
    if (r.height > 0) {
      state.sceneH = r.height;
      state.sceneDocTop = r.top + sy;
      state.sceneDocBottom = state.sceneDocTop + r.height;
    }
  }
  state.seaH = readSeaH(sceneEl);
  state.horizonDoc = state.sceneDocBottom - state.seaH;
  if (wrapEl && typeof wrapEl.getBoundingClientRect === 'function') {
    const wr = wrapEl.getBoundingClientRect();
    if (wr.height > 0 || wr.bottom > 0) state.wrapBottomDoc = wr.bottom + sy;
    else state.wrapBottomDoc = state.sceneDocBottom + 292;
  }
  state.sunBaseX = computeSunBaseX();
  state.p = clamp(sy / computeDiveSpan(state.sceneH, vh, state.wrapBottomDoc), 0, 1);
}

function seaBoundsScreen() {
  const vh = state.h || window.innerHeight || 1;
  const s = window.scrollY || 0;
  const top = Math.max(0, state.horizonDoc - s);
  const bottom = Math.min(vh, (state.wrapBottomDoc + 48) - s);
  return { top, bottom };
}

function seaVisibleNow() {
  const b = seaBoundsScreen();
  return b.bottom - b.top > 1;
}

function allocateWaveBuffers(w) {
  const step = Math.max(8, w / 90);
  const nPts = Math.floor((w + 40) / step) + 1;
  state.step = step;
  state.nPts = nPts;
  if (!state.xs || nPts > state.xs.length) {
    const cap = Math.ceil(nPts / 256) * 256;
    state.xs = new Float32Array(cap);
    state.ys = new Float32Array(cap);
  }
  for (let x = -20, i = 0; i < nPts; x += step, i++) state.xs[i] = x;
}

function applyBackingResize(force = false) {
  if (!session || !canvas) return;
  const docW = document.documentElement && document.documentElement.clientWidth;
  const w = Math.max(1, docW || window.innerWidth || 1);
  const h = Math.max(1, window.innerHeight || state.h || 1);
  state.narrow = mqlMatches(mqMobile) || w <= 768;
  state.mobileLoad = state.narrow || mqlMatches(mqCoarse);
  state.w = w;
  state.h = h;

  const capDpr = state.mobileLoad ? DPR_CAP_MOBILE : DPR_CAP_DESKTOP;
  let dpr = Math.min(window.devicePixelRatio || 1, capDpr);
  if (w * h * dpr * dpr > PIXEL_BUDGET) dpr = Math.min(dpr, Math.sqrt(PIXEL_BUDGET / (w * h)));
  dpr = Math.max(0.5, dpr);
  state.effDpr = dpr;

  // Mobile address-bar-only height change with unchanged width: keep backing bitmap, update geometry only.
  if (!force && state.mobileLoad && w === state.lastBackingCssW && Math.abs(h - state.lastBackingCssH) <= MOBILE_HEIGHT_IGNORE_PX) {
    refreshDocGeometry();
    allocateWaveBuffers(w);
    return;
  }
  const pw = Math.max(1, Math.round(w * dpr));
  const ph = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
    state.hasPrevClear = false;
  }
  state.lastBackingCssW = w;
  state.lastBackingCssH = h;
  allocateWaveBuffers(w);
  refreshDocGeometry();
}

function onWindowResize() {
  if (!session) return;
  const s = session;
  const docW = document.documentElement && document.documentElement.clientWidth;
  state.w = Math.max(1, docW || window.innerWidth || 1);
  state.h = Math.max(1, window.innerHeight || state.h || 1);
  if (s.resizeTimer) clearTimeout(s.resizeTimer);
  s.resizeTimer = setTimeout(() => {
    s.resizeTimer = 0;
    if (!session || session !== s) return; // stale debounce timer cannot touch a newer session
    applyBackingResize(false);
    state.warmupLeft = 90;
    if (state.reduced) drawStaticOnce(); else { drawStaticOrLiveNow(); scheduleFrame(); }
  }, RESIZE_DEBOUNCE_MS);
}

function pickStaticT() {
  if (state.staticTReady) return state.staticT;
  let bestT = 2.4, bestScore = -1;
  for (let t = 0; t <= 20; t += 0.1) {
    let score = 0;
    for (let i = 0; i < GLINT_POOL.length; i++) {
      const g = GLINT_POOL[i];
      const pulse = Math.pow(Math.max(0, Math.sin(t * g.freq + g.phase)), 3.6);
      if (pulse >= 0.5) score += pulse;
    }
    if (score > bestScore) { bestScore = score; bestT = t; }
  }
  state.staticT = bestT;
  state.staticTReady = true;
  return bestT;
}

function getBodyGradient(ctx2d, seaH) {
  const pBucket = Math.round(state.p * 32);
  const tBucket = Math.round(state.themeMix * 32);
  const key = (pBucket * 33 + tBucket) * 65536 + Math.round(seaH * 4);
  const hit = bodyGradCache.get(key);
  if (hit) return hit;

  const p = pBucket / 32, t = tBucket / 32;
  const d0 = DARK_PALETTE.bodyStops, l0 = LIGHT_PALETTE.bodyStops;
  const d1 = DARK_PALETTE.bodyDeepStops, l1 = LIGHT_PALETTE.bodyDeepStops;
  const grad = ctx2d.createLinearGradient(0, 0, 0, seaH);
  for (let i = 0; i < 5; i++) {
    // Bilinear lerp (dark/light theme then dive p) — equivalent to diving each palette then mixing themes.
    const r = Math.round(lerp(lerp(d0[i][0], d1[i][0], p), lerp(l0[i][0], l1[i][0], p), t));
    const g = Math.round(lerp(lerp(d0[i][1], d1[i][1], p), lerp(l0[i][1], l1[i][1], p), t));
    const b = Math.round(lerp(lerp(d0[i][2], d1[i][2], p), lerp(l0[i][2], l1[i][2], p), t));
    grad.addColorStop(BODY_STOP_POS[i], 'rgb(' + r + ',' + g + ',' + b + ')');
  }
  if (bodyGradCache.size >= 64) bodyGradCache.clear();
  bodyGradCache.set(key, grad);
  state.gradientBuilds++;
  return grad;
}

function getReflGradient(ctx2d, themeBucket, reflStops, RH) {
  const key = themeBucket * 16384 + clamp(Math.round(RH), 0, 16383);
  const hit = reflGradCache.get(key);
  if (hit) return hit;
  const grad = ctx2d.createLinearGradient(0, 0, 0, Math.max(1, RH));
  grad.addColorStop(0, reflStops[0]);
  grad.addColorStop(0.35, reflStops[1]);
  grad.addColorStop(1, reflStops[2]);
  if (reflGradCache.size >= 48) reflGradCache.clear();
  reflGradCache.set(key, grad);
  state.gradientBuilds++;
  return grad;
}

function getBottomFadeGradient(ctx2d, fh) {
  const k = Math.round(fh * 4);
  if (bottomFadeGrad && bottomFadeKey === k) return bottomFadeGrad;
  const g = ctx2d.createLinearGradient(0, -fh, 0, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,1)');
  bottomFadeGrad = g;
  bottomFadeKey = k;
  state.gradientBuilds++;
  return g;
}

function clearCanvasAll() {
  if (!ctx || !canvas) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  state.hasPrevClear = false;
}

function hideCanvasOffscreen() {
  if (!canvas) return;
  clearCanvasAll();
  canvas.classList.remove('is-active');
}

// Draw one complete sea frame. Order is fixed: body -> reflection -> 5 waves -> mist -> glints -> ripples.
// Theme blending uses quantized themeBucket (0..32) for translucent layers and bilinear RGB lerp for body.
function drawSea(timeSec, curPx, themeMix, p) {
  if (!ctx || !canvas || state.nPts === 0) return;
  const ctx2d = ctx;
  const w = state.w, vh = state.h, seaH = state.seaH;
  const s = window.scrollY || 0;
  const horizonVp = state.horizonDoc - s;
  const top = Math.max(0, horizonVp);
  const bottom = Math.min(vh, (state.wrapBottomDoc + 48) - s);
  const bandH = bottom - top;

  // Targeted clearRect in device pixels: union of last drawn band and this frame's band. Outside sea areas are
  // never touched by drawing (and canvas starts fully transparent / is cleared when hidden).
  const sxScale = canvas.width / Math.max(1, w);
  const syScale = canvas.height / Math.max(1, vh);
  const curTopDev = Math.max(0, Math.floor(top * syScale) - 2);
  const curBotDev = Math.min(canvas.height, Math.ceil(bottom * syScale) + 2);
  ctx2d.setTransform(1, 0, 0, 1, 0, 0);
  ctx2d.globalAlpha = 1;
  ctx2d.globalCompositeOperation = 'source-over';
  if (state.hasPrevClear) {
    const clearTop = Math.max(0, Math.min(state.prevClearTop, curTopDev));
    const clearBottom = Math.min(canvas.height, Math.max(state.prevClearBottom, curBotDev));
    ctx2d.clearRect(0, clearTop, canvas.width, Math.max(0, clearBottom - clearTop));
  } else {
    ctx2d.clearRect(0, 0, canvas.width, canvas.height);
  }
  state.prevClearTop = curTopDev;
  state.prevClearBottom = curBotDev;
  state.hasPrevClear = bandH > 0.5;
  if (bandH <= 0.5) return;

  const themeBucket = clamp(Math.round(themeMix * 32), 0, 32);

  ctx2d.save();
  ctx2d.setTransform(sxScale, 0, 0, syScale, 0, 0);
  ctx2d.beginPath();
  ctx2d.rect(0, top, w, bandH);
  ctx2d.clip();

  // 1) Sea body five-stop gradient anchored at horizon. Gradient box height is seaH so all 5 stops compress
  // into --sea-h at p=0; fillRect extends all the way down to current sea bottom `bottom` so Canvas clamps the
  // remainder (t > 1) to stop-4 deep-water colour — deep log water is always painted water, never transparent.
  const bodyFillH = Math.max(1, bottom - horizonVp + 1);
  ctx2d.save();
  ctx2d.translate(0, horizonVp);
  ctx2d.fillStyle = getBodyGradient(ctx2d, seaH);
  ctx2d.fillRect(0, -0.5, w, bodyFillH + 0.5);
  ctx2d.restore();

  const bucket = getThemeBucketData(ctx2d, themeBucket, seaH);

  // 2) Sun reflection trapezoid: top ±0.05w -> bottom ±0.22w, top alpha baked (0.52 dark at p=0), px*0.35 sway,
  // horizontal centre locked to existing moon/sun position.
  const reflMul = lerp(1, 0.15, p);
  if (reflMul > 0.001) {
    const RH = Math.max(1, bottom - horizonVp);
    const sunX = state.sunBaseX + curPx * 0.35;
    ctx2d.save();
    ctx2d.translate(0, horizonVp);
    ctx2d.beginPath();
    ctx2d.moveTo(sunX - w * 0.05, 0);
    ctx2d.lineTo(sunX + w * 0.05, 0);
    ctx2d.lineTo(sunX + w * 0.22, RH);
    ctx2d.lineTo(sunX - w * 0.22, RH);
    ctx2d.closePath();
    ctx2d.fillStyle = getReflGradient(ctx2d, themeBucket, bucket.reflStops, RH);
    ctx2d.globalAlpha = reflMul;
    ctx2d.fill();
    ctx2d.restore();
  }

  // 3) Five harmonic parallax wave layers: Y computed once per sample into preallocated Float32Array, reused
  // by both fill and stroke. phase = timeSec * ly.speed + l * 1.7 (timeSec is dt-integrated waveTime).
  const ampScale = lerp(0.45, 0.8, p);
  const xs = state.xs, ys = state.ys, n = state.nPts;
  const bottomLocalBase = bottom + 10;
  for (let l = 0; l < 5; l++) {
    const ly = WAVES[l];
    const baseY = horizonVp + WAVE_U[l] * seaH;
    const waveAmp = ly.amp * ampScale;
    const phase = timeSec * ly.speed + l * 1.7;
    for (let i = 0; i < n; i++) {
      const wx = xs[i] - curPx * ly.parallax;
      const y =
        Math.sin(wx * ly.freq + phase) * waveAmp +
        Math.cos(wx * ly.freq * 2.15 - phase * 0.75) * waveAmp * 0.42 +
        Math.sin(wx * ly.freq * 0.45 + phase * 0.4) * waveAmp * 0.35;
      ys[i] = baseY + y;
    }

    ctx2d.save();
    ctx2d.translate(0, baseY);
    const bottomLocal = bottomLocalBase - baseY;
    ctx2d.beginPath();
    ctx2d.moveTo(-20, bottomLocal);
    for (let i = 0; i < n; i++) ctx2d.lineTo(xs[i], ys[i] - baseY);
    ctx2d.lineTo(w + 20, bottomLocal);
    ctx2d.closePath();
    ctx2d.fillStyle = bucket.isFlatDark ? bucket.waveSolidCss[l] : bucket.waveGrads[l];
    ctx2d.fill();

    ctx2d.beginPath();
    ctx2d.moveTo(xs[0], ys[0] - baseY);
    for (let i = 1; i < n; i++) ctx2d.lineTo(xs[i], ys[i] - baseY);
    ctx2d.strokeStyle = bucket.hiCss[l];
    ctx2d.lineWidth = 1.0 + l * 0.25;
    ctx2d.stroke();
    ctx2d.restore();
  }

  // 4) Horizon mist band (after waves, clipped to sea so nothing paints above horizon; alpha fades with p).
  const mistMul = lerp(1, 0, p);
  if (mistMul >= 0.01 && horizonVp + 0.16 * seaH > top) {
    ctx2d.save();
    ctx2d.translate(0, horizonVp);
    ctx2d.fillStyle = bucket.mistGrad;
    ctx2d.globalAlpha = mistMul;
    ctx2d.fillRect(0, -0.12 * seaH, w, 0.28 * seaH);
    ctx2d.restore();
  }

  // 5) Sparkling glints: fixed pool size (145 desktop / 90 mobile), alpha fades via globalAlpha (no rgba strings).
  const glintCount = state.mobileLoad ? GLINT_COUNT_MOBILE : GLINT_COUNT_DESKTOP;
  const glintMul = lerp(1, 0.35, p);
  if (glintMul > 0.01) {
    const sunX = state.sunBaseX + curPx * 0.35;
    let lastWarm = null;
    ctx2d.fillStyle = GLINT_COLD_CSS;
    for (let i = 0; i < glintCount; i++) {
      const g = GLINT_POOL[i];
      const depth = 0.012 + g.t * 0.96;
      const pulse = Math.pow(Math.max(0, Math.sin(timeSec * g.freq + g.phase)), 3.6);
      if (pulse < 0.08) continue;
      const baseX = (i % 2 === 0) ? (state.sunBaseX + g.u * w) : (g.x * w);
      const gx = baseX + curPx * depth * 0.6 + Math.sin(timeSec * 0.7 + g.phase) * 10 * depth;
      // Glints belong to the horizon surface band (depth measured below horizon in seaH units, same depth
      // axis as waves & body gradient): p=0 identical distribution inside --sea-h; on dive they ride up
      // with the horizon surface instead of stretching down across log-section text. Count/alpha unchanged.
      const gy = horizonVp + depth * seaH + Math.sin(timeSec * 1.1 + g.phase) * 2.5 * depth;
      const distSun = Math.abs(gx - sunX) / (w * 0.25);
      const sunWeight = Math.exp(-distSun * distSun * 2.2);
      const warm = sunWeight > 0.35;
      const alphaBase = pulse * (0.12 + 0.68 * sunWeight);
      const a = warm ? Math.min(0.9, alphaBase * glintMul) : Math.min(0.5, alphaBase * 0.7 * glintMul);
      if (warm !== lastWarm) {
        ctx2d.fillStyle = warm ? GLINT_WARM_CSS : GLINT_COLD_CSS;
        lastWarm = warm;
      }
      ctx2d.globalAlpha = a;
      const len = g.w * (0.45 + depth * 1.65) * (0.7 + pulse * 0.4);
      ctx2d.fillRect(gx - len * 0.5, gy, len, 1.1 + depth * 1.5);
    }
    ctx2d.globalAlpha = 1;
  }

  // 6) Click ripples (double ellipse: cool outer + delayed warm inner; max 5; 2.6s life). Only present after
  // a desktop mouse click, so formatting two strokeStyle strings per active ripple never happens at idle.
  if (state.ripples.length) {
    const ripOuterRgb = mix3(DARK_PALETTE.rippleOuter, LIGHT_PALETTE.rippleOuter, themeBucket / 32);
    const ripInnerRgb = mix3(DARK_PALETTE.rippleInner, LIGHT_PALETTE.rippleInner, themeBucket / 32);
    for (let i = 0; i < state.ripples.length; i++) {
      const r = state.ripples[i];
      const prog = r.age / r.maxAge;
      if (prog >= 1) continue;
      const relY = clamp((r.y - top) / Math.max(1, bandH), 0, 1);
      const depth = Math.max(0.18, relY * 0.96);
      const radiusX = (18 + prog * 190) * (0.45 + 0.8 * depth);
      const radiusY = radiusX * (0.14 + 0.1 * depth);
      const alpha = (1 - prog) * (1 - prog) * 0.55;

      ctx2d.beginPath();
      ctx2d.ellipse(r.x, r.y, radiusX, radiusY, 0, 0, TAU);
      ctx2d.strokeStyle = rgba(ripOuterRgb, alpha.toFixed(3));
      ctx2d.lineWidth = 1.4 * (1 - prog * 0.6);
      ctx2d.stroke();

      if (prog > 0.14) {
        const p2 = (prog - 0.14) / 0.86;
        ctx2d.beginPath();
        ctx2d.ellipse(r.x, r.y, radiusX * 0.68, radiusY * 0.68, 0, 0, TAU);
        ctx2d.strokeStyle = rgba(ripInnerRgb, (alpha * 0.65 * (1 - p2)).toFixed(3));
        ctx2d.lineWidth = 1.0;
        ctx2d.stroke();
      }
    }
  }

  // Footer-approach soft dissolve: destination-out on the bottom strip ONLY when sea bottom enters viewport.
  // Never runs at p=0 (bottom >= vh). Draw order of sea elements above is untouched.
  if (bottom < vh - 0.5) {
    const fh = Math.min(110, bandH * 0.5);
    ctx2d.save();
    ctx2d.translate(0, bottom);
    ctx2d.globalCompositeOperation = 'destination-out';
    ctx2d.fillStyle = getBottomFadeGradient(ctx2d, fh);
    ctx2d.fillRect(0, -fh, w, fh);
    ctx2d.restore();
  }

  ctx2d.restore();
  state.draws++;
}

// ---- frame loop & performance governor ----
function shouldRunLoop() {
  return Boolean(session && !document.hidden && !state.reduced && isHomeNow() && seaVisibleNow());
}

function scheduleFrame() {
  if (rafId || !session || state.reduced) return;
  if (!shouldRunLoop()) {
    if (!seaVisibleNow() || !isHomeNow()) hideCanvasOffscreen();
    return;
  }
  canvas.classList.add('is-active');
  const myGen = session.gen;
  rafId = window.requestAnimationFrame((now) => tick(now, myGen));
}

function drawStaticOnce() {
  if (!session || !isHomeNow() || document.hidden) return;
  refreshDocGeometry();
  state.p = clamp((window.scrollY || 0) / computeDiveSpan(state.sceneH, state.h, state.wrapBottomDoc), 0, 1);
  state.lastStaticPBucket = Math.round(state.p * 40);
  if (!seaVisibleNow()) { hideCanvasOffscreen(); return; }
  state.curPx = 0;
  canvas.classList.add('is-active');
  drawSea(pickStaticT(), 0, state.themeMix, state.p);
}

function tick(now, myGen) {
  rafId = 0;
  if (!session || session.gen !== myGen || myGen !== genSeq) return; // stale generation: self-terminate, no side effects
  if (!shouldRunLoop()) {
    hideCanvasOffscreen();
    state.lastSimTime = 0;
    state.lastDrawTime = 0;
    state.lastRafTs = 0;
    return;
  }

  // Record rAF tick intervals (including throttle-skipped frames) so intervalP95 measures real display cadence
  // and never mistakes intentional 30fps draw-throttling for jank when deciding whether to recover.
  const rafIntervalMs = state.lastRafTs ? now - state.lastRafTs : 0;
  state.lastRafTs = now;
  recordRafInterval(rafIntervalMs);

  const minGap = state.degrade ? FPS30_MIN_GAP_MS : FPS60_MIN_GAP_MS;
  if (state.lastDrawTime && now - state.lastDrawTime < minGap) {
    scheduleFrame();
    return;
  }

  const dtMs = state.lastSimTime ? now - state.lastSimTime : 16.6667;
  const dt = clamp(dtMs / 1000, 0.001, 0.05);
  state.lastSimTime = now;
  state.lastDrawTime = now;

  // 1) Dive progress straight from scrollY (locked to page position, no trailing smoothing).
  const diveSpan = computeDiveSpan(state.sceneH, state.h, state.wrapBottomDoc);
  state.p = clamp((window.scrollY || 0) / diveSpan, 0, 1);
  // 2) Wave clock integrated by dt multiplier (phase t coefficient never changes, so no phase jump with p).
  state.waveTime += dt * lerp(1, 0.65, state.p);
  // 3) Pointer parallax with time constant tau = 0.27s (frame-rate independent).
  const kp = 1 - Math.exp(-dt / POINTER_TAU_S);
  state.curPx += (state.targetPx - state.curPx) * kp;
  if (Math.abs(state.targetPx - state.curPx) < 0.01) state.curPx = state.targetPx;
  // 4) Theme colour lerp over 450ms.
  if (state.themeStart) {
    const tk = clamp((now - state.themeStart) / THEME_LERP_MS, 0, 1);
    state.themeMix = lerp(state.themeFrom, state.themeTo, tk);
    if (tk >= 1) state.themeStart = 0;
  }
  // 5) Ripple ageing by dt.
  for (let i = state.ripples.length - 1; i >= 0; i--) {
    state.ripples[i].age += dt;
    if (state.ripples[i].age >= state.ripples[i].maxAge) state.ripples.splice(i, 1);
  }

  canvas.classList.add('is-active');
  const tDraw0 = performance.now();
  drawSea(state.waveTime, state.curPx, state.themeMix, state.p);
  const drawCost = performance.now() - tDraw0;

  recordDrawCost(drawCost);
  evaluatePerfWindows(now);
  scheduleFrame();
}

function percentile95(ring, count) {
  const n = count;
  if (n < 10) return 0;
  state.sortScratch.set(ring.subarray(0, n), 0);
  const view = state.sortScratch.subarray(0, n);
  view.sort(); // TypedArray.prototype.sort sorts numerically
  return view[Math.min(n - 1, Math.floor(n * 0.95))];
}

function recordRafInterval(intervalMs) {
  if (state.warmupLeft > 0) return;
  if (intervalMs <= 0 || intervalMs > 100) return;
  state.intervalRing[state.ringIdx] = intervalMs;
  state.ringIdx = (state.ringIdx + 1) % state.intervalRing.length;
  if (state.ringCount < state.intervalRing.length) state.ringCount++;
}

function recordDrawCost(drawCost) {
  if (state.warmupLeft > 0) { state.warmupLeft--; return; }
  // Draw ring indexed by draw sequence, independent from interval ring's rAF-tick indexing:
  // store draw cost into its own sequential slot derived from eval sample counter below.
  state.drawRing[state.drawSlot] = drawCost;
  state.drawSlot = (state.drawSlot + 1) % state.drawRing.length;
  if (state.drawCount < state.drawRing.length) state.drawCount++;
}

function evaluatePerfWindows(now) {
  state.evalAccum++;
  if (state.evalAccum < 60 || state.ringCount < 120 || state.drawCount < 120) return;
  state.evalAccum = 0;

  const iP95 = percentile95(state.intervalRing, state.ringCount);
  const dP95 = percentile95(state.drawRing, state.drawCount);
  state.lastIntervalP95 = iP95;
  state.lastDrawP95 = dP95;

  const overInterval = iP95 > 22;
  const overDraw = state.mobileLoad ? dP95 > 6.5 : dP95 > 4.5;
  if (!state.degrade) {
    state.badWindows = (overInterval || overDraw) ? state.badWindows + 1 : Math.max(0, state.badWindows - 1);
    if (state.badWindows >= 2) {
      state.degrade = true;
      state.badWindows = 0;
      state.goodWindows = 0;
      state.warmupLeft = 90;
      state.ringCount = 0;
      state.ringIdx = 0;
      state.drawSlot = 0;
      state.drawCount = 0;
      state.evalAccum = 0;
      state.lastModeSwitch = now;
      state.degradedCount++;
    }
  } else {
    const good = iP95 < 19 && dP95 < 3.5;
    state.goodWindows = good ? state.goodWindows + 1 : 0;
    if (state.goodWindows >= 10 && now - state.lastModeSwitch >= 15000) {
      state.degrade = false;
      state.badWindows = 0;
      state.goodWindows = 0;
      state.warmupLeft = 90;
      state.ringCount = 0;
      state.ringIdx = 0;
      state.drawSlot = 0;
      state.drawCount = 0;
      state.evalAccum = 0;
      state.lastModeSwitch = now;
    }
  }
}

// ---- session & input events ----
function onPointerMove(e) {
  if (!session || state.reduced || document.hidden) return;
  if (e.isPrimary === false) return;
  if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
  const vw = state.w || window.innerWidth || 1;
  state.targetPx = clamp(((e.clientX || 0) / Math.max(1, vw) - 0.5) * PARALLAX_RANGE, -9, 9);
  scheduleFrame();
}

function resetParallaxTarget() {
  state.targetPx = 0;
  if (state.reduced) state.curPx = 0;
  if (!state.reduced) scheduleFrame();
}

const RIPPLE_BLACKLIST = 'a, button, input, textarea, select, label, [role="button"], nav, header, .nav, .music-player, .card, [data-no-ripple]';

function onPointerDown(e) {
  if (!session || state.reduced || document.hidden || !isHomeNow()) return;
  if (e.pointerType !== 'mouse' || e.isPrimary === false || e.button !== 0) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (!state.fine) return;
  const target = e.target;
  if (!target || typeof target.closest !== 'function') return;
  if (target.closest(RIPPLE_BLACKLIST)) return;
  if (!target.closest('[data-sea-surface]')) return;

  if (typeof window.getSelection === 'function') {
    try { const sel = window.getSelection(); if (sel && !sel.isCollapsed) return; } catch { /* ignore */ }
  }

  const top = Math.max(0, state.horizonDoc - (window.scrollY || 0));
  const bottom = Math.min(state.h, (state.wrapBottomDoc + 48) - (window.scrollY || 0));
  const y = e.clientY, x = e.clientX;
  if (bottom - top <= 1 || y < top || y > bottom) return;

  state.ripples.push({ x, y, age: 0, maxAge: RIPPLE_MAX_AGE });
  if (state.ripples.length > RIPPLE_MAX_COUNT) state.ripples.shift();
  scheduleFrame();
}

function onScroll() {
  if (!session) return;
  if (state.reduced) {
    const diveSpan = computeDiveSpan(state.sceneH, state.h, state.wrapBottomDoc);
    const nextP = clamp((window.scrollY || 0) / diveSpan, 0, 1);
    const bucket = Math.round(nextP * 40);
    if (bucket !== state.lastStaticPBucket && !rafId) {
      const myGen = session.gen;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (!session || session.gen !== myGen || myGen !== genSeq) return;
        drawStaticOnce();
      });
    }
    return;
  }
  scheduleFrame();
}

function onThemeAttributeChange() {
  if (!session) return;
  state.sunBaseX = computeSunBaseX();
  const to = currentThemeIsLight() ? 1 : 0;
  if (to === state.themeTo && Math.abs(state.themeMix - to) < 1e-6) return;
  const circleVT = document.documentElement.dataset.themeTransition === 'circle';
  if (state.reduced || circleVT) {
    state.themeFrom = to;
    state.themeTo = to;
    state.themeMix = to;
    state.themeStart = 0;
    // Synchronous target-palette draw before VT captures new(root) -> circle reveal shows target sea, zero end pop.
    if (state.reduced) drawStaticOnce();
    else drawStaticOrLiveNow();
    scheduleFrame();
    return;
  }
  state.themeFrom = state.themeMix;
  state.themeTo = to;
  state.themeStart = performance.now();
  scheduleFrame();
}

function onVisibilityChange() {
  if (!session) return;
  state.lastSimTime = 0;
  state.lastDrawTime = 0;
  state.lastRafTs = 0;
  if (document.hidden) {
    if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
  } else {
    state.warmupLeft = 90;
    if (state.reduced) drawStaticOnce(); else { drawStaticOrLiveNow(); scheduleFrame(); }
  }
}

function applyMotionAndInputMedia() {
  state.reduced = mqlMatches(mqReduce);
  state.fine = mqlMatches(mqFine);
  state.narrow = mqlMatches(mqMobile) || state.w <= 768;
  state.mobileLoad = state.narrow || mqlMatches(mqCoarse);
  if (!session) return;
  if (state.reduced) {
    state.curPx = 0;
    state.targetPx = 0;
    state.ripples.length = 0;
    if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
    if (!document.hidden) drawStaticOnce();
  } else {
    state.warmupLeft = 90;
    drawStaticOrLiveNow();
    scheduleFrame();
  }
}

function startSession() {
  ensureCanvas();
  if (session) {
    session.sceneEl = document.querySelector('body > main .scene') || session.sceneEl;
    session.wrapEl = document.querySelector('body > main > section.wrap') || session.wrapEl;
    refreshDocGeometry();
    if (state.reduced) drawStaticOnce(); else { drawStaticOrLiveNow(); scheduleFrame(); }
    return;
  }

  const ac = new window.AbortController();
  const s = {
    gen: ++genSeq,
    ac,
    sceneEl: document.querySelector('body > main .scene'),
    wrapEl: document.querySelector('body > main > section.wrap'),
    themeObserver: null,
    resizeObserver: null,
    resizeTimer: 0,
  };
  session = s;

  applyBackingResize(true);
  state.reduced = mqlMatches(mqReduce);
  state.fine = mqlMatches(mqFine);
  state.mobileLoad = state.narrow || mqlMatches(mqCoarse);
  state.curPx = 0; state.targetPx = 0;
  state.ripples.length = 0;
  state.waveTime = 0;
  state.lastSimTime = 0; state.lastDrawTime = 0; state.lastRafTs = 0;
  state.degrade = false; state.badWindows = 0; state.goodWindows = 0; state.ringCount = 0; state.ringIdx = 0; state.drawSlot = 0; state.drawCount = 0; state.evalAccum = 0;
  state.warmupLeft = 90;
  state.themeMix = currentThemeIsLight() ? 1 : 0;
  state.themeFrom = state.themeMix; state.themeTo = state.themeMix; state.themeStart = 0;
  state.hasPrevClear = false;
  state.sunBaseX = computeSunBaseX();
  refreshDocGeometry(); // initializes p from current window.scrollY (never assumes 0)

  const sig = { signal: ac.signal };
  window.addEventListener('pointermove', onPointerMove, { passive: true, ...sig });
  document.addEventListener('pointerdown', onPointerDown, { passive: true, ...sig });
  window.addEventListener('scroll', onScroll, { passive: true, ...sig });
  window.addEventListener('resize', onWindowResize, { passive: true, ...sig });
  if (document.documentElement) document.documentElement.addEventListener('pointerleave', resetParallaxTarget, { passive: true, ...sig });
  window.addEventListener('blur', resetParallaxTarget, { passive: true, ...sig });
  ac.signal.addEventListener('abort', () => {
    if (s.resizeTimer) clearTimeout(s.resizeTimer);
    s.resizeTimer = 0;
  }, { once: true });

  if (typeof window.MutationObserver === 'function') {
    s.themeObserver = new window.MutationObserver(onThemeAttributeChange);
    s.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  if (typeof window.ResizeObserver === 'function') {
    s.resizeObserver = new window.ResizeObserver(() => {
      if (!session || session !== s) return;
      refreshDocGeometry();
      state.sunBaseX = computeSunBaseX();
      if (state.reduced) drawStaticOnce(); else scheduleFrame();
    });
    if (s.sceneEl) s.resizeObserver.observe(s.sceneEl);
    if (s.wrapEl) s.resizeObserver.observe(s.wrapEl);
  }

  if (state.reduced) drawStaticOnce();
  else drawStaticOrLiveNow(); // synchronous first paint so PJAX View Transition snapshot includes the sea
  scheduleFrame();
}

function drawStaticOrLiveNow() {
  if (!session || !canvas || !isHomeNow() || document.hidden) return;
  state.p = clamp((window.scrollY || 0) / computeDiveSpan(state.sceneH, state.h, state.wrapBottomDoc), 0, 1);
  if (!seaVisibleNow()) { hideCanvasOffscreen(); return; }
  canvas.classList.add('is-active');
  drawSea(state.reduced ? pickStaticT() : state.waveTime, state.curPx, state.themeMix, state.p);
}

function stopSession() {
  if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
  genSeq++; // invalidate every in-flight callback immediately (generation token kills stale loops)
  const s = session;
  session = null;
  if (s) {
    try { s.ac.abort(); } catch { /* ignore */ }
    if (s.resizeTimer) clearTimeout(s.resizeTimer);
    if (s.themeObserver) s.themeObserver.disconnect();
    if (s.resizeObserver) s.resizeObserver.disconnect();
  }
  state.ripples.length = 0;
  state.hasPrevClear = false;
  state.lastRafTs = 0;
  state.lastSimTime = 0;
  state.lastDrawTime = 0;
  state.curPx = 0; state.targetPx = 0;
  bodyGradCache.clear();
  reflGradCache.clear();
  themeBuckets.fill(null);
  bottomFadeGrad = null;
  bottomFadeKey = -1;
  // Release per-session buffers so an idle inner-page session holds no sea arrays or gradients.
  state.xs = null; state.ys = null; state.nPts = 0;
  hideCanvasOffscreen();
}

function syncRoute() {
  if (isHomeNow()) startSession();
  else stopSession();
}

export function initSea() {
  if (started || typeof window === 'undefined' || typeof document === 'undefined') return;
  started = true;
  globalAc = new window.AbortController();
  const gsig = { signal: globalAc.signal };

  mqReduce = window.matchMedia ? window.matchMedia(REDUCED_MOTION) : null;
  mqFine = window.matchMedia ? window.matchMedia(FINE_POINTER) : null;
  mqMobile = window.matchMedia ? window.matchMedia(MOBILE_MQ) : null;
  mqCoarse = window.matchMedia ? window.matchMedia(COARSE_MQ) : null;
  state.reduced = mqlMatches(mqReduce);
  state.fine = mqlMatches(mqFine);
  state.narrow = mqlMatches(mqMobile);
  state.mobileLoad = state.narrow || mqlMatches(mqCoarse);

  window.addEventListener('guinsoo:pjax', syncRoute, gsig);
  document.addEventListener('visibilitychange', onVisibilityChange, gsig);
  if (mqReduce && mqReduce.addEventListener) mqReduce.addEventListener('change', applyMotionAndInputMedia, gsig);
  if (mqFine && mqFine.addEventListener) mqFine.addEventListener('change', applyMotionAndInputMedia, gsig);
  if (mqMobile && mqMobile.addEventListener) mqMobile.addEventListener('change', applyMotionAndInputMedia, gsig);
  if (mqCoarse && mqCoarse.addEventListener) mqCoarse.addEventListener('change', applyMotionAndInputMedia, gsig);

  syncRoute();
}

// Full teardown (tests and potential host unload); normal SPA navigation uses stopSession() via guinsoo:pjax.
export function destroySea() {
  stopSession();
  if (globalAc) { try { globalAc.abort(); } catch { /* ignore */ } globalAc = null; }
  if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
  canvas = null;
  ctx = null;
  started = false;
  rafId = 0;
}

export function getSeaStats() {
  return {
    started,
    active: Boolean(session),
    home: isHomeNow(),
    rafPending: Boolean(rafId),
    reduced: state.reduced,
    degraded: state.degrade,
    degradedCount: state.degradedCount,
    lastIntervalP95: state.lastIntervalP95,
    lastDrawP95: state.lastDrawP95,
    themeMix: state.themeMix,
    p: state.p,
    curPx: state.curPx,
    targetPx: state.targetPx,
    waveTime: state.waveTime,
    rippleCount: state.ripples.length,
    glintCount: state.mobileLoad ? GLINT_COUNT_MOBILE : GLINT_COUNT_DESKTOP,
    seaH: state.seaH,
    horizonDoc: state.horizonDoc,
    wrapBottomDoc: state.wrapBottomDoc,
    draws: state.draws,
    gradientBuilds: state.gradientBuilds,
    canvasCount: typeof document !== 'undefined' ? document.querySelectorAll('canvas.sea-canvas').length : 0,
  };
}
