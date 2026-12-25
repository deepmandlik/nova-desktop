// Building a strategy by talking: you say how you want to trade, your AI writes the Pine code, and it is tested
// on the open chart straight away. Code that does not run goes back to the AI to be fixed before you see it.
// What works is saved under "Yours" and put on the chart with its trades.
import { esc, fixed, store } from '../util.js';
import { displayTicker } from '../datafeed.js';
import { engine, scriptStore } from '../scripts.js';
import { parseReply } from './builder.js';
import { MIC } from './listen.js';

const RULES = `You are Nova's strategy builder. The user describes a trading idea in everyday words. Turn it into one complete, working TradingView Pine Script version 6 strategy.
Code rules: use strategy() with overlay, initial_capital = 10000, default_qty_type = strategy.percent_of_equity, default_qty_value = 100, commission_type = strategy.commission.percent, commission_value = 0.1 unless they say otherwise. Use only ta.*, math.*, input.*, strategy.entry, strategy.close, strategy.exit and plot. Work out every ta.* value on its own line at the top, never inside an if or after "and". Plot the lines the rules use. For company results you may use request.earnings(syminfo.tickerid, earnings.actual, barmerge.gaps_on) and the same with earnings.estimate; both have a value only on the candle the report came. Never use any other request.*, import, or future data. Do not use any tools and do not look up their portfolio.
If something is left out, choose a common default and say which one in "say". If they change an idea, keep the rest of the current code as it is.
Reply with exactly two code blocks and nothing else. First a block tagged json: {"name":"short name","say":"one or two short plain sentences on what you built or changed","buy":["each buy rule in plain words"],"sell":["each sell rule"],"protect":["stop, target or size rules"]}. Then a block tagged pine with the full code. If the message is not about a strategy, send only the json block with "say".
Never promise profits and never tell them to trade it.`;
const TRY = ['Buy when price breaks the 20 day high on strong volume, sell under the 10 day low', 'Buy after a report beats the forecast by 5%, hold for 30 days', 'Follow the trend with Supertrend and a 5% stop'];
const pct = (v) => (Number.isFinite(v) ? `${v > 0 ? '+' : ''}${Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en') : fixed(v, 1)}%` : '—');

/** What Nova said about the strategies it wrote, by script id: { say, buy, sell, protect }. */
const words = () => store.get('strategyWords', {}) ?? {};
export const wordsOf = (id) => words()[id] ?? null;
export const keepWords = (id, w) => { const ids = new Set(scriptStore.list().map((s) => s.id)); store.set('strategyWords', { ...Object.fromEntries(Object.entries(words()).filter(([k]) => ids.has(k))), [id]: w }); };

