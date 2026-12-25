// Global floating music player. Created once per document by main.js; PJAX keeps
// this DOM (and its <audio> object) alive, so playback continues across pages.
import { getTable, safeUrl, esc } from './data.js';

const STATE_KEY = 'guinsoo-music-state';
const POS_KEY = 'guinsoo-music-pos';
const DRAG_THRESHOLD = 5;
const EDGE_MARGIN = 16;
const DEFAULT_STATE = { collapsed: true, volume: 0.65 };

const ICONS = {
  play: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M8 5.2v13.6L19 12z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>',
  prev: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M7 5v14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M19 5v14L9 12z" fill="currentColor"/></svg>',
  next: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M17 5v14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5 5v14l10-7z" fill="currentColor"/></svg>',
  volume: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M4 9.5h3.2L12 5.5v13L7.2 14.5H4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  mute: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M4 9.5h3.2L12 5.5v13L7.2 14.5H4z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  minimize: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M6 12h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  discard: '<span class="mp-disc" aria-hidden="true">♪</span>',
};

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
const pad2 = (n) => String(n).padStart(2, '0');
const fmtTime = (sec) => {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  return m + ':' + pad2(Math.floor(sec % 60));
};

function readJSON(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}
function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode / quota */ }
}
function removeKey(key) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}

