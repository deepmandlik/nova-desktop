// The panel under the watchlist: price, key numbers and performance of the stock on the chart.
import { parseSymbol, displayTicker } from '../datafeed.js';
import { apiUrl, isServerMode } from '../env.js';
import { esc, fixed, formatNumber, store } from '../util.js';
import { logoHtml } from './logos.js';

const short = (v) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 }).format(v);
const STATE = { REGULAR: 'Market open', PRE: 'Before the market opens', PREPRE: 'Market closed', POST: 'After hours', POSTPOST: 'Market closed', CLOSED: 'Market closed' };

/** company: opens the page about this company (inside the Nova app). */
export function initDetails(el, getView, company = null) {
  let shown = '', data = null, open = store.get('wlDetails', true), run = 0;
  const draw = () => {
    const v = getView(); if (!v) return;
    const last = v.lastBar, q = last ? v.formatPrice(last.close) : '';
    const d = data, row = (k, val) => (val ? `<div><dt>${k}</dt><dd>${esc(val)}</dd></div>` : '');
    const days = d?.next ? Math.max(0, Math.ceil((d.next * 1000 - Date.now()) / 86400e3)) : null;
    el.innerHTML = `<button type="button" class="wd-head" aria-expanded="${open}">${logoHtml(v.state.symbol, d?.name)}<span><b>${esc(displayTicker(v.state.symbol))}</b><small>${esc(d?.name || v.meta?.name || '')}</small></span>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 ${open ? '9l6 6 6-6' : '15l6-6 6 6'}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      ${open ? `<div class="wd-body"><p class="wd-price"><b>${esc(q)}</b> <small>${esc(d?.currency || '')}</small><em></em></p>
      ${d ? `<p class="wd-sub">${esc([d.exchange, STATE[d.state]].filter(Boolean).join(' · '))}</p>
      ${company && d.high > d.low && last ? `<div class="wd-year"><i style="left:${Math.max(0, Math.min(100, ((last.close - d.low) / (d.high - d.low)) * 100)).toFixed(1)}%"></i></div><p class="wd-ends"><span>Year low ${formatNumber(d.low, 2)}</span><span>Year high ${formatNumber(d.high, 2)}</span></p>` : ''}
      <h5>Key stats</h5><dl>${row('Next earnings', days == null ? '' : days === 0 ? 'Today' : `In ${days} day${days === 1 ? '' : 's'}`)}${row('Volume', d.volume ? short(d.volume) : '')}${row('Average volume', d.avgVolume ? short(d.avgVolume) : '')}${row('Market value', d.cap ? `${short(d.cap)} ${d.currency}` : '')}${row('Price to earnings', d.pe ? fixed(d.pe, 1) : '')}${row('Dividend yield', d.yield ? `${fixed(d.yield, 2)}%` : '')}${row('52 week range', !company && d.low && d.high ? `${formatNumber(d.low, 2)} – ${formatNumber(d.high, 2)}` : '')}</dl>
      ${d.perf?.length ? `<h5>Performance</h5><div class="wd-perf">${d.perf.map((p) => `<span class="${p.pct >= 0 ? 'up' : 'down'}"><b>${p.pct >= 0 ? '+' : ''}${fixed(p.pct, 2)}%</b><small>${p.id}</small></span>`).join('')}</div>` : ''}` : ''}</div>` : ''}${company && open ? '<div class="wd-foot"><button type="button" class="wd-go" data-company>Open company page<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M14 4h6v6M20 4l-8 8M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>' : ''}`;
    price();
  };
  const price = () => {
    const v = getView(), at = el.querySelector('.wd-price'); if (!v || !at || v.state.symbol !== shown || !v.lastBar) return;
    at.querySelector('b').textContent = v.formatPrice(v.lastBar.close);
    const row = document.querySelector(`#wl-rows .wl-row[data-sym="${CSS.escape(shown)}"]`), em = at.querySelector('em');
    const abs = row?.querySelector('.wl-abs')?.textContent, pct = row?.querySelector('.wl-chg');
    const live = abs && pct && pct.textContent !== '—', sign = (n) => `${n >= 0 ? '+' : ''}${fixed(n, 2)}`;
    em.textContent = live ? `${abs} ${pct.textContent}` : data?.changePct != null ? `${sign(data.change)} ${sign(data.changePct)}%` : '';
    em.className = (live ? pct.classList.contains('down') : data?.changePct < 0) ? 'down' : 'up';
  };
  // The line above the panel sets its height: down to just the company's name, up to most of the side panel.
  const grip = document.getElementById('wd-resize'), SMALL = 110;
  const room = () => Math.max(160, el.parentElement.clientHeight - 190);
  const size = (h, keep = true) => {
    h = Math.round(Math.max(0, Math.min(room(), h)));
    const want = h >= SMALL;
    if (want !== open) { open = want; draw(); if (open && !data) load(); }
    el.style.height = open ? `${h}px` : ''; el.style.maxHeight = open ? `${room()}px` : '';
    if (keep) { store.set('wlDetails', open); if (open) store.set('wlDetailsH', h); }
  };
  const saved = () => { const h = store.get('wlDetailsH', null); if (open && Number.isFinite(h)) { el.style.height = `${Math.min(h, room())}px`; el.style.maxHeight = `${room()}px`; } else { el.style.height = ''; el.style.maxHeight = ''; } };
  grip.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault(); grip.setPointerCapture(e.pointerId); grip.classList.add('on');
    const y0 = e.clientY, h0 = el.offsetHeight; let h = h0;
    const move = (m) => { h = h0 + y0 - m.clientY; size(h, false); };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('lostpointercapture', () => { grip.removeEventListener('pointermove', move); grip.classList.remove('on'); if (h !== h0) size(h); }, { once: true });
  });
  grip.addEventListener('dblclick', () => { store.set('wlDetailsH', null); store.set('wlDetails', true); if (!open) { open = true; draw(); if (!data) load(); } saved(); });
  grip.addEventListener('keydown', (e) => { const d = { ArrowUp: 30, ArrowDown: -30 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); size(open ? el.offsetHeight + d : d > 0 ? 200 : 0); } });
  window.addEventListener('resize', saved);
  el.addEventListener('click', (e) => { if (e.target.closest('[data-company]')) { company(); return; } if (e.target.closest('.wd-head')) { open = !open; store.set('wlDetails', open); draw(); saved(); el.querySelector('.wd-head').focus(); if (open && !data) load(); } });
  async function load() {
    const { source, ticker } = parseSymbol(shown), me = ++run;
    if (!open || source !== 'YAHOO' || !isServerMode()) return;
    const d = await fetch(apiUrl(`api/nova/details?s=${encodeURIComponent(ticker)}`)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (me === run && d) { data = d; draw(); }
  }
  return { redraw: draw, sync() { const v = getView(); if (!v) return; if (v.state.symbol === shown) { price(); return; } shown = v.state.symbol; data = null; draw(); if (!el.style.maxHeight) saved(); load(); } };
}
