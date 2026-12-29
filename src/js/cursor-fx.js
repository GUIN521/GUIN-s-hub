// Mouse-driven ambience, restored from the original ambient.js as its own small module:
//   - cursor spotlight: a fixed soft-glow layer that eases toward the pointer
//   - background parallax: --ambient-px / --ambient-py on :root, read by the layer rules in cursor-fx.css
// The constants below (±18px range, radius bounds) match the original implementation; the two
// follow factors are raised above the original values so the glow tracks the pointer without
// the laggy trailing feel (see the per-constant notes).
// Only fine pointers (mouse / trackpad) and never under prefers-reduced-motion. One shared rAF loop
// runs while something is still easing and stops as soon as it settles — no idle animation loop.
// Everything is bound once on window/document and the glow node is data-pjax-persist, so PJAX swaps
// and theme switches need no re-binding (the glow colours are pure CSS via :root[data-theme]).
const FINE_POINTER = '(hover: hover) and (pointer: fine)';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const PARALLAX_RANGE = 18; // px, same as the original parallax
const SPOT_FOLLOW = 0.30; // per 60 Hz frame — above the original 0.14 so the glow settles in ~0.1 s instead of trailing ~111 px behind at 1000 px/s
const PARALLAX_FOLLOW = 0.14; // per 60 Hz frame — above the original 0.08 so the background parallax keeps pace with the glow
const SPOT_RADIUS_MIN = 360;
const SPOT_RADIUS_MAX = 640;
const SPOT_RADIUS_VW = 0.42;
const EPS_ALPHA = 0.004;
const EPS_DELTA = 0.015; // original parallax settle threshold

let started = false;
let glow = null;
let fine = false;
let reduced = false;
let spotX = 0, spotY = 0, pointerX = 0, pointerY = 0, spotAlpha = 0, pointerSeen = false;
let parTx = 0, parTy = 0, parCx = 0, parCy = 0;
let appliedPx = '', appliedPy = '';
let raf = 0;
let lastTime = 0;
let mqFine = null;
let mqReduce = null;

function viewport() {
  return {
    w: document.documentElement.clientWidth || window.innerWidth || 1,
    h: document.documentElement.clientHeight || window.innerHeight || 1,
  };
}

// Radius of the outer glow, identical to the original: max(360, min(viewport width * .42, 640)).
function glowDiameter() {
  const r = Math.max(SPOT_RADIUS_MIN, Math.min((window.innerWidth || 1) * SPOT_RADIUS_VW, SPOT_RADIUS_MAX));
  return Math.round(r * 2);
}

function updateGlowSize() {
  document.documentElement.style.setProperty('--glow-d', glowDiameter() + 'px');
}

function ensureGlow() {
  if (glow) return glow;
  glow = document.getElementById('cursor-glow');
  if (!glow) {
    glow = document.createElement('div');
    glow.id = 'cursor-glow';
    glow.className = 'cursor-glow';
    glow.setAttribute('aria-hidden', 'true');
    glow.setAttribute('data-pjax-persist', '');
    document.body.appendChild(glow);
  }
  updateGlowSize();
  return glow;
}

function clearParallax() {
  parTx = parTy = parCx = parCy = 0;
  appliedPx = appliedPy = '';
  document.documentElement.style.removeProperty('--ambient-px');
  document.documentElement.style.removeProperty('--ambient-py');
}

function paintGlow() {
  if (!glow) return;
  glow.style.transform = 'translate3d(' + spotX.toFixed(1) + 'px,' + spotY.toFixed(1) + 'px,0)';
  glow.style.opacity = spotAlpha.toFixed(3);
}

function stepSpotlight(dt) {
  const k = 1 - Math.pow(1 - SPOT_FOLLOW, Math.min(dt * 60, 3));
  const dx = pointerX - spotX;
  const dy = pointerY - spotY;
  const da = (pointerSeen ? 1 : 0) - spotAlpha;
  if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05 && Math.abs(da) < EPS_ALPHA) {
    const settled = spotX !== pointerX || spotY !== pointerY || spotAlpha !== (pointerSeen ? 1 : 0);
    spotX = pointerX;
    spotY = pointerY;
    spotAlpha = pointerSeen ? 1 : 0;
    if (settled) paintGlow();
    return false;
  }
  spotX += dx * k;
  spotY += dy * k;
  spotAlpha += da * k;
  paintGlow();
  return true;
}

