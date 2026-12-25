// The strategy builder: a few picked rules become Pine Script, which the chart then tests.

/** [id, name, Pine expression, default length (null: none)] */
export const PARTS = [
  ['close', 'Price', 'close', null], ['ema', 'EMA', 'ta.ema(close, {n})', 20], ['sma', 'Simple average', 'ta.sma(close, {n})', 50], ['rsi', 'RSI', 'ta.rsi(close, {n})', 14],
  ['high', 'Highest high before', 'ta.highest(high, {n})[1]', 20], ['low', 'Lowest low before', 'ta.lowest(low, {n})[1]', 10], ['st', 'Supertrend line', 'st', null], ['macd', 'MACD line', 'macdLine', null], ['signal', 'MACD signal', 'macdSignal', null],
  ['upper', 'Upper Bollinger band', 'bbUpper', null], ['lower', 'Lower Bollinger band', 'bbLower', null], ['volume', 'Volume', 'volume', null], ['avgvol', 'Usual volume', 'ta.sma(volume, {n})', 20], ['num', 'Number', '{n}', 30],
];
export const TESTS = [['over', 'crosses above'], ['under', 'crosses below'], ['gt', 'is above'], ['lt', 'is below']];
const part = (id) => PARTS.find((p) => p[0] === id) ?? PARTS[0];
const code = ([id, n]) => part(id)[2].replace('{n}', String(Number.isFinite(Number(n)) && n !== '' && n != null ? Number(n) : part(id)[3] ?? 0));
const rule = ([a, t, b]) => (t === 'over' ? `ta.crossover(${code(a)}, ${code(b)})` : t === 'under' ? `ta.crossunder(${code(a)}, ${code(b)})` : `${code(a)} ${t === 'gt' ? '>' : '<'} ${code(b)}`);

export const PRESETS = [
  { name: 'Average cross', buy: [[['ema', 20], 'over', ['ema', 50]]], sell: [[['ema', 20], 'under', ['ema', 50]]], stop: 5, target: 0, trail: 0 },
  { name: 'Breakout', buy: [[['close'], 'gt', ['high', 20]], [['volume'], 'gt', ['avgvol', 20]]], sell: [[['close'], 'lt', ['low', 10]]], stop: 6, target: 0, trail: 0 },
  { name: 'Buy the dip', buy: [[['rsi', 14], 'over', ['num', 30]], [['close'], 'gt', ['sma', 200]]], sell: [[['rsi', 14], 'gt', ['num', 65]]], stop: 5, target: 10, trail: 0 },
  { name: 'Supertrend', buy: [[['close'], 'over', ['st']]], sell: [[['close'], 'under', ['st']]], stop: 0, target: 0, trail: 0 },
];

