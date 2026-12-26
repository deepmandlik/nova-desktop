// Moves the prices up and down with the mouse. The chart library does this only when the price scale no longer
// fits itself to the screen, so the first clear up or down move turns that off and moves the prices for this
// drag. Later drags are the library's own, until "Auto" or a double click on the price scale fits them again.

const LIBRARY_STARTS = 5; // the library begins its own drag here; before that it must still see a scale that fits itself
const UP_OR_DOWN = 8;     // less than this is a sideways drag with an unsteady hand

/** The price range after moving it by `by` of its own height. A log scale moves by a factor, not by an amount. */
export function moved({ from, to }, by, log = false) {
  if (log && from > 0 && to > 0) { const k = (to / from) ** by; return { from: from * k, to: to * k }; }
  const d = (to - from) * by;
  return { from: from + d, to: to + d };
}

/**
 * One drag. e: where it began. scale(): the main price scale. set(range): shows these prices.
 * series: the main series. height: the height of its pane in pixels. log, inverted: how the scale counts.
 */
export function freeMove(e, { scale, set, series, y, height, log, inverted, win = window }) {
  let begun = false, start = null, per = 1 / height;
  const show = (dy) => set(moved(start, dy * per * (inverted ? -1 : 1), log));
  const move = (ev) => {
    const dy = ev.clientY - e.clientY;
    if (!start) {
      if (!begun) { begun = Math.abs(ev.clientX - e.clientX) + Math.abs(dy) >= LIBRARY_STARTS; return; }
      if (Math.abs(dy) < UP_OR_DOWN || !scale()?.options().autoScale) return;
      const range = scale().getVisibleRange(), held = series().coordinateToPrice(y);
      if (!range || held == null) return;
      start = range;
      scale().setAutoScale(false);
      // One trial move tells how much of the range a pixel is, whatever the scale's margins are.
      const trial = height / 4;
      show(trial);
      const went = series().priceToCoordinate(held) - y;
      if (Math.abs(went) > 1) per *= trial / Math.abs(went);
    }
    show(dy);
  };
  const up = () => {
    win.removeEventListener('pointermove', move, true);
    win.removeEventListener('pointerup', up, true);
    win.removeEventListener('pointercancel', up, true);
  };
  win.addEventListener('pointermove', move, true);
  win.addEventListener('pointerup', up, true);
  win.addEventListener('pointercancel', up, true);
}
