// The panels under the chart (Strategies, News, Paper trading, ...) can fill the whole chart area.
// The chart stays as it is behind them, so going back is instant.

const ICON = (d) => `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const BIG = ICON('M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7');
const SMALL = ICON('M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7');

export function initPanelSize(workspace) {
  let big = null;
  const buttons = new Map();
  const set = (panel) => {
    if (panel === big) return;
    big = panel;
    workspace.classList.toggle('panel-big', !!big);
    for (const [p, b] of buttons) {
      const on = p === big;
      p.classList.toggle('big', on);
      b.innerHTML = on ? SMALL : BIG;
      b.title = on ? 'Show the chart again (Esc)' : 'Full size';
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-pressed', String(on));
    }
    window.dispatchEvent(new Event('resize'));
  };
  for (const panel of workspace.querySelectorAll(':scope > .editor')) {
    const close = panel.querySelector('.ed-bar > [id$="-close"]');
    if (!close) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tb-btn icon panel-size';
    b.innerHTML = BIG;
    b.title = 'Full size';
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => set(big === panel ? null : panel));
    close.before(b);
    buttons.set(panel, b);
    // Closed, by any button or key: the next time it opens at its normal size.
    new MutationObserver(() => { if (panel.hidden && big === panel) set(null); }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  }
  return {
    /** Shows the chart again. ids: only if one of these panels fills the space. True when it did. */
    small(ids) { const was = !!big && (!ids || ids.includes(big.id)); if (was) set(null); return was; },
  };
}
