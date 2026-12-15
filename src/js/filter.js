// Pure client-side instant filtering (category / tag / keyword) for static lists.
export function initFilters() {
  document.querySelectorAll('[data-filter-scope]').forEach((scope) => {
    const items = Array.from(scope.querySelectorAll('[data-item]'));
    const chips = Array.from(scope.querySelectorAll('[data-filter-cat],[data-filter-tag]'));
    const search = scope.querySelector('[data-filter-search]');
    const count = scope.querySelector('[data-count]');
    let cat = '', tag = '', q = '';
    const apply = () => {
      let n = 0;
      items.forEach((it) => {
        const okCat = !cat || (it.dataset.cat || '') === cat;
        const okTag = !tag || (it.dataset.tags || '').split(' ').includes(tag);
        const okQ = !q || (it.textContent || '').toLowerCase().includes(q);
        const show = okCat && okTag && okQ;
        it.hidden = !show;
        if (show) n++;
      });
      if (count) count.textContent = String(n);
      const empty = scope.querySelector('[data-filter-empty]');
      if (empty) empty.hidden = n !== 0;
    };
    chips.forEach((c) => c.addEventListener('click', () => {
      const isCat = c.hasAttribute('data-filter-cat');
      const val = isCat ? c.dataset.filterCat : c.dataset.filterTag;
      const active = c.classList.contains('on');
      chips.forEach((o) => { if ((isCat ? o.hasAttribute('data-filter-cat') : o.hasAttribute('data-filter-tag'))) o.classList.remove('on'); });
      if (isCat) cat = active ? '' : val; else tag = active ? '' : val;
      if (!active) c.classList.add('on');
      apply();
    }));
    if (search) search.addEventListener('input', () => { q = search.value.trim().toLowerCase(); apply(); });
    apply();
  });
}