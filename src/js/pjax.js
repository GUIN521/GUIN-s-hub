// In-site PJAX router: fetches the next HTML, swaps the content layer inside
// <body> (the <main> area and page-level ornaments), keeps the persistent nav,
// footer and music player DOM alive, updates title + URL via history.pushState.
// Any failure falls back to a real navigation, so the site still works without JS.

// Exclude dev admin route; production admin routes opt out via data-no-pjax or missing <main> fallback.
const EXCLUDED_PREFIXES = ['/admin'];

function isExcludedPath(pathname) {
  return EXCLUDED_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'));
}

function looksLikeAsset(pathname) {
  const last = pathname.split('/').pop() || '';
  return last.includes('.') && !/\.html?$/i.test(last);
}

export function initPjax(onEnhance) {
  if (!('fetch' in window) || !window.history || typeof DOMParser === 'undefined') return;
  const supportsViewTransition = typeof document.startViewTransition === 'function';
  const reduceMotion = () => Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  let currentPath = location.pathname + location.search;
  let seq = 0;
  let navigating = false;
  let scrollTimer = 0;

  // ----- in-memory page cache, shared by hover prefetch and click navigation -----
  const PAGE_TTL = 60_000;
  const PAGE_LIMIT = 24;
  const pageCache = new Map(); // key -> { html, at }
  const pageRequests = new Map(); // key -> Promise<string>

  function cacheKey(url) {
    return url.origin + url.pathname + url.search;
  }

  function getCachedPage(url) {
    const key = cacheKey(url);
    const hit = pageCache.get(key);
    if (!hit) return null;
    if (Date.now() - hit.at > PAGE_TTL) {
      pageCache.delete(key);
      return null;
    }
    return hit.html;
  }

  function fetchPage(url) {
    const key = cacheKey(url);
    const cached = getCachedPage(url);
    if (cached !== null) return Promise.resolve(cached);
    if (pageRequests.has(key)) return pageRequests.get(key);
    const request = fetch(url.href, {
      credentials: 'same-origin',
      headers: { 'X-PJAX': '1', Accept: 'text/html' },
    })
      .then((response) => {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.text();
      })
      .then((html) => {
        pageCache.delete(key);
        pageCache.set(key, { html, at: Date.now() });
        while (pageCache.size > PAGE_LIMIT) pageCache.delete(pageCache.keys().next().value);
        return html;
      })
      .finally(() => { pageRequests.delete(key); });
    pageRequests.set(key, request);
    request.catch(() => {}); // hover prefetch is best-effort; a click retries
    return request;
  }

  try { history.scrollRestoration = 'manual'; } catch { /* ignore */ }

  function rememberScroll() {
    try {
      const prev = history.state && typeof history.state === 'object' ? history.state : {};
      history.replaceState({ ...prev, __pjaxScroll: window.scrollY }, '');
    } catch { /* ignore */ }
  }
  rememberScroll();

  window.addEventListener('scroll', () => {
    if (navigating) return;
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(rememberScroll, 160);
  }, { passive: true });

  function scrollToHash(hash) {
    let id = hash.replace(/^#/, '');
    try { id = decodeURIComponent(id); } catch { /* keep raw */ }
    if (!id) return;
    const target = document.getElementById(id);
    if (target) target.scrollIntoView({ block: 'start' });
  }

  // Only same-origin pages go through the PJAX router. Returns a URL or null.
  function getPjaxUrl(link) {
    if (!link) return null;
    if (link.hasAttribute('download')) return null;
    if (link.target && link.target !== '_self') return null;
    if (link.closest('[data-no-pjax]')) return null;
    const rel = (link.getAttribute('rel') || '').toLowerCase().split(/\s+/);
    if (rel.includes('external')) return null;
    let url;
    try { url = new URL(link.href, location.href); } catch { return null; }
    if (url.origin !== location.origin) return null;
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (isExcludedPath(url.pathname) || looksLikeAsset(url.pathname)) return null;
    return url;
  }

  function prefetchLink(link) {
    const url = getPjaxUrl(link);
    if (!url) return;
    if (url.pathname + url.search === location.pathname + location.search) return;
    fetchPage(url).catch(() => { /* failed prefetches stay silent; a click retries */ });
  }

  // Hover prefetch. Delegated pointerenter/pointerover covers nav links and
  // article cards, including cards that are rendered after a PJAX swap.
  function onPrefetchPointer(event) {
    if (event.pointerType === 'touch') return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const link = target.closest('a[href]');
    if (link) { prefetchLink(link); return; }
    const card = target.closest('article.card');
    if (card) card.querySelectorAll('a[href]').forEach(prefetchLink);
  }
  document.addEventListener('pointerover', onPrefetchPointer, { passive: true });
  document.addEventListener('pointerenter', onPrefetchPointer, { capture: true, passive: true });
  // Keyboard users get the same head start when tabbing onto a link.
  document.addEventListener('focusin', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target) prefetchLink(target.closest('a[href]'));
  });

  // Make the stylesheet set match the fetched document so CSS is present on the first frame.
  async function syncStyles(doc, url) {
    const wanted = new Map();
    for (const link of doc.querySelectorAll('link[rel~="stylesheet"][href]')) {
      try { wanted.set(new URL(link.getAttribute('href'), url).href, link); } catch { /* ignore */ }
    }
    if (!wanted.size) return;
    const current = new Map();
    for (const link of document.querySelectorAll('link[rel~="stylesheet"][href]')) {
      try { current.set(link.href, link); } catch { /* ignore */ }
    }
    const waits = [];
    for (const [href, source] of wanted) {
      if (current.has(href)) continue;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      if (source.media) link.media = source.media;
      waits.push(new Promise((resolve) => {
        const done = () => resolve();
        link.addEventListener('load', done, { once: true });
        link.addEventListener('error', done, { once: true });
        setTimeout(done, 1200);
        document.head.appendChild(link);
      }));
    }
    await Promise.all(waits);
    for (const [href, link] of current) {
      if (!wanted.has(href)) link.remove();
    }
  }

  function syncMeta(doc, url) {
    if (doc.title) document.title = doc.title;
    const selector = 'meta[name="description"], meta[property^="og:"]';
    document.head.querySelectorAll(selector).forEach((n) => n.remove());
    doc.head.querySelectorAll(selector).forEach((n) => document.head.appendChild(document.importNode(n, true)));
    const nextCanonical = doc.head.querySelector('link[rel="canonical"]');
    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (nextCanonical) {
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.rel = 'canonical';
        document.head.appendChild(canonical);
      }
      try { canonical.href = new URL(nextCanonical.getAttribute('href') || '', url).href; } catch { /* ignore */ }
    } else if (canonical) {
      canonical.remove();
    }
  }

  // The only thing that changes for the visitor is the content layer; the nav and
  // footer nodes are moved into the new body in the same positions (same DOM nodes,
  // same event listeners), and the music player node is appended at the end.
  function applyDocument(doc, url) {
    const body = document.body;
    const nextBody = doc.body;
    const nav = body.querySelector(':scope > [data-nav]');
    const footer = body.querySelector(':scope > [data-footer]');
    const player = document.getElementById('music-player');
    // Runtime-created fixed layers marked data-pjax-persist opt out of the swap.
    const persistent = Array.from(body.children).filter((el) => el.hasAttribute('data-pjax-persist'));
    const fragment = document.createDocumentFragment();
    for (const node of Array.from(nextBody.children)) {
      if (node.tagName === 'SCRIPT' || node.tagName === 'NOSCRIPT' || node.tagName === 'TEMPLATE') continue;
      if (node.hasAttribute('data-pjax-persist')) continue;
      if (node.hasAttribute('data-nav')) { if (nav) fragment.appendChild(nav); continue; }
      if (node.hasAttribute('data-footer')) { if (footer) fragment.appendChild(footer); continue; }
      if (node.id === 'music-player') continue;
      fragment.appendChild(document.importNode(node, true));
    }
    for (const node of persistent) fragment.appendChild(node);
    if (player) fragment.appendChild(player);
    body.className = nextBody.className;
    body.replaceChildren(fragment);
    syncMeta(doc, url);
  }

  async function commit(doc, url, opts, mySeq) {
    let applied = false;
    const run = async () => {
      if (mySeq !== seq) return; // stale: a newer navigation already took over
      await syncStyles(doc, url);
      if (applied || mySeq !== seq) return; // re-check after the stylesheet wait: never overwrite the newer page
      applyDocument(doc, url);
      applied = true;
      if (opts.push) {
        try { history.pushState({ __pjaxScroll: 0 }, '', url.href); } catch { /* ignore */ }
      }
      currentPath = url.pathname + url.search;
      if (opts.fromPop) {
        const y = Number(opts.scroll);
        window.scrollTo({ top: Number.isFinite(y) ? y : 0, behavior: 'instant' });
      } else {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
      if (url.hash) requestAnimationFrame(() => scrollToHash(url.hash));
      try { window.dispatchEvent(new CustomEvent('guinsoo:pjax', { detail: { url: url.href } })); } catch { /* ignore */ }
      try { if (typeof onEnhance === 'function') onEnhance({ doc, url }); } catch (error) { console.error(error); }
    };
    if (supportsViewTransition && !reduceMotion()) {
      try {
        const vt = document.startViewTransition(run);
        // An interrupted transition rejects both `ready` and `finished`; commit uses neither,
        // so silence them to avoid unhandled promise rejections in the console.
        vt.ready.catch(() => {});
        vt.finished.catch(() => {});
        await vt.updateCallbackDone;
        return;
      } catch (error) {
        if (applied || mySeq !== seq) return;
        console.warn('PJAX: view transition unavailable, swapping without it.', error);
      }
    }
    await run();
  }

  async function load(url, opts) {
    const mySeq = ++seq;
    navigating = true;
    try {
      const html = await fetchPage(url);
      if (mySeq !== seq) return;
      const doc = new DOMParser().parseFromString(html, 'text/html');
      if (!doc.querySelector('main')) throw new Error('PJAX target has no <main>');
      await commit(doc, url, opts, mySeq);
      if (mySeq === seq) navigating = false;
    } catch (error) {
      if (mySeq !== seq) return;
      navigating = false;
      pageCache.delete(cacheKey(url));
      if (opts.push) location.assign(url.href);
      else location.reload();
    }
  }

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target : null;
    const link = target ? target.closest('a[href]') : null;
    if (!link) return;
    const url = getPjaxUrl(link);
    if (!url) return;

    if (url.pathname + url.search === location.pathname + location.search) {
      if (url.hash) return; // same-page anchor: native scroll + history entry
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
      return;
    }

    event.preventDefault();
    rememberScroll(); // keep this entry's scroll offset for the back button
    load(url, { push: true, scroll: 0 });
  });

  window.addEventListener('popstate', (event) => {
    const url = new URL(location.href);
    if (url.pathname + url.search === currentPath) {
      if (url.hash) scrollToHash(url.hash);
      else {
        const y = event.state && Number(event.state.__pjaxScroll);
        window.scrollTo({ top: Number.isFinite(y) ? y : 0, behavior: 'instant' });
      }
      return;
    }
    const saved = event.state && typeof event.state.__pjaxScroll === 'number' ? event.state.__pjaxScroll : 0;
    load(url, { push: false, fromPop: true, scroll: saved });
  });
}