import { test } from 'vitest';
import assert from 'node:assert/strict';
import { displayTicker, fullTicker, plainTicker } from '../public/js/datafeed.js';
import { MARKET_GROUPS } from '../public/js/markets.js';

test('Indian stocks show without the exchange ending, other tickers stay as they are', () => {
  for (const [full, shown] of [['YAHOO:TITAN.NS', 'TITAN'], ['YAHOO:M&M.NS', 'M&M'], ['YAHOO:BAJAJ-AUTO.NS', 'BAJAJ-AUTO'], ['YAHOO:500114.BO', '500114'],
    ['YAHOO:SAP.DE', 'SAP.DE'], ['YAHOO:BRK-B', 'BRK-B'], ['YAHOO:^NSEI', '^NSEI'], ['BINANCEF:BTCUSDT', 'BTCUSDT.P']]) assert.equal(displayTicker(full), shown);
  assert.equal(fullTicker('YAHOO:TITAN.NS'), 'TITAN.NS'); assert.equal(plainTicker(null), '');
});
test('the India list is the live one, with a short list to fall back on', () => {
  const g = MARKET_GROUPS.find((x) => x.id === 'India'); assert.equal(g.universe, 'india'); assert.equal(g.items.length, 50);
});
test('the ETF lists have a name and a type for every fund, and no fund twice', () => {
  for (const [id, end] of [['india-etfs', /\.NS$/], ['etfs', /^YAHOO:[A-Z]+$/]]) {
    const { items } = MARKET_GROUPS.find((g) => g.id === id);
    assert.equal(new Set(items.map((x) => x.full)).size, items.length);
    for (const x of items) assert.ok(end.test(x.full) && x.name && x.sector, x.full);
  }
});
