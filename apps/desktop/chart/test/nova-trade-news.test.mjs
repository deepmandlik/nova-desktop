// Nova's paper trades, the news mood and the two month calendars.
import assert from 'node:assert/strict';
import { it as test } from 'vitest';
const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
globalThis.window ??= Object.assign(new EventTarget(), { location: { search: '', href: 'http://localhost/' } });
const { setup, sizeFor, NovaTrader, OPEN } = await import('../public/js/nova/trader.js');
const { PaperAccount } = await import('../public/js/paper.js');
const { read } = await import('../public/js/nova/analysis.js');
const { toneOf, moodOf } = await import('../public/js/nova/mood.js');
const { daysOf, shiftMonth, earningsDay, onePerCompany, monthHtml, meaningOf } = await import('../public/js/nova/month.js');
const { shapeBuzz } = await import('../lib/nova-data.mjs');

const wave = (n, drift, seed = 0, size = 4) => Array.from({ length: n }, (_, i) => { const mid = 100 + drift * i + size * Math.sin(i / 5 + seed), open = mid - Math.cos(i / 5 + seed) * 0.6, close = mid + Math.cos(i / 5 + seed) * 0.6; return { time: 1.7e9 + i * 86400, open, close, high: Math.max(open, close) + 0.5, low: Math.min(open, close) - 0.5, volume: 1000 }; });
const money = (v) => v.toFixed(2);

test('a trade always has its stop and target on the right sides, and enough to gain', () => {
  let buys = 0, sells = 0, none = 0;
  for (let k = 0; k < 400; k++) {
    const f = read(wave(120 + (k % 60), k % 2 ? 0.25 : -0.12, k / 7, 2 + (k % 5)));
    const s = setup(f, money);
    if (s.none) { none++; assert.ok(s.none.length > 10); continue; }
    const d = s.side === 'buy' ? 1 : -1;
    if (d > 0) buys++; else sells++;
    assert.equal(Math.sign(f.trend), d);
    assert.ok((s.entry - s.sl) * d > 0 && (s.tp - s.entry) * d > 0 && s.tp > 0);
    assert.ok(s.ratio >= 1.3, `${s.ratio}`);
  }
  assert.ok(buys > 5 && sells > 5 && none > 5, `${buys} ${sells} ${none}`);
});
test('no trade without candles or a trend', () => {
  assert.ok(setup(null, money).none);
  assert.ok(setup({ ...read(wave(150, 0.2)), trend: 0 }, money).none);
});
test('a stop costs 1% of the account, and one trade never takes more than a fifth of it', () => {
  assert.equal(sizeFor({ equity: 100000, entry: 100, sl: 90 }), 100);
  assert.equal(sizeFor({ equity: 100000, entry: 100, sl: 99 }), 200);
  assert.equal(sizeFor({ equity: 1000, entry: 5000, sl: 4900 }), 0);
  assert.ok(Math.abs(sizeFor({ equity: 100000, entry: 50000, sl: 48000, whole: false }) - 0.4) < 1e-9);
  assert.equal(sizeFor({ equity: 100000, entry: 100, sl: 90, room: 500 }), 5);
  assert.equal(sizeFor({ equity: 100000, entry: 100, sl: 100 }), 0);
});

function desk(prices) {
  const live = new PaperAccount(), said = [];
  const panel = { live, evaluate: true, isOpen: false, tab: '', toast: (x) => said.push(x), render() {}, view: null, roundPrice: (_, p) => Number(p.toFixed(2)),
    placeNova: (acct, o, at) => { const r = acct.placeOrder({ ...o, type: 'market', by: 'nova' }, at); if (!r.ok) said.push(r.error); return r.ok; } };
  const nova = new NovaTrader({ panel, getWatchlist: () => [...Object.keys(prices), '###Tech', 'YAHOO:^NSEI'], fmtPrice: money, fmtQty: String, load: async (s, tf) => {
    const bars = prices[s].bars; if (tf !== '5m') return { bars, tz: 0 };
    const c = bars[bars.length - 1].close; return { bars: [{ time: Date.now() / 1000 - prices[s].age, close: c }], tz: 0 };
  } });
  nova.state.auto = true;
  return { live, nova, said };
}
const good = (() => { for (let k = 0; ; k++) { const b = wave(150, 0.25, k / 9, 3), s = setup(read(b), money); if (s.side === 'buy' && s.ratio > 1.6) return b; } })();

