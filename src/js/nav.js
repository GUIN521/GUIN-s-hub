// Mobile burger + route-synced sliding pill navigation.
const PILL_STORAGE_KEY = 'guinsoo-nav-pill';
const MOBILE_QUERY = '(max-width: 768px)';

function normalizePath(pathname) {
  return (pathname || '/').replace(/index\.html$/, '').replace(/\/$/, '') || '/';
}

function matchNavLink(links, pathname) {
  const path = normalizePath(pathname);
  let best = null;
  let bestLen = -1;
  for (const a of links) {
    const target = normalizePath(a.dataset.path || a.getAttribute('href') || '/');
    if (target === path) return a;
    if (target !== '/' && path.startsWith(target + '/') && target.length > bestLen) {
      best = a;
      bestLen = target.length;
    }
  }
  return best;
}

function isReducedMotion() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isMobileLayout() {
  return typeof window.matchMedia === 'function' && window.matchMedia(MOBILE_QUERY).matches;
}

function getNavigationType() {
  try {
    const entry = performance.getEntriesByType?.('navigation')?.[0];
    return entry?.type || 'navigate';
  } catch {
    return 'navigate';
  }
}

function readPillState() {
  try {
    const raw = sessionStorage.getItem(PILL_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    if (typeof data.ts !== 'number' || Date.now() - data.ts > 8000) return null;
    return data;
  } catch {
    return null;
  }
}

function writePillState(state) {
  try {
    sessionStorage.setItem(PILL_STORAGE_KEY, JSON.stringify({ ...state, ts: Date.now() }));
  } catch {
    /* ignore storage errors in private mode */
  }
}

function clearPillState() {
  try {
    sessionStorage.removeItem(PILL_STORAGE_KEY);
  } catch {
    /* ignore storage errors */
  }
}

function isSameOriginNavLink(a, e) {
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  if (a.target && a.target !== '_self') return false;
  try {
    const url = new URL(a.href, location.href);
    return url.origin === location.origin;
  } catch {
    return false;
  }
}

export function initNav() {
  const burger = document.querySelector('.nav-burger');
  const container = document.querySelector('.nav-links');
  if (!container) return;

  const pill = container.querySelector('.nav-pill');
  const links = Array.from(container.querySelectorAll('a[data-path]'));
  const brand = document.querySelector('.brand');
  let activeLink = null;
  let previewLink = null;
  let rafId = 0;

  const cancelFrame = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const applyRect = (rect, { instant = false } = {}) => {
    if (!pill || !rect || rect.w <= 0 || rect.h <= 0) {
      if (pill) pill.classList.remove('is-ready');
      return;
    }
    if (instant || isReducedMotion()) {
      pill.classList.add('is-instant');
    } else {
      pill.classList.remove('is-instant');
    }
    pill.style.width = rect.w + 'px';
    pill.style.height = rect.h + 'px';
    pill.style.transform = `translate3d(${rect.x}px, ${rect.y}px, 0)`;
    pill.classList.add('is-ready');
    if (instant || isReducedMotion()) {
      void pill.offsetWidth;
      pill.classList.remove('is-instant');
    }
  };

  const measureLink = (a) => {
    if (!a || getComputedStyle(container).display === 'none') return null;
    return {
      x: a.offsetLeft,
      y: a.offsetTop,
      w: a.offsetWidth,
      h: a.offsetHeight,
    };
  };

  const measureLivePill = () => {
    if (!pill || !pill.classList.contains('is-ready') || getComputedStyle(container).display === 'none') return null;
    const cRect = container.getBoundingClientRect();
    const pRect = pill.getBoundingClientRect();
    if (pRect.width <= 0 || pRect.height <= 0) return null;
    const borderLeft = parseFloat(getComputedStyle(container).borderLeftWidth) || 0;
    const borderTop = parseFloat(getComputedStyle(container).borderTopWidth) || 0;
    return {
      x: pRect.left - cRect.left - borderLeft,
      y: pRect.top - cRect.top - borderTop,
      w: pRect.width,
      h: pRect.height,
    };
  };

  const setActiveLink = () => {
    activeLink = matchNavLink(links, location.pathname);
    links.forEach((a) => {
      if (a === activeLink) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
      a.classList.remove('is-pill-target');
    });
    container.classList.remove('is-nav-transitioning');
    previewLink = null;
    return activeLink;
  };

  const syncPill = ({ instant = true, animateFrom = null } = {}) => {
    cancelFrame();
    const targetRect = measureLink(previewLink || activeLink);
    if (!targetRect) {
      if (pill) pill.classList.remove('is-ready');
      return;
    }
    if (animateFrom && !instant && !isReducedMotion()) {
      applyRect(animateFrom, { instant: true });
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        applyRect(targetRect, { instant: false });
      });
      return;
    }
    applyRect(targetRect, { instant });
  };

  const persistCurrentPill = (nextHref = null, existingFromPath = null) => {
    const mobile = isMobileLayout();
    const live = measureLivePill();
    const activePath = existingFromPath ?? (activeLink ? normalizePath(activeLink.dataset.path || '/') : null);
    const rect = live || (existingFromPath ? null : measureLink(activeLink));
    if (!rect && !activePath) {
      clearPillState();
      return;
    }
    const prev = readPillState();
    writePillState({
      rect: rect || prev?.rect || null,
      fromPath: activePath,
      toPath: nextHref ? normalizePath(new URL(nextHref, location.href).pathname) : (prev?.toPath || null),
      mobile,
    });
  };

  const handleLinkClick = (a, e) => {
    if (!isSameOriginNavLink(a, e)) return;
    const dest = normalizePath(new URL(a.href, location.href).pathname);
    const targetLink = matchNavLink(links, dest);
    const isSamePage = dest === normalizePath(location.pathname);

    if (targetLink && !isSamePage) {
      // Save starting geometry before sliding so fast or slow page transitions stay continuous.
      persistCurrentPill(a.href);
      previewLink = targetLink;
      container.classList.add('is-nav-transitioning');
      links.forEach((el) => el.classList.toggle('is-pill-target', el === targetLink));
      syncPill({ instant: false });
      return;
    }
    if (isSamePage && targetLink) {
      syncPill({ instant: false });
    }
    if (burger && isMobileLayout() && container.classList.contains('open')) {
      container.classList.remove('open');
      burger.setAttribute('aria-expanded', 'false');
    }
  };

  // Initialize active link and smoothly continue cross-page pill slide if appropriate.
  const navType = getNavigationType();
  const saved = readPillState();
  clearPillState();
  setActiveLink();

  const currentPath = activeLink ? normalizePath(activeLink.dataset.path || '/') : null;
  let initialFrom = null;
  if (
    saved &&
    navType !== 'reload' &&
    saved.mobile === isMobileLayout() &&
    activeLink &&
    currentPath &&
    saved.fromPath !== currentPath
  ) {
    if (saved.rect && saved.rect.w > 0 && saved.rect.h > 0) {
      initialFrom = saved.rect;
    } else if (saved.fromPath) {
      const fromLink = matchNavLink(links, saved.fromPath);
      initialFrom = measureLink(fromLink);
    }
  }

  if (initialFrom) {
    syncPill({ instant: false, animateFrom: initialFrom });
  } else {
    syncPill({ instant: true });
  }

  // Click feedback + cross-page continuity.
  links.forEach((a) => {
    a.addEventListener('click', (e) => handleLinkClick(a, e));
  });
  if (brand) {
    brand.addEventListener('click', (e) => handleLinkClick(brand, e));
  }

  // Mobile burger menu toggle.
  if (burger) {
    burger.addEventListener('click', () => {
      const open = container.classList.toggle('open');
      burger.setAttribute('aria-expanded', String(open));
      if (open) syncPill({ instant: true });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && container.classList.contains('open')) {
        container.classList.remove('open');
        burger.setAttribute('aria-expanded', 'false');
        burger.focus();
      }
    });
  }

  // Keep pill aligned on route history changes (bfcache restore, back/forward, hash changes).
  window.addEventListener('pageshow', (e) => {
    if (burger && container.classList.contains('open') && e.persisted) {
      container.classList.remove('open');
      burger.setAttribute('aria-expanded', 'false');
    }
    if (e.persisted) {
      setActiveLink();
      syncPill({ instant: false });
    }
  });
  window.addEventListener('popstate', () => {
    setActiveLink();
    syncPill({ instant: false });
  });
  // PJAX swaps the main content without reloading: reconcile the active link and pill.
  window.addEventListener('guinsoo:pjax', () => {
    setActiveLink();
    syncPill({ instant: false });
    if (burger && container.classList.contains('open')) {
      container.classList.remove('open');
      burger.setAttribute('aria-expanded', 'false');
    }
  });
  window.addEventListener('pagehide', () => {
    const fromPath = activeLink ? normalizePath(activeLink.dataset.path || '/') : null;
    if (previewLink) {
      const live = measureLivePill();
      if (live) persistCurrentPill(previewLink.href, fromPath);
    } else {
      persistCurrentPill();
    }
  });

  // Re-measure on real size changes or font loading so pill width always matches actual text width.
  let lastMobile = isMobileLayout();
  let lastW = container.clientWidth;
  let lastH = container.clientHeight;
  const handleResize = () => {
    const mobile = isMobileLayout();
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (mobile === lastMobile && w === lastW && h === lastH) return;
    lastMobile = mobile;
    lastW = w;
    lastH = h;
    if (!mobile && container.classList.contains('open')) {
      container.classList.remove('open');
      if (burger) burger.setAttribute('aria-expanded', 'false');
    }
    syncPill({ instant: true });
  };
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);
    links.forEach((a) => ro.observe(a));
  }
  window.addEventListener('resize', handleResize, { passive: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (!rafId) syncPill({ instant: true });
    }).catch(() => {});
  }

  // Scroll progress hairline pinned to bottom of sticky nav (GPU scaleX only).
  const progressBar = document.querySelector('.nav-progress');
  if (progressBar) {
    let pRaf = 0;
    const updateProgress = () => {
      pRaf = 0;
      const doc = document.documentElement;
      const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
      if (maxScroll < 80) {
        progressBar.style.setProperty('--scroll-progress', '0');
        progressBar.classList.remove('is-active');
        return;
      }
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      progressBar.style.setProperty('--scroll-progress', ratio.toFixed(4));
      progressBar.classList.toggle('is-active', window.scrollY > 4);
    };
    const scheduleProgress = () => {
      if (!pRaf) pRaf = requestAnimationFrame(updateProgress);
    };
    window.addEventListener('scroll', scheduleProgress, { passive: true });
    window.addEventListener('resize', scheduleProgress, { passive: true });
    window.addEventListener('guinsoo:pjax', () => requestAnimationFrame(updateProgress));
    updateProgress();
  }
}