export function initPlayer() {
  if (document.getElementById('music-player')) return;

  // ----- saved UI state (volume + collapsed only; muted ALWAYS resets to true on refresh) -----
  const rawState = readJSON(STATE_KEY);
  const state = { ...DEFAULT_STATE };
  if (rawState && typeof rawState === 'object') {
    if (typeof rawState.collapsed === 'boolean') state.collapsed = rawState.collapsed;
    if (typeof rawState.volume === 'number' && Number.isFinite(rawState.volume)) state.volume = clamp(rawState.volume, 0, 1);
  }
  const saveState = () => writeJSON(STATE_KEY, { collapsed: state.collapsed, volume: state.volume });

  // ----- DOM (created once; never part of the swapped <main>) -----
  const root = document.createElement('div');
  root.id = 'music-player';
  root.className = 'music-player' + (state.collapsed ? ' is-collapsed' : '');
  root.setAttribute('aria-label', '音乐播放器');
  root.dataset.playing = 'false';
  root.innerHTML = [
    '<button class="mp-toggle" type="button" aria-label="展开音乐播放器" aria-expanded="' + String(!state.collapsed) + '" aria-controls="mp-panel" data-tip="音乐播放器">',
      '<span class="mp-disc" aria-hidden="true">♪</span>',
    '</button>',
    '<div class="mp-panel" id="mp-panel">',
      '<div class="mp-top">',
        '<span class="mp-grip" aria-hidden="true" title="按住这里拖动，双击回到左下角">⋮⋮</span>',
        '<span class="mp-art" data-mp-art><span class="mp-disc" aria-hidden="true">♪</span></span>',
        '<span class="mp-meta">',
          '<span class="mp-title" data-mp-title>加载中…</span>',
          '<span class="mp-artist" data-mp-artist hidden></span>',
        '</span>',
        '<button class="mp-btn mp-collapse" type="button" data-mp-action="collapse" aria-label="收起播放器" title="收起">' + ICONS.minimize + '</button>',
      '</div>',
      '<div class="mp-progress">',
        '<span class="mp-time" data-mp-current>0:00</span>',
        '<input class="mp-range mp-seek" type="range" min="0" max="1000" step="1" value="0" aria-label="播放进度" disabled>',
        '<span class="mp-time" data-mp-duration>0:00</span>',
      '</div>',
      '<div class="mp-bottom">',
        '<div class="mp-transport">',
          '<button class="mp-btn" type="button" data-mp-action="prev" aria-label="上一首" title="上一首" disabled>' + ICONS.prev + '</button>',
          '<button class="mp-btn mp-play" type="button" data-mp-action="play" aria-label="播放" title="播放" disabled>' + ICONS.play + '</button>',
          '<button class="mp-btn" type="button" data-mp-action="next" aria-label="下一首" title="下一首" disabled>' + ICONS.next + '</button>',
        '</div>',
        '<div class="mp-volume">',
          '<button class="mp-btn" type="button" data-mp-action="mute" aria-label="取消静音" title="取消静音" disabled>' + ICONS.mute + '</button>',
          '<input class="mp-range mp-vol" type="range" min="0" max="1" step="0.01" value="' + state.volume + '" aria-label="音量" disabled>',
        '</div>',
      '</div>',
    '</div>',
  ].join('');
  document.body.appendChild(root);

  const $ = (sel) => root.querySelector(sel);
  const btn = (action) => root.querySelector('[data-mp-action="' + action + '"]');
  const toggle = $('.mp-toggle');
  const titleEl = $('[data-mp-title]');
  const artistEl = $('[data-mp-artist]');
  const artEl = $('[data-mp-art]');
  const curEl = $('[data-mp-current]');
  const durEl = $('[data-mp-duration]');
  const seek = $('.mp-seek');
  const volEl = $('.mp-vol');
  const playBtn = btn('play');
  const prevBtn = btn('prev');
  const nextBtn = btn('next');
  const muteBtn = btn('mute');
  const collapseBtn = btn('collapse');

  // ----- audio object (detached from the DOM so it survives body re-renders) -----
  const audio = new Audio();
  audio.preload = 'metadata';
  audio.volume = state.volume;
  audio.muted = true; // ALWAYS default muted on every page load; never autoplay

  let tracks = [];
  let index = 0;

  const setControlsEnabled = (on) => {
    [prevBtn, playBtn, nextBtn, muteBtn, seek, volEl].forEach((el) => { el.disabled = !on; });
  };

  function renderPlay() {
    const playing = !audio.paused && !audio.ended;
    root.dataset.playing = playing ? 'true' : 'false';
    playBtn.innerHTML = playing ? ICONS.pause : ICONS.play;
    playBtn.setAttribute('aria-label', playing ? '暂停' : '播放');
    playBtn.title = playing ? '暂停' : '播放';
  }

  function renderVolume() {
    const level = audio.muted ? 0 : audio.volume;
    volEl.value = String(level);
    volEl.style.setProperty('--mp-pct', Math.round(level * 100) + '%');
    const off = audio.muted || audio.volume === 0;
    muteBtn.innerHTML = off ? ICONS.mute : ICONS.volume;
    muteBtn.setAttribute('aria-label', off ? '取消静音' : '静音');
    muteBtn.title = off ? '取消静音' : '静音';
  }

  function renderTime() {
    const d = Number.isFinite(audio.duration) ? audio.duration : 0;
    const c = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    curEl.textContent = fmtTime(c);
    durEl.textContent = fmtTime(d);
    const pct = d > 0 ? clamp(c / d, 0, 1) : 0;
    seek.value = String(Math.round(pct * 1000));
    seek.style.setProperty('--mp-pct', (pct * 100).toFixed(1) + '%');
  }

  function setEmpty() {
    root.dataset.empty = 'true';
    titleEl.textContent = '暂无歌曲';
    artistEl.textContent = '在后台「音乐」里添加';
    artistEl.hidden = false;
    artEl.innerHTML = ICONS.discard;
    toggle.setAttribute('data-tip', '音乐播放器 · 暂无歌曲');
    toggle.setAttribute('aria-label', '展开音乐播放器：暂无歌曲');
    setControlsEnabled(false);
    renderTime();
  }

  function showTrack(i) {
    if (!tracks.length) return;
    index = ((i % tracks.length) + tracks.length) % tracks.length;
    const t = tracks[index];
    root.dataset.error = 'false';
    titleEl.textContent = t.title;
    artistEl.textContent = t.artist || '';
    artistEl.hidden = !t.artist;
    const tip = t.artist ? t.title + ' · ' + t.artist : t.title;
    toggle.setAttribute('data-tip', tip);
    toggle.setAttribute('aria-label', '展开音乐播放器：' + tip);

    const cover = safeUrl(t.cover_url);
    if (cover) {
      artEl.innerHTML = '<img alt="" draggable="false" src="' + esc(cover) + '">';
      const img = artEl.querySelector('img');
      if (img) img.addEventListener('error', () => { artEl.innerHTML = ICONS.discard; }, { once: true });
    } else {
      artEl.innerHTML = ICONS.discard;
    }

    let absolute = t.audio_url;
    try { absolute = new URL(t.audio_url, location.href).href; } catch { /* keep raw */ }
    if (audio.src !== absolute) {
      audio.src = t.audio_url;
      try { audio.load(); } catch { /* ignore */ }
    }
    renderTime();
  }

  function selectTrack(i, autoplay) {
    if (!tracks.length) return;
    showTrack(i);
    if (autoplay) audio.play().catch(() => {});
  }

  async function togglePlay() {
    if (!tracks.length) return;
    if (audio.paused) {
      // First deliberate play in this session: unmute and start playback.
      if (audio.muted || audio.volume === 0) {
        if (audio.volume === 0) audio.volume = 0.65;
        audio.muted = false;
        state.volume = audio.volume;
        saveState();
        renderVolume();
      }
      root.dataset.error = 'false';
      try { await audio.play(); } catch { renderPlay(); }
    } else {
      audio.pause();
    }
  }

  // ----- audio events -----
  audio.addEventListener('play', () => { root.dataset.error = 'false'; renderPlay(); });
  audio.addEventListener('pause', renderPlay);
  audio.addEventListener('error', () => {
    root.dataset.error = 'true';
    root.dataset.playing = 'false';
    const cur = tracks[index];
    const name = cur ? cur.title : '音频';
    titleEl.textContent = name;
    artistEl.textContent = '加载失败，请重试或切换下一首';
    artistEl.hidden = false;
    toggle.setAttribute('data-tip', name + ' · 加载失败');
    renderPlay();
  });
  audio.addEventListener('ended', () => {
    if (!tracks.length) return;
    if (tracks.length > 1) selectTrack(index + 1, true);
    else { try { audio.currentTime = 0; audio.play().catch(() => {}); } catch { /* ignore */ } }
  });
  audio.addEventListener('timeupdate', renderTime);
  audio.addEventListener('loadedmetadata', renderTime);
  audio.addEventListener('durationchange', renderTime);
  audio.addEventListener('volumechange', () => {
    state.volume = audio.volume;
    saveState();
    renderVolume();
  });

  // ----- control events -----
  toggle.addEventListener('click', () => setCollapsed(false));
  collapseBtn.addEventListener('click', () => setCollapsed(true));
  playBtn.addEventListener('click', togglePlay);
  prevBtn.addEventListener('click', () => selectTrack(index - 1, !audio.paused));
  nextBtn.addEventListener('click', () => selectTrack(index + 1, !audio.paused));
  muteBtn.addEventListener('click', () => {
    if (audio.muted && audio.volume === 0) audio.volume = 0.65;
    audio.muted = !audio.muted;
  });
  volEl.addEventListener('input', () => {
    const v = clamp(Number(volEl.value) || 0, 0, 1);
    audio.volume = v;
    audio.muted = v === 0;
    // volumechange updates state/renderVolume
  });
  seek.addEventListener('input', () => {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const t = (Number(seek.value) / 1000) * audio.duration;
    if (Number.isFinite(t)) audio.currentTime = t;
    curEl.textContent = fmtTime(t);
    seek.style.setProperty('--mp-pct', (Number(seek.value) / 10).toFixed(1) + '%');
  });

  // ----- collapsed / expanded (remembered in localStorage) -----
  function setCollapsed(collapsed) {
    state.collapsed = collapsed;
    root.classList.toggle('is-collapsed', collapsed);
    toggle.setAttribute('aria-expanded', String(!collapsed));
    saveState();
    requestAnimationFrame(() => { if (pos) { clampPos(); savePos(); } });
  }

  // ----- free dragging with rAF + translate3d + magnetic edge snap -----
  let pos = readPos();
  let drag = null;
  let dragRaf = 0;
  let dragDelta = { x: 0, y: 0 };
  let snapTimer = 0;
  let suppressClickUntil = 0;

  function viewportSize() {
    return { w: document.documentElement.clientWidth, h: window.innerHeight };
  }
  function clampPos() {
    if (!pos) return;
    const r = root.getBoundingClientRect();
    const v = viewportSize();
    const nx = clamp(pos.x, 0, Math.max(0, v.w - r.width));
    const ny = clamp(pos.y, 0, Math.max(0, v.h - r.height));
    if (nx !== pos.x || ny !== pos.y) { pos = { x: nx, y: ny }; writePos(); }
  }
  function writePos() {
    if (!pos) return;
    root.style.left = pos.x + 'px';
    root.style.top = pos.y + 'px';
    root.style.bottom = 'auto';
    root.style.right = 'auto';
    root.style.transform = '';
  }
  function savePos() { if (pos) writeJSON(POS_KEY, pos); }
  function clearSnap() {
    if (snapTimer) { clearTimeout(snapTimer); snapTimer = 0; }
    root.classList.remove('is-snapping');
    root.style.transform = '';
  }
  function resetPos() {
    clearSnap();
    pos = null;
    removeKey(POS_KEY);
    root.style.left = '';
    root.style.top = '';
    root.style.bottom = '';
    root.style.right = '';
    root.style.transform = '';
  }
  function readPos() {
    const raw = readJSON(POS_KEY);
    if (!raw || typeof raw !== 'object') return null;
    const x = Number(raw.x), y = Number(raw.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) { removeKey(POS_KEY); return null; }
    return { x, y };
  }

  function snapToEdge(curX, curY, width, height) {
    const v = viewportSize();
    const maxLeft = Math.max(0, v.w - width);
    const maxTop = Math.max(0, v.h - height);
    const marginX = Math.min(EDGE_MARGIN, maxLeft / 2);
    const center = curX + width / 2;
    const targetX = center < v.w / 2 ? marginX : Math.max(0, v.w - width - marginX);
    const targetY = clamp(curY, Math.min(EDGE_MARGIN, maxTop), Math.max(0, maxTop - Math.min(EDGE_MARGIN, maxTop)));
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    pos = { x: targetX, y: targetY };
    savePos();
    if (reduce || (Math.abs(targetX - curX) < 1 && Math.abs(targetY - curY) < 1)) {
      clearSnap();
      writePos();
      return;
    }
    const baseLeft = drag ? drag.left : curX;
    const baseTop = drag ? drag.top : curY;
    root.classList.add('is-snapping');
    root.style.transform = `translate3d(${targetX - baseLeft}px, ${targetY - baseTop}px, 0)`;
    if (snapTimer) clearTimeout(snapTimer);
    snapTimer = setTimeout(() => {
      snapTimer = 0;
      root.classList.remove('is-snapping');
      writePos();
    }, 300);
  }

  function applyDragFrame() {
    dragRaf = 0;
    if (!drag || !drag.moved) return;
    root.style.transform = `translate3d(${dragDelta.x}px, ${dragDelta.y}px, 0)`;
  }

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.button !== 0 && e.pointerType !== 'touch') return;
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    if (target.closest('input, a, select, textarea')) return;
    if (!state.collapsed && target.closest('button')) return;
    if (state.collapsed && !target.closest('.mp-toggle')) return;
    clearSnap();
    const r = root.getBoundingClientRect();
    dragDelta = { x: 0, y: 0 };
    drag = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY,
      left: r.left, top: r.top, width: r.width, height: r.height, moved: false };
  }
  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      drag.moved = true;
      pos = { x: drag.left, y: drag.top };
      writePos();
      root.classList.add('is-dragging');
      try { root.setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ }
    }
    e.preventDefault();
    const v = viewportSize();
    const clampedX = clamp(drag.left + dx, 0, Math.max(0, v.w - drag.width));
    const clampedY = clamp(drag.top + dy, 0, Math.max(0, v.h - drag.height));
    dragDelta.x = clampedX - drag.left;
    dragDelta.y = clampedY - drag.top;
    if (!dragRaf) dragRaf = requestAnimationFrame(applyDragFrame);
  }
  function onPointerUp(e) {
    if (!drag || (e && e.pointerId !== drag.pointerId)) return;
    if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
    const active = drag;
    const moved = active.moved;
    root.classList.remove('is-dragging');
    try { root.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    if (moved) {
      const curX = active.left + dragDelta.x;
      const curY = active.top + dragDelta.y;
      snapToEdge(curX, curY, active.width, active.height);
      suppressClickUntil = Date.now() + 350; // a drag must never trigger a click
    }
    drag = null;
  }

  root.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  root.addEventListener('lostpointercapture', (e) => { if (drag) onPointerUp(e); });
  root.addEventListener('click', (e) => {
    if (Date.now() < suppressClickUntil) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickUntil = 0;
    }
  }, true);
  root.addEventListener('dragstart', (e) => e.preventDefault());
  // Reset position ONLY when double-clicking the drag grip handle (never on transport buttons).
  root.addEventListener('dblclick', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target || !target.closest('.mp-grip')) return;
    resetPos();
  });

  // Restore a previous drag position; invalid/off-screen values self-heal.
  if (pos) {
    writePos();
    clampPos();
    savePos();
  }

  window.addEventListener('resize', () => {
    if (!pos) return;
    const before = pos.x + ',' + pos.y;
    clampPos();
    if (pos.x + ',' + pos.y !== before) savePos();
  }, { passive: true });

  // ----- load visible songs from Supabase (RLS returns only is_visible rows) -----
  (async () => {
    let rows = [];
    try { rows = await getTable('songs', 'sort'); } catch { /* table missing / offline */ }
    tracks = (rows || [])
      .filter((r) => r && r.title && r.is_visible !== false && safeUrl(r.audio_url))
      .map((r) => ({
        id: r.id, title: r.title, artist: r.artist || '',
        audio_url: safeUrl(r.audio_url), cover_url: r.cover_url || '',
      }));
    if (!tracks.length) { setEmpty(); return; }
    root.dataset.empty = 'false';
    setControlsEnabled(true);
    renderVolume();
    showTrack(0);
    renderPlay();
    renderTime();
  })();

  // Initial UI mirror of saved state (before/without songs).
  renderVolume();
  renderPlay();
  renderTime();
}
