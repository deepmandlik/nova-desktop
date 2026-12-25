// Earnings (E), dividends (D) and splits (S) as small round marks along the bottom of the price chart.
import { apiUrl, isServerMode } from '../env.js';
import { esc, store } from '../util.js';

export const EVENT_KINDS = [['earnings', 'Earnings'], ['dividends', 'Dividends'], ['splits', 'Splits']];
export const eventsShown = () => ({ earnings: true, dividends: true, splits: true, ...store.get('events', {}) });
const LETTER = { earnings: 'E', dividends: 'D', splits: 'S' }, R = 8;
const all = new Set();
export function setEventsShown(v) { store.set('events', v); for (const m of all) m.changed(); }

/**
 * The bar each event belongs to: [index, { kind, ...event }]. times: the chart's bar times followed by the
 * empty future ones; real: how many of them are bars. An event past the last bar shows only on a future one.
 */
export function placeEvents(events, times, real, daily) {
  if (!real) return [];
  const steps = []; for (let i = Math.max(1, real - 12); i < real; i++) steps.push(times[i] - times[i - 1]);
  const step = Math.max(daily ? 86400 : 60, steps.length ? Math.min(...steps) : 0), slack = daily ? step : Math.max(step, 43200);
  const out = [];
  for (const e of events) {
    const at = daily ? e.day : e.t;
    if (at < times[0]) continue;
    let lo = 0, hi = times.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (times[mid] <= at) lo = mid + 1; else hi = mid; }
    const i = lo - 1;
    if ((i === real - 1 || i === times.length - 1) && at >= times[i] + slack) continue;
    out.push([i, e]);
  }
  return out;
}

const cache = new Map();
export function fetchEvents(symbol) {
  const hit = cache.get(symbol);
  if (hit && Date.now() - hit.t < 3600e3) return hit.p;
  const p = fetch(apiUrl(`api/nova/events?s=${encodeURIComponent(symbol)}`)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  cache.set(symbol, { t: Date.now(), p });
  p.then((v) => { if (!v) cache.delete(symbol); });
  return p;
}

let tip = null;
export class EventMarks {
  constructor(view) {
    this.view = view; this.data = null; this.list = []; this.hits = []; this.colors = {}; this.request = null;
    this.views = [{ zOrder: () => 'top', renderer: () => ({ draw: (t) => this.draw(t) }) }];
    all.add(this);
    const el = view.chartEl;
    el.addEventListener('mousemove', (e) => { const r = el.getBoundingClientRect(); this.point(e.buttons ? null : this.hit(e.clientX - r.left, e.clientY - r.top), r); });
    for (const type of ['mouseleave', 'pointerdown', 'wheel']) el.addEventListener(type, () => this.point(null), { passive: true });
  }

  attached({ requestUpdate }) { this.request = requestUpdate; }
  detached() { this.request = null; }
  updateAllViews() {}
  paneViews() { return this.views; }
  changed() { this.key = ''; this.request?.(); }
  destroy() { all.delete(this); this.point(null); }

  async load(source, ticker) {
    const id = `${source}:${ticker}`;
    if (this.id === id && this.data) return;
    this.id = id; this.data = null; this.point(null); this.changed();
    if (source !== 'YAHOO' || !isServerMode() || /[=^]/.test(ticker)) return;
    const d = await fetchEvents(ticker);
    if (this.id !== id || !d) return;
    this.data = d; this.changed();
  }

  places() {
    const v = this.view, bars = v.bars, last = bars[bars.length - 1];
    const future = v.replay ? [] : v.future || [];
    const key = `${this.id}|${v.tf?.id}|${bars.length}|${bars[0]?.time}|${last?.time}|${future.length}|${!!this.data}`;
    if (key !== this.key) {
      this.key = key;
      const on = eventsShown(), evs = this.data ? EVENT_KINDS.flatMap(([k]) => (on[k] ? (this.data[k] || []).map((e) => ({ kind: k, ...e })) : [])) : [];
      this.list = placeEvents(evs, [...bars.map((b) => b.time), ...future], bars.length, !!v.tf?.daily);
    }
    return this.list;
  }

  draw(target) {
    this.hits = [];
    const list = this.places(), ts = this.view.chart?.timeScale();
    if (!list.length || !ts) return;
    const css = getComputedStyle(document.documentElement), c = (n) => css.getPropertyValue(n).trim();
    const bg = c('--chart-bg'), up = c('--up'), down = c('--down'), muted = c('--muted'), blue = document.documentElement.dataset.theme === 'light' ? '#2157D9' : '#6FA0FF', orange = document.documentElement.dataset.theme === 'light' ? '#A85B00' : '#F2A33A';
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const stack = new Map();
      ctx.font = '700 10px -apple-system, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 1.5;
      for (const [i, e] of list) {
        const x = ts.logicalToCoordinate(i);
        if (x == null || x < -R || x > mediaSize.width + R) continue;
        // Zoomed far out, marks closer than a mark's width sit on the same spot: the later one is drawn over the earlier.
        const row = stack.get(i) || 0; stack.set(i, row + 1);
        const y = mediaSize.height - R - 4 - row * (R * 2 + 3);
        const color = e.kind === 'dividends' ? blue : e.kind === 'splits' ? orange : e.surprise == null ? muted : e.surprise >= 0 ? up : down;
        ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = color; ctx.stroke();
        ctx.fillStyle = color; ctx.fillText(LETTER[e.kind], x, y + 0.5);
        this.hits.push({ x, y, e });
      }
    });
  }

  hit(x, y) {
    for (let i = this.hits.length - 1; i >= 0; i--) { const h = this.hits[i]; if (Math.hypot(h.x - x, h.y - y) <= R + 3) return h; }
    return null;
  }

  point(h, box) {
    if (this.over === h?.e) return;
    this.over = h?.e;
    if (!h) { if (tip) tip.hidden = true; return; }
    if (!tip) { tip = document.createElement('div'); tip.className = 'ev-tip'; tip.setAttribute('role', 'tooltip'); document.body.append(tip); }
    tip.innerHTML = tipHtml(h.e, this.data.currency);
    tip.hidden = false;
    tip.style.left = `${Math.max(8, Math.min(box.left + h.x - tip.offsetWidth / 2, innerWidth - tip.offsetWidth - 8))}px`;
    tip.style.top = `${Math.max(8, box.top + h.y - R - 8 - tip.offsetHeight)}px`;
  }
}

export function tipHtml(e, currency) {
  const date = new Date(e.day * 1000).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const money = (v) => `${v.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}${currency ? ` ${currency}` : ''}`;
  const row = (k, v, cls = '') => `<div><span>${k}</span><b class="${cls}">${esc(v)}</b></div>`;
  if (e.kind === 'dividends') return `<strong>Dividend</strong>${row('Ex-date', date)}${e.amount == null ? '' : row('Per share', money(e.amount))}`;
  if (e.kind === 'splits') return `<strong>Stock split</strong>${row('Date', date)}${row('Ratio', e.ratio)}`;
  const ahead = e.act == null && e.t * 1000 > Date.now();
  return `<strong>${ahead ? 'Next earnings' : 'Earnings'}</strong>${row(ahead ? 'Expected' : 'Date', date)}${e.when && ahead ? row('Time', e.when) : ''}`
    + `${e.act == null ? '' : row('Earnings per share', money(e.act))}${e.est == null ? '' : row('Estimate', money(e.est))}`
    + `${e.surprise == null ? '' : row('Surprise', `${e.surprise >= 0 ? '+' : ''}${e.surprise.toFixed(1)}%`, e.surprise >= 0 ? 'up' : 'down')}`;
}
