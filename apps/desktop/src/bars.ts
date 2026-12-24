/** Sample daily bars ending at the position's last price, until a market-data source is connected. */
export function sampleBars(symbol: string, last: number) {
  let seed = [...symbol].reduce((a, c) => a + c.charCodeAt(0), 0);
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const bars = [];
  let p = last * 0.72;
  const day = 86400;
  const start = Math.floor(Date.now() / 1000) - 260 * day;
  for (let i = 0; i < 260; i++) {
    const drift = (last / p - 1) / (260 - i) + (rnd() - 0.5) * 0.04;
    const o = p, c = i === 259 ? last : p * (1 + drift);
    bars.push({ time: (start + i * day) as never, open: o, close: c, high: Math.max(o, c) * (1 + rnd() * 0.012), low: Math.min(o, c) * (1 - rnd() * 0.012), vol: 0 });
    p = c;
  }
  // Volume after the prices, so the sample candles themselves stay the same. Big moves trade more.
  for (const b of bars) b.vol = Math.round((0.6 + rnd() * 0.7 + (Math.abs(b.close / b.open - 1)) * 30) * 1e6);
  return bars;
}
