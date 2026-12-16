(() => {
  const grid = document.querySelector('.deal-grid');
  if (!grid) return;
  const select = document.querySelector('#monthly-sort');
  const sub = document.querySelector('#monthly-subcategories');
  const note = document.querySelector('#monthly-sort-note');
  const summary = document.querySelector('#monthly-results');
  const pagination = document.querySelector('#monthly-pagination');
  const scrollTarget = document.querySelector('.month-filter') || document.querySelector('.sort-bar') || grid;
  const items = [...grid.children];
  if (!items.length) return;

  grid.id = 'monthly-items';
  const PAGE_SIZE = 10;
  const VALID_SORTS = ['registered', 'price-low', 'price-high', 'discount', 'sales'];
  let page = 1;

  const labels = new Map(items.map(el => [el, el.querySelector('.product-kind')?.textContent.trim() || '기타']));
  const counts = new Map();
  for (const label of labels.values()) counts.set(label, (counts.get(label) || 0) + 1);

  if (sub) {
    sub.replaceChildren();
    const createOption = (text, value) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = text;
      return option;
    };
    sub.append(createOption(`전체 ${items.length.toLocaleString('ko-KR')}`, ''));
    for (const [label, count] of [...counts].sort(([a], [b]) => (a === '기타' ? 1 : b === '기타' ? -1 : a.localeCompare(b, 'ko-KR')))) {
      sub.append(createOption(`${label} ${count.toLocaleString('ko-KR')}`, label));
    }
  }

  function sortItems(list, mode) {
    const number = (node, key) => {
      const value = node.dataset[key];
      return value === '' || value === undefined ? null : Number(value);
    };
    return [...list].sort((a, b) => {
      const order = Number(a.dataset.order) - Number(b.dataset.order);
      if (mode === 'registered') return order;
      const key = mode.startsWith('price-') ? 'price' : 'discount';
      const av = number(a, key);
      const bv = number(b, key);
      if (av === null) return bv === null ? order : 1;
      if (bv === null) return -1;
      return (mode === 'price-low' ? av - bv : bv - av) || order;
    });
  }

  function syncUrl(push = true) {
    const params = new URLSearchParams();
    if (sub && sub.value) params.set('subcategory', sub.value);
    if (select && select.value !== 'registered') params.set('sort', select.value);
    if (page > 1) params.set('page', String(page));
    const url = location.pathname + (params.size ? '?' + params.toString() : '');
    if (window.pxNavigation) window.pxNavigation.commitView(url, { replace: !push });
    else if (history && (push ? history.pushState : history.replaceState)) {
      history[push ? 'pushState' : 'replaceState']({ ...history.state }, '', url);
    }
  }

  function restoreView() {
    const params = new URLSearchParams(location.search);
    if (sub) {
      const requestedSub = params.get('subcategory') || '';
      sub.value = requestedSub && counts.has(requestedSub) ? requestedSub : '';
    }
    if (select) {
      const requestedSort = params.get('sort');
      select.value = VALID_SORTS.includes(requestedSort) ? requestedSort : 'registered';
    }
    page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);
  }

  function render() {
    const selectedSub = sub ? sub.value : '';
    const filtered = selectedSub ? items.filter(el => labels.get(el) === selectedSub) : items;
    const mode = select ? select.value : 'registered';
    const sorted = sortItems(filtered, mode);
    const pages = Math.ceil(sorted.length / PAGE_SIZE);
    page = Math.max(1, Math.min(page, pages || 1));

    const start = (page - 1) * PAGE_SIZE;
    const end = Math.min(page * PAGE_SIZE, sorted.length);
    const shown = sorted.slice(start, end);
    shown.forEach(item => {
      item.hidden = false;
    });
    grid.replaceChildren(...shown);

    if (note && select) note.hidden = select.value !== 'sales';
    if (summary) {
      summary.textContent = sorted.length
        ? `${selectedSub ? selectedSub + ' · ' : ''}${sorted.length.toLocaleString('ko-KR')}개 상품 중 ${start + 1}–${end}개 표시`
        : '표시할 상품이 없습니다';
    }

    if (pagination) {
      pagination.hidden = pages <= 1;
      pagination.replaceChildren();
      if (pages > 1) {
        function button(label, target, disabled) {
          const el = document.createElement('button');
          el.type = 'button';
          el.textContent = label;
          el.disabled = disabled;
          el.setAttribute('aria-label', label === '‹' ? '이전 페이지' : label === '›' ? '다음 페이지' : `${label}페이지`);
          if (target === page && /^\d+$/.test(label)) el.setAttribute('aria-current', 'page');
          el.onclick = () => {
            page = target;
            syncUrl(true);
            render();
            scrollTarget.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
          };
          pagination.append(el);
        }

        button('‹', page - 1, page === 1);
        const visible = pages <= 7
          ? Array.from({ length: pages }, (_, i) => i + 1)
          : [...new Set([
              1,
              pages,
              page - 1,
              page,
              page + 1,
              ...(page <= 3 ? [2, 3, 4] : page >= pages - 2 ? [pages - 3, pages - 2, pages - 1] : [])
            ])].filter(i => i >= 1 && i <= pages).sort((a, b) => a - b);

        visible.forEach((i, idx) => {
          if (idx && i - visible[idx - 1] > 1) {
            const dots = document.createElement('span');
            dots.textContent = '…';
            pagination.append(dots);
          }
          button(String(i), i, false);
        });
        button('›', page + 1, page === pages);
      }
    }

    document.dispatchEvent(new Event('px-catalog-rendered'));
  }

  restoreView();
  render();

  if (sub) {
    sub.addEventListener('change', () => {
      page = 1;
      syncUrl(true);
      render();
    });
  }

  if (select) {
    select.addEventListener('change', () => {
      page = 1;
      syncUrl(true);
      render();
    });
  }

  window.addEventListener?.('popstate', () => {
    restoreView();
    render();
  });
})();