function stepParallax(dt) {
  const k = 1 - Math.pow(1 - PARALLAX_FOLLOW, Math.min(dt * 60, 3));
  const dx = parTx - parCx;
  const dy = parTy - parCy;
  const settled = Math.abs(dx) < EPS_DELTA && Math.abs(dy) < EPS_DELTA;
  if (settled) {
    parCx = parTx;
    parCy = parTy;
  } else {
    parCx += dx * k;
    parCy += dy * k;
  }
  // Opposite direction to the pointer; write only on a 0.1px change so a moving pointer
  // does not restyle the page every frame (same rounding as the original).
  const nx = (-parCx).toFixed(1);
  const ny = (-parCy).toFixed(1);
  if (nx !== appliedPx) { document.documentElement.style.setProperty('--ambient-px', nx + 'px'); appliedPx = nx; }
  if (ny !== appliedPy) { document.documentElement.style.setProperty('--ambient-py', ny + 'px'); appliedPy = ny; }
  return !settled;
}

function frame(now) {
  raf = 0;
  if (!fine || reduced) return;
  const dt = Math.min(0.05, lastTime ? (now - lastTime) / 1000 : 0.016);
  lastTime = now;
  const spotMoving = stepSpotlight(dt);
  const parMoving = stepParallax(dt);
  if (spotMoving || parMoving) raf = requestAnimationFrame(frame);
  else lastTime = 0;
}

function wake() {
  if (!fine || reduced || raf) return;
  lastTime = 0;
  raf = requestAnimationFrame(frame);
}

function onPointerMove(e) {
  if (!fine || reduced || e.pointerType === 'touch') return;
  if (!pointerSeen) { spotX = e.clientX; spotY = e.clientY; } // snap in on first hover / re-entry
  pointerX = e.clientX;
  pointerY = e.clientY;
  pointerSeen = true;
  const { w, h } = viewport();
  parTx = ((e.clientX / Math.max(1, w)) * 2 - 1) * PARALLAX_RANGE;
  parTy = ((e.clientY / Math.max(1, h)) * 2 - 1) * PARALLAX_RANGE;
  wake();
}

function parkPointer() {
  if (!pointerSeen && parTx === 0 && parTy === 0) return;
  pointerSeen = false;
  parTx = 0;
  parTy = 0;
  wake();
}

function applyMotionState() {
  if (fine && !reduced) return;
  if (raf) { cancelAnimationFrame(raf); raf = 0; }
  lastTime = 0;
  clearParallax();
  pointerSeen = false;
  spotAlpha = 0;
  if (glow) glow.style.opacity = '0';
}

export function initCursorFx() {
  if (started || typeof document === 'undefined' || typeof window === 'undefined') return;
  started = true;
  mqFine = window.matchMedia ? window.matchMedia(FINE_POINTER) : null;
  mqReduce = window.matchMedia ? window.matchMedia(REDUCED_MOTION) : null;
  fine = Boolean(mqFine && mqFine.matches);
  reduced = Boolean(mqReduce && mqReduce.matches);
  const { w, h } = viewport();
  spotX = pointerX = w / 2;
  spotY = pointerY = h / 2;
  ensureGlow();
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('blur', parkPointer);
  document.addEventListener('mouseleave', parkPointer);
  window.addEventListener('resize', updateGlowSize, { passive: true });
  if (mqFine && mqFine.addEventListener) {
    mqFine.addEventListener('change', () => { fine = mqFine.matches; applyMotionState(); });
  }
  if (mqReduce && mqReduce.addEventListener) {
    mqReduce.addEventListener('change', () => { reduced = mqReduce.matches; applyMotionState(); });
  }
  document.addEventListener('visibilitychange', () => {
    lastTime = 0;
    if (!document.hidden && (pointerSeen || parTx !== 0 || parTy !== 0 || parCx !== 0 || parCy !== 0)) wake();
  });
  applyMotionState();
}
