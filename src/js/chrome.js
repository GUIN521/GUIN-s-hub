// Single source for shared nav + footer across all front pages (SSG templates reuse it too).
import { GITHUB_ICON } from './icons.js';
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
      '<span class="nav-pill" aria-hidden="true"></span>' +
      NAV.map(([href, label]) => '<a href="' + href + '" data-path="' + (href === '/' ? '/' : href.replace(/\/$/, '')) + '">' + label + '</a>').join('') +
      '</nav><button class="theme-toggle" aria-label="切换主题"><span class="knob"></span></button>' +
      '</div><span class="nav-progress" aria-hidden="true"></span>';
  }
  const foot = document.querySelector('[data-footer]');
  if (foot) {
    foot.className = 'footer';
    foot.innerHTML = '<div class="wrap footer-inner">' +
      '<span data-copyright>© <span data-year>2026</span> Guinsoo · 保留所有权利</span>' +
      '<span data-beian hidden></span>' +
      '<span>动漫元素版权归原权利人所有 · 非商用 · 侵权请联系删除</span>' +
      '<span class="socials"><a class="social-dot" href="https://github.com/GUIN521" target="_blank" rel="noopener noreferrer" title="GitHub" aria-label="GitHub">' + GITHUB_ICON + '</a></span>' +
      '</div>';
  }
}
