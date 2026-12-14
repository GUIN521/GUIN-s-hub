// Theme toggle: persists preference, no flash (pre-paint snippet in HTML head sets initial).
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
  btn.addEventListener('click', () => applyTheme(currentTheme() === 'dark' ? 'light' : 'dark'));
}