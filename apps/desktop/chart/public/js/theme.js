// Appearance: theme presets plus any color the user picks. Each preset has a dark and a light
// palette; the user's own colors are stored per mode on top of the chosen preset.

import { store, withAlpha } from './util.js';
import { setChartPalette } from './chart-view.js';
import { setTrendColors } from './indicators.js';
import { t } from './i18n.js';

// Dark mode has one soft grey for every theme, the same as the app around the chart. Only the accent and the candles differ.
const SOFT = {
  bg: '#1E1E1E', panel: '#262626', border: '#363636', text: '#F4F4F4', muted: '#A8A8A8',
  chartBg: '#1E1E1E', grid: '#282828', scaleText: '#B4B4B4', crosshair: '#8A8A8A',
};

export const PRESETS = {
  nova: {
    name: 'Nova',
    dark: { ...SOFT, accent: '#8AB4F8', up: '#089981', down: '#F23645' },
    light: {
      accent: '#2962D9', bg: '#FCFCFD', panel: '#FFFFFF', border: '#E1E4E9', text: '#16181D', muted: '#5C626D',
      chartBg: '#FCFCFD', grid: '#EEF0F3', scaleText: '#3A3F48', crosshair: '#8B919C', up: '#089981', down: '#F23645',
    },
  },
  crimson: {
    name: t('theme.preset.crimson'),
    dark: { ...SOFT, accent: '#E5484D', up: '#089981', down: '#F23645' },
    light: {
      accent: '#D93A40', bg: '#FCFBFB', panel: '#FFFFFF', border: '#E8E4E4', text: '#1C1A1B', muted: '#77717A',
      chartBg: '#FFFFFF', grid: '#F1EEEE', scaleText: '#1C1A1B', crosshair: '#9A949A', up: '#089981', down: '#F23645',
    },
  },
  ember: {
    name: t('theme.preset.ember'),
    dark: { ...SOFT, accent: '#F2A33A', up: '#089981', down: '#F23645' },
    light: {
      accent: '#E08D2A', bg: '#FCFBF8', panel: '#FFFFFF', border: '#E7E2D8', text: '#1E1B17', muted: '#7A746A',
      chartBg: '#FCFBF8', grid: '#F0EDE6', scaleText: '#1E1B17', crosshair: '#9A948A', up: '#089981', down: '#F23645',
    },
  },
  dusk: {
    name: t('theme.preset.dusk'),
    dark: { ...SOFT, accent: '#9D8CFB', up: '#089981', down: '#F23645' },
    light: {
      accent: '#6B57E6', bg: '#F8F7FD', panel: '#FFFFFF', border: '#E3E0F2', text: '#1B1830', muted: '#6E6A8C',
      chartBg: '#F8F7FD', grid: '#EEECF7', scaleText: '#1B1830', crosshair: '#9893B5', up: '#089981', down: '#F23645',
    },
  },
  signal: {
    name: t('theme.preset.signal'),
    dark: { ...SOFT, accent: '#B5F23D', up: '#089981', down: '#F23645' },
    light: {
      accent: '#4D7C0F', bg: '#F7F9F6', panel: '#FFFFFF', border: '#DCE3DB', text: '#131A14', muted: '#68736A',
      chartBg: '#F7F9F6', grid: '#ECF0EB', scaleText: '#131A14', crosshair: '#8E988F', up: '#089981', down: '#F23645',
    },
  },
  ink: {
    name: t('theme.preset.ink'),
    dark: { ...SOFT, accent: '#FF6B4A', up: '#EDEDED', down: '#FF6B4A' },
    light: {
      accent: '#F2542D', bg: '#FFFFFF', panel: '#FAFAFA', border: '#E6E6E6', text: '#111111', muted: '#777777',
      chartBg: '#FFFFFF', grid: '#F2F2F2', scaleText: '#111111', crosshair: '#999999', up: '#111111', down: '#F2542D',
    },
  },
};
export const DEFAULT_PRESET = 'nova';

/** Every color the user can pick, in the order the Appearance dialog shows them. */
export const FIELDS = [
  { group: t('theme.group.interface'), key: 'accent', label: t('theme.field.accent') },
  { group: t('theme.group.interface'), key: 'bg', label: t('theme.field.bg') },
  { group: t('theme.group.interface'), key: 'panel', label: t('theme.field.panel') },
  { group: t('theme.group.interface'), key: 'border', label: t('theme.field.border') },
  { group: t('theme.group.interface'), key: 'text', label: t('theme.field.text') },
  { group: t('theme.group.interface'), key: 'muted', label: t('theme.field.muted') },
  { group: t('theme.group.chart'), key: 'chartBg', label: t('theme.field.chartBg') },
  { group: t('theme.group.chart'), key: 'grid', label: t('theme.field.grid') },
  { group: t('theme.group.chart'), key: 'scaleText', label: t('theme.field.scaleText') },
  { group: t('theme.group.chart'), key: 'crosshair', label: t('theme.field.crosshair') },
  { group: t('theme.group.chart'), key: 'preMarket', label: t('chart.ext.pre'), session: true }, // shown while the shading is on
  { group: t('theme.group.chart'), key: 'afterHours', label: t('chart.ext.post'), session: true },
  { group: t('theme.group.candles'), key: 'up', label: t('theme.field.up') },
  { group: t('theme.group.candles'), key: 'down', label: t('theme.field.down') },
  { group: t('theme.group.candles'), key: 'wickUp', label: t('theme.field.wickUp') },
  { group: t('theme.group.candles'), key: 'wickDown', label: t('theme.field.wickDown') },
  { group: t('theme.group.candles'), key: 'line', label: t('theme.field.line') },
];

