import { initTheme } from '../../src/js/theme.js';
import { signOut } from './auth.js';
import { initRouter, currentRoute, renderRoute } from './router.js';
const MENU = [
  ['dashboard', 'Dashboard'], ['profile', '个人资料'], ['projects', '项目管理'],
  ['skills', '技能管理'], ['experiences', '经历管理'], ['posts', '博客管理'],
  ['taxonomy', '分类与标签'], ['friends', '友链管理'], ['files', '图片与文件'],
  ['settings', '网站设置'], ['builds', '构建记录'],
];
function shell() {
  const app = document.querySelector('#app');
  app.innerHTML = `
    <div class="admin-layout">
      <aside class="side"><span class="brand">Guinsoo 后台</span><nav>${MENU.map(([k, label]) => `<a href="#/${k}" data-k="${k}">${label}</a>`).join('')}</nav></aside>
      <div class="main">
        <header class="topbar"><span class="muted">构建状态：P6 接入</span><button class="theme-toggle" aria-label="切换主题"><span class="knob"></span></button><button class="btn" data-signout>退出登录</button><a class="btn" href="/">返回前台</a></header>
        <div data-route-outlet></div>
      </div>
    </div>`;
  const mark = () => document.querySelectorAll('.side a').forEach((a) => a.classList.toggle('active', a.dataset.k === currentRoute()));
  window.addEventListener('hashchange', mark);
  mark();
  app.querySelector('[data-signout]').addEventListener('click', async () => { await signOut(); renderRoute(); });
}
shell();
initTheme();
initRouter();