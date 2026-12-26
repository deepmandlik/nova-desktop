// App shell: layouts of several charts, the active chart, header/toolbar, side panel
// (watchlist, markets, alerts), search, indicators dialog, script editor, pop-out windows
// and keyboard shortcuts. Each chart is a ChartView.

import { parseSymbol, displayTicker, fullTicker, SOURCES, loadUniverse, extendedHours, overnightHours, usNames } from './datafeed.js';
import { tfById, tfIdOf } from './timeframes.js';
import { TimeframeBar, IntervalBox } from './timeframe-ui.js';
import { ScaleMenu } from './scale-menu.js';
import { INDICATORS, CATEGORIES, categoryLabel } from './indicators.js';
import { POPULAR, rankIndicators } from './indicator-search.js';
import {
  ChartView, normalizeChartState, cloneChartState, closeSettings, settingsOpen, CHART_TYPES, templates,
  setSessionShade,
} from './chart-view.js';
import { indicatorTemplateOf, indicatorsFromTemplate, layoutSnapshot } from './templates.js';
import { savedListHtml, bindSavedList } from './saved-list.js';
import { askConfirm, confirmOpen } from './confirm-dialog.js';
import {
  colorsNow, putColors,
  PRESETS, FIELDS, palette, presetId, isCustomized, currentMode, applyAppearance, onAppearanceChange,
  setPreset, setColor, resetColors,
} from './theme.js';
import { TOOLS, MAGNET_MODES } from './drawings.js';
import { ACTIONS, GROUPS, SHAPES } from './nova/shapes.js';
import { FavoriteToolsState, FavoriteToolsBar } from './favorite-tools.js';
import { MiddleMouseEraser } from './middle-mouse-eraser.js';
import { SymbolSearch, searchAll } from './search.js';
import { QuoteList } from './quote-list.js';
import {
  cleanList, isSection, sectionName, sectionOf, symbolsOf, addSection, renameSection, removeSection, moveEntry,
  loadWatchlists, addList, renameList, removeList, updateList, clickSort,
} from './watchlist.js';
import { resolveSymbols, addSymbols, bulkAddNotice } from './symbol-list.js';
import { isFormula, formulaEditText } from './formula.js';
import { MarketBrowser } from './market-browser.js';
import { MARKET_GROUPS } from './markets.js';
import { AlertManager, CONDITIONS, alertText, chime } from './alerts.js';
import { alertLineStyle } from './alert-line-style.js';
import { ScriptEditor } from './script-editor.js';
import { StrategyTester } from './strategy-tester.js';
import { createDesk } from './nova/desk.js';
import { arrange, createShell, IN_TABS, layoutMenuHtml } from './nova/shell.js';
import { initPanelSize } from './nova/panel-size.js';
import { scriptStore, TEMPLATES } from './scripts.js';
import { createNoticeLimiter, noticeMessage } from './script-notices.js';
import {
  loadCommunity, communityHtml, communityCount, communityEntry, installedCopy, installCommunity, fetchCommunityCode,
  setCommunityView, likeUrl, isOfficial, authorLabel,
} from './community.js';
import { settings, apiUrl, dataMode, appVersion, hasMcp } from './env.js';
import { downloadFile } from './csv.js';
import { collectSetups, setupsFile, setupsFileName, readSetupsFile, replaceSetups, isSetupKey, SETUPS_MAX_BYTES } from './setups.js';
import { blockWrites, writeBlocked } from './storage-lock.js';
import { futureBarsSetting } from './future-times.js';
import { chosenZone, utcSuffix } from './time-display.js';
import { tdCheckKey } from './twelvedata.js';
import { checkForUpdate } from './update.js';
import { initHistoryUI, openHistorySettings } from './history-ui.js';
import { historyReady, historyStatus, saveHistorySettings, deleteHistory, formatBytes } from './history.js';
import { createMcpBridge, mcpEnabled, setMcpEnabled, mcpSetupText } from './mcp-bridge.js';
import { Screener } from './screener.js';
import { NewsPanel } from './news.js';
import { TradingPanel } from './trading.js';
import { HeatmapPanel, groupName as sectorName } from './heatmap.js';
import { OptionsPanel } from './options.js';
import { $, esc, store, formatNumber, smartDecimals, fixed, copyText } from './util.js';
import { typeIcon } from './nova/chart-types.js';
import { eventsShown, setEventsShown } from './nova/events.js';
import { initDetails } from './nova/details.js';
import { logosShown, setLogosShown } from './nova/logos.js';
import { initThemedSelects } from './themed-select.js';
import { drawingKeyAction } from './key-actions.js';
import { t, lang, locale, applyI18n, LANGUAGES, savedLang, setLang } from './i18n.js';
import {
  LAYOUTS, layoutOf, equalSizes, validSizes, sizesEntry, paneRects, dividers, moveDivider, resetSplit,
} from './layouts.js';

// index.html's text in the UI language, before any code below reads or rewrites it.
applyI18n();
// Every <select> opens the app's own list in place of the operating system's (js/themed-select.js).
initThemedSelects();

const POPOUT = new URLSearchParams(location.search).get('popout') === '1';
if (POPOUT) document.body.classList.add('popout', 'wl-closed');

// A layout's panes drawn in a 20 × 14 box, 1 apart.
const layoutIcon = (id) => {
  const l = layoutOf(id);
  const cell = (r) => {
    const x = r.x * 20 + (r.x > 0 ? 0.5 : 0), y = r.y * 14 + (r.y > 0 ? 0.5 : 0);
    const w = (r.x + r.w) * 20 - (r.x + r.w < 0.999 ? 0.5 : 0) - x, h = (r.y + r.h) * 14 - (r.y + r.h < 0.999 ? 0.5 : 0) - y;
    return `<rect x="${+x.toFixed(2)}" y="${+y.toFixed(2)}" width="${+w.toFixed(2)}" height="${+h.toFixed(2)}" rx="1.2" fill="none" stroke="currentColor" stroke-width="${l.n > 4 ? 1.2 : 1.4}"/>`;
  };
  return `<svg viewBox="-1 -1 22 16" width="22" height="16" aria-hidden="true">${paneRects(l, equalSizes(l)).map(cell).join('')}</svg>`;
};

const svg = (body) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">${body}</svg>`;
const S = 'stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"';
const dot = (x, y) => `<circle cx="${x}" cy="${y}" r="2" fill="var(--bg)" ${S}/>`;
const TOOL_ICONS = {
  cursor: svg(`<path d="M12 4v16M4 12h16" ${S}/>`),
  trend: svg(`<path d="M5 19L19 5" ${S}/>${dot(5, 19)}${dot(19, 5)}`),
  ray: svg(`<path d="M5 19L21 3" ${S}/>${dot(5, 19)}${dot(12, 12)}`),
  extended: svg(`<path d="M2 22L22 2" ${S}/>${dot(8, 16)}${dot(16, 8)}`),
  arrow: svg(`<path d="M5 19L18 6M11 6h7v7" ${S}/>`),
  channel: svg(`<path d="M3 15L15 3M9 21L21 9" ${S}/>`),
  hline: svg(`<path d="M3 12h18" ${S}/>${dot(12, 12)}`),
  hray: svg(`<path d="M7 12h14" ${S}/>${dot(7, 12)}`),
  vline: svg(`<path d="M12 3v18" ${S}/>${dot(12, 12)}`),
  rect: svg(`<rect x="4.5" y="6.5" width="15" height="11" ${S}/>`),
  text: svg(`<path d="M6 6h12M12 6v13" ${S}/>`),
  priceNote: svg(`<path d="M4 5h16v12H9l-5 4z" ${S}/><path d="M8 9h8M8 13h5" ${S}/>`),
  fib: svg(`<path d="M3 5h18M3 9.5h18M3 13h18M3 19h18" ${S}/>`),
  // Trend-based extension: the A-B-C move, with levels projected beside it.
  fibext: svg(`<path d="M3 20L8 9l4 6" ${S}/><path d="M14 15h7M14 10h7M14 4h7" ${S}/>`),
  fibchannel: svg(`<path d="M3 13L13 3M5.5 16.5L16.5 5.5M7.5 18.5L18.5 7.5M11 21L21 11" ${S}/>`),
  pencil: svg(`<path d="M4 20l1.2-4.6L16.4 4.2a1.9 1.9 0 0 1 2.7 0l.7.7a1.9 1.9 0 0 1 0 2.7L8.6 18.8z" ${S}/><path d="M14.4 6.2l3.4 3.4" ${S}/>`),
  measure: svg(`<path d="M4 20L20 4M4 14v6h6M20 10V4h-6" ${S}/>`),
  long: svg(`<rect x="4" y="4" width="16" height="8" ${S}/><rect x="4" y="12" width="16" height="6" ${S} stroke-dasharray="2 2"/><path d="M12 9V6" ${S}/>`),
  // Anchored VWAP: a pin at the anchor and the average curving away from it.
  avwap: svg(`<path d="M5 17c4 0 5-7 9-7s3 3 6 3" ${S}/>${dot(5, 17)}<path d="M5 21v-4" ${S}/>`),
  // Fixed-range volume profile: a histogram beside the selected range.
  vprofile: svg(`<path d="M4 21h16" ${S}/><rect x="6" y="13" width="3" height="7" fill="currentColor"/><rect x="11" y="7" width="3" height="13" fill="currentColor"/><rect x="16" y="10" width="3" height="10" fill="currentColor"/>`),
  short: svg(`<rect x="4" y="6" width="16" height="6" ${S} stroke-dasharray="2 2"/><rect x="4" y="12" width="16" height="8" ${S}/><path d="M12 15v3" ${S}/>`),
  arrowUp: svg(`<path d="M12 3.5l7 8h-4.2v9h-5.6v-9H5z" fill="currentColor"/>`),
  arrowDown: svg(`<path d="M12 20.5l7-8h-4.2v-9H9.2v9H5z" fill="currentColor"/>`),
  highlighter: svg(`<path d="M5 15l8-10 5 4-8 10H5zM3 21h18" ${S}/>`),
  avprofile: svg(`<path d="M5 3v18" ${S}/>${dot(5, 12)}<rect x="9" y="5" width="6" height="3" fill="currentColor"/><rect x="9" y="10" width="11" height="3" fill="currentColor"/><rect x="9" y="15" width="8" height="3" fill="currentColor"/>`),
  ...Object.fromEntries(Object.entries({ ...SHAPES, ...ACTIONS }).map(([id, x]) => [id, x.icon])),
};
const stayIcon = svg(`<path d="M4 16L13 7l4 4-9 9H4zM15 5l2-2 4 4-2 2" ${S}/><path d="M14 20h7" ${S}/>`);
const lockIcon = (on) => svg(`<rect x="5" y="11" width="14" height="9" rx="2" ${S}/><path d="M8 11V8a4 4 0 0 1 ${on ? '8 0v3' : '7.500-2'}" ${S}/>`);
const zoomOutIcon = svg(`<circle cx="10.500" cy="10.500" r="7" ${S}/><path d="M16 16l5 5M7.500 10.500h6" ${S}/>`);
// Magnet button: a horseshoe magnet, with none, one or two dots under it for off / weak / strong.
const magnetIcon = (mode) => svg(`<path d="M7 9v2a5 5 0 0 0 10 0V9" stroke="currentColor" stroke-width="3.4" fill="none"/>`
  + '<path d="M7 3.5v5M17 3.5v5" stroke="currentColor" stroke-width="3.4" fill="none" opacity=".5"/>'
  + (mode === 'off' ? '' : `<circle cx="${mode === 'weak' ? 12 : 9.5}" cy="20.5" r="1.4" fill="currentColor"/>`
    + (mode === 'strong' ? '<circle cx="14.5" cy="20.5" r="1.4" fill="currentColor"/>' : '')));
const MAGNET_LABEL = { off: t('app.tool.magnetOff'), weak: t('app.tool.magnetWeak'), strong: t('app.tool.magnetStrong') };
let magnetMode = MAGNET_MODES.includes(store.get('magnet', 'off')) ? store.get('magnet', 'off') : 'off';
// Hide button: an eye, struck through while every drawing is hidden.
const hideIcon = (hidden) => svg(`<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" ${S}/><circle cx="12" cy="12" r="2.8" ${S}/>${hidden ? `<path d="M4 20L20 4" ${S}/>` : ''}`);
let drawingsHidden = store.get('drawingsHidden', false) === true;
const TOOL_KEYS = { trend: 'Alt+T', hline: 'Alt+H', vline: 'Alt+V', rect: 'Alt+R', fib: 'Alt+F', channel: 'Alt+C', measure: 'Alt+M', text: 'Alt+X', avwap: 'Alt+W', vprofile: 'Alt+P', pencil: 'Alt+D', arrowUp: 'Alt+↑', arrowDown: 'Alt+↓' };
const TOOL_GROUPS = GROUPS; // TradingView's groups, in its order (nova/shapes.js)

const DEFAULT_WATCHLIST = [
  sectionOf('US stocks'), 'YAHOO:AAPL', 'YAHOO:NVDA', 'YAHOO:MSFT', 'YAHOO:TSLA', 'YAHOO:AMZN',
  sectionOf('ETFs'), 'YAHOO:SPY', 'YAHOO:QQQ', 'YAHOO:VOO', 'YAHOO:NIFTYBEES.NS', 'YAHOO:GOLDBEES.NS',
  sectionOf('India'), 'YAHOO:^NSEI', 'YAHOO:RELIANCE.NS', 'YAHOO:TITAN.NS', 'YAHOO:TCS.NS', 'YAHOO:HDFCBANK.NS',
];

const STATUS_TEXT = {
  live: t('common.live'),
  polling: t('app.status.polling'),
  connecting: t('app.status.connecting'),
  reconnecting: t('app.status.reconnecting'),
  error: t('app.status.error'),
  replay: t('app.status.replay'),
};

const b64encode = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const b64decode = (b) => new TextDecoder().decode(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)));

// ---------------------------------------------------------------------------
// Workspace (layout + every chart's settings)
// ---------------------------------------------------------------------------

function applyHash(state, hash) {
  if (hash.get('s')) {
    if (hash.get('s') !== state.symbol) Object.assign(state, { lockScale: false, lockRange: null }); // the saved lock is the other symbol's price range
    state.symbol = hash.get('s');
  }
  if (tfIdOf(hash.get('tf'))) state.tf = tfIdOf(hash.get('tf')); // any timeframe: 45m, 4h, 1D…
}

// What the charts in a layout share: symbol and timeframe off by default,
// the crosshair on.
const DEFAULT_SYNC = { symbol: false, interval: false, crosshair: true };

arrange(); // inside the Nova app's tabs: the parts of the page move to their places first

function loadWorkspace() {
  const hash = new URLSearchParams(location.hash.slice(1));
  if (POPOUT) {
    let st = null;
    try { st = hash.get('c') ? JSON.parse(b64decode(hash.get('c'))) : null; } catch { /* ignore */ }
    const s = normalizeChartState(st || {});
    applyHash(s, hash);
    return { layout: '1', active: 0, charts: [s] };
  }
  let w = store.get('workspace', null);
  if (!w || !Array.isArray(w.charts) || !w.charts.length) {
    w = { layout: '1', active: 0, charts: [store.get('state', {})] };
  }
  w.charts = w.charts.map(normalizeChartState);
  w.layout = layoutOf(w.layout).id;
  w.active = Math.max(0, Math.min(w.active || 0, layoutOf(w.layout).n - 1));
  w.sync = { ...DEFAULT_SYNC, ...w.sync };
  applyHash(w.charts[w.active], hash);
  return w;
}

let saveTimer = null;
function saveWorkspace() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeWorkspace, 150);
}
function writeWorkspace() {
  // After an import (js/setups.js) the page is reloading: its old charts must not be saved over the
  // imported ones, in storage or in the address (#s=…&tf=… would override the imported chart).
  if (writeBlocked('wickline.workspace')) return;
  ws.charts = ws.charts.map((s, i) => views[i]?.state || s);
  if (!POPOUT) store.set('workspace', ws);
  shell?.changed();
  const a = activeView?.state;
  if (!a) return;
  const hash = POPOUT
    ? `c=${encodeURIComponent(b64encode(JSON.stringify(a)))}`
    : new URLSearchParams({ s: a.symbol, tf: a.tf }).toString();
  history.replaceState(null, '', `${location.pathname}${location.search}#${hash}`);
}

