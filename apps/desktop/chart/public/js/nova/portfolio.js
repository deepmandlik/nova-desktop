// One strategy on many stocks, paid from one account. Each stock is tested on its own first; then its trades are
// replayed in time order against shared cash, so a trade happens only when there is room and money for it.
import { stats } from '../backtest.js';

const DAY = 86400;
/** Return over the last six months (or as much as there is) before bar i: who goes first when places are few. */
const strength = (bars, i) => { const a = bars[Math.max(0, i - 127)]?.close, b = bars[Math.max(0, i - 1)]?.close; return a > 0 ? b / a - 1 : -Infinity; };

/** Growth of a list of values: yearly, risk numbers, worst fall. times in seconds. */
export function measure(equity, times) {
  const n = equity.length, drawdown = new Float64Array(n), rets = [];
  let peak = -Infinity, fall = 0, fallPct = 0;
  for (let i = 0; i < n; i++) {
    peak = Math.max(peak, equity[i]); drawdown[i] = peak > 0 ? ((equity[i] - peak) / peak) * 100 : 0;
    fall = Math.max(fall, peak - equity[i]); fallPct = Math.max(fallPct, -drawdown[i]);
    if (i && equity[i - 1] > 0) rets.push(equity[i] / equity[i - 1] - 1);
  }
  const years = n > 1 ? (times[n - 1] - times[0]) / (365.25 * DAY) : 0, perYear = Math.sqrt(years > 0 ? rets.length / years : 252);
  const mean = rets.reduce((a, r) => a + r, 0) / (rets.length || 1), sd = Math.sqrt(rets.reduce((a, r) => a + (r - mean) ** 2, 0) / (rets.length || 1)), down = Math.sqrt(rets.reduce((a, r) => a + Math.min(r, 0) ** 2, 0) / (rets.length || 1));
  return { drawdown, maxDrawdown: fall, maxDrawdownPct: fallPct, sharpe: sd > 0 ? (mean / sd) * perYear : null, sortino: down > 0 ? (mean / down) * perYear : null, years, yearly: years >= 1 && equity[0] > 0 && equity[n - 1] > 0 ? ((equity[n - 1] / equity[0]) ** (1 / years) - 1) * 100 : null };
}

/** How alike the stocks move: the average correlation of their returns, or null with fewer than two. */
export function alike(list, times) {
  const rows = list.map(({ bars }) => { const m = new Map(bars.map((b) => [b.time, b.close])); let p = null; return times.map((t) => { const c = m.get(t), r = c != null && p != null ? c / p - 1 : null; if (c != null) p = c; return r; }); });
  let sum = 0, k = 0;
  for (let a = 0; a < rows.length; a++) for (let b = a + 1; b < rows.length; b++) {
    let n = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0;
    for (let i = 0; i < times.length; i++) { const u = rows[a][i], v = rows[b][i]; if (u == null || v == null) continue; n++; x += u; y += v; xx += u * u; yy += v * v; xy += u * v; }
    const d = Math.sqrt((xx - (x * x) / n) * (yy - (y * y) / n));
    if (n > 20 && d > 0) { sum += (xy - (x * y) / n) / d; k++; }
  }
  return k ? sum / k : null;
}

/**
 * list: [{ symbol, name, bars, report }], report as the tester makes it, run on its own full account.
 * from: the first second that counts; earlier bars only warm the averages up. most: how many to hold at once.
 * Returns a report the strategy tester can show, with `each` (per stock), `years`, `alike`, `skipped`, `money` (share of money at work).
 */
