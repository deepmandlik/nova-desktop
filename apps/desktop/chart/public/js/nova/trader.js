// Nova's side of the paper trading panel: it reads a chart, offers one trade with a stop, a target and a size,
// and places it on the paper account. Practice money only: nothing here can reach a broker.
import { createFeed, displayTicker, parseSymbol, tfById } from '../datafeed.js';
import { futureTimes } from '../future-times.js';
import { esc, store } from '../util.js';
import { locale } from '../i18n.js';
import { brief, plan, read } from './analysis.js';
import { logoHtml } from './logos.js';

export const RISK = 1; // % of the account lost when a stop is hit
export const MOST = 20; // % of the account in one trade
export const OPEN = 3; // trades Nova holds at once when it trades by itself
const EVERY = 15 * 60e3, FRESH = 25 * 60, WAIT = 24 * 3600;

/**
 * The one trade Nova would take on these candles, or why it takes none. f: read() from analysis.js.
 * → { side, entry, sl, tp, ratio, why, wrong } or { none: 'why' }. money writes a price.
 */
export function setup(f, money) {
  if (!f) return { none: 'This chart has too few candles to read. Try a smaller timeframe.' };
  if (!f.trend) return { none: 'There is no clear trend. Nova waits until the highs and lows move the same way.' };
  const up = f.trend > 0, d = up ? 1 : -1, px = f.price, a = f.atr;
  if (!(a > 0)) return { none: 'The price has not moved enough to read.' };
  if (up ? f.rsi >= 75 : f.rsi <= 25) return { none: `The price ${up ? 'rose' : 'fell'} very fast (RSI ${Math.round(f.rsi)}). Nova waits for a pause.` };
  if (f.break && f.break.up !== up) return { none: `The trend is ${up ? 'up' : 'down'}, but the last break went the other way. Nova waits until they agree.` };
  const zone = up ? f.demand[0] : f.supply[0], turn = up ? f.lows[f.lows.length - 1] : f.highs[f.highs.length - 1], line = up ? f.support : f.resistance;
  const stops = [zone && { p: up ? zone.bottom : zone.top, say: up ? 'the area where buyers last stepped in' : 'the area where sellers last stepped in' }, turn && { p: turn.price, say: up ? 'the last low' : 'the last high' }, { p: line.price, say: up ? 'support' : 'resistance' }]
    .filter(Boolean).map((s) => ({ ...s, at: s.p - d * 0.25 * a })).map((s) => ({ ...s, far: (px - s.at) * d })).filter((s) => s.far >= 0.8 * a && s.far <= 3.5 * a).sort((x, y) => x.far - y.far);
  const stop = stops[0];
  if (!stop) return { none: 'There is no good place for a stop near the price. Nova waits for a better entry.' };
  const wall = up ? plan(f).cap : plan(f).floor < px ? plan(f).floor : null, open = (up ? f.resistance : f.support).edge && !(up ? f.supply[0] : f.demand[0]);
  const room = wall == null ? Infinity : (wall - px) * d;
  if (!open && room < 1.5 * stop.far) return { none: `The next ${up ? 'ceiling' : 'floor'} at ${money(wall)} is too close: the possible gain is less than 1.5 times the possible loss.` };
  const tp = !open && room <= 4 * stop.far ? wall - d * 0.1 * a : px + d * 2 * stop.far;
  if (!(tp > 0)) return { none: 'There is no sensible target below this price.' };
  return {
    side: up ? 'buy' : 'sell', entry: px, sl: stop.at, tp, ratio: ((tp - px) * d) / stop.far,
    why: `The trend is ${up ? 'up' : 'down'}${f.break ? ` and the last break was ${up ? 'above' : 'below'} ${money(f.break.price)}` : ''}. The stop sits just ${up ? 'under' : 'over'} ${stop.say}.`,
    wrong: `A move ${up ? 'below' : 'above'} ${money(stop.at)} proves this wrong.`,
  };
}

