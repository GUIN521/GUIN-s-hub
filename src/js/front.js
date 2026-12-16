// P8: wire front pages to real DB content (settings/profile/posts/experiences/skills/projects/friends).
import DOMPurify from 'dompurify';
import { createRenderer } from './markdown.js';
import { esc, getSettings, getProfile, getPostsIndex, getTable } from './data.js';
const render = createRenderer(DOMPurify);
function socialHtml(socials) {
  return (socials || []).filter((s) => s.url).map((s) => {
    const label = s.kind === 'github' ? 'GH' : s.kind === 'email' ? '@' : esc(s.kind || 'link');
    const href = s.kind === 'email' ? 'mailto:' + s.url : s.url;
    return '<a class="social-dot" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" title="' + esc(s.kind || '') + '">' + label + '</a>';
  }).join('');
}
export async function initFront() {
  const [settings, profile] = await Promise.all([getSettings(), getProfile()]);
  document.querySelectorAll('.socials').forEach((el) => { const h = socialHtml(settings.socials); if (h) el.innerHTML = h; });
  const cr = document.querySelector('[data-copyright]'); if (cr && settings.copyright) cr.textContent = settings.copyright;
  const be = document.querySelector('[data-beian]'); if (be) { be.textContent = settings.beian || ''; be.hidden = !settings.beian; }
  const av = document.querySelector('[data-avatar]'); if (av && profile && profile.avatar_url) av.innerHTML = '<img src="' + esc(profile.avatar_url) + '" alt="avatar" style="width:100%;height:100%;border-radius:50%;object-fit:cover">';
  const nm = document.querySelector('[data-name]'); if (nm && profile && profile.display_name) nm.textContent = profile.display_name;
  const sl = document.querySelector('[data-slogan]'); if (sl && profile && profile.slogan) sl.textContent = profile.slogan;
  const latest = document.querySelector('[data-latest]');
  if (latest) {
    const posts = (await getPostsIndex()).slice(0, 3);
    latest.innerHTML = posts.map((p) => '<article class="card"><h3><a href="/blog/' + esc(p.slug) + '/">' + esc(p.title) + '</a></h3><p>' + esc(p.excerpt) + '</p><p class="meta">' + esc((p.published_at || '').slice(0, 10)) + '</p></article>').join('');
    const em = document.querySelector('[data-latest-empty]'); if (em) em.hidden = posts.length !== 0;
  }
  const bio = document.querySelector('[data-bio]');
  if (bio && profile) bio.innerHTML = profile.bio_md ? render(profile.bio_md).html : '<p class="muted">简介待填写。</p>';
  const tl = document.querySelector('[data-timeline]');
  if (tl) {
    const ex = await getTable('experiences', 'sort');
    tl.innerHTML = ex.map((e) => '<li><span class="when">' + esc(e.start_date || '') + '</span><h3>' + esc(e.title) + '</h3><p>' + esc(e.description) + '</p></li>').join('') || '<li><p class="muted">经历待填写。</p></li>';
  }
  const sk = document.querySelector('[data-skills]');
  if (sk) {
    const skills = await getTable('skills', 'sort');
    const groups = {};
    skills.forEach((s) => { (groups[s.category] = groups[s.category] || []).push(s); });
    sk.innerHTML = Object.entries(groups).map(([g, list]) => '<div class="card"><h3>' + esc(g) + '</h3><div class="work-tags">' + list.map((s) => '<span class="chip">' + esc(s.name) + ' · ' + esc(s.level) + '</span>').join('') + '</div></div>').join('') || '<div class="empty">技能待填写。</div>';
  }
  const wg = document.querySelector('[data-works-grid]');
  if (wg) {
    const projects = await getTable('projects', 'sort');
    wg.innerHTML = projects.filter((p) => p.status === 'published').map((p) => '<article class="card" data-item data-cat="' + esc(p.slug) + '" data-tags="' + esc((p.tech_tags || []).join(' ')) + '"><div class="work-cover">' + esc((p.title || 'G')[0]) + '</div><h3>' + esc(p.title) + '</h3><p>' + esc(p.summary) + '</p><div class="work-tags">' + (p.tech_tags || []).map((t) => '<span class="chip">' + esc(t) + '</span>').join('') + '</div><div class="work-links">' + (p.demo_url ? '<a class="btn" href="' + esc(p.demo_url) + '" target="_blank" rel="noopener noreferrer">在线预览</a>' : '') + (p.source_url ? '<a class="btn" href="' + esc(p.source_url) + '" target="_blank" rel="noopener noreferrer">源码</a>' : '') + '</div></article>').join('');
  }
  const fr = document.querySelector('[data-friends]');
  if (fr) {
    const friends = await getTable('friends', 'sort');
    fr.innerHTML = friends.filter((f) => f.is_visible).map((f) => '<article class="card"><h3>' + esc(f.name) + '</h3><p>' + esc(f.description) + '</p><div class="work-links"><a class="btn" href="' + esc(f.url) + '" target="_blank" rel="noopener noreferrer">去串门 →</a></div></article>').join('');
    const fe = document.querySelector('[data-friends-empty]'); if (fe) fe.hidden = friends.some((f) => f.is_visible);
    const ap = document.querySelector('[data-apply]'); if (ap && settings.friend_apply) ap.textContent = settings.friend_apply;
  }
}