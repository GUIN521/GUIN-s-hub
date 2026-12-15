import { guard, signIn } from './auth.js';
import { esc, toast } from './crud.js';
import { renderDashboard } from './views/dashboard.js';
import { renderSettings } from './views/settings.js';
import { renderProfile } from './views/profile.js';
import { renderProjects } from './views/projects.js';
import { renderSkills } from './views/skills.js';
import { renderExperiences } from './views/experiences.js';
import { renderFriends } from './views/friends.js';
import { renderFiles } from './views/files.js';
import { renderBuilds } from './views/builds.js';
import { renderPosts } from './views/posts.js';
import { renderTaxonomy } from './views/taxonomy.js';
const placeholder = (title, note) => async (out) => { out.innerHTML = '<section class="panel"><h2>' + title + '</h2><p class="muted">' + note + '</p></section>'; };
const routes = {
  dashboard: renderDashboard, settings: renderSettings, profile: renderProfile,
  projects: renderProjects,
  skills: renderSkills,
  experiences: renderExperiences,
  posts: renderPosts,
  taxonomy: renderTaxonomy,
  friends: renderFriends,
  files: renderFiles,
  builds: renderBuilds,
};
export function currentRoute() { const h = location.hash.replace(/^#\/?/, ''); return routes[h] ? h : 'dashboard'; }
function loginView(out, reason) {
  out.innerHTML = '<section class="login-card"><h2>管理员登录</h2>' +
    (reason === 'not-admin' ? '<p class="muted">该账号不在管理员白名单。</p>' : '') +
    '<form data-login><label class="field"><span>邮箱</span><input name="email" type="email" required></label>' +
    '<label class="field"><span>密码</span><input name="password" type="password" required></label>' +
    '<button class="btn" type="submit">登录</button></form></section>';
  out.querySelector('[data-login]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const r = await signIn(fd.get('email'), fd.get('password'));
    if (r.error) toast('登录失败：' + r.error.message, 'err'); else renderRoute();
  });
}
export async function renderRoute() {
  const out = document.querySelector('[data-route-outlet]');
  if (!out) return;
  const g = await guard();
  if (!g.ok) { loginView(out, g.reason); return; }
  const fn = routes[currentRoute()] || routes.dashboard;
  out.innerHTML = '<p class="muted">加载中…</p>';
  try { await fn(out); } catch (e) { out.innerHTML = '<section class="panel"><h2>出错</h2><p class="muted">' + esc(e.message) + '</p></section>'; }
}
export function initRouter() { window.addEventListener('hashchange', renderRoute); renderRoute(); }