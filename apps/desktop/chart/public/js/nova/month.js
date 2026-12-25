// A month on one page: the days, and what the News panel puts in them.
import { esc } from '../util.js';
import { locale } from '../i18n.js';

const two = (n) => String(n).padStart(2, '0');
/** "2026-12-25" of a time: this computer's date, or the date in `zone`. */
export function dayOf(ts, zone) {
  if (!zone) { const d = new Date(ts * 1000); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; }
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts * 1000));
}
/** The day a company reports, by its own market's date. Midnight UTC means Yahoo knows the day but not the hour. */
export const earningsDay = (e) => dayOf(e.t, e.t % 86400 === 0 ? 'UTC' : e.c === 'US' || e.c === 'CA' ? 'America/New_York' : 'UTC');

/** One line per company and day: a company listed in two countries keeps its US listing, or the larger one. */
export function onePerCompany(items) {
  const name = (e) => String(e.n || e.s).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\b(incorporated|inc|corporation|corp|company|co|limited|ltd|plc|ord|class [a-c]|holdings?|group|the|adr|ads)\b/g, '').replace(/\s+/g, ' ').trim() || e.s;
  const best = new Map();
  for (const e of items) {
    const k = `${earningsDay(e)}|${name(e)}`, had = best.get(k);
    if (!had || (e.c === 'US') > (had.c === 'US') || ((e.c === 'US') === (had.c === 'US') && (e.m || 0) > (had.m || 0))) best.set(k, e);
  }
  return [...best.values()];
}

export function shiftMonth(month, by) {
  const [y, m] = month.split('-').map(Number), d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}`;
}
/** The days a month's page shows: whole weeks, from Monday. */
export function daysOf(month) {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)), lead = (first.getUTCDay() + 6) % 7, count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: Math.ceil((lead + count) / 7) * 7 }, (_, i) => new Date(Date.UTC(y, m - 1, 1 - lead + i)).toISOString().slice(0, 10));
}
export const say = (day, opts) => new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { timeZone: 'UTC', ...opts });

/** Lists by day: { "2026-12-25": [...] }. */
export function byDay(items, keyOf) {
  const out = {};
  for (const e of items) (out[keyOf(e)] ||= []).push(e);
  return out;
}

/** cell(items, day) gives the inside of a day; count(items) its spoken summary. */
export function monthHtml({ month, days, picked, today, cell, count }) {
  const all = daysOf(month);
  return `<div class="mo" role="grid" aria-label="${esc(say(`${month}-01`, { month: 'long', year: 'numeric' }))}">
    <div class="mo-week" role="row">${all.slice(0, 7).map((d) => `<span role="columnheader">${esc(say(d, { weekday: 'short' }))}</span>`).join('')}</div>
    ${Array.from({ length: all.length / 7 }, (_, w) => `<div class="mo-row" role="row">${all.slice(w * 7, w * 7 + 7).map((d, i) => {
    const list = days[d] || [];
    return `<button type="button" role="gridcell" data-day="${d}" class="mo-day${d.slice(0, 7) === month ? '' : ' out'}${d === today ? ' today' : ''}${i > 4 ? ' end' : ''}" aria-selected="${d === picked}" aria-label="${esc(`${say(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${count(list)}`)}"><b>${Number(d.slice(8))}</b>${cell(list, d)}</button>`;
  }).join('')}</div>`).join('')}
  </div>`;
}

/** One plain sentence on the releases that move markets most. */
const MEANS = [
  [/interest rate|rate decision|bank rate|refinancing|fomc|fed funds/i, 'What borrowing costs. A surprise here moves almost every market.'],
  [/ex (?:fresh )?food|\bcore\b.*(cpi|pce|hicp)|(cpi|pce|hicp).*\bcore\b/i, 'How fast prices rise, leaving out what jumps around most, such as food or energy.'],
  [/\bcpi\b|consumer price|\bpce price|\bhicp\b|inflation/i, 'How fast prices rise for shoppers. Higher than expected often means rates stay high.'],
  [/\bppi\b|producer price/i, 'How fast prices rise for companies. Often shows up in shops later.'],
  [/payrolls/i, 'How many jobs were added last month.'],
  [/unemployment|jobless/i, 'How many people are out of work.'],
  [/\bgdp\b/i, 'How fast the whole economy grew.'],
  [/retail sales/i, 'How much people spent in shops.'],
  [/\bpmi\b|\bism\b/i, 'How busy companies say they are. Above 50 means growing.'],
  [/confidence|sentiment|climate/i, 'How people or companies feel about the months ahead.'],
];
export const meaningOf = (name) => MEANS.find(([re]) => re.test(name))?.[1] || '';
