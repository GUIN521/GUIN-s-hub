// Shared admin UX: escape, toast, confirm dialog, loading.
export function esc(s) { return String(s ?? '').split('&').join('&amp;').split('<').join('&lt;').split('>').join('&gt;').split('"').join('&quot;').split("'").join('&#39;'); }
export function toast(msg, kind = 'ok') {
  let box = document.querySelector('.toast-box');
  if (!box) { box = document.createElement('div'); box.className = 'toast-box'; document.body.appendChild(box); }
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), kind === 'err' ? 6000 : 3000);
}
export function confirmDialog(message) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><p>' + esc(message) + '</p><div class="modal-actions"><button class="btn" data-no>取消</button><button class="btn danger" data-yes>确认</button></div></div>';
    document.body.appendChild(wrap);
    const done = (v) => { wrap.remove(); resolve(v); };
    wrap.querySelector('[data-no]').onclick = () => done(false);
    wrap.querySelector('[data-yes]').onclick = () => done(true);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) done(false); });
  });
}
export function loading(out) { out.innerHTML = '<p class="muted">加载中…</p>'; }
export function fail(out, e) { out.innerHTML = '<section class="panel"><h2>出错</h2><p class="muted">' + esc(e && e.message ? e.message : e) + '</p></section>'; }