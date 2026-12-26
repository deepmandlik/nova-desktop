// "Do the technical analysis of Nvidia": Nova works on the chart in front of you, one step at a time. Each step
// draws something, says what it found, and stays in the list in Nova's panel. Everything is worked out from the chart's own candles.
import { esc } from '../util.js';

/** What the user wants analysed: { name } ('' means the chart that is open), or null when they asked for something else. */
export function wantsAnalysis(q) {
  q = String(q ?? '').trim().replace(/^(?:hey|hi|ok(?:ay)?|hello)?[\s,]*(?:nova|noah)?[\s,]+(?=\S)/i, '').replace(/[?.!]+$/, '');
  if (/\b(my|portfolio|news|earnings|pine|script|indicator)\b/i.test(q) && !/\banaly[sz]e\b.*\bchart\b/i.test(q)) return null;
  const NAME = "([\\w&.'^=\\- ]+?)";
  const forms = [
    new RegExp(`\\banaly[sz]e\\s+${NAME}$`, 'i'), new RegExp(`\\banalysis\\s+(?:of|on|for)\\s+${NAME}$`, 'i'), new RegExp(`^(?:do|give me|show me|run|make)?\\s*(?:a |an |the )?${NAME}\\s+(?:technical |chart )?analysis$`, 'i'),
    new RegExp(`\\bwhere\\s+(?:can|should|do|could|to)\\s+(?:i\\s+|we\\s+)?(?:buy|sell|enter)(?:\\s+(?:and|or)\\s+(?:buy|sell))?\\s+${NAME}$`, 'i'), new RegExp(`\\b(?:support|resistance|order blocks?|levels|buy(?:ing)? price|sell(?:ing)? price)\\s+(?:of|on|for|in)\\s+${NAME}$`, 'i'),
  ];
  const plain = /\banaly[sz]e\b|\banalysis\b|\bread (?:this|the|my) chart\b|\b(?:mark|draw|show)\b.*\b(?:support|resistance|levels|order blocks?)\b|\bwhere\b.*\b(?:buy|sell|enter)\b|\b(?:buy|sell)(?:ing)? price\b/i;
  if (!plain.test(q) && !forms.some((f) => f.test(q)) || /\bstrateg(y|ies)\b/i.test(q)) return null;
  const hit = forms.map((f) => f.exec(q)?.[1]).find(Boolean) ?? '';
  const FILLER = /^(?:me|us|do|a|an|the|this|that|of|on|for|full|quick|proper|complete|technical|technically|chart|stock|shares?|please|it|here|now|today|right|and|then|tell|show|draw|give)$/i;
  const words = hit.split(/\s+/).filter(Boolean);
  while (words.length && FILLER.test(words[0])) words.shift();
  while (words.length && FILLER.test(words.at(-1))) words.pop();
  const name = words.join(' ');
  return { name: name.split(/\s+/).length <= 4 ? name : '' };
}

const round = (v) => Number(v.toPrecision(7));

/** Candles that traded far more than usual, the biggest three of the last 120. A candle that closed up means buyers won it. */
export function heavy(b, times = 2) {
  const out = [];
  for (let i = Math.max(20, b.length - 120); i < b.length; i++) {
    const usual = b.slice(i - 20, i).reduce((s, x) => s + (x.volume || 0), 0) / 20, k = usual > 0 ? b[i].volume / usual : 0;
    if (k >= times) out.push({ i, k, up: b[i].close >= b[i].open });
  }
  return out.sort((x, y) => y.k - x.k).slice(0, 3).sort((x, y) => x.i - y.i);
}

/**
 * Where most of the stock's own past moves of this length would put the price, 1 to n candles ahead: the middle 70%
 * of them, scaled to how much it moves now. No direction is guessed. Tested on past dates of four stocks (1,648 dates,
 * 20 days ahead) the price ended inside about 63% of the time. Null when there is too little history.
 */
