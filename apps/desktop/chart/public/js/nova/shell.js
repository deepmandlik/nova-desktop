// The chart inside the Nova app's tabs. The app draws the tab bar; this page draws what one tab shows: the
// charts with Nova's panel on the left and the lists on the right, or one market page (screener, heatmap, ...)
// over the whole room. Each chart tab keeps its own charts.
import { t } from '../i18n.js';
import { $, esc, store } from '../util.js';

export const IN_TABS = new URLSearchParams(globalThis.location?.search ?? '').get('tab') === '1';
const KEEP = 40; // how many tabs' charts are remembered

/** Layouts that are ready to use: [name, what it holds, shape, [timeframe, what it is for] of each chart]. */
export const READY = {
  entry: ['Big picture to entry', '1W, 1D, 1h and 15m', '4', [['1W', 'The big picture'], ['1D', 'The trend'], ['1h', 'The setup'], ['15m', 'The entry']]],
  day: ['Day trading', '1h, 15m and 5m', '3', [['1h', 'The trend'], ['15m', 'The setup'], ['5m', 'The entry']]],
  long: ['Long term', '1W and 1D', '2v', [['1W', 'The big picture'], ['1D', 'The trend']]],
  watch: ['My watchlist', '6 stocks, all on 1D', '6', []],
};
const SHAPES = ['1', '2v', '2h', '3', '4', '6', '8'];

/** The note of chart i in a ready layout: only while it still shows the timeframe it was made for. */
export const noteOf = (ready, i, tf) => { const x = READY[ready]?.[3][i]; return x && x[0] === tf ? x[1] : ''; };
/** What a ready layout shows: the same stock on each timeframe, or the first stocks of the watchlist. */
export function readyCharts(id, symbol, list) {
  const [, , , steps] = READY[id];
  return id === 'watch' ? [...new Set([symbol, ...list])].slice(0, 6).map((s) => ({ symbol: s, tf: '1D' })) : steps.map(([tf]) => ({ symbol, tf }));
}
/** The newest tabs, so closed ones do not pile up. */
export const prune = (spaces, keep = KEEP) => Object.fromEntries(Object.entries(spaces).sort(([, a], [, b]) => (b.at ?? 0) - (a.at ?? 0)).slice(0, keep));
export const fullSymbol = (s) => (s.includes(':') ? s : `YAHOO:${s}`);
const isTicker = (s) => /^[A-Z0-9^][A-Z0-9.^=:&-]*$/.test(s);