test('by itself Nova takes trades from the watchlist, at most three, each with a stop', async () => {
  const { live, nova } = desk(Object.fromEntries('ABCDE'.split('').map((x) => [`YAHOO:${x}`, { bars: good, age: 60 }])));
  assert.equal(nova.symbols().length, 5);
  await nova.round();
  const held = Object.values(live.positions);
  assert.equal(held.length, OPEN);
  for (const p of held) assert.ok(p.by === 'nova' && p.why && p.sl < p.avg && p.tp > p.avg);
  await nova.round();
  assert.equal(Object.keys(live.positions).length, OPEN);
});
test('it leaves closed markets, the user\'s own trades and a stock it just sold alone, and stops when switched off', async () => {
  const shut = desk({ 'YAHOO:A': { bars: good, age: 7200 } });
  await shut.nova.round();
  assert.equal(Object.keys(shut.live.positions).length, 0); assert.match(shut.nova.state.note, /closed/);
  const mine = desk({ 'YAHOO:A': { bars: good, age: 60 } }), px = good.at(-1).close;
  mine.live.placeOrder({ symbol: 'YAHOO:A', side: 'buy', type: 'market', qty: 1 }, { price: px });
  await mine.nova.round();
  assert.equal(mine.live.positions['YAHOO:A'].qty, 1); assert.equal(mine.live.positions['YAHOO:A'].by, undefined);
  const again = desk({ 'YAHOO:A': { bars: good, age: 60 } });
  await again.nova.round(); again.live.closePosition('YAHOO:A', { time: Date.now() / 1000 });
  assert.equal(again.live.trades[0].by, 'nova');
  await again.nova.round(); assert.equal(Object.keys(again.live.positions).length, 0);
  const off = desk({ 'YAHOO:A': { bars: good, age: 60 } }); off.nova.state.auto = false;
  await off.nova.round(); assert.equal(Object.keys(off.live.positions).length, 0);
});
test('Nova\'s mark survives saving, and goes when the trade is closed or turned round', () => {
  const a = new PaperAccount();
  a.placeOrder({ symbol: 'X', side: 'buy', type: 'market', qty: 5, sl: 90, tp: 120, by: 'nova', why: 'w' }, { price: 100 });
  const b = new PaperAccount({}, JSON.parse(JSON.stringify(a)));
  assert.equal(b.positions.X.by, 'nova');
  b.placeOrder({ symbol: 'X', side: 'sell', type: 'market', qty: 8 }, { price: 110 });
  assert.equal(b.trades[0].by, 'nova'); assert.equal(b.trades[0].why, 'w'); assert.equal(b.positions.X.by, undefined);
});

test('headline tone', () => {
  for (const s of ['Nvidia beats estimates and raises guidance', 'Apple shares surge to a record high', 'Tesla narrows its quarterly loss', 'Inflation falls to 2.1%']) assert.equal(toneOf(s), 1, s);
  for (const s of ['Boeing misses estimates', 'Intel cuts its dividend', "Japan's unemployment rate rises to 2.5%", 'SEC sues a crypto exchange', 'Ford fails to beat forecasts']) assert.equal(toneOf(s), -1, s);
  for (const s of ['Microsoft to hold its annual meeting', 'Fed cuts interest rates', 'Startup raises $20M', '', null]) assert.equal(toneOf(s), 0, String(s));
});
test('mood by company adds up', () => {
  const m = moodOf([{ title: 'A beats', tickers: ['A', 'A'], t: 1 }, { title: 'A sinks', tickers: ['A', 'B'], t: 2 }, { title: 'Meeting today', tickers: [], t: 3 }]);
  assert.deepEqual(m.all, { good: 1, flat: 1, bad: 1 });
  assert.deepEqual(m.companies.map((c) => [c.s, c.good, c.flat, c.bad, c.n]), [['A', 1, 0, 1, 2], ['B', 0, 0, 1, 1]]);
});
test('months start on Monday and are whole weeks', () => {
  for (let m = '2026-01', k = 0; k < 40; k++, m = shiftMonth(m, 1)) {
    const d = daysOf(m);
    assert.equal(d.length % 7, 0); assert.equal(new Date(`${d[0]}T00:00Z`).getUTCDay(), 1); assert.ok(d.includes(`${m}-01`)); assert.equal(new Set(d).size, d.length);
  }
  assert.equal(shiftMonth('2026-12', 1), '2027-01'); assert.equal(shiftMonth('2026-01', -1), '2025-12');
});
test('an earnings day is the market\'s own day, and a company shows once', () => {
  assert.equal(earningsDay({ t: Date.UTC(2026, 11, 17, 21) / 1000, c: 'US' }), '2026-12-17');
  assert.equal(earningsDay({ t: Date.UTC(2026, 11, 18, 1) / 1000, c: 'US' }), '2026-12-17');
  assert.equal(earningsDay({ t: Date.UTC(2026, 11, 18) / 1000, c: 'US' }), '2026-12-18');
  const t = Date.UTC(2026, 11, 3, 12) / 1000;
  assert.deepEqual(onePerCompany([{ s: 'RY.TO', n: 'Royal Bank of Canada', t, c: 'CA', m: 9 }, { s: 'RY', n: 'ROYAL BANK OF CANADA', t, c: 'US', m: 8 }, { s: 'TD', n: 'Toronto Dominion', t, c: 'US' }]).map((e) => e.s), ['RY', 'TD']);
});
test('the month page escapes names and says what is on each day', () => {
  const html = monthHtml({ month: '2026-12', days: { '2026-12-25': [{ n: 1 }] }, picked: '2026-12-25', today: '2026-12-25', cell: (l) => `<i>${l.length}</i>`, count: (l) => `${l.length} "things"` });
  assert.match(html, /aria-selected="true"/); assert.ok(!html.includes('1 "things"')); assert.equal((html.match(/data-day/g) || []).length, 35);
  assert.ok(meaningOf('CPI YoY')); assert.equal(meaningOf('Budget Balance'), '');
});
test('Reddit counts: checked, and everyday words left out', () => {
  assert.deepEqual(shapeBuzz({ results: [{ ticker: 'SPY', name: 'S&amp;P', mentions: 5, mentions_24h_ago: 2, upvotes: 1 }, { ticker: 'IT', mentions: 9 }, { ticker: '<b>', mentions: 9 }, { ticker: 'BRK.B', name: 'B', mentions: 1 }] }).map((r) => [r.s, r.n, r.count]), [['SPY', 'S&P', 5], ['BRK-B', 'B', 1]]);
  assert.deepEqual(shapeBuzz(null), []);
});
