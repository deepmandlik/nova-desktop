// Runs a script the way the chart does, without a browser.
let reply = null;
globalThis.self ||= {};
globalThis.self.postMessage = (r) => { reply = r; };
await import('../public/js/script-worker.js');
const col = (bars, k) => Float64Array.from(bars, (b) => b[k]);
export function compile(code, bars, ctx = {}, inputs = {}) {
  const data = Object.fromEntries(['time', 'open', 'high', 'low', 'close', 'volume'].map((k) => [k, col(bars, k)]));
  globalThis.self.onmessage({ data: { id: 1, code, data, inputs, ctx: { tfSec: 86400, ...ctx } } });
  if (reply.error) throw new Error(`${reply.error}${reply.line ? ` (line ${reply.line})` : ''}`);
  return reply.result;
}
