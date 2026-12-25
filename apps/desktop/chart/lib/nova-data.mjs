// Data Nova adds to the chart server: company logos, earnings/dividends/splits, and the details of one stock.
import { mkdirSync } from 'node:fs';
import { readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

const LOGO = /^[A-Z0-9][A-Z0-9.-]{0,19}$/;
const SYMBOL = /^[A-Za-z0-9^=.&-]{1,24}$/;
const HOUR = 3600e3;
const num = (v) => (Number.isFinite(v) ? v : null);
const WHEN = { BMO: 'before the market opens', AMC: 'after the market closes' };

/** Runs at most n jobs at once. */
export function limiter(n) {
  let busy = 0; const wait = [];
  const next = () => { if (busy < n && wait.length) { busy++; wait.shift()(); } };
  return (job) => new Promise((ok, bad) => { wait.push(() => job().then(ok, bad).finally(() => { busy--; next(); })); next(); });
}

/** Yahoo's earnings rows and chart events as { earnings, dividends, splits }, oldest first. day: midnight UTC of the exchange's own date. */
export function shapeEvents(rows, events, offset = 0) {
  const day = (t) => Math.floor((t + offset) / 86400) * 86400;
  const byTime = (a, b) => a.t - b.t, seen = new Set();
  const earnings = [];
  for (const r of rows || []) {
    const t = Math.floor(Date.parse(r.startdatetime) / 1000);
    if (!Number.isFinite(t) || seen.has(day(t))) continue;
    seen.add(day(t));
    const est = num(r.epsestimate), act = num(r.epsactual);
    earnings.push({ t, day: day(t), est, act, surprise: act != null && est ? ((act - est) / Math.abs(est)) * 100 : null, when: WHEN[r.startdatetimetype] || null });
  }
  const list = (o, f) => Object.values(o || {}).filter((e) => Number.isFinite(e?.date)).map((e) => ({ t: e.date, day: day(e.date), ...f(e) })).sort(byTime);
  return {
    earnings: earnings.sort(byTime),
    dividends: list(events?.dividends, (e) => ({ amount: num(e.amount) })),
    splits: list(events?.splits, (e) => ({ ratio: String(e.splitRatio || `${e.numerator}:${e.denominator}`) })),
  };
}

/** Change in percent over the usual periods, from daily closes ([time], [close]). */
export function performance(times, closes, now = Date.now() / 1000) {
  const pts = (times || []).map((t, i) => [t, closes?.[i]]).filter(([, c]) => Number.isFinite(c));
  if (pts.length < 2) return [];
  const last = pts[pts.length - 1][1], jan1 = Date.UTC(new Date(now * 1000).getUTCFullYear(), 0, 1) / 1000;
  const since = (t) => { let p = null; for (const x of pts) { if (x[0] > t) break; p = x; } return p; };
  return [['1W', now - 7 * 86400], ['1M', now - 30 * 86400], ['3M', now - 91 * 86400], ['6M', now - 182 * 86400], ['YTD', jan1], ['1Y', now - 365 * 86400]]
    .map(([id, t]) => { const p = since(t); return { id, pct: p ? (last / p[1] - 1) * 100 : null }; }).filter((p) => p.pct != null);
}

// Tickers that are also everyday words: people writing "IT" or "ALL" are seldom talking about the company.
const WORDS = new Set('A ALL AN ANY ARE AS AT BE BIG BRO BY CAN CAR CASH COST DAY DD DTE EDIT EOD EPS EVER FOR FUN GO GOOD HAS HE HOLD IT KEY LIFE LOVE LOW MAN ME MOVE NEW NEXT NICE NOW OLD ON ONE OPEN OR OUT PLAY PM POST PUMP REAL RUN SAFE SEE SO TA TELL TURN TWO UK UP US VERY WELL YOU'.split(' '));

/** How often companies were named on Reddit in the last day (ApeWisdom counts them), and the day before. */
export function shapeBuzz(json, max = 25) {
  const text = (v) => String(v || '').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").slice(0, 80);
  return (json?.results || []).filter((r) => /^[A-Z][A-Z.-]{0,6}$/.test(r?.ticker) && !WORDS.has(r.ticker) && r.mentions > 0).slice(0, max)
    .map((r) => ({ s: r.ticker.replace('.', '-'), n: text(r.name), count: r.mentions, before: num(r.mentions_24h_ago), votes: num(r.upvotes) }));
}

export function createNovaData({ yahooGet, getYahooSession, userAgent }) {
  let dir = null;
  const missing = new Map(), cache = new Map(), queue = limiter(6);
  const kept = async (key, ttl, get) => {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.t < ttl) return hit.body;
    const body = await get();
    if (cache.size > 300) cache.clear();
    cache.set(key, { t: Date.now(), body });
    return body;
  };

  async function yahooPost(url, body, retry = true) {
    const s = await getYahooSession(!retry);
    const r = await fetch(`${url}${url.includes('?') ? '&' : '?'}crumb=${encodeURIComponent(s.crumb)}`, {
      method: body ? 'POST' : 'GET', headers: { 'User-Agent': userAgent, Cookie: s.cookie, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(12000),
    });
    if ((r.status === 401 || r.status === 403) && retry) return yahooPost(url, body, false);
    if (!r.ok) throw new Error(`Yahoo HTTP ${r.status}`);
    return r.json();
  }

  const events = (symbol) => kept(`e|${symbol}`, 3 * HOUR, async () => {
    const [earn, chart] = await Promise.allSettled([
      yahooPost('https://query1.finance.yahoo.com/v1/finance/visualization?lang=en-US&region=US', {
        entityIdType: 'sp_earnings', includeFields: ['startdatetime', 'startdatetimetype', 'epsestimate', 'epsactual'],
        sortField: 'startdatetime', sortType: 'DESC', offset: 0, size: 200, query: { operator: 'eq', operands: ['ticker', symbol] },
      }),
      yahooGet(`/v8/finance/chart/${encodeURIComponent(symbol)}?range=max&interval=1mo&events=div%7Csplit`, 3 * HOUR),
    ]);
    if (earn.status === 'rejected' && chart.status === 'rejected') throw Object.assign(new Error('Earnings and dividends could not load'), { status: 502 });
    const doc = earn.value?.finance?.result?.[0]?.documents?.[0], cols = doc?.columns?.map((c) => c.id) || [];
    const res = chart.value?.chart?.result?.[0];
    return { currency: res?.meta?.currency || null, ...shapeEvents(doc?.rows?.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]]))), res?.events, res?.meta?.gmtoffset || 0) };
  });

  const details = (symbol) => kept(`d|${symbol}`, 60e3, async () => {
    const fields = 'regularMarketChange,regularMarketChangePercent,longName,shortName,quoteType,fullExchangeName,currency,regularMarketVolume,averageDailyVolume3Month,marketCap,trailingPE,trailingAnnualDividendYield,fiftyTwoWeekLow,fiftyTwoWeekHigh';
    const [quote, chart, ev] = await Promise.allSettled([
      yahooPost(`https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(symbol)}&fields=${fields}`),
      yahooGet(`/v8/finance/chart/${encodeURIComponent(symbol)}?range=2y&interval=1d`, HOUR),
      events(symbol),
    ]);
    const q = quote.value?.quoteResponse?.result?.[0];
    if (!q) throw Object.assign(new Error('Details could not load'), { status: 502 });
    const res = chart.value?.chart?.result?.[0], now = Date.now() / 1000;
    return {
      name: q.longName || q.shortName || symbol, type: q.quoteType || '', exchange: q.fullExchangeName || '', currency: q.currency || '', state: q.marketState || '',
      change: num(q.regularMarketChange), changePct: num(q.regularMarketChangePercent),
      volume: num(q.regularMarketVolume), avgVolume: num(q.averageDailyVolume3Month), cap: num(q.marketCap), pe: num(q.trailingPE),
      yield: q.trailingAnnualDividendYield > 0 ? q.trailingAnnualDividendYield * 100 : null, low: num(q.fiftyTwoWeekLow), high: num(q.fiftyTwoWeekHigh),
      next: ev.value?.earnings.find((e) => e.t > now)?.t ?? null, perf: performance(res?.timestamp, res?.indicators?.quote?.[0]?.close, now),
    };
  });

  /** A company's logo: from this Mac when it was loaded before, else once from Financial Modeling Prep. null: there is none. */
  async function logo(symbol) {
    if (Date.now() - (missing.get(symbol) || 0) < 24 * HOUR) return null;
    const file = dir && path.join(dir, `${symbol}.png`);
    if (file) { try { if (Date.now() - (await stat(file)).mtimeMs < 60 * 24 * HOUR) return await readFile(file); } catch { /* not here yet */ } }
    return queue(async () => {
      const r = await fetch(`https://financialmodelingprep.com/image-stock/${encodeURIComponent(symbol)}.png`, { signal: AbortSignal.timeout(8000) });
      const png = r.ok && /^image\/png/.test(r.headers.get('content-type') || '') ? Buffer.from(await r.arrayBuffer()) : null;
      if (!png || png.length > 400e3 || png.readUInt32BE(0) !== 0x89504e47) { if (r.status < 500 && r.status !== 429) missing.set(symbol, Date.now()); return null; }
      if (file) await writeFile(file, png).catch(() => {});
      return png;
    }).catch(() => null);
  }

  return {
    setDir(d) { try { dir = path.join(d, 'logos'); mkdirSync(dir, { recursive: true }); } catch { dir = null; } },
    /** Answers /api/nova/…; false when the address is not one of these. */
    async handle(url, res, sendJson) {
      const what = url.pathname.slice('/api/nova/'.length), s = url.searchParams.get('s') || '';
      if (what === 'logo') {
        const png = LOGO.test(s) ? await logo(s) : null;
        res.writeHead(png ? 200 : 204, png ? { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=604800', 'X-Content-Type-Options': 'nosniff' } : { 'Cache-Control': 'no-store' });
        return res.end(png || undefined);
      }
      if (what === 'buzz') {
        return sendJson(res, 200, await kept('buzz', 10 * 60e3, async () => {
          const r = await fetch('https://apewisdom.io/api/v1.0/filter/all-stocks/page/1', { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10000) });
          if (!r.ok) throw Object.assign(new Error('Reddit counts could not load'), { status: 502 });
          return { updated: Date.now(), rows: shapeBuzz(await r.json()) };
        }));
      }
      if (!SYMBOL.test(s)) return sendJson(res, 400, { error: 'bad symbol' });
      if (what === 'events') return sendJson(res, 200, await events(s));
      if (what === 'details') return sendJson(res, 200, await details(s));
      return sendJson(res, 404, { error: 'Not found' });
    },
  };
}
