// The strategy tester's page under its chart: performance analysis and trades analysis. Only HTML from numbers.
import { esc, fixed } from '../util.js';

const EYE = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** The small bar above the chart. */
export function linesHtml(l) {
  const one = (id, name, on) => `<button type="button" data-st-line="${id}" aria-pressed="${on}">${name}</button>`;
  const extra = (id, name, color) => `<button type="button" class="st-extra" data-st-line="${id}" aria-pressed="${!!l[id]}" style="--c:${color}"><i>${EYE}</i>${name}</button>`;
  return `<div class="st-lines"><div class="st-seg" role="group" aria-label="Main line">${one('equity', 'Equity', l.main !== 'profit')}${one('profit', 'Total profit', l.main === 'profit')}</div>
    <div class="st-extras" role="group" aria-label="Also show">${extra('hold', 'Buy and hold', '#8E8A82')}${extra('fall', 'Drawdown', '#EC5246')}${extra('swings', 'Best and worst of each trade', '#4FA3F7')}</div></div>`;
}

/** Trades sorted into about ten equal steps of profit in %: [{ from, to, n, win, end }]. A step never crosses zero.
 *  A few far-off trades go into the last step on their side (end), so they do not squeeze the rest together. */
export function spread(trades, want = 10) {
  const v = trades.map((t) => t.pnlPct).filter(Number.isFinite); if (!v.length) return [];
  const up = [...v].sort((a, b) => a - b), cut = Math.floor(v.length * 0.05), lo = Math.min(0, up[cut]), hi = Math.max(0, up[up.length - 1 - cut]);
  const raw = (hi - lo || 1) / want, ten = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((k) => k * ten).find((x) => x >= raw);
  const a = Math.floor(lo / step + 1e-9), out = Array.from({ length: Math.max(1, Math.ceil(hi / step - 1e-9) - a) }, (_, i) => ({ from: (a + i) * step, to: (a + i + 1) * step, n: 0, win: a + i >= 0 }));
  // A trade at exactly zero is not a win, the same as in the numbers above.
  for (const x of v) { const k = x > 0 ? Math.ceil(x / step - 1e-9) - 1 : Math.floor(x / step + 1e-9); const i = Math.max(0, Math.min(out.length - 1, (x === 0 && a < 0 ? -1 : k) - a)); out[i].n++; }
  if (up[0] < out[0].from) out[0].end = -1;
  if (up.at(-1) > out.at(-1).to) out.at(-1).end = 1;
  return out;
}

