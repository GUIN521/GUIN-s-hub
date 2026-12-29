// P6 SSG engine: pull published data (anon key), validate, render static pages + SEO + sitemap.
// Run: node scripts/build-ssg.js  (then vite build picks up generated/ via manifest).
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { JSDOM } from 'jsdom';
import createDOMPurify from 'dompurify';
import { createRenderer } from '../src/js/markdown.js';
import { esc, safeUrl } from '../src/js/data.js';
const purify = createDOMPurify(new JSDOM('').window);
const render = createRenderer(purify);
const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
function loadEnv() {
  const env = { ...process.env };
  // Local dev has .env.local; CI/Cloudflare Pages has no .env.local but ships the
  // public anon-key values in the committed .env.production file.
  for (const name of ['.env.local', '.env.production']) {
    const p = ROOT + '/' + name;
    if (existsSync(p)) for (const line of readFileSync(p, 'utf8').split('\n')) { const l = line.replace('\r', ''); const i = l.indexOf('='); if (i > 0 && !env[l.slice(0, i)]) env[l.slice(0, i)] = l.slice(i + 1); }
  }
  return env;
}
const SAFE_SLUG = /^[\p{L}\p{N}_-]+$/u;
const SITE = 'https://losseaist.cn';
// Heading-font (Ma Shan Zheng) chunk preloads: map each page's h1 characters to their
// woff2 chunks via fonts.css unicode-ranges, so a first visit renders the brush script
// without a fallback flash. Chunk names are bound to the split — see the font folder's SOURCE.txt.
const headingChunkOf = (() => {
  const css = readFileSync(ROOT + '/src/styles/fonts.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const map = new Map();
  for (const [, body] of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    if (!/font-family:\s*["']?Ma Shan Zheng["']?/.test(body)) continue;
    const url = (body.match(/url\(['"]?([^)'"]+?)['"]?\)/) || [])[1];
    const range = (body.match(/unicode-range:\s*([^;}]+)/) || [])[1];
    if (!url || !range) continue;
    for (const part of range.split(',')) {
      const m = part.trim().match(/^U\+([0-9A-Fa-f?]+)(?:-([0-9A-Fa-f?]+))?$/);
      if (!m) continue;
      const lo = parseInt(m[1].replace(/\?/g, '0'), 16), hi = parseInt((m[2] || m[1]).replace(/\?/g, 'f'), 16);
      for (let cp = lo; cp <= hi; cp++) if (!map.has(cp)) map.set(cp, url);
    }
  }
  return map;
})();
function headingPreloads(text) {
  const seen = new Set(); const urls = [];
  for (const ch of String(text)) {
    const cp = ch.codePointAt(0);
    if (seen.has(cp)) continue;
    seen.add(cp);
    const url = headingChunkOf.get(cp);
    if (url && !urls.includes(url)) urls.push(url);
  }
  return urls.map((u) => '<link rel="preload" href="' + u + '" as="font" type="font/woff2" crossorigin />').join('');
}
function head(title, desc, canonical, extra = '', ogType = 'website', preloads = '') {
  return '<!DOCTYPE html><html lang="zh-CN" data-theme="dark"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">' +
    '<title>' + esc(title) + '</title><meta name="description" content="' + esc(desc) + '">' +
    '<link rel="canonical" href="' + esc(canonical) + '">' +
    '<meta property="og:title" content="' + esc(title) + '"><meta property="og:description" content="' + esc(desc) + '"><meta property="og:url" content="' + esc(canonical) + '"><meta property="og:type" content="' + esc(ogType) + '">' +
    '<link rel="icon" type="image/png" href="/favicon.png">' +
    preloads +
    '<script>(function(){try{var t=localStorage.getItem(\'guinsoo-theme\');if(t!==\'light\'&&t!==\'dark\')t=\'dark\';document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme=\'dark\';}})();</script>' +
    '<link rel="stylesheet" href="/src/styles/tokens.css"><link rel="stylesheet" href="/src/styles/base.css"><link rel="stylesheet" href="/src/styles/pages.css"><link rel="stylesheet" href="/src/styles/article.css">' + extra + '</head><body class="page-blog"><div data-nav></div>';
}
const tail = '<div data-footer></div><script type="module" src="/src/js/main.js"></script></body></html>';
function postPage(p, catName, tagNames, prev, next) {
  const { html, toc, words, minutes } = render(p.content_md || '');
  const canon = SITE + '/blog/' + encodeURIComponent(p.slug) + '/';
  const cover = safeUrl(p.cover_url);
  // Post h1s render in the body font (article.css sets no heading family on .article-head h1),
  // so they get no heading-font preloads — only the list/taxonomy pages need them.
  return head(p.title + ' · Guinsoo', p.excerpt || p.title, canon, '', 'article') +
    '<main class="wrap"><div class="article-layout"><article>' +
    '<header class="article-head"><div class="article-meta"><span class="chip">' + esc(catName) + '</span><span>' + esc((p.published_at || '').slice(0, 10)) + '</span><span>约 ' + words + ' 字</span><span>预计 ' + minutes + ' 分钟</span></div><h1>' + esc(p.title) + '</h1></header>' +
    (cover ? '<img src="' + esc(cover) + '" alt="" style="max-width:100%;border-radius:12px">' : '') +
    '<div class="article-body prose">' + html + '</div>' +
    '<div class="article-tags">' + tagNames.map((t) => '<span class="chip">#' + esc(t) + '</span>').join('') + '</div>' +
    '<nav class="article-nav"><span>' + (prev ? '<a href="/blog/' + esc(encodeURIComponent(prev.slug)) + '/">← ' + esc(prev.title) + '</a>' : '') + '</span><span>' + (next ? '<a href="/blog/' + esc(encodeURIComponent(next.slug)) + '/">' + esc(next.title) + ' →</a>' : '') + '</span></nav>' +
    '</article><aside class="toc"><h2>目录</h2>' + toc.map((t) => '<a class="toc-' + Number(t.depth) + '" href="#' + esc(t.id) + '">' + esc(t.text) + '</a>').join('') + '</aside></div></main>' +
    '<div data-footer></div><script type="module" src="/src/js/main.js"></script></body></html>';
}
function listPage(title, desc, canon, items, emptyMsg, opts = {}) {
  const { subHtml = '', filter = false, cats = [], tags = [], catById = {}, tagsOf = () => [] } = opts;
  const sub = subHtml ? '<p class="sub">' + subHtml + '</p>' : '';
  const cards = items.map((p) => {
    const catSlug = (catById[p.category_id] || {}).slug || '';
    const tagSlugs = tagsOf(p.id).map((t) => t.slug);
    return '<article class="card" data-item data-cat="' + esc(catSlug) + '" data-tags="' + esc(tagSlugs.join(' ')) + '">' +
      '<h3><a href="/blog/' + esc(encodeURIComponent(p.slug)) + '/">' + esc(p.title) + '</a></h3>' +
      '<p>' + esc(p.excerpt) + '</p>' +
      '<p class="meta">' + esc((p.published_at || '').slice(0, 10)) + (p.is_pinned ? ' · 置顶' : '') + '</p>' +
      '</article>';
  }).join('');
  if (filter) {
    const filterBar = '<div class="filter-bar">' +
      '<button class="chip on" data-filter-cat="">全部</button>' +
      cats.map((c) => '<button class="chip" data-filter-cat="' + esc(c.slug) + '">' + esc(c.name) + '</button>').join('') +
      '<input data-filter-search type="search" placeholder="关键词…" aria-label="搜索文章" />' +
      '</div>' +
      (tags.length ? '<div class="work-tags">' + tags.map((t) => '<a class="chip" href="/blog/tag/' + esc(encodeURIComponent(t.slug)) + '/">#' + esc(t.name) + '</a>').join('') + '</div>' : '') +
      '<p class="filter-meta">共 <span data-count>' + items.length + '</span> 篇</p>';
    return head(title, desc, canon, '', 'website', headingPreloads(title)) + '<main class="wrap"><div class="page-head"><h1>' + esc(title) + '</h1>' + sub + '</div>' +
      '<div data-filter-scope>' + filterBar +
      (items.length ? '<div class="cards">' + cards + '</div><div class="empty" data-filter-empty hidden>没有匹配的文章。</div>' : '<div class="empty" data-filter-empty>' + esc(emptyMsg) + '</div>') +
      '</div></main>' + tail;
  }
  return head(title, desc, canon, '', 'website', headingPreloads(title)) + '<main class="wrap"><div class="page-head"><h1>' + esc(title) + '</h1>' + sub + '</div>' +
    (items.length ? '<div class="cards">' + cards + '</div>' : '<div class="empty">' + esc(emptyMsg) + '</div>') +
    '</main>' + tail;
}
function taxIndexPage(title, desc, canon, kind, entries, countFn) {
  const base = kind === 'category' ? '/blog/category/' : '/blog/tag/';
  const prefix = kind === 'tag' ? '#' : '';
  const body = entries.length
    ? '<div class="cards">' + entries.map((e) => '<article class="card"><h3><a href="' + base + esc(encodeURIComponent(e.slug)) + '/">' + prefix + esc(e.name) + '</a></h3><p class="meta">共 ' + countFn(e) + ' 篇</p></article>').join('') + '</div>'
    : '<div class="empty">暂无' + (kind === 'category' ? '分类' : '标签') + '。</div>';
  return head(title, desc, canon, '', 'website', headingPreloads(title)) + '<main class="wrap"><div class="page-head"><h1>' + esc(title) + '</h1><p class="sub"><a href="/blog/">← 返回博客</a> · <a href="/blog/archive/">归档</a></p></div>' + body + '</main>' + tail;
}
export async function runSSG() {
  const env = loadEnv();
  const db = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
  const [postsR, catsR, tagsR, ptR] = await Promise.all([
    db.from('posts').select('*').eq('status', 'published').order('is_pinned', { ascending: false }).order('published_at', { ascending: false }),
    db.from('categories').select('*'), db.from('tags').select('*'), db.from('post_tags').select('*'),
  ]);
  if (postsR.error) throw postsR.error;
  const posts = postsR.data;
  const seen = new Set(); const errors = [];
  for (const p of posts) {
    if (!p.slug || !p.title) { errors.push('post missing slug/title: ' + p.id); continue; }
    if (!SAFE_SLUG.test(p.slug)) { errors.push('unsafe post slug: ' + p.slug); continue; }
    if (seen.has(p.slug)) errors.push('duplicate slug: ' + p.slug);
    seen.add(p.slug);
  }
  for (const c of catsR.data || []) if (!SAFE_SLUG.test(c.slug || '')) errors.push('unsafe category slug: ' + c.slug);
  for (const t of tagsR.data || []) if (!SAFE_SLUG.test(t.slug || '')) errors.push('unsafe tag slug: ' + t.slug);
  if (errors.length) throw new Error('SSG validation failed: ' + errors.join('; '));
  const catById = Object.fromEntries(catsR.data.map((c) => [c.id, c]));
  const tagById = Object.fromEntries(tagsR.data.map((t) => [t.id, t]));
  const tagsOf = (pid) => ptR.data.filter((x) => x.post_id === pid).map((x) => tagById[x.tag_id]).filter(Boolean);
  const out = ROOT + '/generated';
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const manifest = [];
  const outResolved = resolve(out);
  const put = (rel, html) => {
    const target = resolve(outResolved, rel);
    if (!target.startsWith(outResolved + sep)) throw new Error('unsafe output path: ' + rel);
    const dir = out + '/' + rel.split('/').slice(0, -1).join('/');
    mkdirSync(dir, { recursive: true });
    writeFileSync(target, html);
    manifest.push(rel);
  };
  posts.forEach((p, i) => {
    const cat = catById[p.category_id];
    put('blog/' + p.slug + '/index.html', postPage(p, cat ? cat.name : '未分类', tagsOf(p.id).map((t) => t.name), posts[i + 1] || null, posts[i - 1] || null));
  });
  put('blog/index.html', listPage('博客 · Guinsoo', 'Guinsoo 的技术博客：安全·CTF、编程笔记与随笔。', SITE + '/blog/', posts, '还没有已发布文章。', {
    subHtml: '<a href="/blog/archive/">归档</a> · <a href="/blog/category/">分类</a> · <a href="/blog/tag/">标签</a>',
    filter: true,
    cats: catsR.data,
    tags: tagsR.data,
    catById,
    tagsOf,
  }));
  put('blog/archive/index.html', listPage('归档 · Guinsoo', '按时间归档的文章。', SITE + '/blog/archive/', posts, '暂无归档。', {
    subHtml: '<a href="/blog/">← 返回博客</a> · <a href="/blog/category/">分类</a> · <a href="/blog/tag/">标签</a>',
    catById,
    tagsOf,
  }));
  put('blog/category/index.html', taxIndexPage('分类 · Guinsoo', '按分类浏览博客文章。', SITE + '/blog/category/', 'category', catsR.data, (c) => posts.filter((p) => p.category_id === c.id).length));
  put('blog/tag/index.html', taxIndexPage('标签 · Guinsoo', '按标签浏览博客文章。', SITE + '/blog/tag/', 'tag', tagsR.data, (t) => posts.filter((p) => tagsOf(p.id).some((x) => x.id === t.id)).length));
  for (const c of catsR.data) put('blog/category/' + c.slug + '/index.html', listPage('分类：' + c.name + ' · Guinsoo', c.name + ' 分类文章。', SITE + '/blog/category/' + encodeURIComponent(c.slug) + '/', posts.filter((p) => p.category_id === c.id), '该分类暂无文章。', {
    subHtml: '<a href="/blog/">← 返回博客</a> · <a href="/blog/category/">全部分类</a>',
    catById,
    tagsOf,
  }));
  for (const t of tagsR.data) put('blog/tag/' + t.slug + '/index.html', listPage('标签：' + t.name + ' · Guinsoo', t.name + ' 标签文章。', SITE + '/blog/tag/' + encodeURIComponent(t.slug) + '/', posts.filter((p) => tagsOf(p.id).some((x) => x.id === t.id)), '该标签暂无文章。', {
    subHtml: '<a href="/blog/">← 返回博客</a> · <a href="/blog/tag/">全部标签</a>',
    catById,
    tagsOf,
  }));
  writeFileSync(ROOT + '/public/posts-index.json', JSON.stringify(posts.map((p) => ({ slug: p.slug, title: p.title, excerpt: p.excerpt, category: (catById[p.category_id] || {}).slug || '', tags: tagsOf(p.id).map((t) => t.slug), published_at: p.published_at, is_pinned: p.is_pinned }))));
  const urls = ['/', '/about/', '/works/', '/blog/', '/blog/archive/', '/blog/category/', '/blog/tag/', '/links/', ...posts.map((p) => '/blog/' + encodeURIComponent(p.slug) + '/'), ...catsR.data.map((c) => '/blog/category/' + encodeURIComponent(c.slug) + '/'), ...tagsR.data.map((t) => '/blog/tag/' + encodeURIComponent(t.slug) + '/')];
  writeFileSync(ROOT + '/public/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls.map((u) => '<url><loc>' + esc(SITE + u) + '</loc></url>').join('') + '</urlset>');
  writeFileSync(ROOT + '/public/robots.txt', 'User-agent: *\nAllow: /\nSitemap: ' + SITE + '/sitemap.xml\n');
  writeFileSync(out + '/manifest.json', JSON.stringify(manifest));
  console.log('SSG generated ' + manifest.length + ' pages, ' + posts.length + ' posts, sitemap ' + urls.length + ' urls');
  return { pages: manifest.length, posts: posts.length };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) runSSG().catch((e) => { console.error(e.message); process.exit(1); });
