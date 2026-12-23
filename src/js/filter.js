// Pure client-side instant filtering (category / tag / keyword) for static lists.
// Chips may be added after page load (e.g. technology chips rendered from database content), so clicks are delegated.
export function initFilters() {
  document.querySelectorAll('[data-filter-scope]').forEach((scope) => {
    if (scope.dataset.filterReady === '1') return;
    scope.dataset.filterReady = '1';
    const chips = () => Array.from(scope.querySelectorAll('[data-filter-cat],[data-filter-tag]'));
    let cat = '', tag = '', q = '';
    const apply = () => {
      const items = Array.from(scope.querySelectorAll('[data-item]'));
      let n = 0;
      items.forEach((it) => {
        const okCat = !cat || (it.dataset.cat || '') === cat;
        const okTag = !tag || (it.dataset.tags || '').split(' ').includes(tag);
        const okQ = !q || (it.textContent || '').toLowerCase().includes(q);
        const show = okCat && okTag && okQ;
        it.hidden = !show;
        if (show) n++;
      });
      const count = scope.querySelector('[data-count]');
      if (count) count.textContent = String(n);
      const empty = scope.querySelector('[data-filter-empty]');
      if (empty) empty.hidden = n !== 0 || !items.length;
    };
    // Reflect the current filters on the chips: "全部" (empty category) is on when nothing is selected.
    const sync = () => chips().forEach((o) => {
      const isCat = o.hasAttribute('data-filter-cat');
      const v = isCat ? o.dataset.filterCat : o.dataset.filterTag;
      o.classList.toggle('on', isCat && !v ? !cat && !tag : !!v && (isCat ? cat : tag) === v);
    });
    scope.addEventListener('click', (e) => {
      const c = e.target.closest('[data-filter-cat],[data-filter-tag]');
      if (!c) return;
      const isCat = c.hasAttribute('data-filter-cat');
      const val = isCat ? c.dataset.filterCat : c.dataset.filterTag;
      if (isCat && !val) { cat = ''; tag = ''; q = ''; if (search) search.value = ''; }
      else if (isCat) cat = cat === val ? '' : val;
      else tag = tag === val ? '' : val;
      sync(); apply();
    });
    const search = scope.querySelector('[data-filter-search]');
    if (search) search.addEventListener('input', () => { q = search.value.trim().toLowerCase(); apply(); });
    // The list is rendered asynchronously (database content); re-count once it arrives.
    scope.addEventListener('filter:refresh', () => { sync(); apply(); });
    sync(); apply();
  });
}