export function reach(closes, n) {
  const r = closes.slice(-501).map((c, i, a) => (i ? Math.log(c / a[i - 1]) : 0)).slice(1);
  if (r.length < 160 || !r.every(Number.isFinite)) return null;
  const sd = (a) => { const m = a.reduce((s, x) => s + x, 0) / a.length; return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length); };
  const now = sd(r.slice(-60)), px = closes.at(-1), low = [], high = [];
  if (!(now > 0)) return null;
  const starts = []; for (let j = 60; j + n <= r.length; j++) { const s = sd(r.slice(j - 60, j)); if (s > 0) starts.push([j, s]); }
  if (starts.length < 60) return null;
  for (let k = 1; k <= n; k++) {
    const m = starts.map(([j, s]) => { let t = 0; for (let i = j; i < j + k; i++) t += r[i]; return t / s; }).sort((x, y) => x - y);
    const at = (q) => m[Math.round(q * (m.length - 1))], mid = at(0.5);
    low.push(px * Math.exp((at(0.15) - mid) * now)); high.push(px * Math.exp((at(0.85) - mid) * now));
  }
  return { low, high };
}

/**
 * Where to buy, where to be out, where to sell. Rules only, so the same candles give the same prices:
 *  - not falling: buy at the buyers' zone (or the support) under the price, out below it, sell at the next price that capped it;
 *  - falling: no buy until it closes above the price that keeps capping it.
 * kind: now (price is at the buy), pullback (wait for it to come down), breakout (wait for it to close above), skip (too little to gain).
 */
export function decide(f) {
  const A = f.atr, px = f.price, zone = f.demand[0], cap = f.supply[0];
  let entry, stop, kind;
  if (f.trend < 0) {
    const lid = [cap?.top, f.resistance.price].filter((v) => v > px); // the nearest lid above
    entry = (lid.length ? Math.min(...lid) : px + A) + 0.1 * A; stop = entry - 1.5 * A; kind = 'breakout';
  } else {
    const useZone = zone && zone.top <= px + 0.25 * A && zone.top >= f.support.price;
    const floor = useZone ? zone.top : f.support.price;
    kind = px - floor <= 0.6 * A ? 'now' : 'pullback';
    entry = kind === 'now' ? px : floor;
    stop = Math.min((useZone ? zone.bottom : f.support.price) - 0.25 * A, entry - 0.8 * A);
  }
  const risk = entry - stop;
  // Sell where sellers showed up before. With nothing above, twice the risk is the target.
  const lids = [...f.over, ...f.supply.map((z) => z.bottom)].filter((v) => v > entry + 0.5 * A).sort((x, y) => x - y);
  const target = lids.find((v) => v - entry >= 1.5 * risk) ?? (lids.length ? lids.at(-1) : entry + 2 * risk);
  const rr = (target - entry) / risk;
  if (!(risk > 0) || stop <= 0) return null;
  return { kind: rr < 1.2 ? 'skip' : kind, wait: kind, entry: round(entry), stop: round(stop), target: round(target), rr, open: !lids.length };
}

