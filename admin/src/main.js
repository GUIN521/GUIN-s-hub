import { initTheme } from '../../src/js/theme.js';
import { signOut } from './auth.js';
import { initRouter, currentRoute, renderRoute } from './router.js';
// [route, menu label, one-line description shown on hover]
const MENU = [
  ['dashboard', '概览', '内容数量、填写顺序和最近的网站更新'],
  ['profile', '个人资料', '站名、标语、头像和自我介绍'],
  ['projects', '项目', '项目页展示的作品'],
  ['skills', '技能', '关于页的技能卡片'],
  ['experiences', '经历', '关于页的时间线'],
  ['posts', '博客文章', '写文章、发布和下架'],
  ['taxonomy', '分类与标签', '文章的分类和标签'],
  ['friends', '友链', '友链页展示的朋友的网站'],
  ['songs', '音乐', '左下角悬浮播放器里的歌曲'],
  ['files', '图片与文件', '上传图片并获取链接'],
  ['settings', '网站设置', '首页海洋坐标、页脚文字和 GitHub 图标'],
  ['builds', '更新记录', '每次网站重新生成的结果'],
];
function shell() {
  const app = document.querySelector('#app');
  app.innerHTML = `
    <div class="admin-layout">
      <aside class="side"><span class="brand">Guinsoo 后台</span><nav>${MENU.map(([k, label, desc]) => `<a href="#/${k}" data-k="${k}" title="${desc}">${label}</a>`).join('')}</nav></aside>
      <div class="main">
        <header class="topbar"><button class="theme-toggle" aria-label="切换主题"><span class="knob"></span></button><button class="btn" data-signout>退出登录</button><a class="btn" href="/">查看网站</a></header>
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