// ---------------------------------------------------------------------------
// Charts & layout
// ---------------------------------------------------------------------------

let desk = null; // Nova's panel (js/nova/desk.js), made at the end of the boot
let shell = null; // the Nova app's tabs around this page (js/nova/shell.js)
/** A stock picked in a list: on the chart, or in a chart tab when the list is a page of its own. */
const pickStock = (full) => { if (shell?.page) shell.pick(full); else activeView?.setSymbol(full); };
const chartsEl = $('#charts');
const views = [];
let activeView = null;
let maximized = null;
let crosshairOwner = null;
const allowNotice = createNoticeLimiter(); // notify() toasts, per script

// Resolve the real element under the pointer, even while the workspace owns pointer capture.
new MiddleMouseEraser(chartsEl, (event) => {
  const hit = document.elementFromPoint(event.clientX, event.clientY);
  const view = views.find((v) => !v.destroyed && v.el.contains(hit));
  if (!view) return null;
  const target = view.middleEraseTarget(event, hit);
  return target && { ...target, activate: () => setActive(view) };
});

function createView(state) {
  const v = new ChartView(chartsEl, state, {
    onActivate: (x) => setActive(x),
    onChange: (x) => {
      saveWorkspace();
      if (x === activeView) { syncHeader(); syncTitle(); watchlistList.setActive(x.state.symbol); details.sync(); marketsList.setActive(x.state.symbol); tester.render(); newsPanel.syncSymbol(); optionsPanel.syncSymbol(); desk?.sync(); }
      trading.onViewChange(x);
    },
    onStrategy: (x, entry) => tester.onResult(x, entry),
    onScriptNotices: (x, entry, notices) => {
      // Named, and limited per script (on every chart it runs on), so one script can't flood the screen.
      const { show, more } = allowNotice(entry.inst.scriptId ?? entry.inst.id, notices.length);
      if (show) toast(noticeMessage(t, { script: entry.name, ticker: displayTicker(x.state.symbol), text: notices[0].text, more }));
    },
    onStatus: (x) => { if (x === activeView) syncStatus(); },
    onUpdate: (x) => { if (x === activeView) { syncTitle(); details.sync(); } trading.onChartUpdate(x); },
    onReplay: (x, event, payload) => {
      trading.onReplay(x, event, payload);
      if (x === activeView) { syncHeader(); syncStatus(); syncTitle(); }
    },
    onPaperDrag: (x, id, price) => trading.onDrag(x, id, price),
    onQuickTrade: (x, side, qty) => { setActive(x); trading.quickTrade(x, side, qty); },
    onQuickQty: (x, qty) => trading.setQty(qty, x.state.symbol),
    onCrosshair: syncCrosshair,
    onSymbol: (x, full) => { panelSize.small(PICKS_FOR_CHART); chartChanged('symbol', x, full); },
    onScaleMoved: (x) => { if (x === activeView) syncHeader(); },
    onTimeframe: (x, tf) => chartChanged('interval', x, tf),
    onScaleMenu: (x, px, py) => { setActive(x); scaleMenu.openAt(px, py); },
    onToolChange: (x, tool) => { if (x === activeView) setToolUI(tool); },
    onZoomed: (x) => { if (x === activeView) renderToolbar(); },
    onPriceOnlyTool: (x, tool) => toast(t('draw.priceOnly', { tool: TOOLS[tool].label })),
    onDrawingsReveal: () => setDrawingsHidden(false),
    onDrawingHistory: (x) => { if (x === activeView) syncDrawingHistory(); },
    onMaximize: (x) => setMaximized(maximized === x ? null : x),
    onPopout: popout,
    onSearch: (x) => { setActive(x); openSymbolSearch(x); },
    onEditScript: (x, id) => { const s = id && scriptStore.get(id); if (s?.ready && desk) desk.openCode(s); else if (id) editor.edit(id); },
    onSettings: () => openSettings(),
    onCreateAlert: (x, price) => openAlertDialog(x.state.symbol, price, x.meta.precision),
    onEditAlertLine: (x, id) => { setActive(x); openAlertLineDialog(id); },
  });
  v.setAlerts(alerts.items);
  return v;
}

function newChartState() {
  const base = activeView?.state || ws.charts[0] || normalizeChartState();
  const used = new Set(ws.charts.map((s) => s.symbol));
  const symbol = symbolsOf(watchSymbols).find((s) => !used.has(s)) || base.symbol;
  return cloneChartState(base, { symbol, compares: [] });
}

function applyLayout(id) {
  const layout = layoutOf(id);
  ws.layout = layout.id;
  while (ws.charts.length < layout.n) ws.charts.push(newChartState());
  while (views.length > layout.n) {
    const v = views.pop();
    if (v === activeView) activeView = null;
    v.destroy();
  }
  for (let i = views.length; i < layout.n; i++) {
    const v = createView(ws.charts[i]);
    ws.charts[i] = v.state;
    views.push(v);
    v.load();
  }
  chartsEl.dataset.layout = layout.id;
  paneSizes = validSizes(layout, savedSizes[layout.id]);
  renderPanes();
  setMaximized(null);
  setActive(views[Math.min(ws.active, layout.n - 1)], true);
  renderLayoutMenu();
  saveWorkspace();
}

// --- Pane sizes ------------------------------------------------------------------------
// Panes are placed from layouts.js as fractions of the chart area (CSS turns them into
// positions), with a divider on every edge between panes. Dragging one resizes the panes on
// either side; double-clicking it makes that split equal again. Sizes are saved per layout.
const storedSizes = store.get('layoutSizes', null);
const savedSizes = storedSizes && typeof storedSizes === 'object' && !Array.isArray(storedSizes) ? storedSizes : {};
let paneSizes = [];
let splitEls = [];

function placeBox(el, r) {
  for (const k of ['x', 'y', 'w', 'h']) el.style.setProperty(`--${k}`, +r[k].toFixed(6));
}

function renderPanes() {
  const layout = layoutOf(ws.layout);
  paneRects(layout, paneSizes).forEach((r, i) => {
    const el = views[i]?.el;
    if (!el) return;
    placeBox(el, r);
    // The 1px line between panes is the gap on their right and bottom edges.
    el.style.setProperty('--gx', r.x + r.w < 0.9999 ? '1px' : '0px');
    el.style.setProperty('--gy', r.y + r.h < 0.9999 ? '1px' : '0px');
  });
  const list = dividers(layout, paneSizes);
  if (list.length !== splitEls.length || list.some((d, i) => splitEls[i].dataset.split !== d.id || splitEls[i].dataset.axis !== d.axis)) {
    for (const el of splitEls) el.remove();
    splitEls = list.map((d) => {
      const el = document.createElement('div');
      el.className = 'split';
      el.dataset.split = d.id;
      el.dataset.axis = d.axis;
      el.title = t('app.split');
      chartsEl.append(el);
      return el;
    });
  }
  list.forEach((d, i) => placeBox(splitEls[i], d));
}

function saveSizes() {
  if (POPOUT) return;
  savedSizes[ws.layout] = sizesEntry(layoutOf(ws.layout), paneSizes);
  store.set('layoutSizes', savedSizes);
}

chartsEl.addEventListener('pointerdown', (e) => {
  const el = e.target.closest?.('.split');
  if (!el || e.button !== 0) return;
  const layout = layoutOf(ws.layout);
  const d = dividers(layout, paneSizes).find((x) => x.id === el.dataset.split);
  if (!d) return;
  e.preventDefault();
  const along = d.axis === 'x' ? 'clientX' : 'clientY';
  const r = chartsEl.getBoundingClientRect();
  const box = { w: r.width, h: r.height };
  const from = e[along], start = d.axis === 'x' ? d.x * box.w : d.y * box.h;
  let at = from, frame = 0;
  // One update per frame: the charts resize (and redraw) as the panes change size.
  const apply = () => {
    frame = 0;
    paneSizes = moveDivider(layout, paneSizes, d.id, start + at - from, box);
    renderPanes();
  };
  const move = (ev) => { at = ev[along]; if (!frame) frame = requestAnimationFrame(apply); };
  const up = (ev) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    if (ev.type === 'pointerup') at = ev[along];
    cancelAnimationFrame(frame);
    apply();
    el.classList.remove('on');
    delete document.body.dataset.resizing;
    saveSizes();
  };
  try { el.setPointerCapture(e.pointerId); } catch { /* not a live pointer (synthetic events) */ }
  el.classList.add('on');
  document.body.dataset.resizing = d.axis;
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
});

chartsEl.addEventListener('dblclick', (e) => {
  const el = e.target.closest?.('.split');
  if (!el) return;
  paneSizes = resetSplit(layoutOf(ws.layout), paneSizes, el.dataset.split);
  renderPanes();
  saveSizes();
});

function setActive(v, force = false) {
  if (!v || (v === activeView && !force)) return;
  if (activeView && activeView !== v) {
    activeView.cancelDrawing();
    activeView.setTool('cursor');
  }
  activeView = v;
  ws.active = views.indexOf(v);
  for (const x of views) x.setActive(x === v && views.length > 1);
  syncHeader();
  syncStatus();
  syncTitle();
  watchlistList.setActive(v.state.symbol);
  marketsList.setActive(v.state.symbol);
  setToolUI(v.drawings.tool);
  renderToolbar();
  tester.setView(v);
  newsPanel.syncSymbol();
  optionsPanel.syncSymbol();
  trading.onViewChange(v);
  saveWorkspace();
}

function setMaximized(v) {
  maximized = v;
  chartsEl.classList.toggle('has-max', !!v);
  for (const x of views) x.el.classList.toggle('max', x === v);
}

/** Mirror the crosshair (by real time) on the other charts. */
function syncCrosshair(src, param) {
  if (views.length < 2 || !syncSettings().crosshair) return;
  if (param.point && param.time != null) {
    crosshairOwner = src;
    const utc = src.utcAt(param.time);
    for (const v of views) if (v !== src) v.showCrosshairAt(utc);
  } else if (crosshairOwner === src) {
    crosshairOwner = null;
    for (const v of views) if (v !== src) v.showCrosshairAt(null);
  }
}

function popout(v) {
  const url = `${location.pathname}?popout=1#c=${encodeURIComponent(b64encode(JSON.stringify(v.state)))}`;
  const w = window.open(url, '_blank', 'popup=yes,width=1100,height=720');
  if (!w) toast(t('app.popupBlocked'));
}

// --- Sync across charts (Layout menu) ------------------------------------------------
// When the active chart's symbol or timeframe changes and that kind of sync is on, every
// other chart follows, including pop-out windows (through a BroadcastChannel). Pop-outs use
// the main window's settings.
const syncSettings = () => (POPOUT ? { ...DEFAULT_SYNC, ...store.get('workspace', null)?.sync } : ws.sync);
const syncChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('wickline-sync') : null;
let following = false;

function followAll(kind, value, src) {
  following = true; // the charts that follow must not broadcast in turn
  try {
    for (const v of views) {
      if (v === src) continue;
      if (kind === 'symbol') v.setSymbol(value); else v.setTimeframe(value);
    }
  } finally {
    following = false;
  }
}

function chartChanged(kind, v, value) {
  if (following || v !== activeView || !syncSettings()[kind]) return;
  followAll(kind, value, v);
  syncChannel?.postMessage({ kind, value });
}

if (syncChannel) {
  syncChannel.onmessage = (e) => {
    const { kind, value } = e.data || {};
    if ((kind === 'symbol' || kind === 'interval') && syncSettings()[kind]) followAll(kind, value, null);
  };
}

function setSync(kind, on) {
  ws.sync = { ...ws.sync, [kind]: on };
  saveWorkspace();
  renderLayoutMenu();
  if (!on || !activeView) {
    if (kind === 'crosshair' && !on) for (const v of views) v.showCrosshairAt(null);
    return;
  }
  // Turning it on brings every chart in line with the active one right away.
  if (kind === 'symbol') chartChanged('symbol', activeView, activeView.state.symbol);
  if (kind === 'interval') chartChanged('interval', activeView, activeView.state.tf);
}

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------

// Timeframes (js/timeframe-ui.js): favourite buttons + ▾ menu, and the "Change interval" box
// that typing a number opens.
const tfBar = new TimeframeBar($('#tf-group'), {
  getTf: () => activeView?.state.tf,
  setTf: (id) => activeView?.setTimeframe(id),
  onResize: () => fitHeader(),
});
const intervalBox = new IntervalBox({
  apply: (id) => activeView?.setTimeframe(id),
  search: (text) => search.open('open', text),
});

$('#chart-type').innerHTML = CHART_TYPES.map(([k, label]) => `<option value="${k}">${label}</option>`).join('');

// The chart type button and its list (js/nova/chart-types.js); the select stays as the value's home.
const typeBtn = $('#type-btn'), typeMenu = $('#type-menu');
typeBtn.addEventListener('click', () => {
  if (!typeMenu.hidden) { typeMenu.hidden = true; return; }
  const now = activeView?.state.chartType;
  typeMenu.innerHTML = CHART_TYPES.map(([k, label]) => `<button class="layout-opt${k === now ? ' on' : ''}" role="menuitemradio" aria-checked="${k === now}" data-type="${k}">${typeIcon(k)}<span>${esc(label)}</span></button>`).join('');
  openMenu(typeMenu, typeBtn);
});
typeMenu.addEventListener('click', (e) => { const b = e.target.closest('[data-type]'); if (!b) return; typeMenu.hidden = true; activeView?.setChartType(b.dataset.type); syncHeader(); });

$('#ext-btn').addEventListener('click', () => {
  extendedHours.on = !extendedHours.on;
  // Reload intraday stock charts with (or without) pre/post-market bars.
  for (const v of views) {
    if (v.source === 'YAHOO' && !tfById(v.state.tf).daily) v.load();
  }
  syncHeader();
  toast(extendedHours.on ? t('app.ext.on') : t('app.ext.off'));
});

// 24/5: the overnight session as candles too (US stocks, with an Alpaca key). It adds to extended
// hours, so turning it on turns those on as well.
$('#night-btn').addEventListener('click', () => {
  const on = !(extendedHours.on && overnightHours.on);
  overnightHours.on = on;
  if (on) extendedHours.on = true;
  for (const v of views) {
    if (v.source === 'YAHOO' && !tfById(v.state.tf).daily) v.load();
  }
  syncHeader();
  toast(on ? t('app.night.on') : t('app.night.off'));
});

/**
 * Hides header button labels, a group at a time, until every button fits (rather than fixed
 * breakpoints, which break whenever a button is added or fonts differ).
 */
const topbar = $('.topbar');
const HEADER_STEPS = ['hdr-1', 'hdr-2', 'hdr-3', 'hdr-4', 'hdr-5', 'hdr-6'];
// If icons alone still don't fit, these move into the "⋯" menu, right-most first. The symbol,
// timeframes and chart type always stay on the bar.
const OVERFLOW = ['wl-btn', 'shot-btn', 'pop-btn', 'theme-btn', 'appearance-btn', 'settings-btn', 'ext-btn',
  'redo-btn', 'undo-btn',
  'layout-btn', 'alert-btn', 'tr-btn', 'rp-btn', 'op-btn', 'nw-btn', 'hm-btn', 'sc-btn', 'st-btn', 'ed-btn', 'ind-btn', 'compare-btn'];
