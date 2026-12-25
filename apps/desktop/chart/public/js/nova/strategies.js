// The Strategies panel: every strategy in one list on the left (or the builder, where you say what you want),
// and on the right the tester with what the picked one did on this chart, or on many stocks at once.
import { $, esc, fixed, store } from '../util.js';
import { displayTicker } from '../datafeed.js';
import { engine, scriptStore } from '../scripts.js';
import { askConfirm } from '../confirm-dialog.js';
import { highlight } from '../script-editor.js';
import { GROUPS, LIBRARY, named, ofScript, sameAs, scriptIdOf } from './library.js';
import { habits, sketchSvg, tradeSvg } from './how.js';
import { createBuilder, explainCode, wordsOf } from './studio.js';
import { createMany } from './many.js';
import { measure } from './portfolio.js';

const X = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>';
const BIN = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const isStrategyCode = (code) => /(^|\n)\s*strategy\s*\(/.test(String(code ?? ''));
export const pctText = (v) => (Number.isFinite(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v) >= 1000 ? Math.round(Math.abs(v)).toLocaleString('en') : fixed(Math.abs(v), 1)}%` : '—');

export function createStrategies({ tester, getView, getViews, getWatchlist, openCharts, chartsBefore, backToCharts, ask, inApp, editor, toast, listener }) {
  const side = $('#st-side'), panel = tester.el;
  let pane = 'list', runs = 0;
  const scores = new Map(); // view|script|code length → { yearly, total, trades } or { error }
  side.innerHTML = `<div class="sp-switch st-seg" role="group" aria-label="Strategies"><button type="button" data-sp-pane="list">Strategies</button><button type="button" data-sp-pane="build">Build with Nova</button></div>
    <div class="sp-list" data-pane="list"></div><div class="sp-build" data-pane="build" hidden></div>`;
  const list = side.querySelector('.sp-list');
  const mine = () => scriptStore.list().filter((s) => isStrategyCode(s.code));
  const active = () => getView()?.activeStrategy?.() ?? null;
  const viewKey = (v) => (v?.bars?.length ? `${v.state.symbol}|${v.tf.id}|${v.bars.length}|${v.bars[0].time}` : '');
  const key = (v, s) => `${viewKey(v)}|${s.id}|${s.code.length}|${s.updated ?? 0}`;

  const builder = createBuilder({
    el: side.querySelector('.sp-build'), ask, inApp, getView, toast, listener, active,
    isOpen: () => tester.isOpen && pane === 'build',
    onBuilt: (id) => { pick(id, { keep: true }); },
  });
  const many = createMany({ tester, getView, getViews, getWatchlist, openCharts, chartsBefore, backToCharts, toast });
  tester.many = many;
  tester.how = howHtml;
  tester.onHow = onHow;

  // ---- the list --------------------------------------------------------------------------------
  function row(s, short, own) {
    const v = getView(), on = active()?.inst.scriptId === s.id, r = scores.get(key(v, s));
    const num = !r ? '<i class="sp-wait"></i>' : r.error ? '<b class="mut">—</b>' : !r.trades ? '<b class="mut">No trades</b>' : `<b class="${r.shown > 0 ? 'up' : r.shown < 0 ? 'down' : ''}">${pctText(r.shown)}</b><small>${r.yearly == null ? 'in total' : 'a year'}</small>`;
    return `<div class="sp-row${on ? ' on' : ''}"><button type="button" class="sp-pick" data-sp="${esc(s.id)}" aria-pressed="${on}"${r?.error ? ` title="${esc(r.error)}"` : ''}>
        <span class="sp-name"><b>${esc(s.name)}</b><small>${esc(short)}</small></span><span class="sp-num">${num}</span></button>
      ${on ? `<button type="button" class="sp-x" data-sp-off="${esc(s.id)}" aria-label="Take ${esc(s.name)} off the chart" title="Take off the chart">${X}</button>` : own ? `<button type="button" class="sp-x" data-sp-del="${esc(s.id)}" aria-label="Delete ${esc(s.name)}" title="Delete">${BIN}</button>` : ''}</div>`;
  }
  function paint() {
    side.querySelectorAll('[data-sp-pane]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.spPane === pane)));
    side.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== pane; });
    if (pane !== 'list') { builder.sync(); return; }
    const own = mine(), focus = list.contains(document.activeElement) ? document.activeElement.dataset.sp : null;
    const html = `${own.length ? `<h4>Yours</h4>${own.map((s) => row(s, wordsOf(s.id)?.say || 'Your own code', true)).join('')}` : ''}
      ${GROUPS.map(([g, title]) => `<h4>${title}</h4>${LIBRARY.filter((s) => s.group === g).map((s) => row({ id: scriptIdOf(s), name: s.name, code: scriptStore.get(scriptIdOf(s))?.code ?? s.code }, s.short)).join('')}`).join('')}
      <p class="sp-note">Results are for the chart you have open, with fees. The best one so far may not be the best one next.</p>`;
    if (html !== list.last) { list.innerHTML = list.last = html; if (focus) list.querySelector(`[data-sp="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true }); }
  }
  /** Tests every strategy on the open chart, one after the other, and fills the numbers in. */
  async function score() {
    const v = getView(), me = ++runs, vk = viewKey(v);
    if (!vk || !tester.isOpen || pane !== 'list') return;
    if (scores.size > 400) scores.clear();
    const todo = [...mine().filter((s) => !s.community), ...LIBRARY.map((s) => scriptStore.get(scriptIdOf(s)))].filter((s) => !scores.has(key(v, s)));
    const bars = v.bars.slice(), ctx = { tfSec: v.tf.sec, symbol: v.state.symbol, tzOffset: v.meta?.tzOffset, noPlots: true };
    for (const s of todo) {
      const k = key(v, s); let r;
      try {
        const x = (await engine().run(s.code, bars, {}, ctx, 'nova-list', { timeoutMs: 8000 })).strategy;
        if (!x) r = { error: 'This script places no orders.' };
        else { const m = measure(x.equity, bars.map((b) => b.time)), total = (x.summary.finalEquity / x.props.initialCapital - 1) * 100; r = { yearly: m.years >= 2 ? m.yearly : null, total, trades: x.trades.length + x.openTrades.length }; r.shown = r.yearly ?? total; }
      } catch (e) { if (e.restarted) continue; r = { error: e.message }; }
      scores.set(k, r);
      if (me !== runs) return;
      if (viewKey(getView()) !== vk) return;
      paint();
    }
  }

  // ---- picking ---------------------------------------------------------------------------------
  /** A strategy that was only being looked at makes room for the next one. One you changed the settings of stays. */
  const untouched = (e) => !e.inst.strategy && (e.def?.params ?? []).every((p) => Object.is(e.inst.params?.[p.key] ?? p.def, p.def));
  function pick(id, { keep = false } = {}) {
    const v = getView(); if (!v || !scriptStore.get(id)) return;
    // A group of charts trades one strategy together.
    if (chartsBefore()) for (const o of getViews()) if (o !== v && !o.strategies().some((e) => e.inst.scriptId === id)) { for (const e of o.strategies()) o.removeIndicator(e.inst.id); o.addScript(id); }
    const there = v.strategies().find((e) => e.inst.scriptId === id), now = v.activeStrategy();
    tester.view = v;
    if (there) { v.setActiveStrategy(there.inst.id); if (keep) v.runScript?.(there, true); }
    else {
      if (now && now.inst.scriptId !== id && untouched(now)) v.removeIndicator(now.inst.id);
      tester.seen.clear?.();
      tester.revealNext = true;
      v.addScript(id);
    }
    if (tester.tab === 'properties') tester.tab = 'metrics';
    tester.tableSig = null;
    if (!tester.isOpen) tester.open(); else tester.render();
    if (there) tester.reveal();
    paint();
  }
  side.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.spPane) { show(b.dataset.spPane); if (pane === 'build') builder.focus(); }
    if (b.dataset.sp) { builder.turn(); pick(b.dataset.sp); if (panel.clientWidth < 760) hide(true); }
    if (b.dataset.spOff) { const v = getView(), x = v?.strategies().find((s) => s.inst.scriptId === b.dataset.spOff); if (x) { v.removeIndicator(x.inst.id); tester.render(); paint(); } }
    if (b.dataset.spDel) {
      const s = scriptStore.get(b.dataset.spDel);
      if (s && await askConfirm(`Delete “${s.name}”? Its code will be gone.`, { ok: 'Delete' })) { scriptStore.remove(s.id); paint(); }
    }
  });
  const hide = (on, keep = true) => { panel.classList.toggle('side-off', on); $('#st-side-btn').setAttribute('aria-pressed', String(!on)); if (keep) store.set('strategySide', !on); };
  $('#st-side-btn').addEventListener('click', () => hide(!panel.classList.contains('side-off')));
  hide(store.get('strategySide', true) === false, false);
  // Narrow: the list covers the results, so asking for results puts it away.
  panel.querySelector('.ed-bar').addEventListener('click', (e) => { if (panel.clientWidth < 760 && e.target.closest('[data-st-tab], [data-st-scope]')) hide(true, false); });
  function show(which) { pane = which; paint(); score(); }

  // ---- how it works ----------------------------------------------------------------------------
  let reading = '';
  /** The last finished trade on the open chart, drawn on its real candles. */
  function lastTrade(entry) {
    const v = getView(), all = entry.report?.trades ?? [], times = entry.times, x = all.findLast((t) => t.exitIndex > t.entryIndex);
    if (!v?.bars?.length || !times || !x) return null;
    const at = (i) => v.bars.findIndex((b) => b.time === times[i]), a = at(x.entryIndex), b = at(x.exitIndex);
    return a < 0 || b <= a ? null : { x, a, b, last: x === all[all.length - 1], from: times[x.entryIndex], to: times[x.exitIndex] };
  }
  function realHtml(entry, name) {
    const v = getView(), L = lastTrade(entry), r = entry.report, h = r && habits(r.trades, entry.times ?? []), sym = v ? displayTicker(v.state.symbol) : '';
    if (!L) return `<section class="how-card"><h4>On ${esc(sym)}</h4><p>${r?.openTrades?.length ? `It bought ${r.openTrades.length === 1 ? 'once' : `${r.openTrades.length} times`} and still holds, so there is no finished trade to show.` : 'It has not finished a trade on this chart. Open another stock to see one.'}</p></section>`;
    const daily = v.tf.sec >= 86400, day = (s) => new Date((s + (daily ? 0 : v.meta?.tzOffset ?? 0)) * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    const p = L.x.pnlPct, up = L.x.pnl > 0, short = L.x.side === 'short', words = `${short ? 'Sold short' : 'Bought'} at ${v.formatPrice(L.x.entryPrice)} on ${day(L.from)} and ${short ? 'bought back' : 'sold'} at ${v.formatPrice(L.x.exitPrice)} on ${day(L.to)}.`;
    const cell = (k, val, sub = '') => `<div><dt>${k}</dt><dd>${val}${sub ? `<small>${sub}</small>` : ''}</dd></div>`;
    return `<section class="how-card"><div class="how-top"><h4>${L.last ? 'Its last trade' : 'A recent trade'} on ${esc(sym)}</h4><b class="${up ? 'up' : 'down'}">${pctText(p)}</b></div>
        ${tradeSvg(v.bars, L.a, L.b, `${name}: ${words}`, up, short, L.x.entryPrice, L.x.exitPrice)}<p>${esc(words)} <button type="button" class="link-btn" data-how="trade">Show it on the chart</button></p>
        <dl class="how-facts">${cell('Trades', h.often)}${cell('Holds for', h.holds, 'on average')}${cell('Right', `${h.right}%`, `of ${h.count} trades`)}${cell('Usual win', h.win == null ? '—' : `<span class="up">${pctText(h.win)}</span>`)}${cell('Usual loss', h.loss == null ? '—' : `<span class="down">${pctText(h.loss)}</span>`)}</dl></section>`;
  }
  function howHtml(entry) {
    const id = entry.inst.scriptId, s = scriptStore.get(id), lib = ofScript(id) ?? (s && sameAs(s.code)), w = lib ? null : wordsOf(id), name = s?.name ?? entry.def.name;
    const rules = (title, rows, tone) => (rows?.length ? `<div class="sb-rules ${tone}"><h4>${title}</h4><ul>${rows.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>` : '');
    const why = lib?.why ?? w?.why, good = lib?.good ?? w?.good, bad = lib?.bad ?? w?.bad;
    const idea = lib ? `<section class="how-card"><div class="how-top"><h4>The idea</h4><small>Example drawing, not real prices</small></div>${sketchSvg(lib.id, `${lib.name}: ${lib.steps.map(([a, b]) => `${a}. ${b}`).join(' ')}`)}
          <div class="how-key" aria-hidden="true"><span><i></i>Price</span><span><i class="own"></i>You own it</span></div>
          <ol class="how-steps">${lib.steps.map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ol></section>`
      : w ? `<section class="how-card"><h4>The rules</h4><div class="sb-words">${rules('Buy when', w.buy, 'up')}${rules('Sell when', w.sell, 'down')}${rules('Protect the trade', w.protect, '')}</div></section>`
        : `<section class="how-card how-ask"><div><h4>What does this code do?</h4><p>Nova can read your code and explain it in plain words.</p></div><button type="button" class="btn-primary" data-how="explain"${reading === id ? ' disabled' : ''}>${reading === id ? 'Reading your code' : 'Explain it'}</button></section>`;
    return `<div class="st-page how" tabindex="0" aria-label="How it works"><div class="how-head"><div><h3>${esc(name)}</h3><p class="how-lead">${esc(lib ? `${lib.short}.` : w?.say || 'A strategy you wrote.')}</p></div>
        <div class="how-do"><button type="button" class="btn-ghost" data-how="many">Test on many stocks</button><button type="button" class="btn-primary" data-how="change">Change it with Nova</button></div></div>
      <div class="how-in"><div class="how-text">${idea}${lib || w ? '' : realHtml(entry, name)}
        ${why ? `<section class="how-card"><h4>Why it can work</h4><p>${esc(why)}</p></section>` : ''}
        ${good || bad ? `<dl class="how-when">${good ? `<div class="how-card"><dt class="up">Helps when</dt><dd>${esc(good)}</dd></div>` : ''}${bad ? `<div class="how-card"><dt class="down">Hurts when</dt><dd>${esc(bad)}</dd></div>` : ''}</dl>` : ''}
        ${lib ? `<p class="how-many">${[lib.many, lib.data === 'earnings' ? 'Needs company reports, so it does not trade on funds, indices or crypto. The company’s own outlook is not in the data.' : '', 'The lengths are set for daily candles. Change them with the settings button above.'].filter(Boolean).map(esc).join(' ')}</p>` : w?.read ? '<p class="how-many">Your AI read the code and wrote this, so check it against the code.</p>' : ''}</div>
      <div class="how-code">${lib || w ? realHtml(entry, name) : ''}<div class="how-bar"><b>Pine code</b><span><button type="button" class="link-btn" data-how="copy">Copy</button><button type="button" class="link-btn" data-how="edit">Open in the editor</button></span></div><pre tabindex="0"><code>${s ? highlight(s.code) : 'This script was deleted.'}</code></pre></div></div></div>`;
  }
  async function onHow(what) {
    const e = active(), s = e && scriptStore.get(e.inst.scriptId); if (!s) return;
    if (what === 'change') { hide(false); show('build'); builder.focus(); }
    if (what === 'many') tester.setScope('many');
    if (what === 'copy') { try { await navigator.clipboard.writeText(s.code); toast('Code copied'); } catch { toast('Your Mac did not allow copying.'); } }
    if (what === 'edit') openCode(s);
    if (what === 'trade') { const L = lastTrade(e); if (L) tester.gotoTrade(getView().state.symbol, L.from, L.to); }
    if (what === 'explain' && !reading) {
      if (!inApp()) { toast('Nova can explain code inside the Nova app.'); return; }
      reading = s.id; tester.render();
      try { await explainCode(s, ask); } catch (err) { toast(err.message); } finally { reading = ''; tester.render(); }
    }
  }
  /** Your own opens for editing. A ready one opens as a copy, so the original stays. */
  async function openCode(s) {
    if (!s.ready) { editor.edit(s.id); return; }
    if (await editor.confirmDiscard()) { editor.loadTemplate({ name: s.name, code: s.code }); editor.open(); }
  }

  tester.onRender = () => { paint(); clearTimeout(score.timer); score.timer = setTimeout(score, 250); };
  scriptStore.onChange(() => { if (tester.isOpen) { paint(); score(); } });
  paint();
  return {
    pick, many, openCode,
    open(which = 'list', text = '') { hide(false, false); tester.setView(getView()); if (!tester.isOpen) tester.open(); show(which); if (which === 'build') { if (text) builder.startNew(); builder.focus(); if (text) builder.say(text); } },
    named: (text) => named(text, mine()),
  };
}