// --- color math --------------------------------------------------------------------------
const rgb = (hex) => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
const luminance = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

// --- state --------------------------------------------------------------------------------
let state = load();
function load() {
  const s = store.get('appearance', null);
  return {
    preset: PRESETS[s?.preset] ? s.preset : DEFAULT_PRESET,
    custom: { dark: { ...s?.custom?.dark }, light: { ...s?.custom?.light } },
  };
}
const save = () => store.set('appearance', state);

export const currentMode = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
/** The colours as they are now, and putting them back (Cancel in Settings). */
export const colorsNow = () => structuredClone(state);
export function putColors(was) { state = structuredClone(was); save(); applyAppearance(); }
export const presetId = () => state.preset;
export const isCustomized = (mode = currentMode()) => Object.keys(state.custom[mode]).length > 0;

/** The resolved colors for a mode: preset, then the user's picks, then derived defaults. */
export function palette(mode = currentMode()) {
  const p = { ...PRESETS[state.preset][mode], ...state.custom[mode] };
  p.wickUp ||= p.up;
  p.wickDown ||= p.down;
  p.line ||= p.accent;
  p.preMarket ||= mix(p.chartBg, '#F7A600', 0.1);
  p.afterHours ||= mix(p.chartBg, '#3D7EFF', 0.12);
  return p;
}

function cssVars(p, mode) {
  const dark = mode === 'dark';
  return {
    '--bg': p.bg,
    '--chart-bg': p.chartBg, // the legend's halo (style.css) must match the chart, not the page (issue #10)
    '--panel': p.panel,
    '--panel-2': mix(p.panel, p.text, dark ? 0.07 : 0.05),
    '--hover': mix(p.panel, p.text, dark ? 0.09 : 0.06),
    '--border': p.border,
    '--text': p.text,
    '--text-strong': dark ? mix(p.text, '#FFFFFF', 0.4) : p.text,
    '--muted': p.muted,
    '--accent': p.accent,
    '--accent-hover': mix(p.accent, dark ? '#FFFFFF' : '#000000', 0.15),
    '--accent-text': dark ? mix(p.accent, '#FFFFFF', 0.18) : mix(p.accent, '#000000', 0.2),
    '--accent-soft': withAlpha(p.accent, dark ? 0.16 : 0.12),
    '--on-accent': luminance(p.accent) > 0.3 ? '#141414' : '#FFFFFF',
    '--up': dark ? mix(p.up, '#FFFFFF', 0.12) : mix(p.up, '#000000', 0.22),
    '--down': dark ? mix(p.down, '#FFFFFF', 0.14) : mix(p.down, '#000000', 0.16),
  };
}

let chartTimer = null;
/** Applies the current palette to the page at once, and to every chart (debounced while dragging a picker). */
export function applyAppearance({ immediate = true } = {}) {
  const mode = currentMode();
  const p = palette(mode);
  const vars = cssVars(p, mode);
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(vars)) root.setProperty(k, v);
  store.set('paint', { mode, vars }); // lets index.html paint the right colors before the app loads
  const charts = () => {
    setTrendColors(p.up, p.down);
    setChartPalette(mode, {
      bg: p.chartBg, text: p.scaleText, grid: p.grid, border: p.border, crosshair: p.crosshair,
      label: mix(p.chartBg, p.text, dark(mode) ? 0.22 : 0.85), separator: p.border, strong: p.text, level: p.muted,
      preMarket: p.preMarket, afterHours: p.afterHours,
    }, { up: p.up, down: p.down, wickUp: p.wickUp, wickDown: p.wickDown, line: p.line, accent: p.accent });
    for (const fn of listeners) fn(p, mode);
  };
  clearTimeout(chartTimer);
  if (immediate) charts(); else chartTimer = setTimeout(charts, 120);
}
const dark = (mode) => mode === 'dark';

const listeners = new Set();
export const onAppearanceChange = (fn) => listeners.add(fn);

export function setPreset(id) {
  if (!PRESETS[id]) return;
  state = { preset: id, custom: { dark: {}, light: {} } };
  save();
  applyAppearance();
}

export function setColor(key, value, { live = false } = {}) {
  state.custom[currentMode()][key] = value.toUpperCase();
  save();
  applyAppearance({ immediate: !live });
}

export function resetColors() {
  state.custom[currentMode()] = {};
  save();
  applyAppearance();
}