/** Every step: what is drawn, the line in the list, and what Nova says. o: { f, name, money, tf, colors, ahead, day(time), added, range } */
export function steps({ f, name, money, tf, colors, ahead, day, added = [], range = null }) {
  const b = f.bars, at = (i) => b[i].time, out = [], end = ahead(4);
  const line = (type, i, price, t2, p2, o) => ({ type, p1: { time: at(i), price }, p2: { time: t2, price: p2 }, ...o });
  const add = (id, title, found, say, items = [], tone = 0) => out.push({ id, title, found, say, items, tone });

  const avg = [20, 50, 200].filter((k) => f.ema[k] != null), above = avg.filter((k) => f.price > f.ema[k]);
  const side = !avg.length ? '' : above.length === avg.length ? `Price is above ${avg.length > 1 ? 'all of them, so buyers are stronger' : 'it'}.` : !above.length ? `Price is below ${avg.length > 1 ? 'all of them, so sellers are stronger' : 'it'}.` : `Price is above the ${above.join(' and ')} but below the ${avg.filter((k) => !above.includes(k)).join(' and ')}, so it is mixed.`;
  add('average', 'Moving averages', side || 'Not enough candles for an average.', `${added.length ? `First, I'm adding the ${added.join(', ').replace(/, (\d+)$/, ' and $1')} ${tf} average${added.length > 1 ? 's' : ''}.` : `First, the ${avg.join(', ')} ${tf} averages.`} ${side}`, [], above.length === avg.length ? 1 : above.length ? 0 : -1);

  const [s, e] = f.trend < 0 ? f.highs : f.lows, trend = [];
  for (const x of f.breaks.slice(-2)) trend.push(line('trend', x.from, x.price, at(x.i), x.price, { color: x.up ? colors.up : colors.down, width: 1, style: 'dashed', label: x.turn ? `Turned ${x.up ? 'up' : 'down'}` : 'Break', labelPos: 'center' }));
  if (f.trend && s && e && (e.price - s.price) * f.trend > 0) { const m = (e.price - s.price) / (e.i - s.i); trend.push(line('trend', s.i, s.price, at(f.n - 1), s.price + m * (f.n - 1 - s.i), { color: colors.accent, width: 2, label: 'Trend line', labelPos: 'left' })); }
  const word = f.trend > 0 ? 'up' : f.trend < 0 ? 'down' : 'sideways';
  const turns = f.steps > 0 ? 'Highs and lows are both rising.' : f.steps < 0 ? 'Highs and lows are both falling.' : 'Highs and lows are mixed.';
  add('trend', `Trend is ${word}`, `${turns}${f.break ? ` Last break: ${f.break.up ? 'up' : 'down'} at ${money(f.break.price)}.` : ''}`, `Now the trend. ${turns} ${f.trend ? `So the trend is ${word}.` : 'So there is no clear trend.'}`, trend, f.trend);

  const near = (l, what) => (l.edge ? `the ${what} price in the last ${f.n} candles` : `price turned there ${l.n} times`);
  add('levels', 'Support and resistance', `Support ${money(f.support.price)}. Resistance ${money(f.resistance.price)}.`,
    `I'm marking support at ${money(f.support.price)}, ${near(f.support, 'lowest')}. And resistance at ${money(f.resistance.price)}, ${near(f.resistance, 'highest')}.`,
    [line('hray', f.support.i, f.support.price, end, f.support.price, { color: colors.up, width: 2, label: 'Support', labelPos: 'right' }), line('hray', f.resistance.i, f.resistance.price, end, f.resistance.price, { color: colors.down, width: 2, label: 'Resistance', labelPos: 'right' })]);

  const big = heavy(b), top = big.reduce((m, x) => (!m || x.k > m.k ? x : m), null), x1 = (k) => k.toFixed(1).replace(/\.0$/, '');
  const clear = (h) => !big.some((x) => x !== h && Math.abs(x.i - h.i) < 9 && (x.k > h.k || (x.k === h.k && x.i > h.i))); // labels side by side would cover each other
  add('volume', 'Heavy trading', !b.some((x) => x.volume) ? 'This chart has no volume.' : top ? `${big.length} candle${big.length > 1 ? 's' : ''} stood out. The biggest: ${x1(top.k)} times the usual on ${day(at(top.i))}, and ${top.up ? 'buyers' : 'sellers'} won it.` : 'No candle stood out lately.',
    !b.some((x) => x.volume) ? 'This one has no volume data, so I skip that part.' : top ? `Look at the volume. On ${day(at(top.i))} it traded ${x1(top.k)} times the usual amount, and ${top.up ? 'it closed higher, so big buyers were active' : 'it closed lower, so big sellers were active'}.` : 'Volume is normal. No candle stands out.',
    big.map((h) => line('rect', Math.max(0, h.i - 1), b[h.i].high + 0.25 * f.atr, at(Math.min(f.n - 1, h.i + 1)), b[h.i].low - 0.25 * f.atr, { color: h.up ? colors.up : colors.down, label: clear(h) ? `${x1(h.k)}x volume` : '', labelPos: 'left' })), top ? (top.up ? 1 : -1) : 0);

  const zones = [f.demand[0], f.supply[0]].filter(Boolean), zoneText = (z) => `${money(z.bottom)} to ${money(z.top)}`;
  add('blocks', 'Order blocks', zones.length ? zones.map((z) => `${z.up ? 'Buyers' : 'Sellers'} ${zoneText(z)}.`).join(' ') : 'None are still standing.',
    zones.length ? `Here are the order blocks. ${f.demand[0] ? `Big buyers started a move between ${money(f.demand[0].bottom)} and ${money(f.demand[0].top)}. ` : ''}${f.supply[0] ? `Big sellers sit between ${money(f.supply[0].bottom)} and ${money(f.supply[0].top)}.` : ''}`.trim() : 'I see no order block that still holds.',
    zones.map((z) => line('rect', z.i, z.top, end, z.bottom, { color: z.up ? colors.up : colors.down, label: z.up ? 'Buyer order block' : 'Seller order block', labelPos: 'left' })));

  const pts = (list) => Object.fromEntries(list.map((p, i) => [`p${i + 1}`, p])), start = { time: at(f.n - 1), price: f.price };
  if (range) {
    const n = range.low.length, seen = Array.from({ length: n }, (_, i) => i).filter((i) => i % 2 === 1 || i === n - 1), lo = money(range.low.at(-1)), hi = money(range.high.at(-1));
    add('path', 'Where it could go', `${n} candles from now: mostly between ${lo} and ${hi}, going by its own past moves.`,
      `Next, how far it can go. Going by its own past moves, ${n} candles from now it should be between ${lo} and ${hi} most of the time. It ends outside about one time in three.`,
      [{ type: 'polyline', color: colors.muted, width: 1, ...pts([start, ...seen.map((i) => ({ time: ahead(i + 1), price: range.high[i] })), ...[...seen].reverse().map((i) => ({ time: ahead(i + 1), price: range.low[i] }))]) }]);
  }

  const p = decide(f);
  if (!p) { add('plan', 'The plan', 'No clean trade here.', `That's it. I don't see a clean trade in ${name} right now, so I would wait.`); out.at(-1).plan = null; return out; }
  const r = p.rr.toFixed(1).replace(/\.0$/, ''), head = { now: `Buy near ${money(p.entry)}`, pullback: `Wait for a pullback to ${money(p.entry)}`, breakout: `Wait for a close above ${money(p.entry)}`, skip: 'Skip it for now' }[p.kind];
  const say = {
    now: `So, the plan. Price is right at the buying area. I would buy near ${money(p.entry)}, get out at ${money(p.stop)} if I'm wrong, and sell at ${money(p.target)}. That risks one to make ${r}.`,
    pullback: `So, the plan. Don't chase it here. Wait for a pullback to ${money(p.entry)}, and buy there. Get out at ${money(p.stop)}, and sell at ${money(p.target)}. That risks one to make ${r}.`,
    breakout: `So, the plan. It is still falling, so no buy yet. Wait until it closes above ${money(p.entry)}. Then the stop is ${money(p.stop)}, and the selling price is ${money(p.target)}. If you own it already, watch ${money(f.support.price)}. A close below that means more selling.`,
    skip: `So, the plan. From ${money(p.entry)} there is only ${money(p.target)} to aim for, and the stop is ${money(p.stop)}. That is too little to gain for the risk, so I would skip it for now.`,
  }[p.kind];
  const why = { now: 'Price is at the buying area now.', pullback: `Price is ${((f.price / p.entry - 1) * 100).toFixed(1)}% above the buying area. Don't chase it.`, breakout: 'It is still falling. A close above that price would show buyers are back.', skip: 'There is too little to gain for what you risk.' }[p.kind];
  add('plan', head, why, `${say}${p.kind === 'skip' ? '' : ' The arrow shows the way it goes if the plan works.'} You decide.`, p.kind === 'skip' ? [] : [{ type: 'long', p1: start.price === p.entry ? start : { time: at(f.n - 1), price: p.entry }, p2: { time: ahead(20), price: p.target }, p3: { time: at(f.n - 1), price: p.stop } },
    { type: 'path', color: colors.accent, width: 2, ...pts([start, ...(p.kind === 'now' ? [] : [{ time: ahead(7), price: p.entry }]), { time: ahead(20), price: p.target }]) }], p.kind === 'skip' ? 0 : 1);
  out.at(-1).plan = p;
  return out;
}

const TICK = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const WAITING = { average: 'Moving averages', trend: 'Trend', levels: 'Support and resistance', volume: 'Heavy trading', blocks: 'Order blocks', path: 'Where it could go', plan: 'Buy and sell prices' };

/**
 * The steps, in Nova's own panel. speak(text, next) resolves when Nova has said it (false: it was not said to the end);
 * show(html) fills the panel; put(items, id) draws, and resolves when the drawing is done; end() stops drawing; act(id) runs a button at the end.
 */
export function createWalk({ el, show, speak, hush, put, act, end = () => {} }) {
  let run = 0, on = false, paused = null, list = [], now = 0, title = '', money = String;
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const button = (id, text, cls = '') => `<button type="button" class="tb-btn ${cls}" data-walk="${id}">${text}</button>`;
  const row = (s, i) => {
    const state = i < now ? 'done' : i === now ? 'now' : 'wait', tone = state !== 'done' ? '' : s.tone > 0 ? ' up' : s.tone < 0 ? ' down' : '';
    return `<li class="${state}${tone}"${state === 'now' ? ' aria-current="step"' : ''}><i>${state === 'done' ? TICK : i + 1}</i><div><b>${esc(state === 'wait' ? WAITING[s.id] : s.title)}</b>${state === 'wait' ? '' : `<span>${esc(s.found)}</span>`}</div></li>`;
  };
  const planHtml = (s) => `<section class="wk-plan ${s.plan.kind}"><h4>${esc(s.title)}</h4><p>${esc(s.found)}</p><dl><div><dt>Buy</dt><dd>${esc(money(s.plan.entry))}</dd></div><div class="up"><dt>Sell</dt><dd>${esc(money(s.plan.target))}</dd></div><div class="down"><dt>Stop</dt><dd>${esc(money(s.plan.stop))}</dd></div></dl><small>Risk 1 to make ${s.plan.rr.toFixed(1)}</small></section>`;
  function paint() {
    const over = now >= list.length, p = list.at(-1)?.plan;
    const acts = !over ? `${paused ? button('resume', 'Go on', 'primary') : button('pause', 'Pause')}${button('skip', 'Show all now')}`
      : `${p?.kind === 'now' ? button('paper', 'Practice this trade', 'primary') : p && p.kind !== 'skip' ? button('alert', `Alert me at ${esc(money(p.entry))}`, 'primary') : ''}${button('again', 'Say it again')}`;
    const top = el.scrollTop;
    show(`<div class="wk"><h3 class="nv-head">${esc(over ? title.replace(/^Analysing /, '') : title)}</h3>${over && p ? planHtml(list.at(-1)) : ''}<ol>${list.map(row).join('')}</ol><div class="wk-acts">${acts}</div></div>`);
    el.scrollTop = over ? 0 : top;
    el.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }
  /** Ends the talking. The drawings stay. */
  function stop() { run++; const p = paused; paused = null; on = false; p?.go(); hush(); end(); }
  return {
    /** Before the first step: what Nova is getting ready. */
    begin(name, text) { stop(); on = true; list = []; now = 0; title = name; show(`<div class="wk"><h3 class="nv-head">${esc(title)}</h3><p class="nv-busy" role="status"><i class="spinner"></i>${esc(text)}</p></div>`); return run; },
    /** What Nova is doing before the first step. */
    busy(me, text) { const p = me === run && el.querySelector('.nv-busy'); if (p) p.innerHTML = `<i class="spinner"></i>${esc(text)}`; },
    fail(me, text) { if (me === run) { on = false; end(); show(`<p class="nv-err" role="alert">${esc(text)}</p>`); } },
    isNow: (me) => me === run,
    /** Goes through the steps, one at a time: draw, say, next. */
    async play(me, name, all, fmt) {
      if (me !== run) return;
      list = all; money = fmt; title = name;
      now = 0;
      if (paused) { paint(); await paused.done; if (me !== run) return; }
      for (; now < list.length; now++) {
        paint(); const drawn = put(list[now].items, list[now].id);
        const read = wait(Math.min(6000, 900 + list[now].say.length * 22)); // time to read it when Nova is muted
        const spoke = await speak(list[now].say, list[now + 1]?.say);
        if (me !== run) return;
        await Promise.all([spoke ? wait(250) : read, drawn]);
        while (paused && me === run) await paused.done;
        if (me !== run) return;
      }
      on = false; paint();
    },
    pause() { if (!on || paused) return; let go; const done = new Promise((ok) => { go = ok; }); paused = { done, go }; hush(); if (list.length) paint(); },
    resume() { const p = paused; if (!p) return; paused = null; if (list.length) paint(); p.go(); },
    skip() { const rest = list.slice(now + 1).flatMap((s) => s.items); stop(); put(rest, null); now = list.length; paint(); },
    stop() { if (on) stop(); },
    click(e) {
      const id = e.target.closest('[data-walk]')?.dataset.walk;
      if (!id) return;
      if (id === 'pause' || id === 'resume') { this[id](); el.querySelector('[data-walk=resume], [data-walk=pause]')?.focus({ preventScroll: true }); } else if (id === 'skip') this.skip(); else act(id);
    },
    get on() { return on; }, get plan() { return list.at(-1)?.plan ?? null; }, get last() { return list.at(-1)?.say ?? ''; },
  };
}