/** How many to trade: 1% of the account at risk, never more than a fifth of it in one trade. 0: too expensive. */
export function sizeFor({ equity, entry, sl, room = Infinity, whole = true }) {
  const each = Math.abs(entry - sl);
  if (!(equity > 0) || !(each > 0) || !(entry > 0)) return 0;
  const q = Math.min((equity * RISK) / 100 / each, (equity * MOST) / 100 / entry, room / entry);
  if (!(q > 0)) return 0;
  return whole ? Math.floor(q) : Number(q.toPrecision(3)) * entry > room ? Number((q * 0.99).toPrecision(3)) : Number(q.toPrecision(3));
}

const num = (v) => v.toLocaleString(locale, { maximumFractionDigits: 0 });
const signed = (v) => `${v < 0 ? '−' : v > 0 ? '+' : ''}${Math.abs(v).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const tone = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : '');
const coin = (sym) => !['YAHOO', 'VCI'].includes(parseSymbol(sym).source) || /-USD$/.test(sym);
const clock = (ms) => new Date(ms).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });

export class NovaTrader {
  /** panel: the trading panel. getWatchlist: the shown list's symbols. fmtPrice and fmtQty write numbers the panel's way. */
  constructor({ panel, getWatchlist = () => [], fmtPrice, fmtQty, load = null }) {
    Object.assign(this, { panel, getWatchlist, fmtPrice, fmtQty });
    this.load = load || (async (sym, tf) => { const r = await createFeed(sym, tfById(tf)).loadInitial(); return { bars: r.bars, tz: r.meta?.tzOffset || 0, precision: r.meta?.precision }; });
    this.ask = null; // the AI, when this page is inside Nova
    this.idea = null; this.busy = false; this.checking = false; this.second = '';
    this.state = { auto: false, tf: '1D', note: '', ...store.get('novaTrader', {}) };
    if (!['1D', '1h'].includes(this.state.tf)) this.state.tf = '1D';
    if (panel.evaluate && this.state.auto) this.start(20000);
  }

  save() { store.set('novaTrader', this.state); }
  redraw() { if (this.panel.isOpen) this.panel.render(); }
  key(v = this.panel.view) { return v ? `${v.state.symbol}|${v.state.tf}|${!!v.replay}` : ''; }

  // --- one trade on the chart in front ------------------------------------------------------------

  /** plan: the buy, stop and sell prices of the analysis, used as they are. Without it Nova looks for a trade itself. */
  async find(plan = null) {
    const v = this.panel.view, key = this.key(v);
    this.panel.tab = 'nova'; this.idea = null; this.second = '';
    if (!v?.bars?.length || !v.feed) { this.panel.toast('Wait for the chart to load, then ask again.'); return; }
    const f = read(v.bars), money = (x) => v.formatPrice(x), symbol = v.state.symbol;
    const s = plan ? { side: 'buy', entry: plan.entry, sl: plan.stop, tp: plan.target, why: 'From the analysis: price is at its buying area.' } : setup(f, money);
    this.idea = { ...s, key, symbol, tf: v.state.tf };
    const acct = this.panel.accountFor(v);
    if (!s.none && acct.positions[symbol]) this.idea = { key, symbol, none: `There is already an open paper trade on ${displayTicker(symbol)}. Close it first.` };
    if (!this.idea.none) {
      this.idea.sl = this.panel.roundPrice(symbol, s.sl); this.idea.tp = this.panel.roundPrice(symbol, s.tp);
      this.idea.qty = this.size(acct, this.idea, s.entry);
      if (!this.idea.qty) this.idea = { key, symbol, none: 'One share costs more than Nova puts in one trade. Raise the starting balance under Account to trade it.' };
      else { this.sketch(v, this.idea); if (this.ask) this.look(f, v, this.idea); }
    }
    this.redraw();
  }

  size(acct, idea, entry) {
    const room = Math.max(0, acct.equity * acct.settings.leverage - acct.exposure(idea.symbol));
    return sizeFor({ equity: acct.equity, entry, sl: idea.sl, room, whole: !coin(idea.symbol) });
  }

  /** Entry, stop and target as a position on the chart. Only one at a time. */
  sketch(v, i) {
    this.wipe(v);
    if (!v.drawings || v.replay) return;
    const t = futureTimes(v.bars, v.tf, 14), at = v.bars[v.bars.length - 1].time;
    v.drawings.items.push({ id: crypto.randomUUID(), nova: true, idea: true, type: i.side === 'buy' ? 'long' : 'short', p1: { time: at, price: i.entry }, p2: { time: t[13] ?? at + 14 * (v.tf?.sec || 86400), price: i.tp }, p3: { time: at, price: i.sl }, color: i.side === 'buy' ? '#34B886' : '#EF6A60' });
    v.drawings._changed(true);
  }
  wipe(v) { const d = v?.drawings; if (d?.items.some((x) => x.idea)) { d.items = d.items.filter((x) => !x.idea); d._changed(true); } }

  /** What the user's own AI thinks of the trade. The numbers stay Nova's. */
  async look(f, v, idea) {
    this.second = 'wait';
    try {
      const m = (x) => v.formatPrice(x);
      const text = await this.ask(`Practice trade with fake money. Use only these chart facts and do not look up a portfolio.\n${brief(f, displayTicker(idea.symbol), idea.tf, m)}\n\nThe idea: ${idea.side} near ${m(idea.entry)}, stop ${m(idea.sl)}, target ${m(idea.tp)}.\nIn at most 3 short sentences of plain words, say the strongest reason for it, the strongest reason against it, and what to watch. Do not promise a profit. No lists and no code.`);
      if (this.idea === idea) this.second = String(text).replace(/```[\s\S]*?(```|$)/g, '').replace(/[*#`]/g, '').trim().slice(0, 600);
    } catch { if (this.idea === idea) this.second = ''; }
    this.redraw();
  }

  take() {
    const v = this.panel.view, i = this.idea;
    if (!i || i.none || i.key !== this.key(v)) return;
    const px = this.panel.priceOf(v), d = i.side === 'buy' ? 1 : -1;
    if (!((px - i.sl) * d > 0 && (i.tp - px) * d > 0 && (i.tp - px) * d >= (px - i.sl) * d)) { this.idea = { key: i.key, symbol: i.symbol, none: 'The price moved while you were deciding, and this trade no longer makes sense. Ask Nova again.' }; this.wipe(v); this.redraw(); return; }
    const acct = this.panel.accountFor(v);
    const ok = this.panel.placeNova(acct, { symbol: i.symbol, side: i.side, qty: this.size(acct, i, px), sl: i.sl, tp: i.tp, why: i.why }, { price: px, time: this.panel.timeOf(v) });
    if (ok) { this.idea = null; this.second = ''; this.wipe(v); }
    this.redraw();
  }

  skip() { this.idea = null; this.second = ''; this.wipe(this.panel.view); this.redraw(); }

  // --- trading by itself ----------------------------------------------------------------------------

  setAuto(on) {
    this.state.auto = on; this.save();
    clearTimeout(this.timer);
    if (on) this.start(0); else this.state.note = '';
    this.redraw();
  }
  start(wait) { clearTimeout(this.timer); this.timer = setTimeout(async () => { await this.round().catch(() => {}); if (this.state.auto) this.start(EVERY); }, wait); }

  symbols() { return [...new Set(this.getWatchlist().filter((s) => /^[A-Z]+:[^\s^]+$/.test(s) && !s.startsWith('CRYPTOCAP:')))].slice(0, 30); }

  /** Goes through the watchlist once and takes the trades it likes, best first. */
  async round() {
    if (this.checking || !this.state.auto) return;
    const acct = this.panel.live, now = Date.now() / 1000, list = this.symbols();
    const held = () => Object.values(acct.positions).filter((p) => p.by === 'nova').length;
    if (!list.length) { this.note('Your watchlist is empty. Add stocks to it and Nova will watch them.'); return; }
    if (held() >= OPEN) { this.note(`Holding ${OPEN} trades, the most Nova keeps open. It looks again when one closes.`); return; }
    this.checking = true; this.note(`Checking ${list.length} on your watchlist`);
    const found = []; let read1 = 0, shut = 0;
    try {
      for (const symbol of list) {
        if (!this.state.auto) return;
        if (acct.positions[symbol] || acct.orders.some((o) => o.symbol === symbol) || acct.trades.some((x) => x.by === 'nova' && x.symbol === symbol && now - (x.exitTime || 0) < WAIT)) continue;
        try {
          const { bars } = await this.load(symbol, this.state.tf);
          const f = read(bars), s = setup(f, this.fmtPrice); read1++;
          if (!s.none) found.push({ symbol, ...s });
        } catch { /* no prices for this one now */ }
      }
      let took = 0;
      for (const s of found.sort((a, b) => b.ratio - a.ratio)) {
        if (!this.state.auto || held() >= OPEN) break;
        // The price now, and whether this market is trading at all.
        const live = await this.load(s.symbol, '5m').catch(() => null), bar = live?.bars[live.bars.length - 1];
        if (!bar || Date.now() / 1000 - (bar.time - live.tz) > FRESH) { shut++; continue; }
        const d = s.side === 'buy' ? 1 : -1, px = bar.close;
        if (!this.state.auto || acct.positions[s.symbol] || (px - s.sl) * d <= 0 || (s.tp - px) * d < 1.5 * (px - s.sl) * d) continue;
        const idea = { ...s, sl: this.panel.roundPrice(s.symbol, s.sl), tp: this.panel.roundPrice(s.symbol, s.tp) }, qty = this.size(acct, idea, px);
        if (qty && this.panel.placeNova(acct, { symbol: s.symbol, side: s.side, qty, sl: idea.sl, tp: idea.tp, why: s.why }, { price: px, time: Math.floor(Date.now() / 1000) })) took++;
      }
      const at = `Checked ${read1} at ${clock(Date.now())}. `;
      this.checking = false;
      this.note(!read1 && !found.length ? `${at}Nothing new to look at.` : took ? `${at}Took ${took} ${took === 1 ? 'trade' : 'trades'}.` : shut ? `${at}${shut} ${shut === 1 ? 'looks' : 'look'} good, but ${shut === 1 ? 'its market is' : 'their markets are'} closed. Nova looks again when ${shut === 1 ? 'it opens' : 'they open'}.` : `${at}Nothing worth taking.`);
    } finally { this.checking = false; this.redraw(); }
  }
  note(text) { this.state.note = text; this.save(); this.redraw(); }

  // --- the tab ----------------------------------------------------------------------------------------

  html(acct, replay) {
    const v = this.panel.view, name = v ? displayTicker(v.state.symbol) : '', P = this.fmtPrice;
    if (this.idea && this.idea.key !== this.key(v)) { this.idea = null; this.second = ''; }
    const i = this.idea;
    const facts = i && !i.none && (() => {
      const lose = Math.abs(i.entry - i.sl) * i.qty, win = Math.abs(i.tp - i.entry) * i.qty;
      return `<div class="tn-idea"><div class="tn-h">${logoHtml(i.symbol)}<b>${i.side === 'buy' ? 'Buy' : 'Sell short'} ${this.fmtQty(i.qty)} ${esc(displayTicker(i.symbol))}</b><span class="muted">worth ${num(i.qty * i.entry)}</span></div>
        <div class="tn-nums"><span>Price now<b>${P(i.entry)}</b></span><span>Stop<b>${P(i.sl)}</b></span><span>Target<b>${P(i.tp)}</b></span><span>If it fails<b class="down">${signed(-lose)}</b></span><span>If it works<b class="up">${signed(win)}</b></span></div>
        <div class="tn-act"><button type="button" class="btn-primary" data-tr="nova-take">Place paper trade</button><button type="button" class="tb-btn" data-tr="nova-skip">Skip</button></div>
        <p>${esc(i.why)} ${esc(i.wrong)}</p>${this.second === 'wait' ? '<p class="muted"><i class="spinner"></i> Asking your AI for a second look</p>' : this.second ? `<p class="tn-ai"><b>Your AI adds</b> ${esc(this.second)}</p>` : ''}</div>`;
    })();
    const auto = this.panel.evaluate && !replay ? `<div class="tn-auto"><button type="button" class="tn-switch" role="switch" aria-checked="${this.state.auto}" data-tr="nova-auto"><i></i><span><b>Let Nova trade on its own</b><small>${this.state.auto ? esc(this.state.note || 'Starting') : `Watches your watchlist every 15 minutes while the chart is open. Up to ${OPEN} trades, ${RISK}% of the account at risk in each.`}</small></span></button>
      <span class="nw-seg" role="group" aria-label="Candles Nova reads">${[['1D', 'Daily'], ['1h', 'Hourly']].map(([id, l]) => `<button type="button" data-tr="nova-tf" data-sym="${id}" class="${this.state.tf === id ? 'on' : ''}" aria-pressed="${this.state.tf === id}">${l}</button>`).join('')}</span></div>` : '';
    const open = Object.entries(acct.positions).filter(([, p]) => p.by === 'nova'), done = acct.trades.filter((x) => x.by === 'nova');
    const won = done.filter((x) => x.pnl > 0).length, net = done.reduce((s, x) => s + x.pnl, 0);
    const card = ([sym, p]) => {
      const last = acct.last[sym] ?? p.avg, u = acct.unrealized(sym), long = p.qty > 0;
      const span = p.sl != null && p.tp != null ? Math.abs(p.tp - p.sl) : 0, at = (x) => Math.max(0, Math.min(100, (Math.abs(x - p.sl) / span) * 100 * ((x - p.sl) * (long ? 1 : -1) > 0 ? 1 : 0)));
      return `<div class="tn-pos"><div class="tn-h">${logoHtml(sym)}<button type="button" class="tr-sym" data-tr="open" data-sym="${esc(sym)}">${esc(displayTicker(sym))}</button><span class="muted">${long ? 'Bought' : 'Sold short'} ${this.fmtQty(p.qty)} at ${P(p.avg)}</span><b class="${tone(u)}">${signed(u)}</b><button type="button" class="tb-btn" data-tr="close" data-sym="${esc(sym)}">Close</button></div>
        ${span ? `<div class="tn-track" role="img" aria-label="Price ${P(last)}, stop ${P(p.sl)}, target ${P(p.tp)}"><i class="lose" style="width:${at(p.avg).toFixed(1)}%"></i><i class="win" style="left:${at(p.avg).toFixed(1)}%"></i><u style="left:${at(last).toFixed(1)}%"></u></div><div class="tn-ends"><span>Stop ${P(p.sl)}</span><span>Now ${P(last)}</span><span>Target ${P(p.tp)}</span></div>` : ''}
        ${p.why ? `<p>${esc(p.why)}</p>` : ''}</div>`;
    };
    const past = done.slice(-6).reverse().map((x) => `<li><span class="tn-h">${logoHtml(x.symbol)}<b>${esc(displayTicker(x.symbol))}</b><span class="muted">${x.reason === 'Take profit' ? 'Reached its target' : x.reason === 'Stop loss' ? 'Hit its stop' : 'Closed by hand'}</span></span><b class="${tone(x.pnl)}">${signed(x.pnl)}</b></li>`).join('');
    return `<div class="tn"><section class="tn-left" aria-label="Nova's next trade">
        <h3>Nova trades with practice money</h3><p class="muted">Real prices, fake money. No real order is ever sent.</p>
        ${facts || `${i?.none ? `<div class="tn-none"><b>No trade on ${esc(displayTicker(i.symbol))} now</b><p>${esc(i.none)}</p></div>` : ''}<button type="button" class="btn-primary tn-go" data-tr="nova-find"${v ? '' : ' disabled'}>${i?.none ? 'Look again' : `Find a trade on ${esc(name)}`}</button>`}
        ${auto}</section>
      <section class="tn-right" aria-label="Nova's trades"><div class="tn-score"><span>Open<b>${open.length}</b></span><span>Finished<b>${done.length}</b></span><span>Made money<b>${done.length ? `${won} of ${done.length}` : '—'}</b></span><span>Result<b class="${tone(net)}">${done.length ? signed(net) : '—'}</b></span></div>
        ${open.length || past ? `${open.map(card).join('')}${past ? `<h4>Finished</h4><ul class="tn-past">${past}</ul>` : ''}` : '<div class="st-empty"><b>Nova has not traded yet</b><span>Its trades show here with the reason for each one. You can close any of them.</span></div>'}</section></div>`;
  }

  click(act, value) {
    if (act === 'nova-find') this.find();
    else if (act === 'nova-take') this.take();
    else if (act === 'nova-skip') this.skip();
    else if (act === 'nova-auto') this.setAuto(!this.state.auto);
    else if (act === 'nova-tf') { this.state.tf = value; this.save(); if (this.state.auto) this.start(0); this.redraw(); } else return false;
    return true;
  }
}