const moreBtn = $('#more-btn');
const moreMenu = $('#more-menu');
const overflows = () => topbar.scrollWidth > topbar.clientWidth;
const shown = (el) => el.offsetParent !== null;
function fitHeader() {
  topbar.classList.remove(...HEADER_STEPS, 'hdr-7');
  for (const el of topbar.querySelectorAll('.ovf')) el.classList.remove('ovf');
  moreBtn.hidden = true;
  for (const c of HEADER_STEPS) {
    if (!overflows()) break;
    topbar.classList.add(c);
  }
  if (overflows()) {
    moreBtn.hidden = false;
    for (const id of OVERFLOW) {
      if (!overflows()) break;
      const b = document.getElementById(id);
      if (shown(b)) b.classList.add('ovf'); // ones already hidden (Ext off, pop-out window...) stay out of the menu
    }
    if (overflows()) topbar.classList.add('hdr-7'); // phones: only the active timeframe (the ▾ lists them all)
    // No divider left dangling before the spacer or another divider.
    for (const d of topbar.querySelectorAll('.divider')) {
      let n = d.nextElementSibling;
      while (n && !shown(n)) n = n.nextElementSibling;
      if (!n || n.matches('.divider, .spacer')) d.classList.add('ovf');
    }
  }
  if (moreBtn.hidden) moreMenu.hidden = true;
  else if (!moreMenu.hidden) renderMoreMenu();
}

const moreLabel = (b) => b.querySelector('span')?.textContent.trim() || b.title.split(/[:(：（]/)[0].trim() || b.textContent.trim();
function renderMoreMenu() {
  moreMenu.replaceChildren(...OVERFLOW.toReversed().map((id) => document.getElementById(id))
    .filter((b) => b.classList.contains('ovf'))
    .map((b) => {
      const item = document.createElement('button');
      item.className = `more-item${b.classList.contains('on') ? ' on' : ''}`;
      item.dataset.for = b.id;
      item.disabled = b.disabled;
      item.title = b.title;
      item.setAttribute('role', 'menuitem');
      const icon = document.createElement('span');
      icon.className = 'more-icon';
      icon.append(...[...b.querySelectorAll('svg')].map((s) => s.cloneNode(true)));
      const label = document.createElement('span');
      label.textContent = moreLabel(b);
      item.append(icon, label);
      return item;
    }));
}
moreBtn.addEventListener('click', () => {
  if (!moreMenu.hidden) { moreMenu.hidden = true; return; }
  renderMoreMenu();
  openMenu(moreMenu, moreBtn);
});
moreMenu.addEventListener('click', (e) => {
  const item = e.target.closest('[data-for]');
  if (!item) return;
  moreMenu.hidden = true;
  document.getElementById(item.dataset.for).click();
});
new ResizeObserver(fitHeader).observe(topbar);
document.fonts?.ready.then(fitHeader);

function syncDrawingHistory() {
  for (const [id, enabled] of [['undo-btn', activeView?.drawings.canUndo], ['redo-btn', activeView?.drawings.canRedo]]) {
    document.getElementById(id).disabled = !enabled;
    const item = moreMenu.querySelector(`[data-for="${id}"]`);
    if (item) item.disabled = !enabled;
  }
}

function syncHeader() {
  syncDrawingHistory();
  const v = activeView;
  if (!v) return;
  $('#symbol-ticker').textContent = v.ticker;
  tfBar.sync(v.state.tf); // highlights it, adding a button if it isn't a favourite
  // Extended hours only matter for stocks on intraday timeframes.
  const intraday = !tfById(v.state.tf).daily;
  $('#ext-btn').hidden = !(v.source === 'YAHOO' && intraday);
  $('#ext-btn').classList.toggle('on', extendedHours.on);
  // 24/5 only where the server can add the overnight session (a US stock or ETF, with an Alpaca key).
  $('#night-btn').hidden = !(v.source === 'YAHOO' && intraday && typeof v.meta?.overnight === 'boolean');
  $('#night-btn').classList.toggle('on', extendedHours.on && overnightHours.on);
  $('#chart-type').value = v.state.chartType;
  if (typeBtn.dataset.type !== v.state.chartType) {
    typeBtn.dataset.type = v.state.chartType;
    typeBtn.innerHTML = typeIcon(v.state.chartType);
    typeBtn.title = `Chart type: ${CHART_TYPES.find(([k]) => k === v.state.chartType)?.[1] || ''}`;
  }
  queueMicrotask(fitHeader);
  // Show the mode actually applied: with compare symbols the scale is percent
  // regardless of the stored choice (see ChartView.scaleModeApplied).
  const mode = v.scaleModeApplied ? v.scaleModeApplied() : (v.state.scaleMode || 'normal');
  for (const b of $('#scale-seg').querySelectorAll('[data-scale]')) {
    // "Auto" is on only while the prices fit themselves; after a move by hand one press fits them again.
    const on = mode === 'normal' ? b.dataset.scale === 'auto' && (v.fitsPrices?.() ?? true) : b.dataset.scale === mode;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  }
  const l = v.state.lines || {};
  $('#scale-opts').classList.toggle('on', !!(v.state.invertScale || v.state.lockScale || l.prevClose || l.dayHL || l.visibleHL || v.state.countdown === false));
  for (const b of $('#range-row').querySelectorAll('[data-range]')) {
    const on = b.dataset.range === v.range;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  }
  $('#rp-btn').classList.toggle('on', !!(v.replay || v.replayPick));
  $('#rp-btn').title = v.replay || v.replayPick ? t('app.hdr.rpExit') : t('app.hdr.rpTip');
  const src = SOURCES[v.source];
  $('#source').textContent = v.source === 'FORMULA' ? t('formula.sourceNote')
    : src?.crypto
    ? t('app.src.crypto', { name: src.name })
    : v.source === 'VCI'
      ? t('app.src.vci')
      : modeNow === 'static'
        ? t('app.src.static')
        : t('app.src.yahoo');
}

// ---------------------------------------------------------------------------
// Data sources (static site vs optional server) and settings
// ---------------------------------------------------------------------------

let modeNow = null;
let mcpBridge = null;
const IS_DESKTOP = navigator.userAgent.includes('Electron');
const settingsModal = $('#settings-modal');

function syncDataMode() {
  const btn = $('#data-mode');
  btn.hidden = !modeNow;
  if (modeNow === 'server') btn.textContent = IS_DESKTOP ? t('app.mode.desktop') : t('app.mode.server');
  else btn.textContent = settings.tdKey ? t('app.mode.tdKey') : t('app.mode.cryptoOnly');
  btn.classList.toggle('warn', modeNow === 'static' && !settings.tdKey);
}

// Language: "System default", then each language under its own name (so anyone can find theirs).
$('#set-lang').innerHTML = `<option value="">${esc(t('app.set.langSystem'))}</option>`
  + LANGUAGES.map((l) => `<option value="${l.id}">${esc(l.name)}</option>`).join('');

// A key added or removed (history-ui.js): stock charts whose history ran out try again, and the
// Strategy Tester's date ranges are tested again with it.
window.addEventListener('wickline:alpaca', () => {
  for (const v of views) v.alpacaKeyChanged();
  tester.resetRanges();
});

// Settings: tabs at the left; colours, chart type, marks and logos change at once, and Cancel puts them back.
let settingsWere = null;
function settingsTab(id) {
  for (const b of settingsModal.querySelectorAll('[data-set]')) { const on = b.dataset.set === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }
  for (const p of settingsModal.querySelectorAll('[data-page]')) p.hidden = p.dataset.page !== id;
  $('#appear-reset').hidden = !['candles', 'colours'].includes(id) || !isCustomized(currentMode());
  settingsModal.querySelector('.set-pages').scrollTop = 0;
}
const settingsPage = () => settingsModal.querySelector('[data-set].on')?.dataset.set || 'candles';
function cancelSettings() {
  const w = settingsWere;
  settingsWere = null;
  settingsModal.hidden = true;
  if (!w) return;
  if (currentMode() !== w.mode) applyTheme(w.mode);
  if (JSON.stringify(colorsNow()) !== w.colors) putColors(JSON.parse(w.colors));
  if (store.get('sessionShade', false) !== w.shade) { store.set('sessionShade', w.shade); setSessionShade(w.shade); }
  if (JSON.stringify(eventsShown()) !== w.events) setEventsShown(JSON.parse(w.events));
  if (logosShown() !== w.logos) showLogos(w.logos);
  if (w.view && !w.view.destroyed && w.view.state.chartType !== w.type) w.view.setChartType(w.type);
}
function showLogos(on) { setLogosShown(on); watchlistList.render(); marketsList.render(); details.redraw(); }
settingsModal.querySelector('.set-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-set]'); if (b) settingsTab(b.dataset.set); });
settingsModal.querySelector('.set-tabs').addEventListener('keydown', (e) => {
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const all = [...settingsModal.querySelectorAll('[data-set]')], next = all[(all.findIndex((b) => b.classList.contains('on')) + step + all.length) % all.length];
  settingsTab(next.dataset.set); next.focus();
});
$('#set-type').addEventListener('change', (e) => activeView?.setChartType(e.target.value));
$('#set-logos').addEventListener('change', (e) => showLogos(e.target.checked));
settingsModal.addEventListener('change', (e) => { const k = e.target.dataset?.event; if (k) setEventsShown({ ...eventsShown(), [k]: e.target.checked }); });
$('#set-cancel').addEventListener('click', cancelSettings);
async function showMcp(on) {
  $('#set-mcp-on').checked = on;
  $('#set-mcp-state').textContent = on ? 'On' : 'Off';
  const text = on ? await mcpSetupText().catch(() => null) : null;
  $('#set-mcp-text').textContent = text || '';
  $('#set-mcp-copy').hidden = !text;
}

function openSettings(tab) {
  settingsWere = { mode: currentMode(), colors: JSON.stringify(colorsNow()), shade: store.get('sessionShade', false), events: JSON.stringify(eventsShown()), logos: logosShown(), view: activeView, type: activeView?.state.chartType };
  $('#set-type').innerHTML = $('#chart-type').innerHTML;
  $('#set-type').value = activeView?.state.chartType || 'candles';
  $('#set-logos').checked = logosShown();
  for (const c of settingsModal.querySelectorAll('[data-event]')) c.checked = eventsShown()[c.dataset.event];
  openHistorySettings(); // downloaded history: only with the app's own server
  $('#set-mcp-none').hidden = hasMcp(); // only with the app's own server
  $('#set-mcp-on').disabled = !hasMcp();
  if (hasMcp()) mcpEnabled().then(showMcp);
  $('#set-lang').value = savedLang() ?? '';
  const tz = $('#set-tz');
  tz.value = settings.chartTimeZone;
  if (!tz.value) tz.value = 'exchange';
  // "(UTC+2) Madrid": how far each zone is from UTC right now.
  for (const o of tz.options) {
    o.dataset.label ??= o.textContent;
    const suffix = o.value === 'utc' ? '' : utcSuffix(o.value);
    o.textContent = suffix ? `(${suffix}) ${o.dataset.label}` : o.dataset.label;
  }
  $('#set-future-bars').value = settings.futureBars;
  $('#set-range-bar').checked = settings.rangeBar;
  $('#set-td-key').value = settings.tdKey;
  $('#set-td-rate').value = settings.tdRate;
  $('#set-api').value = settings.apiBase;
  $('#set-status').textContent = '';
  $('#set-updates-row').hidden = !IS_DESKTOP;
  $('#set-updates').checked = store.get('updateCheck', true) !== false;
  // The running version, for bug reports (the desktop app and `npm start`; a static site has no server to ask).
  const ver = $('#set-version');
  ver.hidden = true;
  if (modeNow === 'server') {
    fetch(apiUrl('api/health')).then((r) => r.json()).then((j) => {
      if (j?.version) { ver.textContent = `Chart version ${j.version}`; ver.hidden = false; }
    }).catch(() => {});
  }
  $('#set-status').className = 'form-note set-status';
  // The Twelve Data key is only for the static website; with a server (the desktop app, `npm start`) nothing needs a key.
  const isStatic = modeNow !== 'server';
  $('#set-static').hidden = !isStatic;
  $('#set-adv').hidden = !isStatic;
  $('#set-test').hidden = !isStatic;
  $('#set-mode').innerHTML = !isStatic
    ? (IS_DESKTOP ? t('app.set.modeDesktop') : t('app.set.modeServer'))
    : t('app.set.modeStatic');
  openProxySettings(isStatic);
  settingsModal.hidden = false;
  renderAppearance();
  settingsTab(typeof tab === 'string' ? tab : settingsPage());
  settingsModal.querySelector('[data-set].on').focus();
}

// Network proxy: a setting of the desktop app itself (desktop/preload.cjs). A website goes through
// whatever proxy the browser uses, and `npm start` through the one in its WICKLINE_PROXY variable.
const desktopApi = window.wicklineDesktop || null;
let proxyLoaded = null;

async function openProxySettings(isStatic) {
  $('#set-proxy').hidden = !desktopApi;
  $('#set-proxy-web').hidden = !!desktopApi || !isStatic;
  $('#set-proxy-web').textContent = isStatic ? t('app.proxy.webStatic') : t('app.proxy.webServer');
  proxyLoaded = null;
  if (!desktopApi) return;
  const p = await desktopApi.getProxy().catch(() => null);
  if (!p) { $('#set-proxy').hidden = true; return; }
  proxyLoaded = p;
  $('#set-proxy-mode').value = p.mode;
  $('#set-proxy-server').value = p.server;
  syncProxyRow();
  showProxyNow(p);
}

function showProxyNow(p) {
  $('#set-proxy-now').textContent = p.active && p.active !== 'direct'
    ? t('app.proxy.now', { proxy: p.active }) : p.mode === 'off' ? '' : t('app.proxy.direct');
}

function syncProxyRow() {
  $('#set-proxy-row').hidden = $('#set-proxy-mode').value !== 'manual';
}

$('#set-proxy-mode').addEventListener('change', () => {
  syncProxyRow();
  if ($('#set-proxy-mode').value === 'manual') $('#set-proxy-server').focus();
});

// Why the desktop app can't use a proxy comes in English (lib/proxy.mjs): shown in the UI language.
const PROXY_ERRORS = {
  'Enter the proxy as host:port, e.g. 127.0.0.1:7890.': 'app.proxy.err.empty',
  'That isn\'t a proxy address. Use host:port, e.g. 127.0.0.1:7890.': 'app.proxy.err.invalid',
  'The proxy address needs a host.': 'app.proxy.err.host',
  'Enter only the proxy\'s host and port, no path.': 'app.proxy.err.path',
  'Add the proxy\'s port, e.g. 127.0.0.1:7890.': 'app.proxy.err.port',
  'Proxies that need a password aren\'t supported. Use a local proxy app, or "Use system proxy".': 'app.proxy.err.auth',
};
function proxyError(msg) {
  if (!msg) return t('app.proxy.failed');
  if (PROXY_ERRORS[msg]) return t(PROXY_ERRORS[msg]);
  const type = /^Unsupported proxy type "(.*)"\. Use http:\/\/, https:\/\/ or socks5:\/\/\.$/.exec(msg);
  return type ? t('app.proxy.err.scheme', { type: type[1] }) : msg;
}

/** Saves a changed proxy setting; false (with the reason shown) if it can't be used. */
async function saveProxySettings() {
  if (!desktopApi || !proxyLoaded) return true;
  const next = { mode: $('#set-proxy-mode').value, server: $('#set-proxy-server').value.trim() };
  if (next.mode === proxyLoaded.mode && next.server === proxyLoaded.server) return true;
  const r = await desktopApi.setProxy(next).catch((e) => ({ ok: false, error: e.message }));
  if (r?.ok) return true;
  const status = $('#set-status');
  status.textContent = proxyError(r?.error);
  status.className = 'form-note set-status bad';
  if (next.mode === 'manual') $('#set-proxy-server').focus();
  return false;
}

