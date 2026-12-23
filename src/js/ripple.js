// Dynamic water: ambient drifting wave layers + pointer ripple on the sea band.
// Perf: transform/opacity only; ripple concurrency capped; honors prefers-reduced-motion.
export function initWater() {
  const sea = document.querySelector('.sea');
  if (!sea || sea.classList.contains('sea-live')) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  sea.classList.add('sea-live');
  if (reduce) sea.classList.add('no-motion');
  const wave = (cls, dur, opacity) =>
    '<svg class="wave ' + cls + '" style="animation-duration:' + dur + 's;opacity:' + opacity + '" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true">' +
    '<path d="M0 30 Q 150 10 300 30 T 600 30 T 900 30 T 1200 30 V60 H0 Z" fill="currentColor"/></svg>';
  sea.insertAdjacentHTML('beforeend', wave('w1', 14, 0.18) + wave('w2', 22, 0.12));
  sea.addEventListener('pointerdown', (e) => {
    if (reduce) return;
    const live = sea.querySelectorAll('.ripple');
    if (live.length > 6) live[0].remove();
    const rect = sea.getBoundingClientRect();
    const r = document.createElement('span');
    r.className = 'ripple';
    r.style.left = (e.clientX - rect.left) + 'px';
    r.style.top = (e.clientY - rect.top) + 'px';
    sea.appendChild(r);
    r.addEventListener('animationend', () => r.remove());
  });
}
