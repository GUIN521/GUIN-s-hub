// Ambient paper: a persistent particle canvas, cursor glow, card border spotlight,
// gentle background parallax, and the one-shot home reveal.
// Everything is vanilla ES Modules + Canvas 2D, and nothing touches the admin,
// Supabase, player core or the SSG. It listens to the existing 'guinsoo:pjax'
// event so it survives / re-binds across client-side page swaps.

const PARTICLE_COUNT = 26;
const FINE_POINTER = '(hover: hover) and (pointer: fine)';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const PARALLAX_RANGE = 18; // px
const REVEAL_STEP = 80; // ms between rows
const REVEAL_TOTAL = 600; // ms — every row finishes by this mark
const REVEAL_MIN = 200;
const TAU = Math.PI * 2;
const MAX_DPR = 1.5; // soft glows do not need a 2x/3x canvas backing store
const AMBIENT_FPS = 30; // the drift is slow; 30fps is visually the same and much cheaper
const SCROLL_QUIET_MS = 140; // resume the ambient drift shortly after scrolling stops

const mqFine = window.matchMedia(FINE_POINTER);
const mqReduce = window.matchMedia(REDUCED_MOTION);
const mqLight = window.matchMedia('(prefers-color-scheme: light)');

let reduced = mqReduce.matches;
let fine = mqFine.matches;

function readTheme() {
  const t = document.documentElement.dataset.theme;
  if (t === 'light' || t === 'dark') return t;
  return mqLight.matches ? 'light' : 'dark';
}
let theme = readTheme();

function hexToRgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
}

