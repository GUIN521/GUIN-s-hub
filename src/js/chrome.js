// Single source for shared nav + footer across all front pages (SSG templates reuse in P6).
const NAV = [
  ['/', '首页'], ['/about/', '关于我'], ['/works/', '项目'], ['/blog/', '博客'], ['/links/', '友链'],
];
export function renderChrome() {
  const nav = document.querySelector('[data-nav]');
  if (nav) {
    nav.className = 'nav';
    nav.innerHTML = '<div class="wrap nav-inner">' +
      '<a class="brand" href="/" data-path="/">Guinsoo</a>' +
      '<button class="nav-burger" aria-label="打开菜单" aria-expanded="false">☰</button>' +
      '<nav class="nav-links" aria-label="主导航">' +
      NAV.map(([href, label]) => '<a href="' + href + '" data-path="' + href.replace(/\/$/, '') + '">' + label + '</a>').join('') +
      '</nav><button class="theme-toggle" aria-label="切换主题"><span class="knob"></span></button>' +
      '</div>';
  }
  const foot = document.querySelector('[data-footer]');
  if (foot) {
    foot.className = 'footer';
    foot.innerHTML = '<div class="wrap footer-inner">' +
      '<span data-copyright>© <span data-year>2026</span> Guinsoo · 保留所有权利</span>' +
      '<span data-beian hidden></span>' +
      '<span>动漫元素版权归原权利人所有 · 非商用 · 侵权请联系删除</span>' +
      '<span class="socials"><span class="social-dot" title="GitHub（P4 接入）">GH</span><span class="social-dot" title="邮箱（P4 接入）">@</span></span>' +
      '</div>';
  }
}