// The same settings on the app's own Settings page. Each change is saved at once.
async function appPrefs() {
  const c = palette(), mcp = hasMcp() ? await mcpEnabled().catch(() => null) : null, h = await historyReady().then((ok) => (ok ? historyStatus() : null)).catch(() => null);
  return { types: [...$('#chart-type').options].map((o) => ({ value: o.value, label: o.textContent })), type: activeView?.state.chartType || 'candles', up: c.up, down: c.down, custom: isCustomized(currentMode()), logos: logosShown(),
    tz: settings.chartTimeZone, zones: [...$('#set-tz').options].map((o) => ({ value: o.value, label: o.dataset.label || o.textContent })), future: settings.futureBars, ranges: settings.rangeBar, ...eventsShown(),
    mcp, mcpText: mcp ? await mcpSetupText().catch(() => null) : null, history: h && { auto: !!h.auto, cap: h.capGB, caps: [1, 2, 5, 10, 20, 50], used: formatBytes(h.totalBytes || 0, locale) } };
}
async function setAppPref(key, v) {
  if (key === 'type' && [...$('#chart-type').options].some((o) => o.value === v)) activeView?.setChartType(v);
  if ((key === 'up' || key === 'down') && /^#[0-9a-f]{6}$/i.test(v)) setColor(key, v);
  if (key === 'colours') resetColors();
  if (key === 'logos') showLogos(!!v);
  if (['earnings', 'dividends', 'splits'].includes(key)) setEventsShown({ ...eventsShown(), [key]: !!v });
  if (key === 'ranges') { settings.set('rangeBar', !!v); $('#range-row').hidden = !v; }
  if (key === 'mcp' && hasMcp()) mcpBridge?.setEnabled(await setMcpEnabled(!!v));
  if (key === 'historyAuto') await saveHistorySettings({ auto: !!v });
  if (key === 'historyCap' && Number(v) > 0) await saveHistorySettings({ capGB: Number(v) });
  if (key === 'historyDelete') await deleteHistory();
  if (key === 'export') $('#set-export').click();
  if (key === 'import') openSettings('general');
  // These two change how every chart is built, so the desk starts again with them.
  if (key === 'tz' && [...$('#set-tz').options].some((o) => o.value === v)) { settings.set('chartTimeZone', v); location.reload(); }
  if (key === 'future') { settings.set('futureBars', futureBarsSetting(v)); location.reload(); }
}

$('#settings-btn').addEventListener('click', () => openSettings());
$('#data-mode').addEventListener('click', () => openSettings('data'));
settingsModal.addEventListener('mousedown', (e) => { if (e.target === settingsModal) cancelSettings(); });
settingsModal.querySelector('.close').addEventListener('click', cancelSettings);
settingsModal.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); // Escape reaches the key handler, which closes it
// A pop-out or another window changed the chart clock: reload it the way this window does after saving.
$('#range-row').hidden = !settings.rangeBar;
addEventListener('storage', (e) => { if (e.key === 'wickline.rangeBar') $('#range-row').hidden = !settings.rangeBar; });
addEventListener('storage', (e) => { if (e.key === 'wickline.chartTimeZone' || e.key === 'wickline.futureBars') location.reload(); });
$('#set-test').addEventListener('click', async () => {
  const status = $('#set-status');
  const key = $('#set-td-key').value.trim();
  if (!key) { status.textContent = t('app.set.pasteKey'); status.className = 'form-note set-status bad'; return; }
  status.textContent = t('app.set.checking');
  status.className = 'form-note set-status';
  try {
    const u = await tdCheckKey(key);
    status.textContent = t('app.set.keyWorks', { plan: u.plan_category || t('app.set.plan'), used: u.current_usage ?? 0, limit: u.plan_limit ?? '?' });
    status.className = 'form-note set-status ok';
  } catch (e) {
    status.textContent = t('app.set.keyFailed', { error: e.message });
    status.className = 'form-note set-status bad';
  }
});
$('#settings-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!(await saveProxySettings())) { settingsTab('data'); return; }
  const before = JSON.stringify([settings.tdKey, settings.tdRate, settings.apiBase, settings.chartTimeZone, settings.futureBars, savedLang() ?? '']);
  settings.set('tdKey', $('#set-td-key').value.trim());
  settings.set('tdRate', Math.max(1, Math.round(Number($('#set-td-rate').value) || 8)));
  settings.set('apiBase', $('#set-api').value.trim());
  settings.set('chartTimeZone', $('#set-tz').value);
  settings.set('futureBars', futureBarsSetting($('#set-future-bars').value));
  settings.set('rangeBar', $('#set-range-bar').checked);
  setLang($('#set-lang').value || null); // '' = follow the system
  $('#range-row').hidden = !settings.rangeBar;
  settingsWere = null;
  settingsModal.hidden = true;
  if (JSON.stringify([settings.tdKey, settings.tdRate, settings.apiBase, settings.chartTimeZone, settings.futureBars, savedLang() ?? '']) !== before) location.reload(); // simplest way to reconnect every chart with the new sources
});

// ---------------------------------------------------------------------------
// Setups file: export everything to one file, import it on another computer (js/setups.js)
// ---------------------------------------------------------------------------

const setupsChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('wickline-setups') : null;
const IMPORTED_FLAG = 'wickline.setupsImported'; // sessionStorage: the notice after the reload

/** Stops every save of a setup in this window and reloads it with the imported ones. */
function reloadWithImportedSetups() {
  blockWrites(isSetupKey);
  clearTimeout(saveTimer);
  // A pop-out keeps its own chart in the address; the main window's #s=…&tf= would override the imported chart.
  if (!POPOUT) history.replaceState(null, '', `${location.pathname}${location.search}`);
  location.reload();
}
// Another window imported setups: stop saving this window's old ones, and show the new ones.
setupsChannel?.addEventListener('message', (e) => { if (e.data === 'imported') reloadWithImportedSetups(); });

function setupsStatus(text, cls = '') {
  const status = $('#set-status');
  status.textContent = text;
  status.className = `form-note set-status${cls ? ` ${cls}` : ''}`;
}

$('#set-export').addEventListener('click', () => {
  clearTimeout(saveTimer);
  writeWorkspace(); // the charts as they are now, not as of the last save
  const now = new Date();
  const name = setupsFileName(now);
  downloadFile(name, JSON.stringify(setupsFile({ data: collectSetups(), appVersion: appVersion() || null, now })), 'application/json');
  setupsStatus(t('app.set.setupsExported', { file: name }), 'ok');
});

const importInput = $('#set-import-file');
$('#set-import').addEventListener('click', () => importInput.click());
importInput.addEventListener('change', async () => {
  const file = importInput.files?.[0];
  importInput.value = ''; // the same file can be picked again
  if (!file) return;
  setupsStatus('');
  if (file.size > SETUPS_MAX_BYTES) { setupsStatus(t('app.set.setupsBig'), 'bad'); return; }
  let read;
  try {
    read = readSetupsFile(await file.text());
  } catch (err) {
    const key = { big: 'app.set.setupsBig', newer: 'app.set.setupsNewer', empty: 'app.set.setupsEmpty' }[err?.code] || 'app.set.setupsBad';
    setupsStatus(t(key), 'bad');
    return;
  }
  const date = new Date(read.exported).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  let ask = t('app.set.setupsAsk', { file: file.name.slice(0, 80), date });
  if (read.skipped) ask += ` ${t('app.set.setupsSkipped', { count: read.skipped })}`;
  if (!await askConfirm(ask, { ok: t('app.set.setupsReplace') })) return;
  setupsChannel?.postMessage('imported'); // pop-outs stop saving before the new setups land, then reload
  try {
    replaceSetups(read.data);
  } catch {
    setupsStatus(t('app.set.setupsFull'), 'bad'); // the old setups were put back
    return;
  }
  try { sessionStorage.setItem(IMPORTED_FLAG, '1'); } catch { /* no notice then */ }
  settingsModal.hidden = true;
  reloadWithImportedSetups();
});

try {
  if (sessionStorage.getItem(IMPORTED_FLAG)) {
    sessionStorage.removeItem(IMPORTED_FLAG);
    setTimeout(() => toast(t('app.set.setupsImported'), 3500), 300);
  }
} catch { /* no sessionStorage */ }

function syncStatus() {
  const s = activeView?.status || 'connecting';
  // The dot says it all while things are fine; words only when something needs attention. Hover for the source.
  const el = $('#status'), text = STATUS_TEXT[s] || s;
  el.className = `status ${s}`;
  el.classList.toggle('quiet', !['error', 'reconnecting', 'replay'].includes(s));
  el.title = [text, $('#source').textContent].filter(Boolean).join('. ');
  $('#status-text').textContent = text;
}

function syncTitle() {
  const v = activeView;
  if (!v) return;
  const last = v.lastBar;
  const prev = v.bars[v.bars.length - 2];
  if (!last || !v.feed) { document.title = `${v.ticker} · Nova`; return; } // loading or failed
  if (v.replay) { document.title = t('app.titleReplay', { ticker: v.ticker, price: v.formatPrice(last.close) }); return; }
  const pct = prev ? ((last.close - prev.close) / prev.close) * 100 : 0;
  document.title = `${v.ticker} ${v.formatPrice(last.close)} ${pct >= 0 ? '▲' : '▼'}${fixed(Math.abs(pct), 2)}% · Nova`;
}

let toastTimer;
function toast(msg, ms = 2400) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

$('#chart-type').addEventListener('change', (e) => activeView?.setChartType(e.target.value));
// Price scale (js/scale-menu.js): the footer's mode buttons and full menu, also on a right click
// on the price axis (the view's onScaleMenu hook below opens it there).
const scaleMenu = new ScaleMenu({
  // The menu checks the applied mode, so a compare chart shows Percent forced.
  getState: () => {
    const v = activeView;
    if (!v) return {};
    return { ...v.state, scaleMode: v.scaleModeApplied ? v.scaleModeApplied() : v.state.scaleMode };
  },
  onPick: (id) => activeView?.setScaleOption(id),
  button: $('#scale-opts'),
});
$('#scale-seg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-scale]');
  if (b) activeView?.setScaleOption(b.dataset.scale);
});
$('#scale-opts').addEventListener('click', (e) => {
  e.stopPropagation();
  if (scaleMenu.isOpen) { scaleMenu.close(); return; }
  const r = $('#scale-opts').getBoundingClientRect();
  scaleMenu.openAt(r.left, r.top);
});
// Quick ranges in the footer: one-shot zooms of the active chart (the button shows it's loading).
$('#range-row').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-range]');
  if (!b || !activeView) return;
  b.classList.add('busy');
  try { await activeView.showRange(b.dataset.range); } finally { b.classList.remove('busy'); }
});
$('#undo-btn').addEventListener('click', () => activeView?.undoDrawing());
$('#redo-btn').addEventListener('click', () => activeView?.redoDrawing());
$('#shot-btn').addEventListener('click', () => activeView?.screenshot());
$('#pop-btn').addEventListener('click', () => activeView && popout(activeView));
$('#compare-btn').addEventListener('click', () => search.open('compare'));
$('#wl-btn').addEventListener('click', () => {
  document.body.classList.toggle(window.innerWidth > 900 ? 'wl-closed' : 'wl-open');
});

// Theme: light/dark, presets and the user's own colors (js/theme.js)
function applyTheme(name) {
  document.documentElement.dataset.theme = name;
  store.set('theme', name);
  applyAppearance();
  if (!settingsModal.hidden) renderAppearance();
}
$('#theme-btn').addEventListener('click', () => applyTheme(currentMode() === 'light' ? 'dark' : 'light'));

function renderAppearance() {
  const mode = currentMode();
  $('#appear-presets').innerHTML = Object.entries(PRESETS).map(([id, p]) => {
    const c = p[mode];
    return `<button type="button" class="appear-preset${id === presetId() ? ' on' : ''}" data-preset="${id}">
      <span class="appear-swatch" style="background:${c.chartBg}">
        <i style="background:${c.up}"></i><i style="background:${c.down}"></i><i style="background:${c.accent}"></i>
      </span>${esc(p.name)}</button>`;
  }).join('');
  const custom = isCustomized(mode);
  const editing = { mode: mode === 'dark' ? t('theme.mode.dark') : t('theme.mode.light'), preset: PRESETS[presetId()].name };
  $('#appear-mode-label').textContent = custom ? t('theme.editingCustom', editing) : t('theme.editing', editing);
  $('#appear-mode-switch').textContent = mode === 'dark' ? t('theme.editLight') : t('theme.editDark');
  $('#appear-reset').hidden = !custom || !['candles', 'colours'].includes(settingsPage());
  const p = palette(mode);
  let group = '';
  const shade = store.get('sessionShade', false);
  const row = (f, label = f.label) => `<label class="appear-field"><span>${esc(label)}</span><input type="color" data-key="${f.key}" value="${p[f.key]}" title="${p[f.key]}"></label>`;
  const by = Object.fromEntries(FIELDS.map((f) => [f.key, f]));
  const pair = (label, a, b) => `<div class="appear-field"><span>${label}</span><input type="color" data-key="${a}" value="${p[a]}" title="Rising" aria-label="${label}, rising"><input type="color" data-key="${b}" value="${p[b]}" title="Falling" aria-label="${label}, falling"></div>`;
  $('#appear-candles').innerHTML = `<h4>Candles</h4>${pair('Body', 'up', 'down')}${pair('Wick', 'wickUp', 'wickDown')}${row(by.line)}`;
  $('#appear-fields').innerHTML = FIELDS.filter((f) => !['up', 'down', 'wickUp', 'wickDown', 'line'].includes(f.key)).map((f) => {
    let head = f.group !== group ? `<h4>${esc((group = f.group))}</h4>` : '';
    if (f.key === 'preMarket') head += `<label class="appear-check"><input type="checkbox" id="appear-shade"${shade ? ' checked' : ''}><span>${esc(t('theme.sessionShade'))}</span></label>`;
    return f.session && !shade ? head : head + row(f);
  }).join('');
}
$('#appearance-btn').addEventListener('click', () => openSettings('colours'));
$('#appear-presets').addEventListener('click', (e) => {
  const preset = e.target.closest('[data-preset]');
  if (preset) { setPreset(preset.dataset.preset); renderAppearance(); }
});
for (const box of ['#appear-fields', '#appear-candles']) {
$(box).addEventListener('input', (e) => {
  const key = e.target.dataset?.key;
  if (!key) return;
  setColor(key, e.target.value, { live: true }); // charts follow a moment after the picker stops moving
  e.target.title = e.target.value.toUpperCase();
});
$(box).addEventListener('change', (e) => {
  const shade = e.target.id === 'appear-shade';
  if (shade) { store.set('sessionShade', e.target.checked); setSessionShade(e.target.checked); }
  renderAppearance();
  if (shade) $('#appear-shade').focus();
});
}
$('#appear-mode-switch').addEventListener('click', () => applyTheme(currentMode() === 'light' ? 'dark' : 'light'));
$('#appear-reset').addEventListener('click', () => { resetColors(); renderAppearance(); });
setSessionShade(store.get('sessionShade', false));
applyAppearance();

// Layout picker
const layoutMenu = $('#layout-menu');
function renderLayoutMenu() {
  const sync = ws.sync || DEFAULT_SYNC;
  const linked = sync.symbol || sync.interval;
  $('#layout-btn').innerHTML = `${layoutIcon(ws.layout)}<span>${esc(t('app.hdr.layout'))}</span>${linked ? `<i class="sync-dot" title="${esc(t('app.layout.synced'))}"></i>` : ''}`;
  $('#layout-btn').title = linked ? t('app.hdr.layoutTipSynced') : t('app.hdr.layoutTip');
  const check = (kind, label, hint) => `<label class="menu-check" title="${esc(hint)}">
      <input type="checkbox" data-sync="${kind}"${sync[kind] ? ' checked' : ''}><span>${esc(label)}</span></label>`;
  if (shell) {
    layoutMenu.innerHTML = layoutMenuHtml({ ws, layouts: LAYOUTS, layoutIcon, check, savedHtml: savedListHtml({
      items: templates.list('layout').map((e) => ({ id: e.id, name: e.name, note: layoutOf(e.data.layout).title })), placeholder: 'Name for this layout', empty: '' }) });
    return;
  }
  // One row per chart count, a button for each shape.
  const counts = [...new Set(LAYOUTS.map((l) => l.n))];
  layoutMenu.innerHTML = `<div class="menu-title">${esc(t('app.charts'))}</div>`
    + counts.map((n) => `<div class="layout-row"><span class="layout-n">${n}</span>${LAYOUTS.filter((l) => l.n === n).map((l) => `
      <button class="layout-pick${l.id === ws.layout ? ' on' : ''}" data-layout="${l.id}" title="${esc(l.title)}" aria-label="${esc(l.title)}">${layoutIcon(l.id)}</button>`).join('')}
    </div>`).join('')
    + `<div class="menu-sep"></div><div class="menu-title">${esc(t('app.layout.sync'))}</div>
    ${check('symbol', t('common.symbol'), t('app.layout.syncSymbolTip'))}
    ${check('interval', t('app.hdr.timeframe'), t('app.layout.syncIntervalTip'))}
    ${check('crosshair', t('app.layout.crosshair'), t('app.layout.syncCrosshairTip'))}`
    + (POPOUT ? '' : `<div class="menu-sep"></div><div class="menu-title">${esc(t('tpl.layouts'))}</div>
    <div class="tpl-box">${savedListHtml({
      items: templates.list('layout').map((e) => ({ id: e.id, name: e.name, note: layoutOf(e.data.layout).title })),
      placeholder: t('tpl.layoutName'),
      empty: t('tpl.layoutsEmpty'),
    })}</div>`);
}