export function createBuilder({ el, ask, inApp, getView, toast, listener, active, isOpen, onBuilt }) {
  let chat = [], busy = '', runs = 0, fresh = false;
  el.innerHTML = `<div class="sb-on"></div><div class="sb-log" aria-live="polite"></div>
    <form class="nv-ask sb-ask"><input autocomplete="off" maxlength="600" aria-label="Describe your strategy" placeholder="Describe how you want to trade"><button type="button" class="nv-mic" aria-label="Talk to Nova" title="Talk to Nova, or hold Space">${MIC}</button><button class="nv-mic" aria-label="Send" title="Send" hidden><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></form>`;
  const on = el.querySelector('.sb-on'), log = el.querySelector('.sb-log'), form = el.querySelector('form'), input = form.querySelector('input');
  const [mic, send] = form.querySelectorAll('button');
  const buttons = () => { const typed = !!input.value.trim(); send.hidden = !typed; mic.hidden = typed; };
  /** The strategy on the chart is the one being talked about, until "Start a new one". */
  const current = () => { const e = fresh ? null : active(); return e ? scriptStore.get(e.inst.scriptId) : null; };

  function paint() {
    const c = current();
    const top = c ? `<span>Changing <b>${esc(c.name)}</b></span><button type="button" class="link-btn" data-sb="new">Start a new one</button>` : '<span>A new strategy</span>';
    if (top !== on.last) on.innerHTML = on.last = top;
    input.placeholder = c ? 'Say what to change' : 'Describe how you want to trade';
    const html = `<div class="sb-msg nova">${c && !chat.length ? `Tell me what to change in ${esc(c.name)}, for example “add a 5% stop”.${c.ready ? ' I make a copy, so the original stays.' : ''}` : 'Tell me how you want to trade, in your own words. I write the rules, test them and put the trades on this chart.'}</div>
      ${chat.map((m) => `<div class="sb-msg ${m.who}${m.bad ? ' bad' : ''}"${m.bad ? ' role="alert"' : ''}>${esc(m.text)}</div>`).join('')}
      ${busy ? `<div class="sb-msg nova sb-wait"><i class="spinner"></i><span>${esc(busy)}</span><button type="button" class="link-btn" data-sb="stop">Stop</button></div>` : ''}
      ${!chat.length && !busy && !c ? `<div class="sb-try"><span>Try one of these</span>${TRY.map((x) => `<button type="button" data-say="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}`;
    if (html === log.last) return;
    log.innerHTML = log.last = html; log.scrollTop = log.scrollHeight;
  }

  /** Runs the code on the open chart's candles. */
  async function test(code) {
    const v = getView();
    if (!v?.bars?.length) throw new Error('Open a chart with prices first.');
    const res = await engine().run(code, v.bars, {}, { tfSec: v.tf.sec, symbol: v.state.symbol, tzOffset: v.meta?.tzOffset, noPlots: true }, 'nova-draft');
    if (!res.strategy) throw new Error('This script has no strategy in it.');
    return res.strategy;
  }

  async function say(text) {
    text = text.trim(); if (!text || busy) return;
    const me = ++runs, live = () => me === runs, base = current();
    const talk = chat.slice(-6).map((m) => `${m.who === 'you' ? 'User' : 'You'}: ${m.text}`).join('\n');
    chat.push({ who: 'you', text });
    if (!inApp()) { chat.push({ who: 'nova', bad: true, text: 'I can write strategies inside the Nova app. Here you can pick a ready one from the list.' }); paint(); return; }
    busy = 'Writing the rules'; paint();
    try {
      const v = getView();
      const tail = `${base ? `\n\nCurrent code of “${base.name}”:\n\`\`\`pine\n${base.code.slice(0, 7000)}\n\`\`\`` : ''}${talk ? `\n\nSo far:\n${talk.slice(-1500)}` : ''}\n\nUser: ${text}`;
      let a = parseReply(await ask(`${RULES}\n\nThe open chart: ${v ? `${displayTicker(v.state.symbol)}, ${v.tf.label} candles` : 'none'}.${tail}`));
      if (!live()) return;
      if (!a.code) { chat.push({ who: 'nova', text: a.say || 'Tell me when to buy and when to sell, and I will build it.' }); return; }
      let r;
      for (let tries = 0; ; tries++) {
        busy = `Testing on ${displayTicker(v.state.symbol)}`; paint();
        try { r = await test(a.code); if (!live()) return; break; } catch (e) {
          if (!live()) return;
          if (tries === 2) throw new Error(`I wrote the code but it did not run: ${e.message} Try saying it in a simpler way.`);
          busy = 'Fixing an error in the code'; paint();
          const b = parseReply(await ask(`${RULES}\n\nThis code failed with: ${e.message}${e.line ? ` (line ${e.line})` : ''}\nFix it without changing the idea. Send both blocks again.\n\`\`\`pine\n${a.code.slice(0, 7000)}\n\`\`\``));
          if (!live()) return;
          if (b.code) a = { ...a, code: b.code };
        }
      }
      // Only code Nova wrote is changed in place. A ready strategy, or code you wrote yourself, gets a copy.
      const said = base && wordsOf(base.id), same = said && !said.read; // read: Nova only explained your own code
      const id = scriptStore.save({ id: same ? base.id : undefined, name: a.name, code: a.code });
      if (!id) throw new Error('This Mac has no room left to save it.');
      keepWords(id, { say: a.say, buy: a.buy, sell: a.sell, protect: a.protect });
      fresh = false;
      const s = r.summary, total = (s.finalEquity / r.props.initialCapital - 1) * 100, n = s.trades + r.openTrades.length;
      chat.push({ who: 'nova', text: `${a.say || `I built ${a.name}.`} ${n ? `It made ${n} ${n === 1 ? 'trade' : 'trades'} here: ${pct(total)}, against ${pct(s.buyHoldPct)} for buy and hold. They are on the chart now.` : 'It made no trades on this chart. Ask me to loosen a rule.'}` });
      busy = ''; onBuilt(id);
    } catch (e) { if (live()) chat.push({ who: 'nova', bad: true, text: e.message }); } finally { if (live()) { busy = ''; paint(); } }
  }

  input.addEventListener('input', buttons);
  form.addEventListener('submit', (e) => { e.preventDefault(); if (busy) { toast('One moment, I am still working on the last one.'); return; } const x = input.value; input.value = ''; buttons(); say(x); });
  const target = { form, open: isOpen, said: say, focus: () => input.focus() };
  mic.addEventListener('click', () => listener.start(target));
  listener.add(target);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.say) say(b.dataset.say);
    if (b.dataset.sb === 'stop') { runs++; busy = ''; chat.push({ who: 'nova', text: 'Stopped. Tell me what you want instead.' }); paint(); input.focus(); }
    if (b.dataset.sb === 'new') { runs++; busy = ''; chat = []; fresh = true; paint(); input.focus(); }
  });
  return {
    say, focus: () => input.focus({ preventScroll: true }), sync: paint,
    /** Another strategy was picked: the talk is about that one now. */
    turn() { if (!busy) { fresh = false; chat = []; } },
    startNew() { runs++; busy = ''; chat = []; fresh = true; paint(); },
  };
}

const READ = `You explain a TradingView Pine Script strategy to someone who has never traded. Say only what the code below really does.
Reply with one code block tagged json and nothing else: {"say":"one or two short plain sentences on the idea","why":"one or two sentences on why it can work, without promising anything","buy":["each buy rule in plain words with its numbers"],"sell":["each sell rule"],"protect":["stop, target or size rules, empty when there are none"],"good":"when it helps, one sentence","bad":"when it hurts, one sentence"}.`;
/** Asks your AI to read a script you wrote and keeps what it says with the script. */
export async function explainCode(s, ask) {
  const m = /\{[\s\S]*\}/.exec(await ask(`${READ}\n\n${s.name}\n\`\`\`pine\n${s.code.slice(0, 7000)}\n\`\`\``));
  let a; try { a = JSON.parse(m[0]); } catch { throw new Error('Your AI did not explain it clearly. Try again.'); }
  const line = (x) => (typeof x === 'string' ? x.trim().slice(0, 300) : ''), many = (x) => (Array.isArray(x) ? x.map(line).filter(Boolean).slice(0, 6) : []);
  const w = { say: line(a.say), why: line(a.why), buy: many(a.buy), sell: many(a.sell), protect: many(a.protect), good: line(a.good), bad: line(a.bad), read: true };
  if (!w.say || !w.buy.length) throw new Error('Your AI did not explain it clearly. Try again.');
  keepWords(s.id, { ...(wordsOf(s.id) ?? {}), ...w, read: !wordsOf(s.id) || !!wordsOf(s.id).read });
}
