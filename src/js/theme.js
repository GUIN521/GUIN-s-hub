// Theme toggle: persists preference, no flash (pre-paint snippet in HTML head sets initial).
// Uses View Transitions circular reveal from the toggle button when supported.
const KEY = 'guinsoo-theme';
export function currentTheme() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}
export function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem(KEY, t); } catch { /* private mode */ }
  const btn = document.querySelector('.theme-toggle');
  if (btn) btn.setAttribute('aria-label', t === 'dark' ? '切换到浅色模式' : '切换到深色模式');
}
export function initTheme() {
  const btn = document.querySelector('.theme-toggle');
  if (!btn) return;
  applyTheme(currentTheme());
  btn.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    const reduce = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (typeof document.startViewTransition !== 'function' || reduce) {
      applyTheme(next);
      return;
    }
    const r = btn.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const endRadius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const root = document.documentElement;
    root.dataset.themeTransition = 'circle';
    let vt;
    try {
      vt = document.startViewTransition(() => applyTheme(next));
    } catch {
      delete root.dataset.themeTransition;
      applyTheme(next);
      return;
    }
    vt.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 460,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    }).catch(() => {});
    // Cleanup must run even when the transition is skipped (newer ViewTransition), and the
    // rejection that comes with skipping must not surface as an unhandled promise rejection.
    vt.finished.finally(() => { delete root.dataset.themeTransition; }).catch(() => {});
  });
}