// --- Saved layouts (#43): the whole chart area under a name ------------------------------
/** Replaces every chart with the saved ones: grid, symbols, timeframes, indicators, sync and pane sizes. */
function loadSavedLayout(entry, { quiet = false } = {}) {
  const d = entry.data;
  const layout = layoutOf(d.layout);
  const charts = (Array.isArray(d.charts) ? d.charts : []).slice(0, 8)
    .filter((s) => s && typeof s === 'object').map((s) => cloneChartState(normalizeChartState(s)));
  if (!charts.length) return;
  setMaximized(null);
  for (const v of views.splice(0)) v.destroy();
  activeView = null;
  crosshairOwner = null;
  ws.charts = charts;
  ws.active = Math.max(0, Math.min(Number.isInteger(d.active) ? d.active : 0, layout.n - 1));
  ws.sync = { ...DEFAULT_SYNC, ...(d.sync && typeof d.sync === 'object' ? d.sync : {}) };
  ws.ready = typeof d.ready === 'string' ? d.ready : null;
  if (d.sizes && typeof d.sizes === 'object') { savedSizes[layout.id] = d.sizes; store.set('layoutSizes', savedSizes); }
  applyLayout(layout.id);
  if (!quiet) toast(t('tpl.layoutLoaded', { name: entry.name }));
}

// --- A group of stocks as charts next to each other, all with the active chart's strategy (nova/many.js) ---
const MANY_LAYOUT = { 1: '1', 2: '2v', 3: '3v', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8' };
function openCharts(symbols) {
  const list = symbols.slice(0, 8), base = activeView?.state;
  if (!list.length || !base) return;
  if (shell?.page) { shell.many(list); return; } // the Strategies page: they open in a chart tab
  // The first group remembers the charts that were open, so one press brings them back.
  if (!store.get('chartsBefore', null)) store.set('chartsBefore', layoutSnapshot({ ...ws, charts: views.map((v) => v.state) }, sizesEntry(layoutOf(ws.layout), paneSizes)));
  // Small charts: only the price and the strategy.
  const only = { ...base, indicators: base.indicators.filter((i) => i.id === base.activeStrategy) };
  const id = MANY_LAYOUT[list.length], charts = list.map((symbol) => cloneChartState(only, { symbol, compares: [], lockScale: false, lockRange: null, indicatorLegendCollapsed: list.length > 3 }));
  loadSavedLayout({ data: { layout: id, charts, active: Math.max(0, list.indexOf(base.symbol)), sync: { ...ws.sync, symbol: false } } }, { quiet: true });
}
function backToCharts() {
  const d = store.get('chartsBefore', null);
  store.set('chartsBefore', null);
  if (d) loadSavedLayout({ data: d }, { quiet: true });
}

bindSavedList(layoutMenu, {
  onApply: (id) => {
    const e = templates.get('layout', id);
    layoutMenu.hidden = true;
    if (e) loadSavedLayout(e);
  },
  onDelete: async (id) => {
    const e = templates.get('layout', id);
    if (e && await askConfirm(t('tpl.confirmDelete', { name: e.name }))) { templates.remove('layout', id); renderLayoutMenu(); }
  },
  onSave: async (name) => {
    const old = templates.find('layout', name);
    if (old && !await askConfirm(t('tpl.confirmReplace', { name: old.name }), { ok: t('tpl.replace'), danger: false })) return;
    const snap = layoutSnapshot({ ...ws, charts: views.map((v) => v.state) }, sizesEntry(layoutOf(ws.layout), paneSizes));
    const saved = templates.save('layout', name, snap);
    renderLayoutMenu();
    if (saved) toast(t('tpl.layoutSaved', { name: saved.name }));
  },
});

function openMenu(menu, anchor, { above = false, side = false } = {}) {
  menu.hidden = false;
  const r = anchor.getBoundingClientRect();
  if (side) {
    menu.style.left = `${r.right + 4}px`;
    menu.style.top = `${Math.max(8, Math.min(r.top, window.innerHeight - menu.offsetHeight - 8))}px`;
  } else {
    menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = above ? `${r.top - menu.offsetHeight - 4}px` : `${r.bottom + 4}px`;
  }
}

$('#layout-btn').addEventListener('click', () => {
  if (!layoutMenu.hidden) { layoutMenu.hidden = true; return; }
  const b = $('#layout-btn');
  openMenu(layoutMenu, b.classList.contains('ovf') ? moreBtn : b); // picked from the "⋯" menu
});
layoutMenu.addEventListener('click', (e) => {
  if (shell?.menu(e)) { layoutMenu.hidden = true; return; }
  const b = e.target.closest('[data-layout]');
  if (!b) return;
  layoutMenu.hidden = true;
  ws.ready = null;
  applyLayout(b.dataset.layout);
});
layoutMenu.addEventListener('change', (e) => {
  const kind = e.target.dataset?.sync;
  if (kind) setSync(kind, e.target.checked);
});

document.addEventListener('mousedown', (e) => {
  for (const [menu, owner] of [[layoutMenu, '#layout-btn'], [toolMenu, '[data-more]'], [moreMenu, '#more-btn'], [typeMenu, '#type-btn'], [wlMenu, '#wl-more']]) {
    if (!menu.hidden && !menu.contains(e.target) && !e.target.closest(owner)) menu.hidden = true;
  }
});

// ---------------------------------------------------------------------------
// Drawing toolbar (grouped, with flyouts)
// ---------------------------------------------------------------------------

const toolMenu = $('#tool-menu');
const groupTool = store.get('toolGroups', {});
const currentOf = (g) => (g.tools.includes(groupTool[g.id]) ? groupTool[g.id] : g.tools[0]);
const toolTitle = (id) => `${TOOLS[id].label}${TOOL_KEYS[id] ? ` (${TOOL_KEYS[id]})` : ''}`;
const favoriteTools = new FavoriteToolsState();
const favoriteBar = new FavoriteToolsBar(chartsEl, { state: favoriteTools, icons: TOOL_ICONS, titleOf: toolTitle, onSelect: selectTool });
favoriteTools.onChange((kind) => { if (kind === 'tools') syncFavoriteButtons(); });

function syncFavoriteButtons() {
  for (const button of toolMenu.querySelectorAll('[data-favorite]')) {
    const id = button.dataset.favorite;
    const on = favoriteTools.has(id);
    const title = t(on ? 'draw.favorites.remove' : 'draw.favorites.add', { tool: TOOLS[id].label });
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', title);
    button.title = title;
  }
}

const toggle = (id, on, label, icon) => `<button id="${id}" class="${on ? 'on' : ''}" aria-pressed="${!!on}" title="${label}" aria-label="${label}">${icon}</button>`;
/** Stay in drawing mode and Lock all drawings: one switch for every chart. */
function flipDrawing(key, field, words) {
  const on = !store.get(key, false);
  store.set(key, on);
  for (const v of views) v.drawings[field] = on;
  renderToolbar();
  toast(words[on ? 0 : 1]);
}

function renderToolbar() {
  $('#toolbar').innerHTML = TOOL_GROUPS.map((g) => {
    const tool = currentOf(g);
    return `<div class="tool-group" data-group="${g.id}">
      <button data-tool="${tool}" title="${toolTitle(tool)}" aria-label="${TOOLS[tool].label}">${TOOL_ICONS[tool]}</button>
      ${g.tools.length > 1 ? `<button class="tool-more" data-more="${g.id}" title="${esc(g.name)}" aria-label="${esc(g.name)}"></button>` : ''}
    </div>`;
  }).join('') + `<div class="tool-sep"></div>
    ${['ruler', 'zoom'].map((id) => `<div class="tool-group"><button data-tool="${id}" title="${TOOLS[id].label}" aria-label="${TOOLS[id].label}">${TOOL_ICONS[id]}</button></div>`).join('')}
    ${activeView?.zoomedFrom ? `<div class="tool-group"><button id="zoom-out" title="Zoom back out" aria-label="Zoom back out">${zoomOutIcon}</button></div>` : ''}
    <div class="tool-sep"></div>
    <button id="magnet-btn" class="${magnetMode === 'off' ? '' : 'on'}" title="${esc(MAGNET_LABEL[magnetMode])}" aria-label="${esc(MAGNET_LABEL[magnetMode])}">${magnetIcon(magnetMode)}</button>
    ${toggle('stay-drawing', store.get('stayDrawing', false), 'Stay in drawing mode', stayIcon)}
    ${toggle('lock-drawings', store.get('drawingsLocked', false), store.get('drawingsLocked', false) ? 'Unlock all drawings' : 'Lock all drawings', lockIcon(store.get('drawingsLocked', false)))}
    <button id="hide-drawings" class="${drawingsHidden ? 'on' : ''}" aria-pressed="${drawingsHidden}" title="${esc(t(drawingsHidden ? 'app.tool.showAll' : 'app.tool.hideAll'))}" aria-label="${esc(t(drawingsHidden ? 'app.tool.showAll' : 'app.tool.hideAll'))}">${hideIcon(drawingsHidden)}</button>
    <button id="clear-drawings" title="${esc(t('app.tool.clearAll'))}" aria-label="${esc(t('app.tool.clearAll'))}">${svg(`<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" ${S}/>`)}</button>`;
  setToolUI(activeView?.drawings.tool || 'cursor');
}

function setToolUI(tool) {
  document.querySelectorAll('#toolbar [data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === tool));
  favoriteBar.setActive(tool);
  for (const v of views) v.chartEl.classList.toggle('drawing', v === activeView && tool !== 'cursor');
}

function selectTool(tool) {
  const g = TOOL_GROUPS.find((x) => x.tools.includes(tool));
  if (g && currentOf(g) !== tool) {
    groupTool[g.id] = tool;
    store.set('toolGroups', groupTool);
    renderToolbar();
  }
  activeView?.setTool(tool);
  setToolUI(tool);
}

/** Magnet button: off → weak → strong → off, for every chart (new charts read the saved mode). */
function cycleMagnet() {
  magnetMode = MAGNET_MODES[(MAGNET_MODES.indexOf(magnetMode) + 1) % MAGNET_MODES.length];
  store.set('magnet', magnetMode);
  for (const v of views) v.drawings.setMagnet(magnetMode);
  renderToolbar();
  toast(MAGNET_LABEL[magnetMode]);
}

/** Eye button (#105): hides or shows the drawings of every chart. Picking a drawing tool shows them again. */
function setDrawingsHidden(on, { save = true } = {}) {
  drawingsHidden = on;
  if (save) store.set('drawingsHidden', on);
  for (const v of views) v.drawings.setHidden(on);
  renderToolbar();
}
addEventListener('storage', (e) => { if (e.key === 'wickline.drawingsHidden') setDrawingsHidden(store.get('drawingsHidden', false) === true, { save: false }); });

/** The list of tools in a group, beside the toolbar. */
function openTools(id) {
  const g = TOOL_GROUPS.find((x) => x.id === id);
  const row = (tool) => {
    if (tool[0] === '+') { // an indicator that belongs with these tools
      const type = tool.slice(1);
      return `<div class="tool-menu-row"><button class="layout-opt" data-ind="${type}">${TOOL_ICONS.vprofile}<span>${esc(INDICATORS[type].name)}</span></button></div>`;
    }
    return `<div class="tool-menu-row">
    <button class="layout-opt${activeView?.drawings.tool === tool ? ' on' : ''}" data-pick="${tool}">${TOOL_ICONS[tool]}<span>${TOOLS[tool].label}</span><kbd>${TOOL_KEYS[tool] || ''}</kbd></button>
    ${tool === 'cursor' ? '' : `<button type="button" class="tool-favorite" data-favorite="${tool}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg></button>`}
  </div>`;
  };
  toolMenu.innerHTML = g.sections.map(([name, tools]) => `${name ? `<div class="tool-section">${name}</div>` : ''}${tools.map(row).join('')}`).join('');
  toolMenu.scrollTop = 0;
  syncFavoriteButtons();
  openMenu(toolMenu, $(`#toolbar [data-group="${id}"]`), { side: true });
  toolMenu.dataset.group = id;
}
// Resting the mouse on a group opens its list; leaving both closes it.
let toolTimer = null;
function toolHover(e) {
  if (e.pointerType !== 'mouse' || e.buttons) return;
  clearTimeout(toolTimer);
  const group = e.target.closest?.('#toolbar .tool-group');
  if (e.type === 'pointerleave') { toolTimer = setTimeout(() => { toolMenu.hidden = true; }, 260); return; }
  if (!group) { if (!toolMenu.contains(e.target)) toolTimer = setTimeout(() => { toolMenu.hidden = true; }, 160); return; }
  if (!group.querySelector('[data-more]')) { toolMenu.hidden = true; return; }
  if (!toolMenu.hidden && toolMenu.dataset.group === group.dataset.group) return;
  toolTimer = setTimeout(() => openTools(group.dataset.group), toolMenu.hidden ? 130 : 60);
}
for (const el of [$('#toolbar'), toolMenu]) for (const type of ['pointerover', 'pointerleave']) el.addEventListener(type, toolHover);

$('#toolbar').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !activeView) return;
  if (b.dataset.more) { openTools(b.dataset.more); return; }
  if (b.dataset.tool) { clearTimeout(toolTimer); toolMenu.hidden = true; selectTool(b.dataset.tool); }
  if (b.id === 'magnet-btn') cycleMagnet();
  if (b.id === 'stay-drawing') flipDrawing('stayDrawing', 'stay', ['The tool stays on after each drawing. Esc puts it away.', 'One drawing at a time']);
  if (b.id === 'lock-drawings') flipDrawing('drawingsLocked', 'lockAll', ['Drawings are locked in place', 'Drawings can be moved again']);
  if (b.id === 'zoom-out') {
    activeView.chart.timeScale().setVisibleLogicalRange(activeView.zoomedFrom);
    activeView.zoomedFrom = null;
    renderToolbar();
  }
  if (b.id === 'hide-drawings') {
    setDrawingsHidden(!drawingsHidden);
    if (drawingsHidden) toast(t('app.tool.hidden'));
  }
  if (b.id === 'clear-drawings') {
    if (!activeView.drawings.items.length) { toast(t('app.tool.none')); return; }
    const view = activeView;
    askConfirm(t('app.tool.confirmClear', { ticker: view.ticker }), { ok: t('common.remove') })
      .then((yes) => { if (yes && !view.destroyed) view.clearDrawings(); });
  }
});
toolMenu.addEventListener('click', (e) => {
  const star = e.target.closest('[data-favorite]');
  if (star) { e.stopPropagation(); favoriteTools.toggle(star.dataset.favorite); return; }
  const ind = e.target.closest('[data-ind]')?.dataset.ind;
  if (ind) {
    toolMenu.hidden = true;
    if (activeView?.state.indicators.some((i) => i.type === ind)) { toast(`${INDICATORS[ind].name} is already on this chart`); return; }
    activeView?.addIndicator(ind);
    toast(t('app.ind.added', { name: INDICATORS[ind].name }));
    return;
  }
  const b = e.target.closest('[data-pick]');
  if (!b) return;
  toolMenu.hidden = true;
  selectTool(b.dataset.pick);
});

