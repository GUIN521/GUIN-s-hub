// P8: wire front pages to real DB content (settings/profile/posts/experiences/skills/projects/friends).
// Markdown pipeline (marked + highlight.js + DOMPurify, ~260 kB) is lazy-loaded only when /about/ renders bio_md.
import { esc, safeUrl, getSettings, getProfile, getPostsIndex, getTable } from './data.js';
import { iconFor } from './icons.js';
import { coordsText } from './coords.js';

let _mdRendererPromise = null;
async function getMdRenderer() {
  if (!_mdRendererPromise) {
    _mdRendererPromise = Promise.all([import('dompurify'), import('./markdown.js')]).then(
      ([dp, md]) => md.createRenderer(dp.default || dp),
    );
  }
  return _mdRendererPromise;
}

// Email entries are never rendered (no contact button on the site); any other kind without an icon shows its name.
function socialHtml(socials) {
  return (socials || []).filter((s) => s && s.kind !== 'email' && s.url).map((s) => {
    const label = iconFor(s.kind) || esc(s.kind || 'link');
    const href = safeUrl(s.url);
    if (!href) return '';
    return '<a class="social-dot" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" title="' + esc(s.kind || '') + '" aria-label="' + esc(s.kind || 'link') + '">' + label + '</a>';
  }).join('');
}
export async function initFront() {
  const [settings, profile] = await Promise.all([getSettings(), getProfile()]);
  document.querySelectorAll('.socials').forEach((el) => { const h = socialHtml(settings.socials); if (h) el.innerHTML = h; });
  const cr = document.querySelector('[data-copyright]'); if (cr && settings.copyright) cr.textContent = settings.copyright;
  const be = document.querySelector('[data-beian]'); if (be) { be.textContent = settings.beian || ''; be.hidden = !settings.beian; }
  // Sea coordinates come from site_settings (key ocean_coords); the default is used when it is missing.
  const co = document.querySelector('[data-coords]'); if (co) co.textContent = coordsText(settings.ocean_coords);
  const av = document.querySelector('[data-avatar]');
  const avUrl = profile && safeUrl(profile.avatar_url);
  if (av && avUrl) av.innerHTML = '<img src="' + esc(avUrl) + '" alt="avatar" style="width:100%;height:100%;border-radius:50%;object-fit:cover">';
  const nm = document.querySelector('[data-name]'); if (nm && profile && profile.display_name) nm.textContent = profile.display_name;
  const sl = document.querySelector('[data-slogan]'); if (sl && profile && profile.slogan) sl.textContent = profile.slogan;
  const latest = document.querySelector('[data-latest]');
  if (latest) {
    const posts = (await getPostsIndex()).slice(0, 3);
    latest.innerHTML = posts.map((p) => '<article class="card"><h3><a href="/blog/' + esc(p.slug) + '/">' + esc(p.title) + '</a></h3><p>' + esc(p.excerpt) + '</p><p class="meta">' + esc((p.published_at || '').slice(0, 10)) + '</p></article>').join('');
    const em = document.querySelector('[data-latest-empty]'); if (em) em.hidden = posts.length !== 0;
  }
  const bio = document.querySelector('[data-bio]');
  if (bio && profile) {
    if (profile.bio_md) {
      const render = await getMdRenderer();
      bio.innerHTML = render(profile.bio_md).html;
    } else {
      bio.innerHTML = '<p class="muted">简介待填写。</p>';
    }
  }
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
    const projects = (await getTable('projects', 'sort')).filter((p) => p.status === 'published');
    wg.innerHTML = projects.map((p) => {
      const demo = safeUrl(p.demo_url);
      const src = safeUrl(p.source_url);
      const tags = p.tech_tags || [];
      const tagsHtml = tags.length ? '<div class="work-tags">' + tags.map((t) => '<span class="chip">' + esc(t) + '</span>').join('') + '</div>' : '';
      const linksHtml = (demo || src) ? '<div class="work-links">' + (demo ? '<a class="btn" href="' + esc(demo) + '" target="_blank" rel="noopener noreferrer">在线预览</a>' : '') + (src ? '<a class="btn" href="' + esc(src) + '" target="_blank" rel="noopener noreferrer">源码</a>' : '') + '</div>' : '';
      return '<article class="card" data-item data-cat="' + esc(p.slug) + '" data-tags="' + esc(tags.join(' ')) + '"><h3>' + esc(p.title) + '</h3><p>' + esc(p.summary) + '</p>' + tagsHtml + linksHtml + '</article>';
    }).join('');
    // Filter chips: one per technology actually used by the published projects (most used first), so every chip has matches.
    const used = new Map();
    projects.forEach((p) => (p.tech_tags || []).forEach((t) => used.set(t, (used.get(t) || 0) + 1)));
    const chipBox = document.querySelector('[data-tech-chips]');
    if (chipBox) chipBox.innerHTML = [...used.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8).map(([t]) => '<button class="chip" data-filter-tag="' + esc(t) + '">' + esc(t) + '</button>').join('');
    const scope = wg.closest('[data-filter-scope]');
    if (scope) scope.dispatchEvent(new Event('filter:refresh'));
  }
  const fr = document.querySelector('[data-friends]');
  if (fr) {
    const friends = await getTable('friends', 'sort');
    fr.innerHTML = friends.filter((f) => f.is_visible).map((f) => {
      const furl = safeUrl(f.url);
      const avatar = safeUrl(f.avatar_url);
      const initial = esc(Array.from(String(f.name || '').trim())[0] || '·');
      const name = esc(f.name);
      const desc = esc(f.description || '');
      const inner = '<span class="friend-avatar" aria-hidden="true">' + initial +
        (avatar ? '<img class="friend-avatar-img" src="' + esc(avatar) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') + '</span>' +
        '<div class="friend-text"><h3 class="friend-name">' + name + '</h3>' +
        (desc ? '<p class="friend-desc">' + desc + '</p>' : '') + '</div>';
      const body = furl
        ? '<a class="friend-link" href="' + esc(furl) + '" target="_blank" rel="noopener noreferrer">' + inner + '</a>'
        : '<div class="friend-link">' + inner + '</div>';
      return '<article class="card friend-card">' + body + '</article>';
    }).join('');
    // A broken avatar falls back to the initial letter underneath it.
    fr.querySelectorAll('.friend-avatar-img').forEach((img) => img.addEventListener('error', () => img.remove(), { once: true }));
    const fe = document.querySelector('[data-friends-empty]'); if (fe) fe.hidden = friends.some((f) => f.is_visible);
  }
}