// Hash-based client router for the admin SPA (static-host friendly).
// Session guard: real Supabase Auth check lands in P4/P5; until then admin is login-gated placeholder.
const routes = {
  dashboard: () => panel('Dashboard', '内容统计与最近构建状态将在 P5 接入。'),
  profile: () => panel('个人资料', 'profiles 管理将在 P5 接入。'),
  projects: () => panel('项目管理', 'projects 增删改查将在 P5 接入。'),
  skills: () => panel('技能管理', 'skills 管理将在 P5 接入。'),
  experiences: () => panel('经历管理', 'experiences 管理将在 P5 接入。'),
  posts: () => panel('博客管理', 'posts 管理与 Markdown 编辑器将在 P6 接入。'),
  taxonomy: () => panel('分类与标签', '分类/标签管理将在 P6 接入。'),
  friends: () => panel('友链管理', 'friends 管理将在 P5 接入。'),
  files: () => panel('图片与文件', 'Supabase Storage 管理将在 P5 接入。'),
  settings: () => panel('网站设置', 'site_settings 将在 P5 接入。'),
  builds: () => panel('构建记录', 'site_builds 查看将在 P6 接入。'),
};
function panel(title, note) {
  return '<section class="panel"><h2>' + title + '</h2><p class="muted">' + note + '</p></section>';
}
export function isAdmin() {
  // P4: replace with Supabase session + admin_users check (server/RLS enforced).
  return false;
}
export function currentRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  return routes[h] ? h : 'dashboard';
}
export function renderRoute() {
  const root = document.querySelector('[data-route-outlet]');
  if (!root) return;
  if (!isAdmin()) {
    root.innerHTML = '<section class="login-card"><h2>管理员登录</h2><p class="muted">Supabase Auth 将于 P4 接入；当前为骨架占位，未开放任何写操作。</p></section>';
    return;
  }
  root.innerHTML = routes[currentRoute()]();
}
export function initRouter() {
  window.addEventListener('hashchange', renderRoute);
  renderRoute();
}