// ---------------------------------------------------------------------------
// Indicators dialog (built-ins by category + your scripts)
// ---------------------------------------------------------------------------

const indModal = $('#ind-modal');
let indCat = 'All'; // a category id (English), also 'All', 'My scripts' and 'Community'
const catLabel = (c) => (c === 'All' ? t('common.all') : c === 'My scripts' ? t('app.ind.mine')
  : c === 'Community' ? t('app.ind.community') : c === 'Templates' ? t('tpl.indicators') : categoryLabel(c));

function renderIndicatorList() {
  const f = $('#ind-search').value.trim().toLowerCase();
  const cats = ['All', ...CATEGORIES, 'My scripts', 'Community', 'Templates'];
  $('#ind-cats').innerHTML = cats.map((c) => {
    const count = c === 'All' ? Object.keys(INDICATORS).length : c === 'My scripts' ? scriptStore.list().length
      : c === 'Community' ? (communityCount() ?? '') : c === 'Templates' ? templates.list('indicators').length
        : Object.values(INDICATORS).filter((d) => d.category === c).length;
    return `<button data-cat="${esc(c)}" class="${c === indCat ? 'on' : ''}">${esc(catLabel(c))}<small>${count}</small></button>`;
  }).join('');

  if (indCat === 'Community') {
    $('#ind-list').innerHTML = communityHtml(f);
    return;
  }
  if (indCat === 'Templates') {
    $('#ind-list').innerHTML = indicatorTemplatesHtml(f);
    return;
  }
  const scriptHtml = (s) => `<div class="ind-item ind-script" data-script="${esc(s.id)}" role="button" tabindex="0">
      <span class="ind-name">${esc(s.name)}</span><span class="ind-desc">${esc(!s.community ? t('app.ind.yourScript') : isOfficial(s.community) ? t('app.ind.official')
        : t('app.ind.fromCommunity', { author: authorLabel(s.community) }))}</span>
      <button class="ind-edit" data-edit="${esc(s.id)}">${esc(t('common.edit'))}</button></div>`;
  const itemHtml = (e) => (e.script ? scriptHtml(e.script) : `<button class="ind-item" data-type="${e.type}">
      <span class="ind-name">${esc(e.name)}${e.name.toLowerCase().includes(e.short.toLowerCase()) ? '' : ` <small>${esc(e.short)}</small>`}</span>
      <span class="ind-desc">${esc(e.description)}${INDICATORS[e.type].overlay ? '' : esc(t('app.ind.separatePane'))}</span>
    </button>`);
  const scripts = () => [...scriptStore.list()].sort((a, b) => a.name.localeCompare(b.name)).map((s) => ({ name: s.name, script: s }));
  const builtIns = (cat) => Object.entries(INDICATORS).filter(([, d]) => cat === 'All' || d.category === cat)
    .map(([type, d]) => ({ type, name: d.name, short: d.short, description: d.description }));
  let html = '';
  if (indCat === 'My scripts') {
    const found = rankIndicators(f, scripts());
    html = `<button class="ind-item ind-new" data-new="1"><span class="ind-name">${esc(t('app.ind.newScript'))}</span>
      <span class="ind-desc">${esc(t('app.ind.newScriptDesc'))}</span></button>${found.map(itemHtml).join('')}`;
    if (!found.length) html += `<div class="sr-empty">${esc(t(f ? 'app.ind.noMatches' : 'app.ind.noScripts'))}</div>`;
  } else if (indCat === 'All' && !f) {
    // Browsing: the well-known ones on top, then the rest by category.
    const section = (title, entries) => (entries.length ? `<div class="ind-head">${esc(title)}</div>${entries.map(itemHtml).join('')}` : '');
    html = section(t('app.ind.popular'), rankIndicators('', builtIns('All')).slice(0, POPULAR.length))
      + CATEGORIES.map((c) => section(categoryLabel(c), builtIns(c).filter((e) => !POPULAR.includes(e.type)))).join('');
  } else {
    html = rankIndicators(f, [...(indCat === 'All' ? scripts() : []), ...builtIns(indCat)]).map(itemHtml).join('');
  }
  $('#ind-list').innerHTML = html || `<div class="sr-empty">${esc(t('app.ind.noMatches'))}</div>`;
}

const rerenderIndicators = () => { if (!indModal.hidden) renderIndicatorList(); };

// --- Indicator templates (#43): a chart's indicators and strategies under a name -----------
/** Short names of a template's indicators, e.g. "Vol, EMA, RSI". */
function templateIndicatorNames(data) {
  const names = (Array.isArray(data?.indicators) ? data.indicators : []).map((i) => (i?.type === 'script'
    ? scriptStore.get(i.scriptId)?.name || t('app.ind.script')
    : INDICATORS[i?.type]?.short || INDICATORS[i?.type]?.name || '')).filter(Boolean);
  const text = names.join(', ');
  return text.length > 120 ? `${text.slice(0, 119)}…` : text;
}

function indicatorTemplatesHtml(filter) {
  const items = templates.list('indicators').filter((e) => !filter || e.name.toLowerCase().includes(filter))
    .map((e) => ({ id: e.id, name: e.name, note: templateIndicatorNames(e.data) }));
  return `<div class="tpl-box tpl-ind"><p class="pop-note">${esc(t('tpl.indHint'))}</p>${savedListHtml({
    items, placeholder: t('tpl.indName'), empty: t(filter ? 'app.ind.noMatches' : 'tpl.indEmpty'),
  })}</div>`;
}

bindSavedList($('#ind-list'), {
  onApply: (id) => {
    const e = templates.get('indicators', id);
    if (!e || !activeView) return;
    const { indicators, activeStrategy } = indicatorsFromTemplate(e.data);
    activeView.setIndicators(indicators, activeStrategy);
    indModal.hidden = true;
    toast(t('tpl.indApplied', { name: e.name }));
  },
  onDelete: async (id) => {
    const e = templates.get('indicators', id);
    if (e && await askConfirm(t('tpl.confirmDelete', { name: e.name }))) { templates.remove('indicators', id); renderIndicatorList(); }
  },
  onSave: async (name) => {
    if (!activeView) return;
    if (!activeView.state.indicators.length) { toast(t('tpl.indNone')); return; }
    const old = templates.find('indicators', name);
    if (old && !await askConfirm(t('tpl.confirmReplace', { name: old.name }), { ok: t('tpl.replace'), danger: false })) return;
    const saved = templates.save('indicators', name, indicatorTemplateOf(activeView.state));
    renderIndicatorList();
    if (saved) toast(t('tpl.indSaved', { name: saved.name }));
  },
});

/** Draw the list for a new search or category, from its top. */
function showIndicatorList() {
  clearTimeout(indSearchTimer);
  renderIndicatorList();
  $('#ind-list').scrollTop = 0;
}

function openIndicators(cat = 'All') {
  indCat = cat;
  indModal.hidden = false;
  $('#ind-search').value = '';
  showIndicatorList();
  $('#ind-search').focus();
  loadCommunity({ onDone: rerenderIndicators }); // for the Community count
}

$('#ind-btn').addEventListener('click', () => openIndicators());
let indSearchTimer = 0; // re-render once typing pauses, not on every key
$('#ind-search').addEventListener('input', () => { clearTimeout(indSearchTimer); indSearchTimer = setTimeout(showIndicatorList, 100); });
// Enter adds the first result.
$('#ind-search').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing || !e.target.value.trim() || indCat === 'Community' || indCat === 'Templates') return;
  e.preventDefault();
  showIndicatorList(); // the last letters may still wait for the timer
  $('#ind-list .ind-item:not(.ind-new)')?.click();
});
$('#ind-cats').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  indCat = b.dataset.cat;
  showIndicatorList();
  if (indCat === 'Community') loadCommunity({ onDone: rerenderIndicators });
});
indModal.addEventListener('mousedown', (e) => { if (e.target === indModal) indModal.hidden = true; });
indModal.querySelector('.close').addEventListener('click', () => { indModal.hidden = true; });

/** Community list clicks: sort/filter, publish, retry, code, like, update, or add to the chart. */
async function onCommunityClick(e) {
  const target = e.target;
  const sort = target.closest('[data-cm-sort]'), kind = target.closest('[data-cm-kind]');
  if (sort || kind) { setCommunityView({ sort: sort?.dataset.cmSort, kind: kind?.dataset.cmKind }); renderIndicatorList(); return true; }
  if (target.closest('[data-cm-retry]')) { loadCommunity({ refresh: true, onDone: rerenderIndicators }); renderIndicatorList(); return true; }
  if (target.closest('[data-cm-publish]')) {
    indModal.hidden = true;
    editor.open();
    editor.print('info', t('app.ind.publishHint'));
    return true;
  }
  const like = target.closest('[data-cm-like]');
  if (like) { const s = communityEntry(like.dataset.cmLike); if (s) window.open(likeUrl(s), '_blank', 'noopener'); return true; }
  const code = target.closest('[data-cm-code]');
  if (code) {
    const s = communityEntry(code.dataset.cmCode);
    if (!s) return true;
    try {
      const copy = installedCopy(s);
      if (copy) { indModal.hidden = true; editor.edit(copy.id); return true; }
      const text = await fetchCommunityCode(s);
      indModal.hidden = true;
      if (await editor.confirmDiscard()) editor.loadTemplate({ name: t('app.ind.nameBy', { name: s.name, author: authorLabel(s) }), code: text });
      editor.open();
    } catch (err) { toast(err.message); }
    return true;
  }
  const upd = target.closest('[data-cm-update]');
  const row = target.closest('[data-comm]');
  if (!upd && !row) return false;
  const s = communityEntry(upd ? upd.dataset.cmUpdate : row.dataset.comm);
  if (!s) return true;
  if (upd && !await askConfirm(t('app.ind.confirmUpdate', { name: s.name }), { ok: t('comm.update') })) return true;
  try {
    const id = await installCommunity(s, { update: !!upd });
    if (upd) { toast(t('app.ind.updated', { name: s.name })); renderIndicatorList(); return true; }
    if (!activeView) return true;
    if (!activeView.hasScript(id)) activeView.addScript(id);
    indModal.hidden = true;
    toast(t('app.ind.addedBy', { name: s.name, author: authorLabel(s) }));
  } catch (err) { toast(err.message); }
  return true;
}

$('#ind-list').addEventListener('click', async (e) => {
  if (indCat === 'Community' && await onCommunityClick(e)) return;
  if (!activeView) return;
  const edit = e.target.closest('[data-edit]');
  if (edit) { indModal.hidden = true; editor.edit(edit.dataset.edit); return; }
  if (e.target.closest('[data-new]')) {
    indModal.hidden = true;
    if (await editor.confirmDiscard()) editor.loadTemplate(TEMPLATES[0]);
    editor.open();
    return;
  }
  const script = e.target.closest('[data-script]');
  if (script) {
    activeView.addScript(script.dataset.script);
    indModal.hidden = true;
    toast(t('app.ind.added', { name: scriptStore.get(script.dataset.script)?.name || t('app.ind.script') }));
    return;
  }
  const item = e.target.closest('[data-type]');
  if (!item) return;
  const added = activeView.addIndicator(item.dataset.type);
  indModal.hidden = true;
  toast(added ? t('app.ind.added', { name: INDICATORS[item.dataset.type].name }) : t('app.ind.volumeOn'));
});

// ---------------------------------------------------------------------------
// Script editor
// ---------------------------------------------------------------------------

const editor = new ScriptEditor({ getView: () => activeView, toast });
$('#ed-btn').addEventListener('click', () => editor.toggle());

const tester = new StrategyTester({ getView: () => activeView, toast });
onAppearanceChange(() => tester.applyTheme());
$('#st-btn').addEventListener('click', () => { tester.setView(activeView); tester.toggle(); });

// Paper trading and bar replay.
const trading = new TradingPanel({
  getView: () => activeView,
  getViews: () => views,
  toast,
  onPick: pickStock,
  getWatchlist: () => watchSymbols,
  evaluate: !POPOUT,
});
$('#tr-btn').addEventListener('click', () => trading.toggle());
$('#rp-btn').addEventListener('click', () => {
  const v = activeView;
  if (!v) return;
  if (v.replay || v.replayPick) v.stopReplay();
  else if (!v.startReplayPick()) toast(t('app.rp.wait'));
  syncHeader();
});

// Screener: rows open on the active chart.
const screener = new Screener({
  onPick: pickStock,
  getActiveSymbol: () => activeView?.state.symbol.replace(/^YAHOO:/, ''),
});
$('#sc-btn').addEventListener('click', () => screener.toggle());

// Stock heatmap: tiles open on the active chart.
const heatmap = new HeatmapPanel({ onPick: pickStock });
$('#hm-btn').addEventListener('click', () => heatmap.toggle());

// News: tickers open on the active chart; the symbol tab follows the active chart.
const newsPanel = new NewsPanel({
  onPick: pickStock,
  getActiveSymbol: () => activeView?.state.symbol,
  getWatchlist: () => watchLists.flatMap((l) => l.list),
});
$('#nw-btn').addEventListener('click', () => newsPanel.toggle());

// Options: the option chain of the active chart's symbol; a contract opens its own chart there.
const optionsPanel = new OptionsPanel({
  onPick: pickStock,
  getActiveSymbol: () => activeView?.state.symbol,
});
$('#op-btn').addEventListener('click', () => optionsPanel.toggle());
scriptStore.onChange(() => { if (!indModal.hidden) renderIndicatorList(); });

// ---------------------------------------------------------------------------
// Side panel: watchlist, markets, alerts
// ---------------------------------------------------------------------------

// Several named watchlists (public/js/watchlist.js), one shown at a time: "watchlists" holds them
// all, "watchlistActive" the shown one's id. A list saved before there were several ("watchlist",
// with its collapsed sections in "watchlistCollapsed") becomes the first one, unchanged. Those two
// keys keep a copy of the shown list, so an older version of the app still opens it.
const loaded = loadWatchlists({
  lists: store.get('watchlists', null),
  active: store.get('watchlistActive', null),
  legacy: store.get('watchlist', null),
  legacyCollapsed: store.get('watchlistCollapsed', []),
  fallback: DEFAULT_WATCHLIST,
  firstName: t('wl.list.numbered', { n: 1 }),
});
let watchLists = loaded.lists;
let activeListId = loaded.active;
const shownList = () => watchLists.find((l) => l.id === activeListId) || watchLists[0];
// The shown list: symbols and section headings in order; its collapsed sections by name.
let watchSymbols = shownList().list;
const collapsedSections = new Set(shownList().collapsed);
function saveWatchlists() {
  store.set('watchlists', watchLists);
  store.set('watchlistActive', activeListId);
  store.set('watchlist', watchSymbols);
  store.set('watchlistCollapsed', [...collapsedSections]);
}
const saveCollapsed = () => {
  watchLists = updateList(watchLists, activeListId, { collapsed: [...collapsedSections] });
  saveWatchlists();
};
const watchlistList = new QuoteList($('#wl-rows'), {
  onSelect: (full) => activeView?.setSymbol(full),
  onRemove: (full) => setWatchlist(watchSymbols.filter((s) => s !== full)),
  onMove: (from, to) => setWatchlist(moveEntry(watchSymbols, from, to)),
  sections: {
    onToggle: (name) => {
      if (collapsedSections.has(name)) collapsedSections.delete(name); else collapsedSections.add(name);
      saveCollapsed();
      setWatchlist(watchSymbols);
    },
    onRename: (name, to) => {
      const next = renameSection(watchSymbols, name, to);
      if (collapsedSections.delete(name)) { collapsedSections.add(next.name); saveCollapsed(); }
      setWatchlist(next.list);
    },
    onRemove: async (name) => {
      if (!await askConfirm(t('wl.confirmDeleteSection', { name }))) return;
      if (collapsedSections.delete(name)) saveCollapsed();
      setWatchlist(removeSection(watchSymbols, name));
    },
  },
  empty: t('app.wl.empty'),
  useCredits: true,
});