const table = (head, rows) => `<div class="st-scroll"><table class="st-table"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const sides = (s, f) => { const cols = [s, s.long, s.short]; return (label, key, how = 'num', tone = false) => `<tr><td>${esc(label)}</td>${cols.map((c) => `<td class="${tone ? f.cls(c[key]) : ''}">${typeof how === 'function' ? how(c) : f[how](c[key])}</td>`).join('')}</tr>`; };
const bars = (rows) => { const top = Math.max(...rows.map((r) => Math.abs(r[1]) || 0), 1e-9); return `<div class="st-bars">${rows.map(([name, v, text, tone]) => `<div><span>${name}</span><i><b class="${tone}" style="width:${Number.isFinite(v) ? Math.max(1, (Math.abs(v) / top) * 100).toFixed(1) : 0}%"></b></i><em>${text}</em></div>`).join('')}</div>`; };

export function performanceHtml(r, f) {
  const s = r.summary, row = sides(s, f), one = (k, v, tone = '') => `<div><dt>${k}</dt><dd class="${tone}">${v}</dd></div>`;
  return `<section class="st-part"><h3>Performance analysis</h3>
    <div class="st-two"><div class="st-card"><h4>Where the money came from</h4>${bars([
      ['Won', s.grossProfit, f.money(s.grossProfit, true), 'up'], ['Lost', s.grossLoss, f.money(s.grossLoss), 'down'], ['Kept', s.netProfit, f.money(s.netProfit, true), f.cls(s.netProfit)]])}
      <p>Fees of ${f.money(s.commission)} are already taken out.</p></div>
      <div class="st-card"><h4>Against buy and hold</h4>${bars([
        ['Strategy', s.netProfitPct, f.pct(s.netProfitPct), f.cls(s.netProfitPct)], ['Buy and hold', s.buyHoldPct, f.pct(s.buyHoldPct), 'hold']])}
      <p>${Number.isFinite(s.buyHoldPct) ? (Math.abs(s.netProfitPct - s.buyHoldPct) < 0.005 ? 'Both ended in the same place.' : `The strategy ended ${f.pct(Math.abs(s.netProfitPct - s.buyHoldPct), false).replace('%', '')} points ${s.netProfitPct > s.buyHoldPct ? 'ahead' : 'behind'}. It was in the market ${f.pct(s.exposurePct, false)} of the time.`) : 'There is nothing to compare with yet.'}</p></div></div>
    ${table(['Returns', 'All', 'Long', 'Short'], [
      row('Net profit', 'netProfit', (c) => `${f.money(c.netProfit, true)} <small>${f.pct(c.netProfitPct)}</small>`, true), row('Gross profit', 'grossProfit', 'money'), row('Gross loss', 'grossLoss', 'money'),
      row('Profit factor', 'profitFactor'), row('Fees paid', 'commission', 'money')])}
    <dl class="st-facts">${one('Biggest drawdown', `${f.money(-s.maxDrawdown)} <small>${f.pct(-s.maxDrawdownPct)}</small>`, s.maxDrawdown > 0 ? 'down' : '')}${one('Sharpe ratio', f.num(s.sharpe))}${one('Sortino ratio', f.num(s.sortino))}${one('Time in the market', f.pct(s.exposurePct, false))}${one('Open profit', f.money(s.openPnl, true), f.cls(s.openPnl))}${one('Final equity', f.money(s.finalEquity))}</dl></section>`;
}

export function tradesHtml(r, f) {
  const s = r.summary, row = sides(s, f), b = spread(r.trades), most = Math.max(1, ...b.map((x) => x.n)), d = b.length && b[0].to - b[0].from < 1 ? 1 : 0;
  if (!r.trades.length) return '<section class="st-part"><h3>Trades analysis</h3><p class="st-quiet">No trade has closed yet.</p></section>';
  const said = (x) => `${x.n} ${x.n === 1 ? 'trade' : 'trades'} ${x.end === -1 ? `under ${fixed(x.to, d)}%` : x.end === 1 ? `over ${fixed(x.from, d)}%` : `from ${fixed(x.from, d)}% to ${fixed(x.to, d)}%`}`;
  const share = (n) => (n / s.trades) * 100;
  return `<section class="st-part"><h3>Trades analysis</h3>
    <div class="st-two"><div class="st-card"><h4>How the trades ended</h4>
      <div class="st-spread" role="img" aria-label="${esc(b.filter((x) => x.n).map(said).join(', '))}">${b.map((x) => `<div title="${said(x)}"><span>${x.n || ''}</span><i class="${x.win ? 'up' : 'down'}" style="height:${((x.n / most) * 100).toFixed(1)}%"></i><em>${x.end === -1 ? `under ${fixed(x.to, d)}` : x.end === 1 ? `${fixed(x.from, d)}+` : fixed(x.from, d)}%</em></div>`).join('')}</div></div>
      <div class="st-card"><h4>Winners and losers</h4><div class="st-ratio" aria-hidden="true"><i class="up" style="flex:${s.wins}"></i><i class="down" style="flex:${s.losses}"></i></div>
      <dl class="st-split"><div><dt><i class="up"></i>Won</dt><dd>${s.wins} <small>${f.pct(share(s.wins), false)}</small></dd></div><div><dt><i class="down"></i>Lost</dt><dd>${s.losses} <small>${f.pct(share(s.losses), false)}</small></dd></div><div><dt>Average win</dt><dd class="${f.cls(s.avgWin)}">${f.money(s.avgWin, true)}</dd></div><div><dt>Average loss</dt><dd class="${f.cls(s.avgLoss)}">${f.money(s.avgLoss, true)}</dd></div></dl></div></div>
    ${table(['Details', 'All', 'Long', 'Short'], [
      row('Closed trades', 'trades', (c) => c.trades), row('Won', 'wins', (c) => c.wins), row('Lost', 'losses', (c) => c.losses), row('Share won', 'winRate', (c) => f.pct(c.winRate, false)),
      row('Average trade', 'avgTrade', (c) => `${f.money(c.avgTrade, true)} <small>${f.pct(c.avgTradePct)}</small>`, true), row('Average win', 'avgWin', (c) => f.money(c.avgWin, true), true), row('Average loss', 'avgLoss', (c) => f.money(c.avgLoss, true), true),
      row('Win size against loss size', 'ratioWinLoss'), row('Largest win', 'largestWin', (c) => f.money(c.largestWin, true), true), row('Largest loss', 'largestLoss', (c) => f.money(c.largestLoss, true), true),
      row('Average candles in a trade', 'avgBars', (c) => f.num(c.avgBars, 1)), row('Most wins in a row', 'maxConsecWins', (c) => c.maxConsecWins), row('Most losses in a row', 'maxConsecLosses', (c) => c.maxConsecLosses)])}</section>`;
}
