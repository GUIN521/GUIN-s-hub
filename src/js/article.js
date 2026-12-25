// Mount a rendered article: body, TOC scrollspy, code copy, external-link safety, meta stats.
import { createRenderer } from './markdown.js';
import { esc } from './data.js';
export function mountArticle({ meta, md }, purify) {
  const render = createRenderer(purify);
  const { html, toc, words, minutes } = render(md);
  const body = document.querySelector('[data-article-body]');
  if (body) {
    body.innerHTML = html;
    body.querySelectorAll('a[target="_blank"]').forEach((a) => a.setAttribute('rel', 'noopener noreferrer'));
    body.querySelectorAll('pre').forEach((pre) => {
      const btn = document.createElement('button');
      btn.className = 'copy-btn'; btn.type = 'button'; btn.textContent = '复制';
      btn.addEventListener('click', async () => {
        const codeEl = pre.querySelector('code');
        const text = codeEl ? codeEl.textContent : pre.innerText.replace(/\n?复制$/, '');
        try { await navigator.clipboard.writeText(text || ''); btn.textContent = '已复制'; }
        catch { btn.textContent = '复制失败'; }
        setTimeout(() => { btn.textContent = '复制'; }, 1500);
      });
      pre.appendChild(btn);
    });
  }
  const tocEl = document.querySelector('[data-toc]');
  if (tocEl) {
    tocEl.innerHTML = '<h2>目录</h2>' + toc.map((t) => '<a class="toc-' + Number(t.depth) + '" href="#' + esc(t.id) + '">' + esc(t.text) + '</a>').join('');
    const links = Array.from(tocEl.querySelectorAll('a'));
    const heads = toc.map((t) => document.getElementById(t.id)).filter(Boolean);
    const spy = () => {
      let cur = heads[0];
      for (const h of heads) if (h.getBoundingClientRect().top < 120) cur = h;
      links.forEach((a) => a.classList.toggle('on', cur && a.getAttribute('href') === '#' + cur.id));
    };
    document.addEventListener('scroll', spy, { passive: true });
    spy();
  }
  const set = (sel, val) => { const el = document.querySelector(sel); if (el) el.textContent = val; };
  set('[data-title]', meta.title);
  set('[data-cat]', meta.category);
  set('[data-date]', meta.date);
  set('[data-words]', '约 ' + words + ' 字');
  set('[data-minutes]', '预计 ' + minutes + ' 分钟');
  const tags = document.querySelector('[data-tags]');
  if (tags) tags.innerHTML = (meta.tags || []).map((t) => '<span class="chip">#' + esc(t) + '</span>').join('');
  const fixture = document.querySelector('[data-fixture-note]');
  if (fixture) fixture.hidden = !meta.fixture;
}