import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

class Element {
  constructor(tag = 'div', dataset = {}, kindText = '') {
    this.tagName = tag.toUpperCase();
    this.dataset = { ...dataset };
    this.children = [];
    this.attrs = {};
    this.listeners = {};
    this.hidden = false;
    this.disabled = false;
    this.value = '';
    this.textContent = '';
    this.id = '';
    this.scrolled = 0;
    this._kindText = kindText;
  }
  querySelector(sel) {
    if (sel === '.product-kind' && this._kindText) {
      return { textContent: this._kindText };
    }
    return null;
  }
  append(...nodes) {
    for (const node of nodes) {
      const idx = this.children.indexOf(node);
      if (idx >= 0) this.children.splice(idx, 1);
      this.children.push(node);
    }
  }
  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  getAttribute(k) {
    return this.attrs[k] ?? null;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ||= []).push(fn);
  }
  dispatch(type) {
    for (const fn of this.listeners[type] || []) fn({ target: this });
  }
  scrollIntoView() {
    this.scrolled += 1;
  }
}

function runMonthlyFixture({ count = 25, search = '', withSubcategory = true } = {}) {
  const grid = new Element('div');
  const kinds = ['스킨케어', '건강식품', '상의'];
  for (let i = 0; i < count; i++) {
    const kind = i < 12 ? kinds[0] : i < 20 ? kinds[1] : kinds[2];
    const item = new Element(
      'div',
      {
        order: String(i),
        price: String((count - i) * 1000),
        discount: String(((i * 7) % 50) + 5)
      },
      kind
    );
    item.hidden = i >= 10;
    grid.append(item);
  }
  const select = new Element('select');
  select.value = 'registered';
  const sub = withSubcategory ? new Element('select') : null;
  const note = new Element('span');
  note.hidden = true;
  const summary = new Element('p');
  const pagination = new Element('nav');
  const monthFilter = new Element('div');

  const nodes = new Map([
    ['.deal-grid', grid],
    ['#monthly-sort', select],
    ['#monthly-sort-note', note],
    ['#monthly-results', summary],
    ['#monthly-pagination', pagination],
    ['.month-filter', monthFilter]
  ]);
  if (sub) nodes.set('#monthly-subcategories', sub);

  let currentUrl = '/monthly/' + search;
  const historyCalls = [];
  const winListeners = {};
  const docEvents = [];

  const locationObj = {
    get pathname() { return currentUrl.split('?')[0]; },
    get search() { const i = currentUrl.indexOf('?'); return i >= 0 ? currentUrl.slice(i) : ''; }
  };

  const sandbox = {
    document: {
      querySelector: sel => nodes.get(sel) || null,
      createElement: tag => new Element(tag),
      dispatchEvent: ev => docEvents.push(ev.type)
    },
    window: {
      addEventListener: (type, fn) => { (winListeners[type] ||= []).push(fn); }
    },
    location: locationObj,
    history: {
      state: {},
      pushState: (_s, _t, url) => { currentUrl = url; historyCalls.push(['push', url]); },
      replaceState: (_s, _t, url) => { currentUrl = url; historyCalls.push(['replace', url]); }
    },
    URLSearchParams,
    Event: class { constructor(type) { this.type = type; } }
  };

  const script = fs.readFileSync('monthly-catalog.js', 'utf8');
  vm.runInNewContext(script, sandbox);

  const visibleOrders = () => grid.children.filter(c => !c.hidden).map(c => Number(c.dataset.order));
  const pageButtons = () => pagination.children.map(c => ({
    tag: c.tagName,
    text: c.textContent,
    disabled: c.disabled,
    current: c.getAttribute('aria-current'),
    el: c
  }));

  return {
    grid,
    select,
    sub,
    note,
    summary,
    pagination,
    monthFilter,
    visibleOrders,
    pageButtons,
    docEvents,
    historyCalls,
    url: () => currentUrl,
    popstate: (url) => {
      currentUrl = url;
      for (const fn of winListeners.popstate || []) fn();
    }
  };
}

