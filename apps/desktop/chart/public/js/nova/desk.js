// Nova's side of the chart: the Nova panel (what Nova can do, reading, speaking), the strategies, and the
// link to the Nova app around this page. Without the app the panel still reads and draws the chart.
import { $, esc, store } from '../util.js';
import { displayTicker, searchYahoo } from '../datafeed.js';
import { futureTimes } from '../future-times.js';
import { onAppearanceChange, palette } from '../theme.js';
import { brief, draw, fromAi, read, words } from './analysis.js';
import { comet } from './comet.js';
import { createListener, MIC } from './listen.js';
import { CROSS, IN_TABS } from './shell.js';
import { createStage } from './stage.js';
import { createStrategies } from './strategies.js';
import { createWalk, reach, steps, wantsAnalysis } from './walk.js';

// What Nova can do: [what a press does, title, an example of what to say, icon path]
const CAN = [
  ['Look at this chart', [
    ['read', 'Analyse this chart', '“Do the technical analysis of Nvidia”', 'M4 18l5-6 4 3 7-9M4 21h16'],
    ['news', 'Check the news', '“Show me the news”', 'M5 5h11v14H6.500A1.500 1.500 0 0 1 5 17.500zM16 9h3v8.500a1.500 1.500 0 0 1-3 0M8 9h5M8 12.500h5M8 16h3'],
    ['alert', 'Watch a price', '“Set an alert”', 'M12 4a5 5 0 0 0-5 5v4l-2 3h14l-2-3V9a5 5 0 0 0-5-5zM10 19a2 2 0 0 0 4 0'],
  ]],
  ['Trade with rules', [
    ['build', 'Build a strategy', '“Buy the 20 day high, sell under the 10 day low”', 'M5 6h6v5H5zM13 13h6v5h-6zM8 11v4.500h5M16 13V8.500h-5'],
    ['many', 'Test on many stocks', '“Test earnings drift on Google, Microsoft and Nvidia”', 'M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z'],
    ['trade', 'Make a paper trade', '“Find a trade here”. Practice money only', 'M4 7h11l-3-3M20 17H9l3 3'],
  ]],
  ['Make and find', [
    ['write', 'Write an indicator', '“Write an indicator that shows gaps”', 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3'],
    ['editor', 'Open the Pine editor', 'Write or paste your own code', 'M9 7l-5 5 5 5M15 7l5 5-5 5'],
    ['find', 'Find stocks', '“Open the screener”', 'M4 5h16l-6 7.500V18l-4 2v-7.500z'],
    ['open', 'Open any stock', '“Open Titan”', 'M11 4.500a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM16 16l4.500 4.500'],
  ]],
];
// Panels Nova opens when asked: [words, button, panel]
const PANELS = [[/^(the )?(pine|script|code)( script)? ?editor$/i, 'ed-btn', 'editor'], [/^(the |my )?(strateg(y|ies)( tester| list)?)$/i, 'st-btn', 'tester'], [/^(the )?(stock )?screener$/i, 'sc-btn', 'screener'], [/^(the )?heat ?map$/i, 'hm-btn', 'heatmap'],
  [/^(me )?(the |latest )*(news|calendar|headlines)$/i, 'nw-btn', 'news'], [/^(the )?options?( chain)?$/i, 'op-btn', 'options'], [/^(the |my )?(paper )?trad(e|ing)( panel)?$/i, 'tr-btn', 'trading'], [/^(the )?indicators?$/i, 'ind-btn', null], [/^(an? |the )?(price )?alerts?$/i, 'alert-btn', null]];

const PINE_RULES = 'Write one complete TradingView Pine Script version 6 indicator. Use indicator(), ta.* functions, plot, plotshape and bgcolor. Work out every ta.* value on its own line, never inside an if. Do not use request.*, import, or future data. Reply with only the code in one code block.';
/** What the label beside Nova says while it draws each step. */
const DOING = { average: 'Drawing the averages', trend: 'Drawing the trend', levels: 'Marking support and resistance', volume: 'Marking heavy trading', blocks: 'Marking order blocks', path: 'Drawing where it could go', plan: 'Drawing the plan' };
const TF_WORD = { D: 'day', W: 'week', M: 'month' };

export function createDesk({ getView, getViews, getWatchlist, showTab, toast, editor, tester, applyTheme, openCharts, backToCharts, chartsBefore, trading = null, closeNova = () => {} }) {
  const root = $('#nova-panel'), app = window.parent !== window ? window.parent : null;
  let shown = null, runs = 0;
  const waiting = new Map();
  const post = (type, more = {}) => app?.postMessage({ nova: 1, type, ...more }, '*');
  const ask = (prompt) => new Promise((ok, no) => {
    if (!app) { no(new Error('Open this chart inside Nova to ask questions.')); return; }
    const id = crypto.randomUUID();
    waiting.set(id, { ok, no }); post('ask', { id, prompt });
  });
  /** Asks the app around this page to do something, such as speak, and waits for it. Null without the app. */
  const call = (type, more, ms) => new Promise((ok) => {
    if (!app) { ok(null); return; }
    const id = crypto.randomUUID(), done = (v) => { clearTimeout(t); waiting.delete(id); ok(v); };
    const t = setTimeout(() => done(null), ms);
    waiting.set(id, { ok: done, no: () => done(null) }); post(type, { id, ...more });
  });
  if (app && trading) trading.nova.ask = ask;
  const speaking = () => store.get('novaSpeak', true) !== false;
  const say = (text) => { if (speaking()) post('say', { text }); };
  const nameOf = (v) => v.meta?.name || displayTicker(v.state.symbol);
  const keyOf = (v) => `${v?.state?.symbol}|${v?.state?.tf}`;
  const moneyOf = (v) => (x) => v.formatPrice(x);
  const aheadOf = (v) => { const t = futureTimes(v.bars, v.tf, 24); const last = v.bars[v.bars.length - 1].time, sec = v.tf?.sec || 86400; return (k) => t[k - 1] ?? last + k * sec; };

  root.innerHTML = `
    <div class="nv-top"><button type="button" class="nv-back" id="nv-back" aria-label="What Nova can do" title="What Nova can do" hidden><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M14 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><b id="nv-title">Nova</b><span class="spacer"></span>
      <button type="button" class="link-btn" id="nv-clear" hidden>Clear drawings</button><button type="button" class="tb-btn icon" id="nv-speak"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18V6L7.500 9.500z" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linejoin="round"/><path class="waves" d="M15 9.500a3.500 3.500 0 0 1 0 5M17.500 7a7 7 0 0 1 0 10" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"/><path class="cut" d="M15.500 9.500l5 5M20.500 9.500l-5 5" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"/></svg></button>${IN_TABS ? `<button type="button" class="tb-btn icon" id="nv-close" aria-label="Close Nova" title="Close Nova">${CROSS}</button>` : ''}</div>
    <div class="nv-voice" id="nv-voice" hidden></div>
    <div class="nv-body" id="nv-body" aria-live="polite"></div>
    <form class="nv-ask" id="nv-ask"><input id="nv-q" autocomplete="off" maxlength="300" placeholder="Ask Nova anything" aria-label="Ask Nova"><button type="button" class="nv-mic" id="nv-mic" aria-label="Talk to Nova" title="Talk to Nova, or hold Space">${MIC}</button><button class="nv-mic nv-send" id="nv-send" aria-label="Ask" title="Ask" hidden><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></form>
    <p class="nv-note">Nova reads past prices and can be wrong. You decide every trade.</p>`;
  const body = $('#nv-body'), clear = $('#nv-clear');
  const speak = $('#nv-speak'), paintSpeak = () => { const on = speaking(); speak.setAttribute('aria-pressed', String(on)); speak.title = on ? 'Nova speaks its answers. Press to mute' : 'Nova is muted. Press to hear answers'; speak.setAttribute('aria-label', 'Nova speaks its answers'); };
  speak.addEventListener('click', () => { store.set('novaSpeak', !speaking()); if (!speaking()) post('hush'); paintSpeak(); });
  paintSpeak();
  /** Until Nova's own voice is on this Mac: one line that offers it. */
  function paintVoice(s) {
    const box = $('#nv-voice'), have = !s || (s.voice && s.ears);
    box.hidden = have; if (have) return;
    const gb = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`), all = s.got + s.left;
    box.innerHTML = s.busy ? `<b>Getting Nova's voice</b><progress max="100" value="${all ? Math.min(99, (s.got / Math.max(all, 1)) * 100).toFixed(0) : 0}" aria-label="Download"></progress><small>${gb(s.got)} so far</small>`
      : `<b>Let Nova hear you and talk</b><small>${esc(s.error || `A natural voice, and it hears what you say. ${gb(s.left)}, once. It all stays on this Mac.`)}</small><button type="button" class="tb-btn primary" id="nv-voice-get">${s.error ? 'Try again' : 'Download'}</button>`;
  }
  $('#nv-voice').addEventListener('click', (e) => { if (e.target.closest('#nv-voice-get')) post('voice-get'); });
  let asked = ''; // what the person said, shown above the answer
  /** Fills the panel. home: the list of what Nova can do. */
  const fill = (html, home = false, step = false) => { if (!step) walk.stop(); body.setAttribute('aria-live', step ? 'off' : 'polite'); body.innerHTML = html; if (!step) body.scrollTop = 0; $('#nv-back').hidden = home; if (home) asked = ''; else if (asked) body.insertAdjacentHTML('afterbegin', `<p class="nv-you">${esc(asked)}</p>`); };

  const hello = (listening = false) => { const v = getView(), s = v ? displayTicker(v.state.symbol) : 'this chart'; return `<div class="nv-hello">${comet(96, listening ? 'listen' : '')}<b>${listening ? 'I am listening' : `Let's look at ${esc(s)}`}</b><p>${listening ? 'Say it in your own words' : 'I can draw on the chart and explain it'}</p></div>`; };
  const SAY = [['Do the technical analysis', 'analyse this chart'], ['Where should I buy and stop?', 'analyse this chart'], ['Show me the news', 'show me the news'], ['Find a trade here', 'find a trade here']];
  /** While the microphone is on: Nova listens, with a few things to say. */
  const listening = () => fill(`${hello(true)}<div class="nv-say">${SAY.map(([a], i) => `<button type="button" data-say="${i}">${a}</button>`).join('')}</div>`, true);
  const idle = () => { stage.end(); fill(hello() + CAN.map(([title, rows]) => `<section class="nv-group"><h4>${title}</h4>${rows.map(([id, name, eg, d]) => `<button type="button" class="nv-can" data-do="${id}"><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg><span><b>${name}</b><small>${eg}</small></span></button>`).join('')}</section>`).join(''), true); };
  // ---- the step by step analysis, in this panel, while the chart is drawn ----------------------
  let mine = null; // { view, key, future }: the chart being analysed, and the room it had on the right
  const stage = createStage();
  const speakOut = async (text, next) => { if (!app || !speaking()) return false; if (next) post('prep', { text: next }); return (await call('say', { text }, 45000)) === 'said'; };
  const walk = createWalk({
    el: body, show: (html) => fill(html, false, true), hush: () => post('hush'),
    speak: speakOut, end: () => stage.end(),
    put: (items, id) => {
      const v = mine?.view; if (!v || keyOf(v) !== mine.key) return null;
      const label = DOING[id] ?? '';
      if (id === 'average') return stage.trace(v, label);
      if (!items.length) return null;
      const done = put(v, items, id != null, label); count(); return done;
    },
    act: (id) => {
      if (id === 'again') { post('hush'); post('say', { text: walk.last }); }
      if (id === 'paper') paperTrade(walk.plan);
      if (id === 'alert') mine?.view.hooks.onCreateAlert?.(mine.view, walk.plan.entry);
    },
  });
  body.addEventListener('click', (e) => walk.click(e));
  /** "Clear drawings" also takes away the averages Nova added and the room it made on the right. */
  function clearMine(v) { for (const x of [...v?.state.indicators ?? []]) if (x.nova) v.removeIndicator(x.id); if (mine) { mine.view.futureBars = mine.future; mine.view.syncFuture(); mine = null; } }
  /** Adds the 20, 50 and 200 averages the chart does not have yet. Returns the ones it added. */
  function averages(v) {
    const have = v.state.indicators.filter((x) => /^(ema|sma)$/.test(x.type) && !x.hidden).map((x) => Number(x.params?.length)), added = [];
    for (const [n, color] of [[20, '#2BC4B6'], [50, '#2F80ED'], [200, '#EC6FB5']]) {
      if (v.bars.length < n + 10 || have.some((h) => Math.abs(h - n) <= n * 0.12)) continue;
      v.addIndicator('ema', { length: n }, { ma: color });
      v.state.indicators.at(-1).nova = true; added.push(n); // so "Clear drawings" finds it later, also after a restart
    }
    if (added.length) v.hooks.onChange?.(v);
    return added;
  }
  async function analyseAloud() {
    const v = getView(); if (!v) return;
    runs++; shown = null; showTab('nova');
    if (!IN_TABS && document.body.classList.contains('wl-closed') && !full) $('#wl-btn').click();
    asked ||= 'Do the technical analysis';
    const name = () => nameOf(v).replace(/,? (Inc\.?|Corporation|Corp\.?|Limited|Ltd\.?|Company|plc)$/i, '');
    const me = walk.begin('Analysing the chart', 'Getting the prices');
    try {
      await ready(v);
      if (!walk.isNow(me)) return;
      const f = read(v.bars), money = moneyOf(v), key = keyOf(v), AHEAD = 20;
      if (!f) throw new Error('This chart has too few candles to read. Try a smaller timeframe.');
      drop(v, true);
      mine = { view: v, key, future: mine?.view === v ? mine.future : v.futureBars }; shown = { key, f };
      v.futureBars = Math.max(v.futureBars, AHEAD + 4); v.syncFuture(); v.setDrawingsHidden?.(false);
      const added = averages(v), n = v.bars.length;
      v.fitPrices?.();
      v.chart.timeScale().setVisibleLogicalRange({ from: Math.max(-2, n - 110), to: n + AHEAD + 3 });
      const day = (t) => new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
      const all = steps({ f, name: name(), money, tf: TF_WORD[v.tf?.unit] || 'candle', colors: colors(), ahead: aheadOf(v), day, added, range: reach(v.bars.map((x) => x.close), AHEAD) });
      // The scan runs while Nova says what it is about to do; the first mark comes after it.
      stage.hold(v, v.state.indicators.filter((x) => x.nova && !x.hidden).map((x) => x.id));
      walk.busy(me, `Scanning ${n.toLocaleString('en-US')} candles`);
      await stage.scan(v, speakOut(`Okay, I'm analysing ${name()}. Give me a moment to scan the chart.`, all[0].say));
      await walk.play(me, `Analysing ${name()}`, all, money);
    } catch (e) { walk.fail(me, e.message); }
  }
  const drop = (v, keepHistory = false) => {
    const d = v?.drawings; if (!d) return false;
    const rest = d.items.filter((x) => !x.nova), had = rest.length !== d.items.length;
    if (had) { d.items = rest; if (!keepHistory) d._changed(true); }
    return had;
  };
  const colors = () => { const p = palette(); return { up: p.up, down: p.down, accent: p.accent, muted: p.muted }; };
  // Each drawing remembers which colour it uses, so it follows a switch between light and dark.
  /** shown: Nova's pointer draws them one by one. Resolves when it is done. */
  const put = (v, items, shown = true, label = 'Marking the chart') => {
    const c = colors(), mine = items.map((x) => ({ id: crypto.randomUUID(), nova: true, on: v.state.tf, tint: Object.keys(c).find((k) => c[k] === x.color), ...x }));
    const done = shown ? stage.draw(v, mine, label) : null; // before they are saved, so none shows up whole first
    v.drawings.items.push(...mine); v.drawings._changed(true);
    return done;
  };
  const recolor = (v) => { const c = colors(); let n = 0; for (const x of v?.drawings?.items ?? []) if (x.nova && x.tint && c[x.tint] && x.color !== c[x.tint]) { x.color = c[x.tint]; n++; } if (n) v.drawings._changed(false); };
  const count = () => { clear.hidden = !getView()?.drawings?.items.some((x) => x.nova); };

  /** Resolves once the chart shows this symbol's candles, or fails with the chart's own reason. */
  const ready = (v) => new Promise((ok, no) => {
    const t0 = Date.now(), key = keyOf(v);
    const look = () => {
      if (keyOf(v) !== key) return no(new Error('The chart changed before I finished.'));
      if (v.q('.overlay.loading').hidden) return v.bars?.length && v.q('.overlay.error').hidden ? ok() : no(new Error(`I could not get prices for ${displayTicker(v.state.symbol)}. Check the symbol or your connection.`));
      if (Date.now() - t0 > 30000) return no(new Error('Prices are taking too long to load. Try again.'));
      setTimeout(look, 120);
    };
    setTimeout(look, 60);
  });

  function result(v, w, extra = '') {
    fill(`<h3 class="nv-head">${esc(w.head)}</h3><div id="nv-ai">${extra}</div>
      <ol class="nv-list">${w.list.map((x) => `<li class="${x.tone > 0 ? 'up' : x.tone < 0 ? 'down' : ''}"><b>${esc(x.title)}</b><span>${esc(x.text)}</span></li>`).join('')}</ol>
      <button type="button" class="nv-can boxed" data-do="build"><span><b>Turn this into a strategy</b><small>Say how you want to trade. I write it and test it here</small></span></button>`);
  }
  async function analyse({ question = '', ai = true } = {}) {
    const v = getView(); if (!v) return;
    const me = ++runs, key = keyOf(v);
    showTab('nova'); post('hush'); stage.end();
    fill(`<p class="nv-busy"><i class="spinner"></i>Reading ${esc(displayTicker(v.state.symbol))}</p>`);
    try {
      await ready(v);
      if (me !== runs) return;
      const f = read(v.bars), money = moneyOf(v);
      if (!f) throw new Error('This chart has too few candles to read. Try a smaller timeframe.');
      const w = words(f, nameOf(v), money, TF_WORD[v.tf?.unit] || 'candle');
      drop(v, true); v.setDrawingsHidden?.(false);
      await stage.scan(v);
      if (me !== runs || keyOf(v) !== key) return;
      put(v, draw(f, money, colors(), aheadOf(v)));
      shown = { key, f, w };
      result(v, w, ai && app ? '<p class="nv-busy"><i class="spinner"></i>Asking your AI for a second look</p>' : '');
      if (!question) say(w.say);
      count();
      if (ai && app) await explain(v, f, question, me, key);
    } catch (e) { if (me === runs) fill(`<p class="nv-err" role="alert">${esc(e.message)}</p>`); }
  }

  async function explain(v, f, question, me, key) {
    const box = () => $('#nv-ai');
    try {
      const money = moneyOf(v);
      const text = await ask(`You are reading a live price chart for the user. Use only the chart facts below. Do not look up their portfolio unless they ask about it.\n${brief(f, displayTicker(v.state.symbol), v.state.tf, money)}\n\n${question ? `Their question: ${question}` : 'Give a short read of this chart.'}\nAnswer in at most 4 short sentences of plain words, with real prices from the facts. Say what would prove the view wrong. Do not promise profits and do not tell them to buy or sell.\nIf a level is worth marking that the facts do not already list, end with a code block tagged draw holding a JSON list of at most 5 items like {"kind":"level|zone|arrow|line|note","price":number,"price2":number,"ago":candles back,"ago2":candles back,"side":"up|down","label":"short"}. Leave the block out otherwise.`);
      if (me !== runs || keyOf(v) !== key) return;
      const m = /```draw\s*([\s\S]*?)```/.exec(text), plain = text.replace(/```[\s\S]*?(```|$)/g, '').replace(/[*#`]/g, '').trim();
      let list = []; try { list = m ? JSON.parse(m[1]) : []; } catch { /* no drawings then */ }
      const more = fromAi(list, f, colors(), aheadOf(v));
      if (more.length) { put(v, more); count(); }
      if (box()) box().innerHTML = plain ? `<div class="nv-ai"><b>${question ? esc(question) : 'Your AI adds'}</b><p>${esc(plain)}</p></div>` : '';
      if (question && plain) say(plain);
    } catch (e) { if (me === runs && box()) box().innerHTML = `<div class="nv-ai off"><b>Your AI did not answer</b><p>${esc(e.message)} Everything below was worked out on this Mac.</p></div>`; }
  }

  /** "analyse Titan" → that stock's chart. Returns false when nothing matches. */
  async function lookup(q) {
    const rows = await searchYahoo(q).catch(() => []);
    const up = q.toUpperCase(), hit = rows.find((r) => r.ticker === up) ?? rows.find((r) => r.ticker === `${up}.NS`) ?? rows.find((r) => ['stocks', 'funds', 'indices'].includes(r.category)) ?? rows[0];
    return hit ?? null;
  }
  async function openSymbol(q) {
    q = q.trim(); if (!q) return true;
    const hit = await lookup(q);
    if (!hit) return false;
    getView()?.setSymbol(hit.full);
    return true;
  }
  const WANT = /^\s*(?:please\s+)?(?:analy[sz]e|analysis of|chart|open|show(?: me)?|draw|check)\s+(?:the\s+)?(.+?)(?:\s+(?:chart|stock|share|for me|please))*[?.!]*\s*$/i;
  const SELF = /^(this|it|the chart|chart|this (chart|stock))$/i;
  async function answer(q, said = q) {
    q = q.trim(); if (!q) return;
    if (!walk.on || !/^(stop|pause|wait|hold on|be quiet|quiet|go on|go ahead|continue|carry on|resume|next)[.!]?$/i.test(q)) asked = said.trim();
    q = q.replace(/^(?:(?:hey|hi|ok|okay|hello)[\s,]+)?(?:nova|noah)[\s,.!]+(?=\S)/i, '');
    if (walk.on && /^(stop|pause|wait|hold on|be quiet|quiet)[.!]?$/i.test(q)) return walk.pause();
    if (walk.on && /^(go on|go ahead|continue|carry on|resume|next)[.!]?$/i.test(q)) return walk.resume();
    const look = wantsAnalysis(q);
    if (look) {
      if (look.name && !SELF.test(look.name) && !(await openSymbol(look.name))) { showTab('nova'); fill(`<p class="nv-err" role="alert">I could not find “${esc(look.name)}”. Try its ticker, such as AAPL or TITAN.NS.</p>`); say(`I could not find ${look.name}.`); return; }
      return analyseAloud();
    }
    const m = WANT.exec(q);
    const panel = m && PANELS.find(([re]) => re.test(m[1])) || /\bset\b.*\balert\b/i.test(q) && PANELS.at(-1);
    if (panel) { if (!panel[2] || $(`#${panel[2]}`).hidden) $(`#${panel[1]}`).click(); return; }
    // "test earnings drift on Google, Microsoft and Nvidia", or just "show earnings drift"
    const known = strategies.named(q);
    if (known) return runKnown(known, q);
    if (m && m[1].split(/\s+/).length <= 4) {
      if (!SELF.test(m[1]) && !(await openSymbol(m[1]))) { showTab('nova'); fill(`<p class="nv-err" role="alert">I could not find “${esc(m[1])}”. Try its ticker, such as AAPL or TITAN.NS.</p>`); return; }
      if (SELF.test(m[1])) return analyseAloud();
      say(`Here is ${m[1]}.`); return;
    }
    if (trading && /\b(paper|practice)\b.*\b(trade|buy|sell)\b|\b(find|take|place|make)\b.*\btrade\b/i.test(q) && !/\bstrategy\b/i.test(q)) return paperTrade();
    if (/\bstrategy\b/i.test(q) && /\b(write|make|build|create|code|give|test)\b/i.test(q)) return strategies.open('build', q);
    if (/\b(pine|script|indicator)\b/i.test(q) && /\b(write|make|build|create|code|give)\b/i.test(q)) return writePine(q);
    return analyse({ question: q });
  }
  /** One paper trade on this chart, in the Trade panel. Placing it is always the user's press. */
  async function paperTrade(plan = null) {
    const v = getView(); if (!v) return;
    try { await ready(v); } catch (e) { fill(`<p class="nv-err" role="alert">${esc(e.message)}</p>`); return; }
    if (!trading.isOpen) trading.open();
    await trading.nova.find(plan);
    const i = trading.nova.idea, m = moneyOf(v);
    if (i) say(i.none || `${i.side === 'buy' ? 'I would buy' : 'I would sell short'} ${nameOf(v)} here on paper, with a stop at ${m(i.sl)} and a target at ${m(i.tp)}. ${i.why}`);
  }
  async function runKnown(s, q) {
    const list = /\b(?:on|for|across|with)\s+(.+?)[?.!]*$/i.exec(q)?.[1] ?? '';
    const names = SELF.test(list.trim()) ? [] : list.split(/\s*,\s*|\s+and\s+|\s*;\s*/i).map((x) => x.replace(/^(and|the)\s+/i, '').trim()).filter((x) => x && x.split(/\s+/).length <= 4 && !strategies.named(x));
    const got = [], lost = [];
    for (const n of names.slice(0, 20)) { const hit = await lookup(n); if (hit) got.push(hit.full); else lost.push(n); }
    if (lost.length) toast(`I could not find ${lost.join(', ')}.`);
    if (got.length === 1) { getView()?.setSymbol(got[0]); await ready(getView()).catch(() => {}); }
    strategies.pick(s.id); strategies.open();
    if (got.length > 1) { strategies.many.set(got); tester.setScope('many'); } else if (got.length || !/\b(many|portfolio|all)\b/i.test(q)) tester.setScope('chart'); else tester.setScope('many');
  }
  async function writePine(q) {
    const me = ++runs;
    showTab('nova'); fill('<p class="nv-busy"><i class="spinner"></i>Writing Pine code</p>');
    try {
      const text = await ask(`${PINE_RULES}\nWhat they want: ${q}`);
      if (me !== runs) return;
      const code = (/```(?:\w+)?\s*\n([\s\S]*?)```/.exec(text)?.[1] ?? text).trim();
      if (!/\b(strategy|indicator)\s*\(/.test(code)) throw new Error('The answer had no Pine code in it. Try saying what the line should show.');
      if (await editor.confirmDiscard()) editor.loadTemplate({ name: 'Nova', code: `${code}\n` });
      editor.open();
      fill('<h3 class="nv-head">Your code is in the editor</h3><p class="nv-lead">Read it first, then press Add to chart.</p>');
    } catch (e) { if (me === runs) fill(`<p class="nv-err" role="alert">${esc(e.message)}</p>`); }
  }

  $('#nv-back').addEventListener('click', () => { runs++; idle(); $('#nv-body').querySelector('button')?.focus({ preventScroll: true }); });
  clear.addEventListener('click', () => { drop(getView()); clearMine(getView()); shown = null; idle(); count(); post('hush'); });
  // ---- talking: the app listens on this Mac and sends the words here as they are spoken ----------
  const q = $('#nv-q'), mic = $('#nv-mic'), send = $('#nv-send');
  const buttons = () => { const typed = !!q.value.trim(); send.hidden = !typed; mic.hidden = typed; };
  let idleFor = false;
  const listener = createListener({ post, toast, canListen: () => !!app, started: () => { walk.pause(); if (!walk.on && $('#nv-back').hidden) { idleFor = true; listening(); } }, ended: () => { if (idleFor) { idleFor = false; idle(); } } });
  const target = { form: $('#nv-ask'), open: () => !root.hidden && !!root.offsetParent && !document.querySelector('.modal:not([hidden])'), said: (x) => answer(x), focus: () => mic.focus() };
  const strategies = createStrategies({ tester, getView, getViews, getWatchlist, openCharts, chartsBefore, backToCharts, ask, inApp: () => !!app, editor, toast, listener });
  listener.add(target); // after the builder: when both are open, the builder is in front
  mic.addEventListener('click', () => listener.start(target));
  q.addEventListener('input', buttons);
  target.form.addEventListener('submit', (e) => { e.preventDefault(); const text = q.value; q.value = ''; buttons(); answer(text); });

  // ---- full view: only the charts --------------------------------------------------------------
  const fullBtn = $('#full-btn');
  let full = false, sideWasShut = false;
  function setFull(on, tell = true) {
    if (on === full) return;
    full = on;
    if (on) { sideWasShut = document.body.classList.contains('wl-closed'); document.body.classList.add('wl-closed'); } else if (!sideWasShut) document.body.classList.remove('wl-closed');
    document.body.classList.toggle('full', on);
    fullBtn.setAttribute('aria-pressed', String(on)); fullBtn.classList.toggle('on', on);
    fullBtn.title = on ? 'Leave full view (Esc)' : 'Full view (Shift F)'; fullBtn.setAttribute('aria-label', on ? 'Leave full view' : 'Full view');
    if (tell && app) post('full', { on });
    if (!app) { if (on) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen(); }
    if (on) toast('Full view. Press Esc to go back.');
  }
  fullBtn.addEventListener('click', () => setFull(!full));
  document.addEventListener('fullscreenchange', () => { if (!app && !document.fullscreenElement) setFull(false); });

  // ---- side panel width ------------------------------------------------------------------------
  const grip = $('#side-resize'), WIDTH = 330;
  const widest = () => Math.max(260, Math.min(640, window.innerWidth - 480));
  const width = (w, keep = true) => {
    w = Math.round(Math.max(260, Math.min(widest(), Number(w) || WIDTH)));
    document.body.style.setProperty('--side-w', `${w}px`); grip.setAttribute('aria-valuenow', String(w));
    if (keep) store.set('sideWidth', w);
    return w;
  };
  let side = width(store.get('sideWidth', WIDTH), false);
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault(); grip.setPointerCapture(e.pointerId); document.body.classList.add('side-drag');
    const x0 = e.clientX, w0 = side;
    const move = (m) => { side = width(w0 + x0 - m.clientX, false); };
    const up = () => { grip.removeEventListener('pointermove', move); document.body.classList.remove('side-drag'); width(side); };
    grip.addEventListener('pointermove', move); grip.addEventListener('lostpointercapture', up, { once: true });
  });
  grip.addEventListener('dblclick', () => { side = width(WIDTH); });
  grip.addEventListener('keydown', (e) => { const d = { ArrowLeft: 20, ArrowRight: -20 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); side = width(side + d); } });
  window.addEventListener('resize', () => width(side, false));
  const openPanel = (btn, panel) => { if (!panel || $(`#${panel}`).hidden) $(`#${btn}`).click(); };
  const start = (text) => { q.value = text; buttons(); q.focus(); q.setSelectionRange(text.length, text.length); };
  const DO = {
    read: () => analyseAloud(), news: () => openPanel('nw-btn', 'news'), alert: () => openPanel('alert-btn'), build: () => strategies.open('build'), trade: () => paperTrade(), editor: () => editor.open(), find: () => openPanel('sc-btn', 'screener'),
    many: () => { strategies.open(); tester.setScope('many'); }, write: () => start('Write an indicator that shows '), open: () => start('Open '),
  };
  $('#nv-close')?.addEventListener('click', closeNova);
  root.addEventListener('click', (e) => { const s = SAY[e.target.closest('[data-say]')?.dataset.say]; if (s) { idleFor = false; listener.stop(true); answer(s[1], s[0]); } });
  root.addEventListener('click', (e) => DO[e.target.closest('[data-do]')?.dataset.do]?.());

  // ---- the app around this page -----------------------------------------------------------
  window.addEventListener('message', async (e) => {
    if (!app || e.source !== app || e.data?.nova !== 1) return;
    const m = e.data;
    if (m.type === 'theme' && (m.mode === 'light' || m.mode === 'dark')) applyTheme(m.mode);
    if (m.type === 'answer') { const w = waiting.get(m.id); waiting.delete(m.id); if (m.error) w?.no(new Error(String(m.error))); else w?.ok(String(m.text ?? '')); }
    if (m.type === 'done') waiting.get(m.id)?.ok(m.value);
    if (m.type === 'voice') paintVoice(m.status);
    if (m.type === 'heard') listener.heard(m);
    if (m.type === 'full') setFull(!!m.on, false);
    if (m.type === 'open' && typeof m.query === 'string') { if (m.analyse) answer(`analyse ${m.query}`); else openSymbol(m.query); }
  });
  if (app) { document.body.classList.add('in-nova'); document.body.classList.toggle('mac-window', new URLSearchParams(location.search).get('window') === 'mac'); post('ready'); }

  // One bottom panel at a time, so the chart keeps its room. A tall window has space for the editor and its test results.
  const panels = [...document.querySelectorAll('main.workspace > section')], pair = new Set(['editor', 'tester']);
  const open = new Set(panels.filter((p) => !p.hidden));
  const watch = new MutationObserver((list) => {
    for (const { target: p } of list) {
      if (p.hidden) { open.delete(p); continue; }
      if (open.has(p)) continue;
      for (const o of [...open]) if (!(window.innerHeight >= 1150 && pair.has(o.id) && pair.has(p.id))) o.querySelector('[id$="-close"]')?.click();
      open.add(p);
    }
  });
  for (const p of panels) watch.observe(p, { attributes: true, attributeFilter: ['hidden'] });

  onAppearanceChange(() => getViews().forEach(recolor));
  idle();
  return {
    /** The chart, its symbol or its timeframe changed: an old reading must not sit next to a new chart. */
    sync() { const v = getView(); if (shown && keyOf(v) !== shown.key) { shown = null; runs++; idle(); } else if (!$('#nv-back').hidden || !v) { /* an answer is showing */ } else if (!listener.on) { const b = body.querySelector('.nv-hello b'); if (b) b.textContent = `Let's look at ${displayTicker(v.state.symbol)}`; } recolor(v); count(); },
    ask: answer, openSymbol, rest: () => { if (listener.on) listener.stop(true); },
    analyse: analyseAloud, openCode: strategies.openCode,
    toggleFull: () => setFull(!full),
    leaveFull: () => { const was = full; setFull(false); return was; },
  };
}
