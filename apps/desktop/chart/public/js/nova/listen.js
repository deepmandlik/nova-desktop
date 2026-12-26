// The listening bar: a red microphone, your voice as moving blue bars, and the words as they are heard.
// The Nova app does the listening on this Mac and sends { ready, level, text, done } here.
import { esc } from '../util.js';

export const MIC = '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const BARS = 40;

/** The bars to draw: [height 0..1, spoken yet], filling from the left and then moving along. */
export const wave = (levels, n = BARS) => { const last = levels.slice(-n); return Array.from({ length: n }, (_, i) => (i < last.length ? [Math.max(0.12, Math.min(1, last[i])), true] : [0.12, false])); };
export const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

export function createListener({ post, toast, canListen, started = () => {}, ended = () => {} }) {
  let now = null; // { target, bar, hold, at, levels, text, timer }
  const targets = [];

  function paint() {
    const { bar, levels, text, at, hold } = now;
    wave(levels).forEach(([h, on], i) => { const b = bar.wave.children[i]; b.style.transform = `scaleY(${h})`; b.classList.toggle('on', on); });
    bar.text.textContent = text ? `“${text.length > 120 ? `…${text.slice(-120)}` : text}` : at ? 'Say something' : 'Getting the microphone ready';
    bar.text.classList.toggle('said', !!text);
    bar.time.textContent = at ? `Listening · ${clock(Date.now() - at)}` : 'One moment';
    bar.how.textContent = hold ? 'Release Space to send · Esc to cancel' : 'Click the mic to send · Esc to cancel';
  }
  function close() {
    const n = now; now = null;
    clearInterval(n.timer); n.bar.el.remove(); n.target.form.hidden = false; ended(n.target);
  }
  function start(target, { hold = false } = {}) {
    if (now) return;
    if (!canListen()) { toast('Open this chart inside Nova to talk.'); return; }
    const el = document.createElement('div');
    el.className = 'ls';
    el.innerHTML = `<button type="button" class="ls-mic" aria-label="Stop and send" title="Stop and send">${MIC}</button>
      <div class="ls-mid"><div class="ls-wave" aria-hidden="true">${'<i></i>'.repeat(BARS)}</div><p class="ls-text"></p></div>
      <div class="ls-side"><b></b><span class="ls-how"></span><span>Heard only on this Mac</span></div>`;
    target.form.hidden = true; target.form.after(el);
    const q = (s) => el.querySelector(s);
    now = { target, hold, at: 0, levels: [], text: '', since: Date.now(), bar: { el, wave: q('.ls-wave'), text: q('.ls-text'), time: q('.ls-side b'), how: q('.ls-how') } };
    now.timer = setInterval(paint, 250);
    q('.ls-mic').addEventListener('click', () => stop(false));
    q('.ls-mic').focus({ preventScroll: true });
    paint(); started(); post('hush'); post('listen', { hold });
  }
  const stop = (cancel) => { if (now) post('listen-stop', { cancel }); };

  function heard(m) {
    if (!now) return;
    if (m.ready && !now.at) now.at = Date.now();
    if (Number.isFinite(m.level)) { now.levels.push(m.level); if (now.levels.length > 400) now.levels.splice(0, 300); }
    if (typeof m.text === 'string') now.text = m.text.slice(0, 600);
    if (!m.done) { paint(); return; }
    const { target, text } = now, said = text.trim();
    close();
    if (m.error) toast(String(m.error), 6000); else if (said && !m.cancelled) target.said(said); else target.focus?.();
  }

  // Hold Space to talk, anywhere you are not typing or on another button.
  const typing = (e) => e.target.closest?.('input, textarea, select, button, a, summary, [contenteditable], .cm-editor, pre[tabindex]');
  window.addEventListener('keydown', (e) => {
    if (now && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); stop(true); return; }
    if (e.code !== 'Space' || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    if (now) { if (now.hold) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (e.repeat || typing(e)) return;
    const target = targets.find((t) => t.open());
    if (!target || !canListen()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    start(target, { hold: true });
  }, true);
  window.addEventListener('keyup', (e) => {
    if (e.code !== 'Space' || !now?.hold) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const quick = Date.now() - now.since < 350;
    if (quick) toast('Hold Space while you talk, then let go.');
    stop(quick || !now.at);
  }, true);
  window.addEventListener('blur', () => { if (now?.hold) stop(true); });

  return { add: (t) => targets.push(t), start, stop, heard, get on() { return !!now; } };
}
