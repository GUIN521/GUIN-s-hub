// One-shot home entrance: the hero rows and the latest-post cards fade in once, slightly staggered.
// No canvas, no frame loop, no pointer listeners. Re-binds after PJAX swaps; off under reduced motion.
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const REVEAL_STEP = 80; // ms between rows
const REVEAL_TOTAL = 600; // ms — every row finishes by this mark
const REVEAL_MIN = 200;
const CARDS = '.cards > .card, .cards > [data-works-grid] > .card';

const mqReduce = window.matchMedia(REDUCED_MOTION);
let reduced = mqReduce.matches;
let revealed = new WeakSet();
let observer = null;

function isHome() {
  return location.pathname === '/' && Boolean(document.querySelector('body > main .hero'));
}

function schedule(el, index) {
  if (!el || reduced || revealed.has(el)) return;
  revealed.add(el);
  const i = Math.min(index, 5);
  const delay = i * REVEAL_STEP;
  el.style.setProperty('--reveal-delay', delay + 'ms');
  el.style.setProperty('--reveal-duration', Math.max(REVEAL_MIN, REVEAL_TOTAL - delay) + 'ms');
  el.classList.add('home-reveal');
  el.addEventListener('animationend', () => {
    el.classList.remove('home-reveal');
    el.style.removeProperty('--reveal-delay');
    el.style.removeProperty('--reveal-duration');
  }, { once: true });
}

function revealCards(main) {
  if (!main || reduced) return;
  main.querySelectorAll(CARDS).forEach((el, i) => schedule(el, i));
}

function clear() {
  if (observer) { observer.disconnect(); observer = null; }
  document.querySelectorAll('.home-reveal').forEach((el) => {
    el.classList.remove('home-reveal');
    el.style.removeProperty('--reveal-delay');
    el.style.removeProperty('--reveal-duration');
  });
}

function bind() {
  if (observer) { observer.disconnect(); observer = null; }
  if (reduced || !isHome()) return;
  const main = document.querySelector('body > main');
  if (!main) return;
  ['.hero h1', '.hero .slogan', '.hero .tags', '.hero .socials'].forEach((sel, i) => schedule(main.querySelector(sel), i));
  revealCards(main);
  // Cards are rendered asynchronously from the database, so watch for them too.
  observer = new MutationObserver(() => revealCards(main));
  observer.observe(main, { childList: true, subtree: true });
}

export function initReveal() {
  if (mqReduce.addEventListener) {
    mqReduce.addEventListener('change', () => { reduced = mqReduce.matches; if (reduced) clear(); else bind(); });
  }
  window.addEventListener('guinsoo:pjax', bind);
  bind();
}
