// What Nova does on the chart while it works, so you can see it working: a glowing line that scans the candles
// from left to right, then Nova the comet, which draws every mark with the tip of its tail and then rests there. The drawings themselves are saved whole
// from the start; only how they look for that moment is shown here (Drawings.sketch).
import { ema } from './analysis.js';
import { comet } from './comet.js';

const SWEEP_MS = 2400, GO_MS = 380, REST_MS = 1200;
const calm = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2);
const between = (a, b, k) => ({ time: a.time + (b.time - a.time) * k, price: a.price + (b.price - a.price) * k });
const pointsOf = (d) => Object.keys(d).filter((x) => /^p\d+$/.test(x)).sort((a, b) => a.slice(1) - b.slice(1)).map((x) => d[x]);

/** The points passed after going k (0 to 1) of the way along a list of points. */
export function along(points, k) {
  if (k >= 1 || points.length < 2) return points;
  const at = Math.max(0, k) * (points.length - 1), i = Math.floor(at);
  return [...points.slice(0, i + 1), between(points[i], points[i + 1], at - i)];
}

/** A drawing that is k (0 to 1) done: { show: what to draw now, or null, tip: where the pointer is }. */
export function partly(d, k) {
  const plain = { ...d, label: '' };
  if (d.type === 'long' || d.type === 'short') { const p2 = between(d.p1, d.p2, k); return { show: k > 0.04 ? { ...d, p2, p3: { ...d.p3, price: d.p1.price + (d.p3.price - d.p1.price) * k } } : null, tip: p2 }; }
  if (d.type === 'polyline' || d.type === 'path') {
    const all = pointsOf(d), way = along(d.type === 'polyline' ? [...all, all[0]] : all, k);
    return { show: stroke(d.id, way, d.color, d.width), tip: way.at(-1) };
  }
  if (['rect', 'trend', 'hray', 'arrow'].includes(d.type) && d.p2) { const p2 = between(d.p1, d.p2, k); return { show: k > 0 ? { ...plain, type: d.type === 'hray' ? 'trend' : d.type, p2 } : null, tip: p2 }; }
  return { show: null, tip: d.p1 }; // a mark: it appears when the pointer has touched it
}
/** A free line through these points, for the time it takes to draw it. */
const stroke = (id, way, color, width) => (way.length > 1 ? { id, nova: true, type: 'pencil', color, width, p1: way[0], p2: way.at(-1), pts: way.map((p) => [p.time, p.price]) } : null);
const TIME = { polyline: 1500, path: 1100, long: 900, short: 900, trend: 750, hray: 750, rect: 750, arrow: 700 };

const POINTER = `<span class="nv-fly">${comet(58, '', true)}</span><span class="nv-fly back">${comet(58)}</span><b></b>`;