export function initAmbient() {
  if (document.getElementById('ambient-canvas')) return;

  // ---------------- persistent canvas ----------------
  const canvas = document.createElement('canvas');
  canvas.id = 'ambient-canvas';
  canvas.className = 'ambient-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.setAttribute('data-pjax-persist', '');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return;

  // Match the element's own CSS box so the canvas backing store maps 1:1 to the
  // pixels it paints (the layout viewport can exclude the scrollbar gutter).
  let W = canvas.clientWidth || document.documentElement.clientWidth || window.innerWidth;
  let H = canvas.clientHeight || document.documentElement.clientHeight || window.innerHeight;
  let DPR = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  let raf = 0;
  let lastTime = 0;
  let lastDraw = 0;
  let scrolling = false;
  let scrollTimer = 0;
  let time = 0;

  // ---------------- particles ----------------
  const particles = [];
  const sprites = new Map();

  function makeSprite(color) {
    let s = sprites.get(color);
    if (s) return s;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, hexToRgba(color, 1));
    g.addColorStop(.22, hexToRgba(color, .78));
    g.addColorStop(.48, hexToRgba(color, .24));
    g.addColorStop(1, hexToRgba(color, 0));
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    sprites.set(color, c);
    return c;
  }

  function addParticle(y) {
    const depth = Math.random(); // 0 far … 1 near
    const direction = Math.random() < .5 ? -1 : 1;
    particles.push({
      x: Math.random() * W,
      y: y === undefined ? Math.random() * H : y,
      depth,
      tint: Math.random(),
      phase: Math.random() * TAU,
      breathe: .6 + Math.random() * 1.4,
      vx: direction * (3 + Math.random() * 8) * (.5 + depth),
      vy: -(5 + depth * 12),
    });
  }

  function createParticles() {
    particles.length = 0;
    for (let i = 0; i < PARTICLE_COUNT; i++) addParticle();
  }

  function particleColor(p) {
    if (theme === 'light') {
      if (p.tint < .34) return '#d97706';
      if (p.tint < .58) return '#b45309';
      if (p.tint < .82) return '#7c3aed';
      return '#6d28d9';
    }
    if (p.tint < .42) return '#e8b45a';
    if (p.tint < .8) return '#f3c777';
    return '#ffffff';
  }

  function particleRadius(p) {
    const base = 1.1 + p.depth * 2;
    return theme === 'light' ? base * 1.14 : base * .95;
  }

  function particleAlpha(p, breath) {
    if (theme === 'light') return (.18 + p.depth * .3) * breath;
    return (.09 + p.depth * .2) * breath;
  }

  function updateParticles(dt) {
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y < -26) { p.y = H + 26; p.x = Math.random() * W; }
      if (p.x < -26) p.x = W + 26;
      else if (p.x > W + 26) p.x = -26;
    }
  }

  // ---------------- cursor spotlight state ----------------
  let pointerX = W / 2;
  let pointerY = H / 2;
  let spotX = pointerX;
  let spotY = pointerY;
  let spotAlpha = 0;
  let pointerSeen = false;

  // ---------------- parallax state ----------------
  const par = { tx: 0, ty: 0, cx: 0, cy: 0 };
  let appliedPx = '', appliedPy = '';

  function clearParallax() {
    par.tx = par.ty = par.cx = par.cy = 0;
    appliedPx = appliedPy = '';
    document.documentElement.style.removeProperty('--ambient-px');
    document.documentElement.style.removeProperty('--ambient-py');
  }

  // ---------------- frame loop ----------------
  function draw() {
    ctx.clearRect(0, 0, W, H);

    // big soft cursor glow (desktop fine pointers only)
    if (!reduced && fine && spotAlpha > .004) {
      const light = theme === 'light';
      const radius = Math.max(360, Math.min(W * .42, 640));
      const gx = Math.max(0, spotX - radius), gy = Math.max(0, spotY - radius);
      const gw = Math.min(W, spotX + radius) - gx, gh = Math.min(H, spotY + radius) - gy;
      ctx.save();
      ctx.globalCompositeOperation = light ? 'source-over' : 'lighter';
      const g = ctx.createRadialGradient(spotX, spotY, 0, spotX, spotY, radius);
      if (light) {
        g.addColorStop(0, 'rgba(217,119,6,' + (.2 * spotAlpha) + ')');
        g.addColorStop(.42, 'rgba(217,119,6,' + (.085 * spotAlpha) + ')');
        g.addColorStop(1, 'rgba(217,119,6,0)');
      } else {
        g.addColorStop(0, 'rgba(232,180,90,' + (.11 * spotAlpha) + ')');
        g.addColorStop(.45, 'rgba(232,180,90,' + (.045 * spotAlpha) + ')');
        g.addColorStop(1, 'rgba(232,180,90,0)');
      }
      ctx.fillStyle = g;
      ctx.fillRect(gx, gy, gw, gh);
      if (!light) {
        const cool = ctx.createRadialGradient(spotX, spotY, 0, spotX, spotY, Math.min(radius * .48, 280));
        cool.addColorStop(0, 'rgba(214,228,255,' + (.05 * spotAlpha) + ')');
        cool.addColorStop(1, 'rgba(214,228,255,0)');
        ctx.fillStyle = cool;
        ctx.fillRect(gx, gy, gw, gh);
      }
      ctx.restore();
    }

    // particles
    ctx.save();
    ctx.globalCompositeOperation = theme === 'light' ? 'source-over' : 'lighter';
    for (const p of particles) {
      const breath = .62 + .38 * Math.sin(time * p.breathe + p.phase);
      const a = particleAlpha(p, breath);
      if (a <= .004) continue;
      const sprite = makeSprite(particleColor(p));
      const r = particleRadius(p);
      const size = r * (theme === 'light' ? 11 : 10) * (.86 + .14 * breath);
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.restore();
  }

  function stepSpotlight(dt) {
    if (reduced || !fine) return;
    const k = 1 - Math.pow(1 - .14, Math.min(dt * 60, 3));
    spotX += (pointerX - spotX) * k;
    spotY += (pointerY - spotY) * k;
    spotAlpha += ((pointerSeen ? 1 : 0) - spotAlpha) * k;
  }

  function stepParallax(dt) {
    if (reduced || !fine) return;
    const k = 1 - Math.pow(1 - .08, Math.min(dt * 60, 3));
    const dx = par.tx - par.cx;
    const dy = par.ty - par.cy;
    if (Math.abs(dx) < .015 && Math.abs(dy) < .015) return;
    par.cx += dx * k;
    par.cy += dy * k;
    // opposite direction to the pointer
    // Write only on a 0.1px change so a moving pointer does not restyle the whole page every frame.
    const nx = (-par.cx).toFixed(1), ny = (-par.cy).toFixed(1);
    if (nx !== appliedPx) { document.documentElement.style.setProperty('--ambient-px', nx + 'px'); appliedPx = nx; }
    if (ny !== appliedPy) { document.documentElement.style.setProperty('--ambient-py', ny + 'px'); appliedPy = ny; }
  }

  function frame(now) {
    raf = 0;
    if (reduced) return;
    raf = requestAnimationFrame(frame);
    // Do not spend a single canvas paint while the user is actively scrolling.
    if (document.hidden || scrolling || now - lastDraw < 1000 / AMBIENT_FPS) return;
    lastDraw = now;
    const dt = Math.min(.05, lastTime ? (now - lastTime) / 1000 : .016);
    lastTime = now;
    time += dt;
    updateParticles(dt);
    stepSpotlight(dt);
    stepParallax(dt);
    draw();
  }

  function startLoop() {
    if (reduced || raf) return;
    lastTime = 0;
    lastDraw = 0;
    raf = requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function resize() {
    const oldW = W;
    const oldH = H;
    W = canvas.clientWidth || document.documentElement.clientWidth || window.innerWidth;
    H = canvas.clientHeight || document.documentElement.clientHeight || window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (!particles.length) createParticles();
    else if (oldW > 0 && oldH > 0) {
      const rw = W / oldW;
      const rh = H / oldH;
      for (const p of particles) { p.x *= rw; p.y *= rh; }
    }
    if (reduced) draw(); // keep a static particle field without motion
  }

  // ---------------- pointer handling: glow + card border vars + parallax ----------------
  function onPointerMove(e) {
    if (!fine || (e.pointerType === 'touch')) return;
    if (!pointerSeen) { spotX = e.clientX; spotY = e.clientY; }
    pointerX = e.clientX;
    pointerY = e.clientY;
    pointerSeen = true;

    if (!reduced) {
      par.tx = ((e.clientX / Math.max(1, W)) * 2 - 1) * PARALLAX_RANGE;
      par.ty = ((e.clientY / Math.max(1, H)) * 2 - 1) * PARALLAX_RANGE;
    }

    // CSS vars used by the masked border ring on .cards .card
    // Leave the hover-only card ring alone while scrolling through cards.
    if (scrolling) return;
    const target = e.target instanceof Element ? e.target : null;
    const card = target ? target.closest('.cards > .card, .cards > [data-works-grid] > .card') : null;
    if (card) {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left).toFixed(1) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top).toFixed(1) + 'px');
    }
  }

  function parkPointer() {
    pointerSeen = false;
    par.tx = 0;
    par.ty = 0;
  }

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('blur', parkPointer);
  document.addEventListener('mouseleave', parkPointer);

  // ---------------- theme + motion-preference changes ----------------
  function refreshTheme() {
    theme = readTheme();
    if (reduced) draw();
  }
  new MutationObserver(refreshTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (mqLight.addEventListener) mqLight.addEventListener('change', refreshTheme);

  function applyMotionPreference() {
    reduced = mqReduce.matches;
    if (reduced) {
      stopLoop();
      clearParallax();
      pointerSeen = false;
      draw();
      clearReveal();
    } else {
      startLoop();
      bindReveal();
    }
  }
  if (mqReduce.addEventListener) mqReduce.addEventListener('change', applyMotionPreference);

  function onFineChange() {
    fine = mqFine.matches;
    if (!fine) {
      parkPointer();
      clearParallax();
    } else if (!reduced) {
      startLoop();
    }
  }
  if (mqFine.addEventListener) mqFine.addEventListener('change', onFineChange);

  document.addEventListener('visibilitychange', () => { if (!document.hidden) { lastTime = 0; lastDraw = 0; } });

  // A scroll is the most expensive moment for the page, so the ambient canvas takes a break:
  // no clearing, no particle pass, no pointer-following vars until 140ms after the last scroll.
  window.addEventListener('scroll', () => {
    scrolling = true;
    if (scrollTimer) clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => { scrolling = false; scrollTimer = 0; lastTime = 0; lastDraw = 0; }, SCROLL_QUIET_MS);
  }, { passive: true });

  // ---------------- one-shot home reveal ----------------
  const revealed = new WeakSet();
  let revealObserver = null;

  function isHome() {
    return location.pathname === '/' && Boolean(document.querySelector('body > main .hero'));
  }

  function scheduleReveal(el, index) {
    if (!el || reduced || revealed.has(el)) return;
    revealed.add(el);
    const i = Math.min(index, 5);
    const delay = i * REVEAL_STEP;
    const duration = Math.max(REVEAL_MIN, REVEAL_TOTAL - delay);
    el.style.setProperty('--reveal-delay', delay + 'ms');
    el.style.setProperty('--reveal-duration', duration + 'ms');
    el.classList.add('ambient-reveal');
    el.addEventListener('animationend', () => {
      el.classList.remove('ambient-reveal');
      el.style.removeProperty('--reveal-delay');
      el.style.removeProperty('--reveal-duration');
    }, { once: true });
  }

  function revealCards(main) {
    if (!main || reduced) return;
    const cards = main.querySelectorAll('.cards > .card, .cards > [data-works-grid] > .card');
    cards.forEach((el, i) => scheduleReveal(el, i));
  }

  function revealHome() {
    if (reduced || !isHome()) return;
    const main = document.querySelector('body > main');
    if (!main) return;
    const rows = [
      main.querySelector('.hero h1'),
      main.querySelector('.hero .slogan'),
      main.querySelector('.hero .tags'),
      main.querySelector('.hero .socials'),
    ];
    rows.forEach((el, i) => scheduleReveal(el, i));
    revealCards(main);
  }

  function clearReveal() {
    if (revealObserver) { revealObserver.disconnect(); revealObserver = null; }
    document.querySelectorAll('.ambient-reveal').forEach((el) => {
      el.classList.remove('ambient-reveal');
      el.style.removeProperty('--reveal-delay');
      el.style.removeProperty('--reveal-duration');
    });
  }

  function bindReveal() {
    if (revealObserver) { revealObserver.disconnect(); revealObserver = null; }
    if (reduced || !isHome()) return;
    revealHome();
    const main = document.querySelector('body > main');
    if (!main) return;
    revealObserver = new MutationObserver(() => revealCards(main));
    revealObserver.observe(main, { childList: true, subtree: true });
  }

  window.addEventListener('guinsoo:pjax', bindReveal);

  // ---------------- boot ----------------
  resize();
  bindReveal();
  if (reduced) draw();
  else startLoop();
}