const I = (d) => `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const CROSS = I('M6 6l12 12M18 6L6 18');
const RAIL = [
  ['watchlist', 'Watchlist', 'M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01'], ['markets', 'Markets', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18'],
  ['trade', 'Trade', 'M4 7h11l-3-3M20 17H9l3 3'], ['accounts', 'Accounts', 'M4 10l8-6 8 6zM6 10v8M10 10v8M14 10v8M18 10v8M4 20h16'],
  ['alerts', 'Alerts', 'M6 16v-5a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500a2 2 0 0 0 4 0'], ['pine', 'Pine code', 'M9 7l-5 5 5 5M15 7l5 5-5 5'],
];

/** Moves the parts of the page to their places. Runs before anything else looks for them. */
export function arrange() {
  if (!IN_TABS) return;
  const { body } = document, make = (tag, cls, label) => { const el = document.createElement(tag); el.className = cls; el.setAttribute('aria-label', label); return el; };
  body.classList.add('tabbed');
  const left = make('aside', 'nova-side', 'Nova'); left.append($('#nova-panel')); body.append(left); $('#nova-panel').hidden = false;
  const rail = make('nav', 'rail', 'Panels'); rail.innerHTML = RAIL.map(([id, name, d]) => `<button type="button" data-rail="${id}" aria-label="${name}" data-name="${name}" aria-pressed="false">${I(d)}</button>`).join('');
  rail.querySelector('[data-rail=alerts]').append($('#alert-count'));
  const side = $('#watchlist'), shut = document.createElement('button'); shut.type = 'button'; shut.className = 'tb-btn icon side-shut'; shut.title = 'Close panel'; shut.setAttribute('aria-label', 'Close panel'); shut.innerHTML = CROSS;
  const acc = make('section', 'side-panel ac', 'Accounts'); acc.dataset.panel = 'accounts'; acc.hidden = true;
  acc.innerHTML = '<div class="wl-lists"><b class="side-title">Accounts</b></div><div class="ac-rows" id="ac-rows"><p class="muted">Getting your accounts</p></div>';
  side.append(acc, shut);
  $('.side-panel[data-panel=alerts] .wl-head .muted').className = 'side-title';
  body.append(rail, $('#editor'));
  $('#shot-btn').before($('#layout-btn'));
  $('#range-row').innerHTML = ['1D', '5D', '1M', '3M', '6M', 'YTD', '1Y', '5Y', 'ALL'].map((x) => `<button type="button" data-range="${x}">${x === 'ALL' ? 'All' : x}</button>`).join('');
  $('.foot-credit').innerHTML = 'Charts by <a href="https://www.tradingview.com/lightweight-charts/" target="_blank" rel="noopener">TradingView</a>';
}

/** The menu of the layout button. */
export function layoutMenuHtml({ ws, layouts, layoutIcon, savedHtml, check }) {
  const row = (id) => `<button type="button" class="rl${ws.ready === id ? ' on' : ''}" data-ready="${id}"><i>${layoutIcon(READY[id][2])}</i><span><b>${READY[id][0]}</b><small>${READY[id][1]}</small></span></button>`;
  const pick = (l) => `<button type="button" class="layout-pick${l.id === ws.layout && !ws.ready ? ' on' : ''}" data-layout="${l.id}" title="${esc(l.title)}" aria-label="${esc(l.title)}">${layoutIcon(l.id)}</button>`;
  return `<h3>Ready layouts</h3>${Object.keys(READY).map(row).join('')}
    <h3>Make your own</h3><div class="rl-shapes">${SHAPES.map((id) => pick(layouts.find((l) => l.id === id))).join('')}</div>
    <details><summary>More shapes</summary><div class="rl-shapes more">${layouts.filter((l) => !SHAPES.includes(l.id)).map(pick).join('')}</div></details>
    <h3>All charts share</h3><div class="rl-sync">${check('symbol', 'Stock', t('app.layout.syncSymbolTip'))}${check('interval', 'Time', t('app.layout.syncIntervalTip'))}${check('crosshair', 'Pointer', t('app.layout.syncCrosshairTip'))}</div>
    <h3>My layouts</h3><div class="tpl-box">${savedHtml}</div>
    <div class="rl-end"><button type="button" data-newtab="copy">Open in a new tab</button><button type="button" data-window="1">Open in a new window</button></div>`;
}

/**
 * o: { post, getView, getViews, getWs, snapshot, load(data), clone(state, changes), openCharts, showTab, getList, onPrice(indicator), panels: { screener, ... }, editor, trading, tester, popout, desk() }
 */
export function createShell(o) {
  const { body } = document, { post } = o;
  let tab = null, page = null, told = '', spaces = store.get('tabspaces', {}) || {};
  const last = store.get('tabLast', null);

  const keep = () => { if (tab) { spaces = prune({ ...spaces, [tab]: { ...o.snapshot(), at: Date.now() } }); store.set('tabspaces', spaces); store.set('tabLast', tab); } };
  /** Tells the tab bar which stock this tab shows, and how many charts. */
  const tell = () => { const v = o.getView(); if (!tab || !v) return; const m = { id: tab, symbol: v.state.symbol, count: o.getViews().length }, key = JSON.stringify(m); if (key !== told) { told = key; post('tab', m); } };
  function notes() {
    const { ready } = o.getWs();
    o.getViews().forEach((v, i) => {
      const meta = v.el.querySelector('.lg-title .lg-meta'), text = noteOf(ready, i, v.state.tf); let n = v.el.querySelector('.lg-note');
      if (!n && text) { n = document.createElement('span'); n.className = 'lg-note'; meta.after(n); }
      if (n && n.textContent !== text) n.textContent = text;
    });
  }
  const one = (symbol) => { const now = o.getView().state, base = { ...now, tf: o.getWs().ready ? '1D' : now.tf, indicators: now.indicators.filter((i) => !i.nova) }, s = symbol && isTicker(symbol) ? fullSymbol(symbol) : base.symbol; return { layout: '1', active: 0, sync: {}, charts: [o.clone(base, { symbol: s, compares: [], lockScale: false, lockRange: null })] }; };
  function ready(id) {
    // Small charts show the price and what is drawn on it, not the panes under it.
    const now = o.getView().state, base = { ...now, indicators: now.indicators.filter((i) => o.onPrice(i)) }, charts = readyCharts(id, base.symbol, o.getList()).map((x) => o.clone(base, { ...x, compares: [], lockScale: false, lockRange: null, indicatorLegendCollapsed: true }));
    while (charts.length < 6 && id === 'watch') charts.push(o.clone(charts.at(-1), {}));
    o.load({ layout: READY[id][2], charts, active: 0, ready: id, sync: { symbol: id !== 'watch', interval: false, crosshair: true } });
  }

  function leavePage() { if (!page) return; const p = o.panels[page]; page = null; delete body.dataset.page; p.close(); window.dispatchEvent(new Event('resize')); }
  function openPage(id) {
    const p = o.panels[id]; if (!p) return;
    keep(); body.classList.remove('away');
    if (page === id) return;
    leavePage(); page = id; body.dataset.page = id;
    if (id === 'strategies') p.setView(o.getView());
    if (!p.isOpen) p.open();
  }
  function openTab(m) {
    leavePage(); body.classList.remove('away');
    if (m.id !== tab) {
      const copy = m.layout === 'copy' ? o.snapshot() : null, start = tab === null, any = Object.keys(spaces).length > 0;
      keep(); tab = m.id; told = '';
      const old = spaces[tab];
      // The first tab ever keeps the charts that were open before there were tabs.
      if (copy) o.load(copy); else if (old) { if (!start || last !== tab) o.load(old); } else if (any || !start) o.load(one(m.query || m.symbol));
    }
    if (READY[m.layout]) ready(m.layout);
    if (m.layout?.startsWith('many:')) o.openCharts(m.layout.slice(5).split(','));
    if (m.query) {
      const v = o.getView(), exact = isTicker(m.query);
      if (exact && v.state.symbol !== fullSymbol(m.query)) v.setSymbol(fullSymbol(m.query));
      if (m.analyse) o.desk().ask(exact ? 'analyse this chart' : `analyse ${m.query}`, `Do the technical analysis of ${m.query}`); else if (!exact) o.desk().openSymbol(m.query);
    }
    if (m.do === 'alert') o.alert(); if (m.do === 'settings') o.settings(); if (m.do === 'trade') o.desk().ask('find a trade here', 'Plan a trade');
    keep(); tell(); notes();
  }

  // ---- the panels on the right ------------------------------------------------------------------
  const rail = $('.rail'), paint = () => {
    const side = !body.classList.contains('wl-closed') && !body.classList.contains('editor-open') ? store.get('sideTab', 'watchlist') : '';
    for (const b of rail.children) { const id = b.dataset.rail, on = id === 'pine' ? body.classList.contains('editor-open') : id === 'trade' ? o.trading.isOpen && !page : id === side; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
  };
  const closeSide = () => { body.classList.add('wl-closed'); store.set('sideOpen', false); paint(); };
  function side(id) { o.editor.close(); body.classList.remove('wl-closed'); store.set('sideOpen', true); o.showTab(id); if (id === 'accounts') post('accounts'); paint(); }
  rail.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-rail]'); if (!b) return;
    const id = b.dataset.rail, on = b.classList.contains('on');
    if (id === 'pine') o.editor.toggle(); else if (id === 'trade') o.trading.toggle(); else if (on) closeSide(); else side(id);
    paint();
  });
  $('.side-shut').addEventListener('click', closeSide);
  if (store.get('sideOpen', true) === false) body.classList.add('wl-closed');
  new MutationObserver(paint).observe(body, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(paint).observe($('#trading'), { attributes: true, attributeFilter: ['hidden'] });

  const money = (v, c) => new Intl.NumberFormat('en-US', { style: 'currency', currency: c || 'USD', maximumFractionDigits: 0 }).format(v);
  function accounts(rows) {
    $('#ac-rows').innerHTML = `${rows.map((a) => `<section class="ac-card"><div><span><b>${esc(a.name)}</b><small>${esc(a.note)}</small></span>${a.on ? '<em>In use</em>' : ''}</div>${Number.isFinite(a.value) ? `<dl><div><dt>Value</dt><dd>${esc(money(a.value, a.currency))}</dd></div>${Number.isFinite(a.cash) ? `<div><dt>Cash</dt><dd>${esc(money(a.cash, a.currency))}</dd></div>` : ''}</dl>` : ''}</section>`).join('') || '<p class="muted">No accounts yet.</p>'}
      <button type="button" class="ac-go" data-go="brokers">Connect a broker</button><button type="button" class="ac-go" data-go="orders">See your ideas and orders</button>`;
  }
  $('#ac-rows').addEventListener('click', (e) => { const id = e.target.closest('[data-go]')?.dataset.go; if (id) post('go', { id }); });

  /** Nova's panel on the left. */
  const nova = (on, say = true) => { if (body.classList.contains('nova-open') === on) return; body.classList.toggle('nova-open', on); if (say) post('panel', { on }); };

  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || e.data?.nova !== 1) return;
    const m = e.data;
    if (m.type === 'tab' && typeof m.id === 'string') openTab(m);
    if (m.type === 'page') openPage(m.id);
    if (m.type === 'away') { keep(); body.classList.add('away'); o.desk().rest(); }
    if (m.type === 'panel') nova(!!m.on, false);
    if (m.type === 'watch' && isTicker(m.symbol)) o.star(fullSymbol(m.symbol));
    if (m.type === 'accounts' && Array.isArray(m.rows)) accounts(m.rows);
    if (m.type === 'prefs') sendPrefs();
    if (m.type === 'pref' && typeof m.key === 'string') o.setPref(m.key, m.value).then(sendPrefs, sendPrefs);
  });
  /** The chart's settings, shown on the app's Settings page. */
  async function sendPrefs() { post('prefs', { prefs: await o.prefs() }); }
  paint();
  const watched = () => post('watched', { symbols: o.getList() }); watched();
  return {
    watched,
    get page() { return page; }, nova, paint, ready, notes,
    get tab() { return tab; },
    /** After any change of the charts. */
    changed() { keep(); tell(); notes(); },
    /** A stock was picked on a market page: it opens in a chart tab. */
    pick(symbol) { post('chart', { symbol }); },
    menu(e) {
      const b = e.target.closest('[data-ready], [data-newtab], [data-window]'); if (!b) return false;
      if (b.dataset.ready) ready(b.dataset.ready); else if (b.dataset.newtab) post('newtab', { layout: b.dataset.newtab, symbol: o.getView()?.state.symbol }); else o.popout(o.getView());
      return true;
    },
    company() { const v = o.getView(); if (v) post('company', { symbol: v.state.symbol, name: v.meta?.name }); },
    toChart() { post('chart', { symbol: o.getView()?.state.symbol }); },
    many(symbols) { post('newtab', { layout: `many:${symbols.join(',')}`, symbol: symbols[0] }); },
  };
}