export function createStage() {
  let turn = 0, layer = null, pointer = null, at = null, view = null, idle = 0, queue = Promise.resolve(), waiting = [], rest = null, name = '';

  /** Runs step(0..1) for ms. Ends on time also when the window is hidden and draws no frames. */
  const tween = (ms, me, step) => new Promise((ok) => {
    const t0 = performance.now(); let frame = 0, over = false;
    const end = () => { if (over) return; over = true; clearTimeout(late); cancelAnimationFrame(frame); if (me === turn) step(1); ok(); };
    const late = setTimeout(end, ms + 150);
    const tick = () => { if (over) return; const k = (performance.now() - t0) / ms; if (k >= 1 || me !== turn || view?.destroyed) return end(); step(k); frame = requestAnimationFrame(tick); };
    tick();
  });

  /** The layer over the candles: as wide and high as the plot, without the price and time scales. */
  function open(v) {
    if (view !== v || !layer?.isConnected) { layer?.remove(); layer = document.createElement('div'); layer.className = 'nv-stage'; layer.setAttribute('aria-hidden', 'true'); v.el.append(layer); view = v; pointer = null; at = null; }
    const ts = v.chart.timeScale(), w = ts.width(), h = v.chartEl.clientHeight - ts.height();
    layer.style.left = `${v.chart.priceScale('left').width()}px`; layer.style.width = `${w}px`; layer.style.height = `${h}px`;
    return { w, h };
  }
  function hidePointer() { clearTimeout(idle); rest?.off(); rest = null; pointer?.classList.remove('on', 'rest'); at = null; }
  /** The work is done: the comet gets small and stays at the last mark, also when the chart moves. */
  function settle(v, p) {
    if (!pointer || !p) return;
    pointer.classList.add('rest'); pointer.querySelector('b').textContent = '';
    const stay = () => { if (v.destroyed || !layer?.isConnected) return; open(v); const [x, y] = spot(v, p), out = !(x > 0 && y > 0 && x < layer.clientWidth && y < layer.clientHeight); pointer.classList.toggle('on', !out); if (!out) place(x, y); };
    const ts = v.chart.timeScale(), later = () => requestAnimationFrame(stay);
    ts.subscribeVisibleLogicalRangeChange(later); v.chartEl.addEventListener('pointermove', later);
    rest = { off: () => { try { ts.unsubscribeVisibleLogicalRangeChange(later); } catch { /* the chart is gone */ } v.chartEl.removeEventListener('pointermove', later); } };
    stay();
  }
  function place(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const w = layer.clientWidth, h = layer.clientHeight;
    at = [Math.max(2, Math.min(w - 8, x)), Math.max(2, Math.min(h - 8, y))];
    pointer.style.transform = `translate(${at[0]}px, ${at[1]}px)`;
    pointer.classList.toggle('left', at[0] > w - 190);
  }
  const spot = (v, p) => [v.drawings._x(p.time), v.drawings._y(p.price)];
  /** Moves the pointer to a point of the chart. It comes in from the right, where Nova's panel is. */
  async function go(v, p, me) {
    open(v);
    if (!pointer) { pointer = document.createElement('div'); pointer.className = 'nv-pointer'; pointer.innerHTML = POINTER; layer.append(pointer); }
    clearTimeout(idle); rest?.off(); rest = null; pointer.classList.remove('rest');
    const from = at ?? [layer.clientWidth - 20, layer.clientHeight * 0.5];
    place(...from); pointer.classList.add('on'); pointer.querySelector('b').textContent = name;
    await tween(GO_MS, me, (k) => { const to = spot(v, p), e = ease(k); place(from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e); });
  }
  const redraw = (v) => v.drawings._request?.();

  async function one(v, d, me) {
    const s = v.drawings.sketch;
    // A line that began before the candles on screen is drawn from the edge.
    const x1 = d.p1 && spot(v, d.p1)[0], x2 = d.p2 && spot(v, d.p2)[0], k0 = x1 < 0 && x2 > 0 && !d.p3 ? -x1 / (x2 - x1) : 0;
    await go(v, partly(d, k0).tip, me);
    if (me !== turn) return;
    await tween(TIME[d.type] ?? 160, me, (k) => { const { show, tip } = partly(d, k0 + (1 - k0) * ease(k)); s.set(d.id, show); place(...spot(v, tip)); redraw(v); });
    s.delete(d.id); redraw(v);
  }

  return {
    /** The glowing line crosses the chart, again and again until `until` is done. At least once. */
    async scan(v, until = null) {
      if (calm()) { await until; return; }
      const me = turn, { w } = open(v); let said = !until;
      until?.then(() => { said = true; }, () => { said = true; });
      const line = document.createElement('div'); line.className = 'nv-scan'; line.innerHTML = '<i></i><b></b>'; layer.append(line);
      do await tween(SWEEP_MS, me, (k) => { line.style.transform = `translateX(${-40 + (w + 80) * ease(k)}px)`; line.style.opacity = String(Math.min(1, k * 8, (1 - k) * 8)); }); while (!said && me === turn && !v.destroyed);
      line.remove();
    },
    /** Nova's pointer draws these, one after the other. They are already in v.drawings.items. */
    draw(v, items, label = '') {
      const end = items.at(-1), point = end && partly(end, 1).tip;
      if (!items.length) return Promise.resolve();
      if (calm()) { open(v); if (!pointer) { pointer = document.createElement('div'); pointer.className = 'nv-pointer'; pointer.innerHTML = POINTER; layer.append(pointer); } rest?.off(); settle(v, point); return Promise.resolve(); }
      const me = turn;
      for (const d of items) v.drawings.sketch.set(d.id, null);
      queue = queue.then(async () => {
        name = label;
        for (const d of items) { if (me !== turn || v.destroyed) return; await one(v, d, me); }
        if (me === turn) { clearTimeout(idle); idle = setTimeout(() => settle(v, point), REST_MS); }
      });
      return queue;
    },
    /** Keeps averages that were just added off the screen until trace() has drawn them. */
    hold(v, ids) {
      if (calm()) return;
      for (const id of ids) {
        const lines = v.live.get(id)?.series.map((x) => x.api) ?? [];
        lines.forEach((x) => x.applyOptions({ visible: false }));
        waiting.push({ id, show: () => { try { lines.forEach((x) => x.applyOptions({ visible: true })); } catch { /* removed meanwhile */ } } });
      }
    },
    /** The pointer draws each held average along the candles on screen. */
    trace(v, label = '') {
      if (calm() || !waiting.length) return Promise.resolve();
      const me = turn, closes = v.bars.map((b) => b.close), r = v.chart.timeScale().getVisibleLogicalRange();
      queue = queue.then(async () => {
        name = label;
        for (const w of [...waiting]) {
          const inst = v.state.indicators.find((x) => x.id === w.id);
          if (me !== turn || !inst) return;
          const values = ema(closes, inst.params.length), way = [];
          for (let i = Math.max(0, Math.floor(r.from)); i < v.bars.length; i++) if (Number.isFinite(values[i])) way.push({ time: v.bars[i].time, price: values[i] });
          if (way.length > 1) {
            const s = v.drawings.sketch, key = `trace ${w.id}`;
            await go(v, way[0], me);
            await tween(1100, me, (k) => { const now = along(way, ease(k)); s.set(key, stroke(key, now, inst.colors.ma, 2)); place(...spot(v, now.at(-1))); redraw(v); });
            s.delete(key); redraw(v);
          }
          if (me === turn) { w.show(); waiting = waiting.filter((x) => x !== w); }
        }
      });
      return queue;
    },
    /** Stops at once: every drawing and average is shown whole. */
    end() {
      turn++; hidePointer(); layer?.querySelector('.nv-scan')?.remove();
      for (const w of waiting) w.show();
      waiting = [];
      if (view && !view.destroyed) { view.drawings.sketch.clear(); redraw(view); }
    },
  };
}
