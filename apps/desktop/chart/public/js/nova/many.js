// "Many stocks": the strategy on the chart, run on a group of stocks that share one account.
import { esc, fixed, store } from '../util.js';
import { displayTicker, searchYahoo } from '../datafeed.js';
import { engine, scriptStore } from '../scripts.js';
import { loadRangeBars, rangeTimeout } from '../range-test.js';
import { logoHtml } from './logos.js';
import { combine } from './portfolio.js';

export const MOST = 20;
const Y = (...t) => t.map((x) => `YAHOO:${x}`);
const LISTS = [
  ['watch', 'My watchlist'], ['charts', 'Open charts'],
  ['tech', 'Big tech', Y('AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'META')], ['sectors', 'Sector funds', Y('XLK', 'XLF', 'XLV', 'XLE', 'XLI', 'XLY', 'XLP', 'XLU', 'XLB')],
  ['mix', 'Stocks, bonds, gold', Y('SPY', 'QQQ', 'EFA', 'EEM', 'TLT', 'GLD')], ['india', 'India leaders', Y('RELIANCE.NS', 'TCS.NS', 'HDFCBANK.NS', 'INFY.NS', 'ICICIBANK.NS', 'TITAN.NS')],
  ['india-funds', 'Indian sector funds', Y('BANKBEES.NS', 'ITBEES.NS', 'PHARMABEES.NS', 'AUTOBEES.NS', 'FMCGIETF.NS', 'INFRABEES.NS', 'PSUBNKBEES.NS', 'CPSEETF.NS')],
  ['india-mix', 'Indian stocks, gold, silver', Y('NIFTYBEES.NS', 'JUNIORBEES.NS', 'MID150BEES.NS', 'GOLDBEES.NS', 'SILVERBEES.NS', 'MON100.NS')],
];
const LONG = [[1, '1Y'], [3, '3Y'], [5, '5Y'], [10, '10Y'], [20, '20Y']], SHORT = [[1 / 12, '1M'], [0.25, '3M'], [0.5, '6M'], [1, '1Y']];
const X = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>';
const money = (sym) => (/\.(NS|BO)$/.test(sym) ? 'INR' : /\.(T|HK|L|DE|PA|TO|AX|KS)$/.exec(sym)?.[1] ?? 'USD');

export function createMany({ tester, getView, getViews, getWatchlist, openCharts, chartsBefore, backToCharts, toast }) {
  const clean = (l) => [...new Set((Array.isArray(l) ? l : []).filter((s) => typeof s === 'string' && /^[A-Z]+:[^\s*/]+$/.test(s)))].slice(0, MOST);
  const saved = store.get('manyStocks', {});
  const S = { stocks: clean(saved.stocks), years: saved.years ?? 5, most: saved.most ?? 0, result: null, key: '', busy: null, error: '', failed: [] };
  const cache = new Map();
  let me = 0, timer = 0, hits = [], find = '';
  const save = () => store.set('manyStocks', { stocks: S.stocks, years: S.years, most: S.most });
  const start = () => { if (S.stocks.length) return; const open = clean(getViews().map((v) => v.state.symbol)); S.stocks = open.length > 1 ? open : clean(getWatchlist()).slice(0, 6); if (!S.stocks.length) S.stocks = LISTS[2][2]; };
  const tfs = () => (getView()?.tf.sec >= 86400 ? LONG : SHORT);
  const period = () => { const t = tfs(); return t.some(([y]) => y === S.years) ? S.years : t === LONG ? 5 : 0.5; };
  const places = () => (S.most > 0 && S.most < S.stocks.length ? S.most : S.stocks.length);
  const entry = () => getView()?.activeStrategy?.() ?? null;
  const code = () => { const e = entry(); return e ? scriptStore.get(e.inst.scriptId) : null; };
  const wants = () => { const e = entry(), v = getView(), s = code(); return e && s ? JSON.stringify([e.inst.scriptId, s.code, e.inst.params, e.inst.strategy ?? null, v.tf.id, S.stocks, period(), places()]) : ''; };

  async function bars(symbol, tf, from, to) {
    const k = `${symbol}|${tf.id}|${Math.floor(from / 86400)}|${Math.floor(to / 3600)}`;
    if (!cache.has(k)) { if (cache.size > 80) cache.clear(); const run = {}; const p = loadRangeBars(symbol, tf, from, to, { run }).then((b) => ({ bars: b, meta: run.meta })); cache.set(k, p); p.catch(() => cache.delete(k)); }
    return cache.get(k);
  }
  async function run() {
    const v = getView(), e = entry(), s = code(), key = wants(); if (!key || key === S.key) return;
    const my = ++me, tf = v.tf, now = Math.floor(Date.now() / 1000), from = now - Math.round(period() * 365.25 * 86400), warm = from - Math.round(400 * tf.sec * (tf.sec >= 86400 ? 1.5 : 5));
    S.key = key; S.error = ''; S.busy = { done: 0, all: S.stocks.length }; paintOut();
    const got = [], failed = [], jobs = [...S.stocks], inputs = { ...e.inst.params }, props = e.inst.strategy;
    const worker = async (w) => {
      while (jobs.length && my === me) {
        const symbol = jobs.shift(), name = displayTicker(symbol);
        try {
          const d = await bars(symbol, tf, warm, now + 86400);
          if (d.bars.filter((b) => b.time >= from).length < 5) throw new Error('no prices in this period');
          const r = await engine().run(s.code, d.bars, inputs, { tfSec: tf.sec, symbol, tzOffset: d.meta?.tzOffset, strategy: props, noPlots: true }, `many:${w}`, { timeoutMs: rangeTimeout(d.bars.length) });
          if (!r.strategy) throw new Error('this script places no orders');
          got.push({ symbol, name, bars: d.bars, report: r.strategy });
        } catch (x) { failed.push([name, x.message]); }
        if (my === me) { S.busy.done++; paintBusy(); }
      }
    };
    await Promise.all([0, 1, 2, 3].map(worker));
    if (my !== me) return;
    S.busy = null; S.failed = failed;
    got.sort((a, b) => S.stocks.indexOf(a.symbol) - S.stocks.indexOf(b.symbol));
    if (!got.length) { S.result = null; S.error = failed[0] ? `${failed[0][0]}: ${failed[0][1]}` : 'Nothing to test.'; } else {
      const late = got.filter((g) => g.bars[0].time > from + 40 * 86400).map((g) => g.name);
      S.result = { ...combine(got, { from, capital: got[0].report.props.initialCapital, most: places(), fee: got[0].report.props.commission || 0 }), name: s.name, late, mixed: new Set(got.map((g) => money(g.symbol))).size > 1 };
    }
    paintOut();
  }
  const again = () => { clearTimeout(timer); timer = setTimeout(run, 350); };

  // ---- what it shows ---------------------------------------------------------------------------
  const seg = (name, rows, on) => `<div class="st-seg" role="group" aria-label="${name}">${rows.map(([v, t]) => `<button type="button" data-mn-years="${v}" aria-pressed="${v === on}">${t}</button>`).join('')}</div>`;
  function topHtml() {
    const n = S.stocks.length, most = places();
    return `<div class="mn-stocks">${S.stocks.map((s) => `<span class="mn-chip">${logoHtml(s)}<b>${esc(displayTicker(s))}</b><button type="button" data-mn-x="${esc(s)}" aria-label="Remove ${esc(displayTicker(s))}">${X}</button></span>`).join('')}
        ${n < MOST ? `<span class="mn-add"><input id="mn-find" autocomplete="off" spellcheck="false" maxlength="40" placeholder="Add a stock" aria-label="Add a stock" value="${esc(find)}"><div class="mn-hits" hidden></div></span>` : ''}<span class="spacer"></span>${chartsBefore() ? '<button type="button" class="btn-ghost" data-mn="back">Back to my charts</button>' : ''}${chartsBefore() && String(getViews().map((v) => v.state.symbol)) === String(S.stocks.slice(0, 8)) ? '' : `<button type="button" class="btn-ghost" data-mn="charts"${n ? '' : ' disabled'}>${n > 8 ? 'Show the first 8 charts' : n === 1 ? 'Show the chart' : `Show ${n} charts`}</button>`}</div>
      <div class="mn-set"><label>Group <select class="select" data-mn="list"><option value="">Pick a group</option>${LISTS.filter(([id]) => id !== 'charts' || getViews().length > 1).map(([id, t]) => `<option value="${id}">${t}</option>`).join('')}</select></label>
        ${seg('Period', tfs(), period())}
        <label>Hold at most <select class="select" data-mn="most">${Array.from({ length: n }, (_, i) => i + 1).map((k) => `<option value="${k === n ? 0 : k}"${k === most ? ' selected' : ''}>${k === n ? `All ${n}` : k}</option>`).join('')}</select></label></div>`;
  }
  const out = () => tester.content.querySelector('.mn-out');
  function paintBusy() { const b = out()?.querySelector('.mn-busy'); if (b && S.busy) { b.querySelector('b').textContent = `Testing ${S.busy.done} of ${S.busy.all} stocks`; b.querySelector('i').style.width = `${(S.busy.done / S.busy.all) * 100}%`; } else paintOut(); }
  function paintOut() {
    const box = out(); if (!box || tester.scope !== 'many') return;
    const r = S.result;
    if (!S.busy && r && S.key === wants()) {
      const e = { inst: { id: 'many' }, def: { name: r.name }, report: r, times: r.times, many: true, extra: (f) => extra(r, f), about: about(r) };
      tester.shown = e; tester.drawShown(e);
      return;
    }
    tester.shown = null; tester.destroyChart();
    const said = !entry() ? ['Pick a strategy on the left', 'It then runs on all of these stocks from one account.'] : S.error ? ['This could not be tested', S.error] : !S.stocks.length ? ['Add a stock to start', 'Or pick a group above.'] : null;
    box.innerHTML = said ? `<div class="st-empty"${S.error ? ' role="alert"' : ''}><b>${esc(said[0])}</b><span>${esc(said[1])}</span></div>` : '<div class="st-empty mn-busy" role="status"><b>Getting prices</b><div class="st-bar"><i style="width:0"></i></div></div>';
    if (S.busy) { const i = box.querySelector('.st-bar i'); if (i) i.style.width = `${(S.busy.done / S.busy.all) * 100}%`; }
  }
  const list = (a) => (a.length > 3 ? `${a.slice(0, 3).join(', ')} and ${a.length - 3} more` : a.join(', '));
  function about(r) {
    return [
      `${r.each.length} stocks share ${Math.round(r.props.initialCapital).toLocaleString('en')} to start. Each gets up to ${fixed(100 / r.most, r.most > 3 ? 0 : 1)}% of the account`,
      r.skipped ? `${r.skipped} trades were skipped because the places or the money were taken${r.most < r.each.length ? ', the strongest stock over 6 months went first' : ''}` : '',
      r.late.length ? `${list(r.late)} started later, with money waiting until then` : '', S.failed.length ? `Left out: ${list(S.failed.map((x) => x[0]))}` : '', r.mixed ? 'Changes between currencies are not counted' : '',
      'You picked these stocks today, knowing how they did. That makes the past look better',
    ].filter(Boolean).join('. ') + '.';
  }
  function extra(r, f) {
    const top = Math.max(...r.each.map((e) => Math.abs(e.share)), 1e-9), ytop = Math.max(...r.years.flatMap((y) => [Math.abs(y.own), Math.abs(y.hold)]), 1e-9);
    const s = r.summary, fact = (k, v, tone = '') => `<div><dt>${k}</dt><dd class="${tone}">${v}</dd></div>`;
    return `<section class="st-part"><h3>Stock by stock</h3><div class="st-scroll"><table class="st-table mn-table"><thead><tr><th scope="col">Stock</th><th scope="col">Added to the account</th><th scope="col"><span class="sr-only">Share</span></th><th scope="col">Trades</th><th scope="col">Won</th><th scope="col">Just holding it</th></tr></thead><tbody>
        ${r.each.map((e) => `<tr><td><button type="button" class="mn-open" data-mn-open="${esc(e.symbol)}" title="Open on the chart">${logoHtml(e.symbol)}<b>${esc(e.name)}</b></button></td><td class="${f.cls(e.pnl)}">${f.money(e.pnl, true)} <small>${f.pct(e.share)}</small></td>
          <td class="mn-bar"><i class="${e.pnl < 0 ? 'down' : 'up'}" style="width:${((Math.abs(e.share) / top) * 50).toFixed(1)}%"></i></td><td>${e.trades}${e.open ? ` <small>+${e.open} open</small>` : ''}</td><td>${e.winRate == null ? '—' : f.pct(e.winRate, false)}</td><td class="${f.cls(e.hold)}">${f.pct(e.hold)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="st-part"><h3>As a portfolio</h3><div class="st-two"><div class="st-card"><h4>Year by year</h4><div class="mn-years">${r.years.map((y) => `<div><span>${y.year}</span>${[['own', y.own], ['hold', y.hold]].map(([k, v]) => `<p class="${k}"><i class="${v < 0 ? 'down' : ''}" style="width:${((Math.abs(v) / ytop) * 100).toFixed(1)}%"></i><b>${f.pct(v)}</b></p>`).join('')}</div>`).join('')}</div>
          <p class="mn-key"><span><i class="own"></i>This strategy</span><span><i class="hold"></i>Holding all of them</span></p></div>
        <div class="st-card"><h4>What it was like to own</h4><dl class="mn-facts">${s.yearly == null ? '' : fact('A year, on average', f.pct(s.yearly), f.cls(s.yearly))}${fact('Biggest fall', f.pct(-s.maxDrawdownPct), 'down')}${fact('Biggest fall when just holding', f.pct(-s.holdFallPct), 'down')}${fact('Money at work, on average', f.pct(r.money, false))}${r.alike == null ? '' : fact('How alike the stocks move', r.alike > 0.6 ? 'Very alike' : r.alike > 0.3 ? 'Somewhat alike' : 'Mostly on their own')}</dl>
          <p>${r.alike > 0.6 ? 'These stocks tend to rise and fall together, so owning more of them protects you less.' : r.alike != null && r.alike <= 0.3 ? 'They rarely move together, which makes the ride calmer.' : 'A group that moves less alike has smaller falls.'}</p></div></div></section>`;
  }

  // ---- hands -----------------------------------------------------------------------------------
  function set(stocks, { tell = true } = {}) { S.stocks = clean(stocks); if (tell && stocks.length > MOST) toast(`Up to ${MOST} stocks at once.`); save(); top(); again(); }
  function top() { const t = tester.content.querySelector('.mn-top'); if (t) t.innerHTML = topHtml(); if (S.key !== wants()) paintOut(); }
  const show = () => { const h = tester.content.querySelector('.mn-hits'); if (!h) return; h.hidden = !hits.length; h.innerHTML = hits.map((r) => `<button type="button" data-mn-add="${esc(r.full)}">${logoHtml(r.full)}<span><b>${esc(displayTicker(r.full))}</b><small>${esc(r.name || '')}</small></span></button>`).join(''); };
  let asked = 0;
  async function look(q) { const my = ++asked; hits = q.trim() ? (await searchYahoo(q.trim()).catch(() => [])).filter((r) => !S.stocks.includes(r.full)).slice(0, 6) : []; if (my === asked) show(); return hits; }
  const add = (full) => { find = ''; hits = []; asked++; set([...S.stocks, full]); tester.content.querySelector('#mn-find')?.focus(); };
  tester.content.addEventListener('input', (e) => { if (e.target.id === 'mn-find') { find = e.target.value; clearTimeout(look.t); look.t = setTimeout(() => look(find), 200); } });
  tester.content.addEventListener('keydown', async (e) => {
    if (e.target.id !== 'mn-find') return;
    if (e.key === 'Escape') { hits = []; show(); }
    if (e.key === 'Enter' && find.trim()) { clearTimeout(look.t); const q = find.trim().toUpperCase(), h = await look(find), r = h.find((x) => x.ticker === q) ?? h[0]; if (r) add(r.full); else toast(`I could not find “${find.trim()}”.`); }
    if (e.key === 'Backspace' && !find && S.stocks.length) { set(S.stocks.slice(0, -1)); tester.content.querySelector('#mn-find')?.focus(); }
  });
  tester.content.addEventListener('focusout', (e) => { if (e.target.id === 'mn-find') setTimeout(() => { if (document.activeElement?.closest?.('.mn-add') == null) { hits = []; show(); } }, 150); });
  tester.content.addEventListener('change', (e) => {
    const k = e.target.dataset?.mn;
    if (k === 'most') { S.most = Number(e.target.value); save(); again(); if (S.key !== wants()) paintOut(); }
    if (k === 'list' && e.target.value) { const l = LISTS.find(([id]) => id === e.target.value); S.most = l[0] === 'sectors' ? 3 : 0; set(l[0] === 'watch' ? getWatchlist() : l[0] === 'charts' ? getViews().map((v) => v.state.symbol) : l[2], { tell: false }); }
  });
  tester.content.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.mnX) set(S.stocks.filter((s) => s !== d.mnX));
    if (d.mnAdd) add(d.mnAdd);
    if (d.mnYears) { S.years = Number(d.mnYears); save(); top(); again(); }
    if (d.mnOpen) getView()?.setSymbol(d.mnOpen);
    if (d.mn === 'charts') { openCharts(S.stocks.slice(0, 8)); if (S.stocks.length > 3) tester.setHeight(Math.min(tester.el.offsetHeight, 330), false); top(); }
    if (d.mn === 'back') { backToCharts(); top(); }
  });

  return {
    set,
    /** Called by the tester each time it draws while "Many stocks" is on. */
    render(live) {
      if (live && out()) return;
      start();
      if (!out()) { tester.destroyChart(); tester.content.innerHTML = '<div class="mn"><div class="mn-top"></div><div class="mn-out"></div></div>'; tester.content.querySelector('.mn-top').innerHTML = topHtml(); }
      else if (document.activeElement?.id !== 'mn-find') tester.content.querySelector('.mn-top').innerHTML = topHtml();
      paintOut();
      if (S.key !== wants()) again();
    },
  };
}