export function combine(list, { from = 0, capital = 10000, most = list.length, fee = 0 } = {}) {
  most = Math.max(1, Math.min(list.length, Math.round(most) || list.length));
  const c = fee / 100, all = new Set();
  for (const s of list) for (const b of s.bars) if (b.time >= from) all.add(b.time);
  const times = [...all].sort((a, b) => a - b), at = new Map(times.map((t, i) => [t, i])), n = times.length;
  const opens = Array.from({ length: n }, () => []), closes = Array.from({ length: n }, () => []);
  for (const s of list) {
    const cap = s.report.props.initialCapital;
    for (const tr of [...s.report.trades, ...s.report.openTrades]) {
      const i = at.get(s.bars[tr.entryIndex]?.time); if (i == null) continue; // it began before the period
      const j = tr.exitIndex == null ? null : at.get(s.bars[tr.exitIndex]?.time);
      const own = tr.entryIndex ? s.report.equity[tr.entryIndex - 1] : cap;
      opens[i].push({ s, tr, i, j, share: own > 0 ? Math.min(1, (tr.qty * tr.entryPrice) / own) : 0, rank: strength(s.bars, tr.entryIndex) });
    }
  }
  const last = new Map(), ptr = new Map(list.map((s) => [s, 0])), first = new Map(), held = new Set();
  const equity = new Float64Array(n), buyHold = new Float64Array(n), trades = [], markers = [];
  let cash = capital, now = capital, skipped = 0, fees = 0, busy = 0, work = 0;
  const worth = (l, p) => l.amount * (1 + (l.tr.side === 'short' ? -1 : 1) * (p / l.tr.entryPrice - 1));
  const label = (l) => `${l.s.name} · ${l.tr.id}`;
  const shut = (l, i) => {
    const out = (l.amount * l.tr.exitPrice) / l.tr.entryPrice * c, value = worth(l, l.tr.exitPrice), k = l.amount / l.tr.entryPrice / l.tr.qty;
    cash += value - out; fees += out; held.delete(l);
    const pnl = value - l.amount - out - l.fee;
    trades.push({ ...l.tr, id: label(l), symbol: l.s.symbol, qty: l.amount / l.tr.entryPrice, entryIndex: l.i, exitIndex: i, bars: i - l.i, pnl, pnlPct: (pnl / l.amount) * 100, commission: out + l.fee, runup: l.tr.runup * k, drawdown: l.tr.drawdown * k });
  };
  for (let i = 0; i < n; i++) {
    for (const l of closes[i]) if (held.has(l) && l.i < i) shut(l, i);
    for (const o of opens[i].sort((a, b) => b.rank - a.rank)) {
      const mine = [...held].filter((l) => l.s === o.s), names = new Set([...held].map((l) => l.s));
      if (!mine.length && names.size >= most) { skipped++; continue; }
      const room = now / most, used = mine.reduce((a, l) => a + l.amount, 0), amount = Math.min(room * o.share, room - used, cash / (1 + c));
      if (!(amount > capital * 1e-4)) { if (o.share > 0) skipped++; continue; }
      const l = { ...o, amount, fee: amount * c };
      cash -= amount + l.fee; fees += l.fee; held.add(l);
      if (l.j != null) { if (l.j === i) shut(l, i); else closes[l.j].push(l); }
    }
    for (const s of list) { // the newest known price of each stock
      let p = ptr.get(s); while (p < s.bars.length && s.bars[p].time <= times[i]) { last.set(s, s.bars[p].close); if (s.bars[p].time >= from && !first.has(s)) first.set(s, s.bars[p].close); p++; } ptr.set(s, p);
    }
    let v = 0; for (const l of held) v += worth(l, last.get(l.s));
    now = equity[i] = cash + v; if (held.size) busy++; work += now > 0 ? v / now : 0;
    buyHold[i] = list.reduce((a, s) => a + (capital / list.length) * (first.has(s) ? last.get(s) / first.get(s) : 1), 0);
  }
  const openTrades = [...held].map((l) => { const pnl = worth(l, last.get(l.s)) - l.amount - l.fee; return { id: label(l), symbol: l.s.symbol, side: l.tr.side, qty: l.amount / l.tr.entryPrice, entryIndex: l.i, entryPrice: l.tr.entryPrice, pnl, pnlPct: (pnl / l.amount) * 100, bars: n - 1 - l.i }; });
  const m = measure(equity, times), h = measure(buyHold, times), side = (k) => stats(trades.filter((t) => t.side === k), capital);
  const summary = {
    ...stats(trades, capital), long: side('long'), short: side('short'), maxDrawdown: m.maxDrawdown, maxDrawdownPct: m.maxDrawdownPct, sharpe: m.sharpe, sortino: m.sortino, yearly: m.yearly,
    openPnl: openTrades.reduce((a, t) => a + t.pnl, 0), finalEquity: equity[n - 1] ?? capital, buyHoldPct: n ? (buyHold[n - 1] / capital - 1) * 100 : null, holdFallPct: h.maxDrawdownPct,
    exposurePct: n ? (busy / n) * 100 : 0, commissionPaid: fees, bars: n,
  };
  const each = list.map((s) => {
    const t = trades.filter((x) => x.symbol === s.symbol), o = openTrades.filter((x) => x.symbol === s.symbol), pnl = [...t, ...o].reduce((a, x) => a + x.pnl, 0);
    return { symbol: s.symbol, name: s.name, trades: t.length, open: o.length, winRate: t.length ? (t.filter((x) => x.pnl > 0).length / t.length) * 100 : null, pnl, share: (pnl / capital) * 100, hold: first.has(s) ? (last.get(s) / first.get(s) - 1) * 100 : null };
  }).sort((a, b) => b.pnl - a.pnl);
  const years = [];
  for (let i = 0; i < n; i++) { const y = new Date(times[i] * 1000).getUTCFullYear(); if (years.at(-1)?.year !== y) years.push({ year: y, a: i ? equity[i - 1] : capital, b: i ? buyHold[i - 1] : capital }); Object.assign(years.at(-1), { e: equity[i], h: buyHold[i] }); }
  return {
    props: { ...(list[0]?.report.props ?? {}), initialCapital: capital }, trades, openTrades, markers, equity, buyHold, drawdown: m.drawdown, summary, times, each, skipped, most,
    money: n ? (work / n) * 100 : 0, alike: alike(list, times), years: years.map((y) => ({ year: y.year, own: (y.e / y.a - 1) * 100, hold: (y.h / y.b - 1) * 100 })),
  };
}
