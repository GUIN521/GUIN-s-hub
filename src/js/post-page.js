// Enhance statically-rendered article: copy buttons, TOC scrollspy (rAF/IntersectionObserver), external link safety.
// Exported so main.js can re-run it after a PJAX swap has replaced the <main> content.
let cleanups = [];

export function initPostPage() {
  for (const fn of cleanups) { try { fn(); } catch { /* ignore */ } }
  cleanups = [];

  const body = document.querySelector('.article-body');
  if (body) {
    body.querySelectorAll('a[target="_blank"]').forEach((a) => a.setAttribute('rel', 'noopener noreferrer'));
    body.querySelectorAll('pre').forEach((pre) => {
      if (pre.querySelector(':scope > .copy-btn')) return;
      const b = document.createElement('button');
      b.className = 'copy-btn'; b.type = 'button'; b.textContent = '复制';
      b.addEventListener('click', async () => {
        const codeEl = pre.querySelector('code');
        const text = codeEl ? codeEl.textContent : pre.innerText.replace(/\n?复制$/, '');
        try { await navigator.clipboard.writeText(text || ''); b.textContent = '已复制'; }
        catch { b.textContent = '复制失败'; }
        setTimeout(() => { b.textContent = '复制'; }, 1500);
      });
      pre.appendChild(b);
    });
  }

  const toc = document.querySelector('.toc');
  if (toc) {
    const links = Array.from(toc.querySelectorAll('a'));
    const heads = links.map((a) => {
      const href = a.getAttribute('href') || '';
      return href.startsWith('#') ? document.getElementById(href.slice(1)) : null;
    }).filter(Boolean);
    if (heads.length) {
      const mark = (cur) => {
        links.forEach((a) => a.classList.toggle('on', Boolean(cur) && a.getAttribute('href') === '#' + cur.id));
      };
      let rafId = 0;
      const spy = () => {
        if (rafId) return;
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          let cur = heads[0];
          for (const h of heads) if (h.getBoundingClientRect().top < 120) cur = h;
          mark(cur);
        });
      };
      if (typeof IntersectionObserver === 'function') {
        const visible = new Set();
        const io = new IntersectionObserver((entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) visible.add(entry.target);
            else visible.delete(entry.target);
          }
          const active = heads.find((h) => visible.has(h));
          if (active) mark(active);
          else spy();
        }, { rootMargin: '-80px 0px -65% 0px', threshold: 0 });
        heads.forEach((h) => io.observe(h));
        cleanups.push(() => io.disconnect());
      }
      document.addEventListener('scroll', spy, { passive: true });
      cleanups.push(() => {
        document.removeEventListener('scroll', spy);
        if (rafId) cancelAnimationFrame(rafId);
      });
      spy();
    }
  }
}