const details = initDetails($('#wl-details'), () => activeView, IN_TABS ? () => shell?.company() : null);
function setWatchlist(list) {
  watchSymbols = cleanList(list) || [];
  watchLists = updateList(watchLists, activeListId, { list: watchSymbols });
  shell?.watched();
  saveWatchlists();
  watchlistList.setItems(watchSymbols.map((e) => (isSection(e)
    ? { section: sectionName(e), collapsed: collapsedSections.has(sectionName(e)) }
    : { full: e })));
  watchlistList.setActive(activeView?.state.symbol);
  marketsList.refreshStars();
  nameWatchlist();
}

/** Company and fund names under the tickers: US ones from the bundled list, the rest come with their quotes. */
async function nameWatchlist() {
  const stocks = watchSymbols.filter((s) => !isSection(s) && parseSymbol(s).source === 'YAHOO');
  if (!stocks.length) return;
  const names = await usNames();
  watchlistList.setNames(stocks.map((s) => [s, names.get(parseSymbol(s).ticker)]));
}

// Markets: complete markets (every US stock and ETF, every crypto pair), curated lists, screeners.
const marketsList = new MarketBrowser($('#mk-rows'), $('#mk-count'), {
  onSelect: (full) => activeView?.setSymbol(full),
  onStar: (full) => {
    const on = watchSymbols.includes(full);
    setWatchlist(on ? watchSymbols.filter((s) => s !== full) : [...watchSymbols, full]);
    toast(on ? t('app.wl.removed', { ticker: displayTicker(full) }) : t('app.wl.added', { ticker: displayTicker(full) }));
  },
  isStarred: (full) => watchSymbols.includes(full),
});

const mkSelect = $('#mk-group');
const mkSector = $('#mk-sector');
const option = (g) => `<option value="${g.id}">${esc(g.title)}${g.items && !g.universe ? ` (${g.items.length})` : ''}</option>`;
function buildMarketSelect(server) {
  // Yahoo screeners need the server; on a static site the US lists are names only and
  // prices fill in from the live stream.
  const usLabel = server ? t('app.mk.complete') : t('app.mk.completeStatic');
  mkSelect.innerHTML = `
    <optgroup label="${esc(usLabel)}">${MARKET_GROUPS.filter((g) => g.universe).map(option).join('')}</optgroup>
    <optgroup label="${esc(t('app.mk.popular'))}">${MARKET_GROUPS.filter((g) => g.items && !g.universe).map(option).join('')}</optgroup>
    ${server ? `<optgroup label="${esc(t('app.mk.screeners'))}">${MARKET_GROUPS.filter((g) => g.screener).map(option).join('')}</optgroup>` : ''}`;
  mkSelect.value = store.get('marketGroup', 'all:us-stocks');
  if (!mkSelect.value) mkSelect.value = 'all:us-stocks';
}
buildMarketSelect(false);

// Popular ETFs first in the full ETF list (the source has no size or volume data).
const ETF_POPULAR = new Map((MARKET_GROUPS.find((g) => g.id === 'etfs')?.items || [])
  .map((it, i, a) => [it.full, a.length - i + 1e6]));
const universeCache = new Map(); // id -> { t, rows }

async function universeRows(id) {
  const hit = universeCache.get(id);
  if (hit && Date.now() - hit.t < 10 * 60 * 1000) return hit.rows;
  let rows = await loadUniverse(id);
  if (id === 'us-etfs') rows = rows.map((r) => ({ ...r, rank: ETF_POPULAR.get(r.full) || 0 }));
  universeCache.set(id, { t: Date.now(), rows });
  return rows;
}

let marketsSeq = 0;
let marketsLoaded = null;
async function loadMarketGroup() {
  const g = MARKET_GROUPS.find((x) => x.id === mkSelect.value) || MARKET_GROUPS[0];
  store.set('marketGroup', g.id);
  marketsLoaded = g.id;
  const seq = ++marketsSeq;
  $('#mk-filter').value = '';
  marketsList.filter = '';
  marketsList.sector = '';
  mkSector.hidden = true;
  const done = (rows) => {
    if (seq !== marketsSeq) return;
    marketsList.setRows(rows);
    const sectors = g.filterLabel ? marketsList.sectors() : [];
    if (g.kinds) { const at = (k) => g.items.findIndex((it) => it.sector === k); sectors.sort((a, b) => at(a[0]) - at(b[0])); } // in the list's own order
    mkSector.hidden = sectors.length < 2;
    mkSector.innerHTML = `<option value="">${esc(g.filterLabel || t('common.all'))}</option>`
      + sectors.map(([s, n]) => `<option value="${esc(s)}">${esc(sectorName(s))} (${n.toLocaleString(locale)})</option>`).join('');
    marketsList.setActive(activeView?.state.symbol);
  };
  const listed = () => done(g.items.map((it, i, a) => ({ ...it, ticker: displayTicker(it.full), rank: a.length - i })));
  if (g.items && !g.universe) { listed(); return; }
  marketsList.setMessage(g.universe ? t('app.mk.loading', { list: lang === 'en' ? g.title.toLowerCase() : g.title }) : t('common.loading'));
  try {
    if (g.universe) {
      done(await universeRows(g.universe));
    } else {
      const r = await fetch(apiUrl(`api/yahoo/screener?id=${encodeURIComponent(g.screener)}`));
      const rows = await r.json();
      if (!r.ok) throw new Error(rows?.error || t('common.error'));
      done(rows.map((q, i, a) => ({
        full: `YAHOO:${q.symbol}`, ticker: q.symbol, name: q.name, price: q.price, change: q.change, precision: q.precision, rank: a.length - i,
      })));
    }
  } catch (e) {
    if (g.items) { listed(); return; } // the short list still works
    if (seq === marketsSeq) marketsList.setMessage(t('app.mk.failed', { error: e.message }));
  }
}
mkSelect.addEventListener('change', loadMarketGroup);
mkSector.addEventListener('change', () => marketsList.setSector(mkSector.value));
$('#mk-sort').addEventListener('change', (e) => marketsList.setSort(e.target.value));
let filterTimer;
$('#mk-filter').addEventListener('input', (e) => {
  clearTimeout(filterTimer);
  filterTimer = setTimeout(() => marketsList.setFilter(e.target.value), 120);
});
$('#mk-filter').addEventListener('keydown', (e) => e.stopPropagation());

function showTab(tab) {
  if (IN_TABS && tab === 'nova') { shell?.nova(true); return; } // it has its own place on the left
  store.set('sideTab', tab);
  document.querySelectorAll('.side-tabs [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  document.querySelectorAll('.watchlist .side-panel').forEach((p) => { p.hidden = p.dataset.panel !== tab; });
  if (tab === 'markets') {
    if (marketsLoaded !== mkSelect.value) loadMarketGroup();
    else marketsList.resume();
  } else {
    marketsList.stop(); // don't stream quotes for a hidden list
  }
}
document.querySelector('.side-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (b) showTab(b.dataset.tab);
});
$('#wl-add').addEventListener('click', () => search.open('add'));
$('#wl-sec-add').addEventListener('click', () => {
  const { list, name } = addSection(watchSymbols, t('wl.newSection'));
  setWatchlist(list);
  watchlistList.el.scrollTop = watchlistList.el.scrollHeight;
  watchlistList.editSection(name); // type its name right away
});
const wlMenu = $('#wl-menu');
$('#wl-more').addEventListener('click', () => {
  if (!wlMenu.hidden) { wlMenu.hidden = true; return; }
  const item = (id, label, off) => `<button class="layout-opt" role="menuitem" data-for="${id}"${off ? ' disabled' : ''}>${label}</button>`;
  wlMenu.innerHTML = `${item('wl-sec-add', 'Add section')}${item('wl-browse', 'Browse all markets')}<div class="menu-sep"></div>${item('wl-list-new', 'New watchlist')}${item('wl-list-rename', 'Rename')}${item('wl-list-del', 'Delete', watchLists.length < 2)}`;
  openMenu(wlMenu, $('#wl-more'));
});
wlMenu.addEventListener('click', (e) => { const b = e.target.closest('[data-for]'); if (!b || b.disabled) return; wlMenu.hidden = true; document.getElementById(b.dataset.for).click(); });
$('#wl-browse').addEventListener('click', () => showTab('markets'));

// Several watchlists (#55): pick one, add, rename (in place of the picker) and delete (never the last).
const listPicker = $('#wl-list');
const listName = $('#wl-list-name');
function renderListPicker() {
  listPicker.innerHTML = watchLists.map((l) => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('');
  listPicker.value = activeListId;
  $('#wl-list-del').disabled = watchLists.length < 2;
}
function showList(id) {
  if (!watchLists.some((l) => l.id === id)) return;
  activeListId = id;
  collapsedSections.clear();
  for (const name of shownList().collapsed) collapsedSections.add(name);
  watchlistList.el.scrollTop = 0;
  setWatchlist(shownList().list);
  renderListPicker();
}
function editListName() {
  listName.value = shownList().name;
  listPicker.hidden = true;
  listName.hidden = false;
  listName.focus();
  listName.select();
}
function finishListName(save) {
  if (listName.hidden) return;
  listName.hidden = true;
  listPicker.hidden = false;
  if (save) { watchLists = renameList(watchLists, activeListId, listName.value); saveWatchlists(); }
  renderListPicker();
}
listPicker.addEventListener('change', () => showList(listPicker.value));
listName.addEventListener('keydown', (e) => {
  e.stopPropagation(); // typing a name mustn't trigger the chart's shortcuts
  if (e.key === 'Enter') finishListName(true);
  if (e.key === 'Escape') finishListName(false);
});
listName.addEventListener('blur', () => finishListName(true));
$('#wl-list-new').addEventListener('click', () => {
  const next = addList(watchLists, t('wl.list.numbered', { n: watchLists.length + 1 }));
  watchLists = next.lists;
  showList(next.id);
  editListName(); // type its name right away
});
$('#wl-list-rename').addEventListener('click', editListName);
$('#wl-list-del').addEventListener('click', async () => {
  const list = shownList();
  if (watchLists.length < 2 || !await askConfirm(t('wl.list.confirmDelete', { name: list.name }))) return;
  const next = removeList(watchLists, list.id, activeListId);
  watchLists = next.lists;
  showList(next.active);
});

// The change (#91) and % change headers: high to low, low to high, then the list's own order.
// One column is sorted at a time. The view only: the saved order stays.
let watchSort = { by: 'pct', mode: null };
const sortHeads = { abs: $('#wl-sort-abs'), pct: $('#wl-sort') };
for (const [by, head] of Object.entries(sortHeads)) {
  head.addEventListener('click', () => {
    watchSort = clickSort(watchSort, by);
    watchlistList.setSort(watchSort.mode, watchSort.by);
    for (const [col, h] of Object.entries(sortHeads)) {
      const mode = col === watchSort.by ? watchSort.mode : null;
      if (mode) h.dataset.sort = mode; else delete h.dataset.sort;
      h.querySelector('.wl-sort-arrow').textContent = mode === 'desc' ? '▼' : mode === 'asc' ? '▲' : '';
    }
  });
}

// ↑ ↓ move through the watchlist or the Markets list, whichever was clicked (or focused) last (#58).
let keyList = null; // 'watchlist' | 'markets' | null
const listOf = (el) => {
  const box = el instanceof Element ? el.closest('[data-panel], .side-tabs [data-tab]') : null;
  const which = box?.dataset.panel ?? box?.dataset.tab;
  return which === 'watchlist' || which === 'markets' ? which : null;
};
document.addEventListener('pointerdown', (e) => { keyList = listOf(e.target); }, true);
document.addEventListener('focusin', (e) => { const which = listOf(e.target); if (which) keyList = which; });
let stepTimer;
/** Moves the highlight one row (dir ±1) and opens that symbol like a click; false when no list is in play. */
function stepList(dir, repeat) {
  const list = keyList === 'markets' ? marketsList : keyList === 'watchlist' ? watchlistList : null;
  const rows = keyList === 'markets' ? $('#mk-rows') : $('#wl-rows');
  if (!list || rows.offsetParent === null) return false; // no list chosen, or it's hidden
  const full = list.step(dir);
  clearTimeout(stepTimer);
  // Holding the key flips through rows quickly; the chart loads once it settles.
  if (full && repeat) stepTimer = setTimeout(() => list.opts.onSelect(full), 150);
  else if (full) list.opts.onSelect(full);
  return true;
}

// Alerts
const alertModal = $('#alert-modal');
const alertLineModal = $('#alert-line-modal');
let alertSymbol = null;
let alertLineId = null;

function syncAlertLineFields(prefix) {
  const visible = $(`#${prefix}visible`).checked;
  $(`#${prefix}color`).disabled = !visible;
  $(`#${prefix}style`).disabled = !visible;
}

function fillAlertLineFields(prefix, value) {
  const line = alertLineStyle(value);
  $(`#${prefix}visible`).checked = line.visible;
  $(`#${prefix}color`).value = line.color;
  $(`#${prefix}style`).value = line.style;
  syncAlertLineFields(prefix);
}

function readAlertLineFields(prefix) {
  return alertLineStyle({ visible: $(`#${prefix}visible`).checked,
    color: $(`#${prefix}color`).value, style: $(`#${prefix}style`).value });
}

for (const prefix of ['al-line-', 'al-edit-line-']) {
  $(`#${prefix}visible`).addEventListener('change', () => syncAlertLineFields(prefix));
}

const alerts = new AlertManager({
  evaluate: !POPOUT,
  onTrigger: (a) => {
    const what = alertText(a.condition, displayTicker(a.symbol), formatNumber(a.price, smartDecimals(a.price)));
    chime();
    const card = document.createElement('div');
    card.className = 'alert-toast';
    card.innerHTML = `<b>🔔 ${esc(what)}</b><span>${esc(t('alert.now', { price: formatNumber(a.triggerPrice, smartDecimals(a.triggerPrice)) }))}${a.message ? ` · ${esc(a.message)}` : ''}</span><button aria-label="${esc(t('alert.dismiss'))}">×</button>`;
    card.querySelector('button').addEventListener('click', () => card.remove());
    card.addEventListener('click', (e) => { if (!e.target.closest('button')) { activeView?.setSymbol(a.symbol); card.remove(); } });
    $('#alert-toasts').prepend(card);
    setTimeout(() => card.remove(), 60000);
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification(`Nova: ${what}`, { body: a.message || t('alert.notifyBody', { price: a.triggerPrice }), tag: a.id }); } catch { /* ignore */ }
    }
  },
  onChange: (items) => {
    for (const v of views) v.setAlerts(items);
    renderAlerts(items);
  },
});

function renderAlerts(items = alerts.items) {
  const active = items.filter((a) => a.active).length;
  const badge = $('#alert-count');
  badge.hidden = !active;
  badge.textContent = active;
  $('#al-rows').innerHTML = items.map((a) => {
    const price = formatNumber(a.price, smartDecimals(a.price));
    const meta = a.active ? t('alert.active') : t('alert.triggered', {
      time: new Date(a.triggeredAt).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      price: formatNumber(a.triggerPrice, smartDecimals(a.triggerPrice)),
    });
    return `<div class="al-row${a.active ? '' : ' done'}" data-al-sym="${esc(a.symbol)}">
      <div class="al-main"><b>${esc(displayTicker(a.symbol))}</b> ${esc(CONDITIONS[a.condition])} <b>${price}</b>
        ${a.message ? `<small>${esc(a.message)}</small>` : ''}<small class="${a.active ? 'up' : 'muted'}">${esc(meta)}</small></div>
      <div class="al-actions">
        <button data-al="line" data-id="${esc(a.id)}" title="${esc(t('alert.lineSettings'))}" aria-label="${esc(t('alert.lineSettings'))}">⚙</button>
        ${a.active ? '' : `<button data-al="rearm" data-id="${esc(a.id)}" title="${esc(t('alert.restart'))}">↻</button>`}
        <button data-al="del" data-id="${esc(a.id)}" title="${esc(t('common.delete'))}" aria-label="${esc(t('common.delete'))}">×</button>
      </div></div>`;
  }).join('') || `<div class="wl-empty">${esc(t('alert.empty'))}</div>`;
}