/** Pine for the picked rules. All buy rules must be true together; any sell rule is enough. */
export function toPine(s) {
  const all = [...s.buy, ...s.sell].flatMap(([a, , b]) => [a[0], b[0]]), uses = (...k) => k.some((x) => all.includes(x));
  const L = ['//@version=6', `strategy("${String(s.name || 'My strategy').replace(/["\\\n]/g, '')}", overlay = true, initial_capital = 10000, default_qty_type = strategy.percent_of_equity, default_qty_value = ${s.size ?? 100}, commission_type = strategy.commission.percent, commission_value = ${s.fee ?? 0.1})`, ''];
  if (uses('st')) L.push('[st, stDir] = ta.supertrend(3, 10)');
  if (uses('macd', 'signal')) L.push('[macdLine, macdSignal, macdHist] = ta.macd(close, 12, 26, 9)');
  if (uses('upper', 'lower')) L.push('[bbMid, bbUpper, bbLower] = ta.bb(close, 20, 2)');
  const named = (k, list, join) => { list.forEach((r, i) => L.push(`${k}${i + 1} = ${rule(r)}`)); L.push(`${k} = ${list.length ? list.map((_, i) => `${k}${i + 1}`).join(` ${join} `) : 'false'}`); };
  L.push('', '// Buy when all of these are true'); named('buy', s.buy, 'and');
  L.push('', '// Sell when any of these is true'); named('sell', s.sell, 'or');
  L.push('', 'if buy and strategy.position_size == 0', '    strategy.entry("Buy", strategy.long)', 'if sell', '    strategy.close("Buy")');
  if (s.stop || s.target || s.trail) {
    L.push('', '// Protect the trade', 'entry = strategy.position_avg_price');
    if (s.trail) L.push('var float best = na', 'best := strategy.position_size > 0 ? math.max(nz(best, high), high) : na');
    const stops = [s.stop ? `entry * (1 - ${s.stop} / 100)` : null, s.trail ? `best * (1 - ${s.trail} / 100)` : null].filter(Boolean);
    L.push('if strategy.position_size > 0', `    strategy.exit("Protect", "Buy"${stops.length ? `, stop = ${stops.length > 1 ? `math.max(${stops.join(', ')})` : stops[0]}` : ''}${s.target ? `, limit = entry * (1 + ${s.target} / 100)` : ''})`);
  }
  const lines = [...new Map([...s.buy, ...s.sell].flatMap(([a, , b]) => [a, b]).filter(([id]) => ['ema', 'sma', 'high', 'low', 'st', 'upper', 'lower'].includes(id)).map((p) => [code(p), `${part(p[0])[1]}${part(p[0])[3] == null ? '' : ` ${p[1] ?? part(p[0])[3]}`}`])).entries()], tint = ['blue', 'orange', 'purple', 'teal'];
  if (lines.length) L.push('', ...lines.map(([c, t], i) => `plot(${c}, "${t}", color = color.${tint[i % 4]})`));
  return `${L.join('\n').replace(/\n{3,}/g, '\n\n')}\n`;
}

/** The same rules in plain words. */
export function inWords(s) {
  const one = ([id, n]) => { const p = part(id); return id === 'num' ? String(n ?? p[3]) : p[3] == null ? p[1] : `${p[1]} ${n ?? p[3]}`; };
  const say = ([a, t, b]) => `${one(a)} ${TESTS.find((x) => x[0] === t)?.[1] ?? 'is above'} ${one(b).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}`;
  return {
    buy: s.buy.map(say), sell: s.sell.map(say),
    protect: [s.stop && `Stop loss ${s.stop}% below the entry`, s.target && `Take profit ${s.target}% above the entry`, s.trail && `Trailing stop ${s.trail}% below the best price`].filter(Boolean),
  };
}

/** What the AI sent back: { name, say, buy, sell, protect, code }. code is null when it only answered in words. */
export function parseReply(text) {
  const src = String(text ?? ''), blocks = [...src.matchAll(/```([\w-]*)[^\n]*\n([\s\S]*?)(?:```|$)/g)].map((m) => ({ tag: m[1].toLowerCase(), body: m[2].trim() }));
  const code = blocks.find((b) => b.tag !== 'json' && /^\s*strategy\s*\(/m.test(b.body))?.body ?? null;
  let j = {}; try { j = JSON.parse(blocks.find((b) => b.tag === 'json')?.body ?? '{}') || {}; } catch { /* the code is what matters */ }
  const line = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
  const list = (v) => (Array.isArray(v) ? v.map((x) => line(x, 160)).filter(Boolean).slice(0, 8) : []);
  const plain = src.replace(/```[\s\S]*?(```|$)/g, '').replace(/[*#`]/g, '').trim();
  return { name: line(j.name, 50) || /strategy\s*\(\s*(?:title\s*=\s*)?["']([^"']{1,50})/.exec(code ?? '')?.[1] || 'My strategy', say: line(j.say, 500) || line(plain, 500), buy: list(j.buy), sell: list(j.sell), protect: list(j.protect), code };
}