test('monthly pagination shows 10 items per page and navigates pages cleanly', () => {
  const f = runMonthlyFixture({ count: 25 });
  assert.deepEqual(f.visibleOrders(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(f.summary.textContent, '25개 상품 중 1–10개 표시');
  assert.equal(f.pagination.hidden, false);

  const btns1 = f.pageButtons();
  assert.deepEqual(btns1.map(b => b.text), ['‹', '1', '2', '3', '›']);
  assert.equal(btns1[0].disabled, true);
  assert.equal(btns1[1].current, 'page');
  assert.equal(btns1[4].disabled, false);

  // Move to page 2
  btns1.find(b => b.text === '2').el.onclick();
  assert.deepEqual(f.visibleOrders(), [10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  assert.equal(f.summary.textContent, '25개 상품 중 11–20개 표시');
  assert.equal(f.url(), '/monthly/?page=2');
  assert.equal(f.monthFilter.scrolled, 1);

  // Move to page 3 (last page with 5 items)
  f.pageButtons().find(b => b.text === '›').el.onclick();
  assert.deepEqual(f.visibleOrders(), [20, 21, 22, 23, 24]);
  assert.equal(f.summary.textContent, '25개 상품 중 21–25개 표시');
  assert.equal(f.url(), '/monthly/?page=3');
  assert.equal(f.pageButtons().find(b => b.text === '›').disabled, true);
});

test('subcategory filter combines with 10-item pagination and resets page to 1', () => {
  const f = runMonthlyFixture({ count: 25, search: '?page=3' });
  assert.deepEqual(f.sub.children.map(o => o.textContent), ['전체 25', '건강식품 8', '상의 5', '스킨케어 12']);

  // Select 스킨케어 (12 items -> 2 pages: 10 + 2)
  f.sub.value = '스킨케어';
  f.sub.dispatch('change');
  assert.equal(f.summary.textContent, '스킨케어 · 12개 상품 중 1–10개 표시');
  assert.deepEqual(f.visibleOrders(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(f.pagination.hidden, false);
  assert.deepEqual(f.pageButtons().map(b => b.text), ['‹', '1', '2', '›']);

  f.pageButtons().find(b => b.text === '2').el.onclick();
  assert.deepEqual(f.visibleOrders(), [10, 11]);
  assert.equal(f.summary.textContent, '스킨케어 · 12개 상품 중 11–12개 표시');

  // Select 건강식품 (8 items -> 1 page, pagination hidden)
  f.sub.value = '건강식품';
  f.sub.dispatch('change');
  assert.equal(f.summary.textContent, '건강식품 · 8개 상품 중 1–8개 표시');
  assert.deepEqual(f.visibleOrders(), [12, 13, 14, 15, 16, 17, 18, 19]);
  assert.equal(f.pagination.hidden, true);
});

test('changing sort resets to page 1 and displays sorted 10-item slice', () => {
  const f = runMonthlyFixture({ count: 25, search: '?page=2', withSubcategory: false });
  assert.deepEqual(f.visibleOrders(), [10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);

  f.select.value = 'price-low';
  f.select.dispatch('change');
  assert.equal(f.url(), '/monthly/?sort=price-low');
  assert.equal(f.summary.textContent, '25개 상품 중 1–10개 표시');
  assert.deepEqual(f.visibleOrders(), [24, 23, 22, 21, 20, 19, 18, 17, 16, 15]);
  assert.equal(f.note.hidden, true);

  f.select.value = 'sales';
  f.select.dispatch('change');
  assert.equal(f.note.hidden, false);
});

test('popstate restores subcategory, sort and page from URL', () => {
  const f = runMonthlyFixture({ count: 25 });
  f.popstate('/monthly/?subcategory=%EC%8A%A4%ED%82%A8%EC%BC%80%EC%96%B4&sort=price-low&page=2');
  assert.equal(f.sub.value, '스킨케어');
  assert.equal(f.select.value, 'price-low');
  assert.equal(f.summary.textContent, '스킨케어 · 12개 상품 중 11–12개 표시');
  assert.deepEqual(f.visibleOrders(), [1, 0]);
});

test('97 monthly items render 10 pages with ellipsis like product catalog', () => {
  const f = runMonthlyFixture({ count: 97 });
  assert.equal(f.summary.textContent, '97개 상품 중 1–10개 표시');
  assert.deepEqual(f.pageButtons().map(b => b.text), ['‹', '1', '2', '3', '4', '…', '10', '›']);

  f.pageButtons().find(b => b.text === '10').el.onclick();
  assert.equal(f.summary.textContent, '97개 상품 중 91–97개 표시');
  assert.equal(f.visibleOrders().length, 7);
  assert.deepEqual(f.pageButtons().map(b => b.text), ['‹', '1', '…', '7', '8', '9', '10', '›']);
});

test('built monthly HTML includes subcategory filter, Coupang ad, initial 10 visible items, pagination nav, and module script', () => {
  const html = fs.readFileSync('dist/client/monthly/index.html', 'utf8');
  assert.match(html, /id="monthly-subcategories"/);
  assert.match(html, /class="home-coupang-ad px-month-ad"/);
  assert.match(html, /id="monthly-results"[^>]*>97개 상품 중 1–10개 표시<\/p>/);
  assert.match(html, /<nav id="monthly-pagination" class="product-pagination" aria-label="할인 상품 페이지"><\/nav>/);
  assert.match(html, /<script src="\/monthly-catalog\.js" type="module"><\/script>/);
  const allShells = [...html.matchAll(/<div class="product-card-shell"([^>]*)>/g)];
  assert.equal(allShells.length, 97);
  const visibleCount = allShells.filter(m => !/\bhidden\b/.test(m[1])).length;
  assert.equal(visibleCount, 10);

  const novHtml = fs.readFileSync('dist/client/monthly/2026-11/index.html', 'utf8');
  assert.match(novHtml, /id="monthly-results"[^>]*>63개 상품 중 1–10개 표시<\/p>/);
  assert.match(novHtml, /<nav id="monthly-pagination" class="product-pagination" aria-label="할인 상품 페이지"><\/nav>/);

  const octHtml = fs.readFileSync('dist/client/monthly/2026-10/index.html', 'utf8');
  assert.match(octHtml, /id="monthly-results"[^>]*>47개 상품 중 1–10개 표시<\/p>/);

  const sepHtml = fs.readFileSync('dist/client/monthly/2026-09/index.html', 'utf8');
  assert.doesNotMatch(sepHtml, /id="monthly-pagination"/);
  assert.doesNotMatch(sepHtml, /monthly-catalog\.js/);
});
