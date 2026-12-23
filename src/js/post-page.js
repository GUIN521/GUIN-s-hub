// Enhance statically-rendered article: copy buttons, TOC scrollspy, external link safety.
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
        try { await navigator.clipboard.writeText(pre.innerText.replace(/^复制\n?/, '')); b.textContent = '已复制'; }
        catch { b.textContent = '复制失败'; }
        setTimeout(() => { b.textContent = '复制'; }, 1500);
      });
      pre.appendChild(b);
    });
  }

  const toc = document.querySelector('.toc');
  if (toc) {
    const links = Array.from(toc.querySelectorAll('a'));
    const heads = links.map((a) => document.getElementById((a.getAttribute('href') || '').slice(1))).filter(Boolean);
    if (heads.length) {
      const spy = () => {
        let cur = heads[0];
        for (const h of heads) if (h.getBoundingClientRect().top < 120) cur = h;
        links.forEach((a) => a.classList.toggle('on', Boolean(cur) && a.getAttribute('href') === '#' + cur.id));
      };
      document.addEventListener('scroll', spy, { passive: true });
      cleanups.push(() => document.removeEventListener('scroll', spy));
      spy();
    }
  }
}