$('#al-rows').addEventListener('click', (e) => {
  const b = e.target.closest('[data-al]');
  if (b) {
    if (b.dataset.al === 'del') alerts.remove(b.dataset.id);
    if (b.dataset.al === 'rearm') alerts.rearm(b.dataset.id);
    if (b.dataset.al === 'line') openAlertLineDialog(b.dataset.id);
    return;
  }
  const row = e.target.closest('[data-al-sym]');
  if (row) activeView?.setSymbol(row.dataset.alSym);
});
$('#al-add').addEventListener('click', () => openAlertDialog());
$('#al-clear').addEventListener('click', () => alerts.clearTriggered());
$('#alert-btn').addEventListener('click', () => openAlertDialog());

function openAlertDialog(symbol = activeView?.state.symbol, price = null, precision = null) {
  if (!symbol) return;
  alertSymbol = symbol;
  $('#al-symbol').textContent = displayTicker(symbol);
  let p = price;
  if (p == null) {
    const v = views.find((x) => x.state.symbol === symbol && x.lastBar);
    p = v?.lastBar.close ?? watchlistList.lastPrice(symbol) ?? null;
  }
  const v = views.find((x) => x.state.symbol === symbol);
  const decimals = precision ?? v?.meta.precision ?? (p != null ? smartDecimals(p) : 2);
  $('#al-price').value = p != null ? Number(p).toFixed(decimals) : '';
  $('#al-msg').value = '';
  fillAlertLineFields('al-line-');
  closeAlertLineDialog();
  alertModal.hidden = false;
  $('#al-price').focus();
  $('#al-price').select();
}

$('#al-symbol').addEventListener('click', () => { alertModal.hidden = true; search.open('alert'); });
alertModal.addEventListener('mousedown', (e) => { if (e.target === alertModal) alertModal.hidden = true; });
alertModal.querySelectorAll('.close').forEach((b) => b.addEventListener('click', () => { alertModal.hidden = true; }));
$('#alert-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const price = Number($('#al-price').value);
  if (!alertSymbol || !Number.isFinite(price)) return;
  alerts.add({ symbol: alertSymbol, condition: $('#al-cond').value, price, message: $('#al-msg').value.trim(),
    line: readAlertLineFields('al-line-') });
  alertModal.hidden = true;
  toast(t('alert.set', { what: alertText($('#al-cond').value, displayTicker(alertSymbol), price) }));
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
});

function closeAlertLineDialog() {
  alertLineModal.hidden = true;
  alertLineId = null;
}

function openAlertLineDialog(id) {
  const a = alerts.items.find((x) => x.id === id);
  if (!a) return;
  alertLineId = id;
  alertModal.hidden = true;
  const precision = views.find((x) => x.state.symbol === a.symbol)?.meta.precision ?? 0;
  $('#al-edit-line-summary').textContent = `${displayTicker(a.symbol)} · ${formatNumber(a.price, Math.max(precision, smartDecimals(a.price)))}`;
  fillAlertLineFields('al-edit-line-', a.line);
  alertLineModal.hidden = false;
  $('#al-edit-line-visible').focus();
}

alertLineModal.addEventListener('mousedown', (e) => { if (e.target === alertLineModal) closeAlertLineDialog(); });
alertLineModal.querySelectorAll('.close').forEach((b) => b.addEventListener('click', closeAlertLineDialog));
$('#alert-line-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (alertLineId && !alertLineModal.hidden) alerts.updateLine(alertLineId, readAlertLineFields('al-edit-line-'));
  closeAlertLineDialog();
});

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

const search = new SymbolSearch({
  onSelect: (full, mode) => {
    if (mode === 'add') { setWatchlist([...watchSymbols, full]); toast(t('app.wl.added', { ticker: displayTicker(full) })); }
    else if (mode === 'compare') {
      if (activeView?.addCompare(full)) toast(t('app.cmp.on', { ticker: displayTicker(full) }));
      else toast(t('app.cmp.dup'));
    } else if (mode === 'alert') openAlertDialog(full);
    else activeView?.setSymbol(full);
  },
  // A typed or pasted list (#56): each symbol through the same search, then one notice for all of them.
  onAddMany: async (tokens) => {
    const listId = activeListId;
    toast(t('wl.bulk.looking', { n: tokens.length }), 60000);
    const { found, missing } = await resolveSymbols(tokens, searchAll);
    const into = listId === activeListId ? watchSymbols : watchLists.find((l) => l.id === listId)?.list;
    if (!into) return;
    const { list, added, skipped } = addSymbols(into, found);
    if (added.length && listId === activeListId) setWatchlist(list);
    else if (added.length) { watchLists = updateList(watchLists, listId, { list }); saveWatchlists(); }
    toast(bulkAddNotice({ added: added.length, skipped, missing }), 6000);
  },
});
/** The symbol search for a chart: a formula chart's opens with its formula, to change it (#69). */
function openSymbolSearch(v = activeView) {
  const sym = v?.state.symbol;
  search.open('open', isFormula(sym) ? formulaEditText(sym) : v ? fullTicker(sym) : '', true);
}
$('#symbol-btn').addEventListener('click', () => openSymbolSearch());

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------

// Panels where a click opens a stock on the chart: at full size they make room for it.
const PICKS_FOR_CHART = ['screener', 'heatmap', 'tester', 'trading'];
const panelSize = initPanelSize($('.workspace'));
const isTyping = (e) => e.target instanceof Element && !!e.target.closest('input, textarea, select, [contenteditable]');
const anyModal = () => !$('#search-modal').hidden || !indModal.hidden || !alertModal.hidden || !alertLineModal.hidden || !settingsModal.hidden;
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (search.isOpen) { search.close(); return; }
    if (!indModal.hidden) { indModal.hidden = true; return; }
    if (!alertModal.hidden) { alertModal.hidden = true; return; }
    if (!alertLineModal.hidden) { closeAlertLineDialog(); return; }
    if (drawingKeyAction(e, { settingsOpen: !settingsModal.hidden }) === 'closeSettings') { cancelSettings(); return; }
    if (!layoutMenu.hidden || !toolMenu.hidden || !moreMenu.hidden || !typeMenu.hidden || !wlMenu.hidden) { typeMenu.hidden = true; wlMenu.hidden = true; layoutMenu.hidden = true; toolMenu.hidden = true; moreMenu.hidden = true; return; }
    if (tfBar.closeMenu()) return;
    if (settingsOpen()) { closeSettings(); return; }
    if (activeView?.cancelReplayPick()) { syncHeader(); return; }
    if (activeView?.cancelDrawing()) return;
    if (panelSize.small()) return;
    if (desk?.leaveFull()) return;
    selectTool('cursor');
    return;
  }
  if (isTyping(e) || anyModal() || confirmOpen() || !activeView) return;
  // ↑ ↓ after clicking the watchlist or Markets: the previous / next symbol there (#58).
  if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey
    && stepList(e.key === 'ArrowDown' ? 1 : -1, e.repeat)) { e.preventDefault(); return; }
  // Drawings: delete, duplicate Ctrl+D, undo Ctrl+Z, redo Ctrl+Y or Ctrl+Shift+Z (Cmd on a Mac); see js/key-actions.js.
  const act = drawingKeyAction(e);
  if (act === 'delete' && activeView.deleteSelectedDrawing()) { e.preventDefault(); return; }
  if (act === 'duplicate' && activeView.duplicateSelectedDrawing()) { e.preventDefault(); return; }
  if (act === 'undo' && activeView.undoDrawing()) { e.preventDefault(); return; }
  if (act === 'redo' && activeView.redoDrawing()) { e.preventDefault(); return; }
  if (activeView.replay && !activeView.replayPick && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key === 'ArrowRight') { activeView.pauseReplay(); activeView.replayStep(); e.preventDefault(); return; }
    if (e.key === 'ArrowDown') { activeView.toggleReplayPlay(); e.preventDefault(); return; }
  }
  if (e.altKey && e.key === 'Enter') {
    if (views.length > 1) setMaximized(maximized === activeView ? null : activeView);
    e.preventDefault();
    return;
  }
  if (e.altKey && !e.ctrlKey && !e.metaKey) {
    const k = e.key.toLowerCase();
    if (k === 'a') { openAlertDialog(); e.preventDefault(); return; }
    const tool = { t: 'trend', h: 'hline', v: 'vline', r: 'rect', f: 'fib', c: 'channel', m: 'measure', x: 'text', w: 'avwap', p: 'vprofile', d: 'pencil', arrowup: 'arrowUp', arrowdown: 'arrowDown' }[k];
    if (tool) { selectTool(tool); e.preventDefault(); }
    return;
  }
  if (e.shiftKey && e.key === 'F' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); desk?.toggleFull(); return; }
  if (e.key === '/' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); openIndicators(); return; }
  // A digit opens "Change interval" (45 → 45 minutes, then Enter); tickers
  // starting with a digit (7203.T) go on to symbol search from there. A letter opens the search.
  if (!e.ctrlKey && !e.metaKey && !e.shiftKey && /^[0-9]$/.test(e.key)) {
    e.preventDefault();
    intervalBox.open(e.key);
    return;
  }
  if (!e.ctrlKey && !e.metaKey && /^[a-z0-9^]$/i.test(e.key)) {
    e.preventDefault();
    search.open('open', e.key);
  }
});

// The status-bar clock, in the chart's clock when one is chosen (the exchange's own time is per chart).
function tickClock() {
  const zone = chosenZone();
  const now = new Date();
  const text = now.toLocaleTimeString(locale, {
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    ...(zone ? { timeZone: zone === 'utc' ? 'UTC' : zone } : {}),
  });
  const suffix = utcSuffix(zone);
  $('#clock').textContent = suffix ? `${text} ${suffix}` : text;
}
setInterval(tickClock, 1000);
tickClock();

window.addEventListener('hashchange', () => {
  if (POPOUT || !activeView) return;
  const h = new URLSearchParams(location.hash.slice(1));
  if (tfIdOf(h.get('tf'))) activeView.setTimeframe(tfIdOf(h.get('tf')));
  if (h.get('s')) activeView.setSymbol(h.get('s'));
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

const ws = loadWorkspace();
renderToolbar();
setWatchlist(watchSymbols);
renderListPicker();
renderAlerts();
applyLayout(ws.layout);
tester.onShowChart = () => { if (shell?.page) shell.toChart(); else panelSize.small(); };
if (!POPOUT) desk = createDesk({
  getView: () => activeView, getViews: () => views, getWatchlist: () => symbolsOf(watchSymbols), showTab, toast, editor, tester, applyTheme, trading,
  openCharts, backToCharts, chartsBefore: () => !!store.get('chartsBefore', null), closeNova: () => shell?.nova(false),
});
if (IN_TABS && !POPOUT) {
  shell = createShell({
    post: (type, more = {}) => window.parent.postMessage({ nova: 1, type, ...more }, '*'), getView: () => activeView, getViews: () => views, getWs: () => ws, desk: () => desk, showTab, openCharts, popout, editor, trading,
    snapshot: () => ({ ...layoutSnapshot({ ...ws, charts: views.map((v) => v.state) }, sizesEntry(layoutOf(ws.layout), paneSizes)), ready: ws.ready ?? null }),
    load: (data) => loadSavedLayout({ data }, { quiet: true }), clone: cloneChartState, getList: () => symbolsOf(watchSymbols),
    prefs: appPrefs, setPref: setAppPref, alert: () => openAlertDialog(), settings: () => openSettings(), star: (full) => { const on = symbolsOf(watchSymbols).includes(full); setWatchlist(on ? watchSymbols.filter((s) => s !== full) : [...watchSymbols, full]); },
    onPrice: (i) => i.type === 'script' || INDICATORS[i.type]?.overlay === true, panels: { screener, heatmap, news: newsPanel, options: optionsPanel, strategies: tester },
  });
  renderLayoutMenu();
}
dataMode().then((mode) => {
  modeNow = mode;
  if (mode === 'server') { watchlistList.render(); marketsList.render(); details.redraw(); } // logos come through the server
  document.body.dataset.mode = mode;
  buildMarketSelect(mode === 'server');
  syncDataMode();
  syncHeader();
  showTab(IN_TABS ? store.get('sideTab', 'watchlist').replace('nova', 'watchlist') : store.get('sideTab', 'nova'));
  if (hasMcp()) {
    mcpBridge = createMcpBridge({
      popout: POPOUT,
      getViews: () => views,
      getActiveView: () => activeView,
      getWorkspace: () => ws,
      getAlerts: () => alerts.items,
      getTrading: () => trading,
      getWatchlists: () => loadWatchlists(store),
    });
    mcpEnabled().then((on) => mcpBridge?.setEnabled(on));
  }
});
if (POPOUT) document.title = `${activeView.ticker} · Nova`;

// Desktop app: tell the user when a newer version is on GitHub Releases (they can turn it off).
async function updateCheck() {
  const box = $('#update');
  if (!window.wicklineDesktop || POPOUT || store.get('updateCheck', true) === false) { box.hidden = true; return; }
  let current;
  try { current = (await (await fetch(apiUrl('api/health'))).json()).version; } catch { return; }
  const rel = await checkForUpdate({ current, dismissed: store.get('updateDismissed', null) });
  if (!rel) { box.hidden = true; return; }
  $('#update-link').textContent = t('upd.available', { version: rel.version });
  $('#update-link').href = rel.url;
  box.hidden = false;
  $('#update-dismiss').onclick = () => { store.set('updateDismissed', rel.version); box.hidden = true; };
  selfUpdate(rel);
}

// The installed Windows app and the Linux AppImage update themselves (desktop/updater.mjs): the notice
// downloads the new version, then offers a restart (closing the app installs it too). Elsewhere, or
// if that fails, it stays a link to the release.
let selfRel = null;
async function selfUpdate(rel) {
  const d = window.wicklineDesktop;
  if (selfRel || !d?.canSelfUpdate || !(await d.canSelfUpdate().catch(() => false))) return;
  selfRel = rel;
  const link = $('#update-link');
  const asLink = () => { link.textContent = t('upd.available', { version: rel.version }); link.href = rel.url; link.target = '_blank'; link.onclick = null; };
  d.onUpdateStatus((s) => {
    if (s.state === 'downloading') link.textContent = t('upd.downloading', { version: s.version || rel.version, pct: s.percent ?? 0 });
    else if (s.state === 'ready') {
      link.textContent = t('upd.ready', { version: s.version || rel.version });
      link.href = '#';
      link.removeAttribute('target');
      link.onclick = (e) => { e.preventDefault(); d.installUpdate(); };
    } else if (s.state === 'error' || s.state === 'none') { asLink(); selfRel = null; }
  });
  d.downloadUpdate().catch(() => { asLink(); selfRel = null; });
}
setTimeout(updateCheck, 5000);
// Downloaded history: the downloads indicator in the status bar (js/history-ui.js).
if (!POPOUT) initHistoryUI({ openSettings });
setInterval(updateCheck, 12 * 3600 * 1000);
$('#set-updates').addEventListener('change', (e) => {
  store.set('updateCheck', e.target.checked);
  if (!e.target.checked) { window.wicklineDesktop?.cancelUpdate?.()?.catch?.(() => {}); selfRel = null; } // opted out: stop a download and the install at quit
  updateCheck();
});
$('#set-mcp-on').addEventListener('change', async (e) => {
  const want = e.target.checked;
  try {
    const on = await setMcpEnabled(want);
    await showMcp(on);
    mcpBridge?.setEnabled(on);
  } catch {
    e.target.checked = !want;
  }
});
$('#set-mcp-copybtn').addEventListener('click', async (e) => {
  const text = await mcpSetupText().catch(() => null);
  toast(t(text && await copyText(text, e.target) ? 'app.mcp.copied' : 'app.mcp.copyFail'));
});
