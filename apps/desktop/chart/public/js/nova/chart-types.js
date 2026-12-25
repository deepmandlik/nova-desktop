// The chart type button: one small icon that opens the list of types.
const S = 'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"';
const wick = 'M8 3v4M8 17v4M16 5v3M16 15v4', PATHS = {
  candles: `<path d="${wick}" ${S}/><rect x="5.5" y="7" width="5" height="10" rx=".8" fill="currentColor"/><rect x="13.5" y="8" width="5" height="7" rx=".8" ${S}/>`,
  hollow: `<path d="${wick}" ${S}/><rect x="5.5" y="7" width="5" height="10" rx=".8" ${S}/><rect x="13.5" y="8" width="5" height="7" rx=".8" ${S}/>`,
  heikin: `<path d="M5 14v6M12 9v8M19 3v8" ${S}/><rect x="3" y="15" width="4" height="4" fill="currentColor"/><rect x="10" y="10" width="4" height="5" fill="currentColor"/><rect x="17" y="4" width="4" height="5" fill="currentColor"/>`,
  bars: `<path d="M8 4v16M8 8H4.5M8 16h3.5M17 6v12M17 9h-3M17 14h3" ${S}/>`,
  line: `<path d="M3 17l5-6 4 3 8-9" ${S}/>`,
  linemarkers: `<path d="M4 17l5-6 5 3 6-8" ${S}/><g fill="currentColor"><circle cx="4" cy="17" r="2"/><circle cx="9" cy="11" r="2"/><circle cx="14" cy="14" r="2"/><circle cx="20" cy="6" r="2"/></g>`,
  stepline: `<path d="M3 18h5v-6h5V8h4V5h4" ${S}/>`,
  area: `<path d="M3 16l5-6 4 3 9-8v15H3z" fill="currentColor" opacity=".28"/><path d="M3 16l5-6 4 3 9-8" ${S}/>`,
  baseline: `<path d="M3 12h18" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2 2.5"/><path d="M3 16l4-8 5 9 4-10 5 6" ${S}/>`,
  columns: `<path d="M5 20v-7M10 20V9M15 20v-9M20 20V4" fill="none" stroke="currentColor" stroke-width="3"/>`,
};
export const typeIcon = (id) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">${PATHS[id] || PATHS.candles}</svg>`;
