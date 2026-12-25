// News panel: live headlines ranked by how much they're moving markets, for the US or another
// region (or the latest news on the active chart's symbol), plus the economic calendar and
// earnings for the countries the reader picks. Data comes from the server's /api/news and
// /api/calendar (lib/news.mjs, lib/calendar.mjs, lib/markets.mjs).

import { apiUrl, dataMode } from './env.js';
import { plainTicker } from './datafeed.js';
import { $, esc, store, fixed } from './util.js';
import { fmtCap } from './screener.js';
import { t, locale } from './i18n.js';
import { appZone, instantText } from './time-display.js';
import { logoHtml } from './nova/logos.js';
import { TONE, moodOf, toneOf } from './nova/mood.js';
import { byDay, dayOf, earningsDay, meaningOf, monthHtml, onePerCompany, say, shiftMonth } from './nova/month.js';

const NEWS_EVERY = 30000;
const CALENDAR_EVERY = 60000;

export const TOPICS = [['all', t('common.all')], ['stocks', t('news.topic.stocks')], ['earnings', t('news.topic.earnings')],
  ['economy', t('news.topic.economy')], ['crypto', t('news.topic.crypto')]];
const CAPS = [[1e9, '$1B+'], [2e9, '$2B+'], [1e10, '$10B+'], [1e11, '$100B+']];
export const REGIONS = [['world', t('news.region.world')], ['us', t('news.region.us')], ['gb', t('news.region.gb')], ['eu', t('news.region.eu')],
  ['asia', t('news.region.asia')], ['in', t('news.region.in')], ['ca', t('news.region.ca')], ['au', t('news.region.au')]];

// Calendar countries: these first in the picker; DEFAULT_COUNTRIES until the reader picks.
const MAJOR = ['US', 'EU', 'GB', 'DE', 'FR', 'IT', 'ES', 'NL', 'CH', 'SE', 'JP', 'CN', 'HK', 'KR', 'TW', 'IN', 'CA', 'AU', 'NZ', 'BR', 'MX'];
export const DEFAULT_COUNTRIES = ['US', 'EU', 'GB', 'DE', 'FR', 'IT', 'JP', 'CN', 'CA'];
const regionNames = (() => { try { return new Intl.DisplayNames([locale, 'en'], { type: 'region' }); } catch { return null; } })();
/** "GB" → "United Kingdom", "EU" → "Euro area" (in the UI language). */
export const countryName = (c) => (c === 'EU' ? t('news.euroArea') : (() => { try { return regionNames?.of(c) || c; } catch { return c; } })());
/** The short label shown in the calendar: ISO codes, except "UK". */
export const countryLabel = (c) => (c === 'GB' ? 'UK' : c);
/** Whether a country is picked (['*'] picks every one). */
export const inCountries = (c, list) => list.includes('*') || list.includes(c);
/** "All countries", "Japan", "US, EU, UK +6". */
export function countriesSummary(list) {
  if (list.includes('*')) return t('news.allCountries');
  if (!list.length) return t('news.noCountries');
  if (list.length === 1) return countryName(list[0]);
  return list.slice(0, 3).map(countryLabel).join(', ') + (list.length > 3 ? ` +${list.length - 3}` : '');
}

/** The symbol to ask for news about: "YAHOO:NVDA" → "NVDA", "BINANCE:BTCUSDT" → "BTC", "CRYPTOCAP:BTC.D" → none. */
export function newsSymbol(full) {
  if (!full) return '';
  const [src, raw = ''] = full.includes(':') ? full.split(':') : ['YAHOO', full];
  if (src === 'YAHOO') return raw.toUpperCase();
  if (src === 'CRYPTOCAP') return ''; // the whole crypto market (TOTAL, BTC.D…): no single coin's news
  if (src.toUpperCase() === 'FORMULA') return ''; // a formula of several symbols (#69): no news of its own
  return raw.toUpperCase().replace(/[-/]?(USDT|USDC|BUSD|FDUSD|USD|EUR|BTC)$/, '') || raw.toUpperCase();
}

/** "3m", "2h", "Mon 14:05" for older ones. */
export function ago(ts, now = Date.now() / 1000) {
  const s = Math.max(0, now - ts);
  if (s < 60) return t('news.ago.now');
  if (s < 3600) return t('news.ago.m', { n: Math.floor(s / 60) });
  if (s < 86400) return t('news.ago.h', { n: Math.floor(s / 3600) });
  return new Date(ts * 1000).toLocaleString(locale, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
}

/** "in 2h 14m", "in 3d 4h", "now". */
export function countdown(ts, now = Date.now() / 1000) {
  const s = ts - now;
  if (s <= 60) return t('news.in.now');
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? t('news.in.dh', { d, h }) : h ? t('news.in.hm', { h, m }) : t('news.in.m', { m });
}

/** Stories for a topic chip, hottest first or newest first. */
export function filterStories(stories, { topic = 'all', view = 'top' } = {}) {
  const list = stories.filter((s) => topic === 'all' || s.topics.includes(topic));
  return view === 'latest' ? [...list].sort((a, b) => b.t - a.t) : list;
}

const PCT_NAME = /MoM|YoY|QoQ|\bRate\b|\bInf\b|Inflation|Change|Utilization/i;
/** An economic value as shown: 0.2 → "0.2%" for rates and changes, 1250 → "1,250". */
export function fmtEcon(v, name = '') {
  if (v == null) return '—';
  const n = typeof v === 'number' ? v.toLocaleString(locale, { maximumFractionDigits: 6 }) : String(v);
  return PCT_NAME.test(name) ? `${n}%` : n;
}

const pct = (v) => (v == null ? '' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${fixed(Math.abs(v), Math.abs(v) >= 10 ? 1 : 2)}%`);
const cls = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : '');
const time = (ts) => new Date(ts * 1000).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
const TABS = [['news', 'News'], ['calendar', 'Economic calendar'], ['earnings', 'Earnings']];
const LEVELS = [[3, 'High only'], [2, 'High and medium'], [1, 'All']];
const LEVEL = { 3: 'High', 2: 'Medium', 1: 'Low' };
const level = (n, word = false) => `<span class="nw-lv t${n}"${word ? '' : ` title="${LEVEL[n]} importance"`}><i></i><i></i><i></i>${word ? LEVEL[n] : ''}</span>`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const ROOMY = 560; // the two calendars need more height than a list of headlines

export class NewsPanel {
  constructor({ onPick, getActiveSymbol, getWatchlist = () => [] }) {
    this.onPick = onPick;
    this.getActiveSymbol = getActiveSymbol;
    this.getWatchlist = getWatchlist;
    this.el = $('#news');
    this.body = $('#nw-body');
    this.news = null; // last /api/news (top stories)
    this.symbolNews = null; // last /api/news?symbol=
    this.cal = null; // the days around today, fresh every minute
    this.months = new Map(); // "2026-12" -> that whole month
    this.buzz = null;
    this.seen = null; // story ids already shown, to highlight new ones
    this.newsGen = 0; // so a slow response from an earlier request can't start a second refresh loop
    this.calGen = 0;
    this.company = null; // headlines about one company only
    const saved = store.get('news', {});
    this.state = { tab: 'news', view: 'top', topic: 'all', level: saved.keyOnly === false ? 1 : 2, minCap: 1e10, mine: false, mood: 'news', region: 'us', countries: DEFAULT_COUNTRIES, ...saved };
    if (!TABS.some(([id]) => id === this.state.tab)) this.state.tab = 'news';
    if (!LEVELS.some(([n]) => n === this.state.level)) this.state.level = 2;
    if (!REGIONS.some(([id]) => id === this.state.region)) this.state.region = 'us';
    if (!Array.isArray(this.state.countries)) this.state.countries = DEFAULT_COUNTRIES;
    this.day = dayOf(Date.now() / 1000);
    this.month = this.day.slice(0, 7);
    this.pickOpen = false; // the calendar's country list

    // Close the country list on a click outside it, or Escape.
    document.addEventListener('pointerdown', (e) => {
      if (this.pickOpen && !e.target.closest('.nw-pop, .nw-pick')) this.setPick(false);
    });
    this.el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.pickOpen) { e.stopPropagation(); this.setPick(false); } this.onKey(e); });

    this.el.querySelector('#nw-close').addEventListener('click', () => this.close());
    this.el.addEventListener('click', (e) => this.onClick(e));
    this.el.addEventListener('change', (e) => this.onChange(e));
    const handle = this.el.querySelector('.ed-resize');
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const move = (ev) => this.setHeight(window.innerHeight - ev.clientY - 28);
      const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.dispatchEvent(new Event('resize')); };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
    this.setHeight(store.get('newsHeight', 400), false);
  }

  get isOpen() { return !this.el.hidden; }

  setHeight(h, save = true) {
    const height = Math.round(Math.max(220, Math.min(window.innerHeight * 0.85, h)));
    this.el.style.height = `${height}px`;
    this.height = height;
    if (save) store.set('newsHeight', height);
  }

  save() { const { cal, keyOnly, ...keep } = this.state; store.set('news', keep); }

  get symbol() { return newsSymbol(this.getActiveSymbol?.()); }

  async open() {
    this.el.hidden = false;
    document.body.classList.add('news-open');
    this.showTab(this.state.tab);
    if ((await dataMode()) !== 'server') {
      this.offline = true;
      this.body.innerHTML = `<div class="st-empty"><b>${t('news.desktopOnly')}</b>
        <span>${t('news.desktopOnlyBody')}</span></div>`;
      return;
    }
    this.loadNews();
    this.loadCalendar();
    // Keep "in 2h 14m" and "5m ago" current between refreshes.
    clearInterval(this.clock);
    this.clock = setInterval(() => this.renderClock(), 15000);
  }

  close() {
    this.el.hidden = true;
    document.body.classList.remove('news-open');
    clearTimeout(this.newsTimer);
    clearTimeout(this.calTimer);
    clearInterval(this.clock);
    this.newsGen++;
    this.calGen++;
    this.pickOpen = false;
    window.dispatchEvent(new Event('resize'));
  }

  toggle() { if (this.isOpen) this.close(); else this.open(); }

  showTab(tab) {
    this.state.tab = tab;
    this.save();
    this.pickOpen = false;
    this.el.querySelector('#nw-tabs').innerHTML = TABS.map(([id, label]) => `<button role="tab" data-nw-tab="${id}" class="${id === tab ? 'on' : ''}" aria-selected="${id === tab}">${label}</button>`).join('');
    const own = store.get('newsHeight', 400);
    this.setHeight(tab === 'news' ? own : Math.max(own, Math.min(ROOMY, window.innerHeight * 0.66)), false);
    window.dispatchEvent(new Event('resize'));
    if (this.offline) return;
    this.body.innerHTML = '';
    this.toDay = true;
    if (tab !== 'news') this.loadMonth();
    this.render();
  }

  /** Called when the active chart changes: the symbol tab follows it. */
  syncSymbol() {
    if (!this.isOpen || (!this.news && !this.symbolNews)) return;
    const sym = this.symbol;
    if (sym === this.renderedSymbol) return;
    if (this.state.view === 'symbol') { this.symbolNews = null; this.loadNews(); }
    this.render();
  }

  async get(path) {
    const r = await fetch(apiUrl(path));
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  }

  async loadNews() {
    clearTimeout(this.newsTimer);
    const gen = ++this.newsGen;
    const sym = this.state.view === 'symbol' ? this.symbol : '';
    try {
      const j = await this.get(`api/news?${sym ? `symbol=${encodeURIComponent(sym)}` : `region=${encodeURIComponent(this.state.region)}`}`);
      if (gen !== this.newsGen) return;
      if (sym) this.symbolNews = j;
      else this.news = j;
      this.error = null;
    } catch (e) {
      if (gen !== this.newsGen) return;
      this.error = e.message;
    }
    if (!this.isOpen) return;
    if (this.state.tab === 'news') this.render();
    this.newsTimer = setTimeout(() => this.loadNews(), NEWS_EVERY);
  }

  async loadBuzz() {
    if (this.buzz && Date.now() - this.buzz.at < 600000) return;
    try { this.buzz = { ...(await this.get('api/nova/buzz')), at: Date.now() }; } catch { this.buzz = { rows: [], failed: true, at: Date.now() - 570000 }; }
    if (this.isOpen && this.state.tab === 'news') this.render();
  }

  async loadCalendar() {
    clearTimeout(this.calTimer);
    const gen = ++this.calGen;
    try {
      const j = await this.get('api/calendar');
      if (gen !== this.calGen) return;
      this.cal = j;
    } catch {
      if (gen !== this.calGen) return;
    }
    if (!this.isOpen) return;
    if (this.state.tab !== 'news') this.render();
    this.calTimer = setTimeout(() => this.loadCalendar(), CALENDAR_EVERY);
  }

  async loadMonth(month = this.month) {
    const have = this.months.get(month);
    if (have && !have.error && Date.now() - have.at < 600000) return;
    if (have?.loading) return;
    this.months.set(month, { ...(have || {}), loading: true, error: null });
    let next;
    try { next = { ...(await this.get(`api/calendar?month=${month}`)), at: Date.now() }; } catch (e) { next = { ...(have || {}), at: 0, error: e.message }; }
    this.months.set(month, next);
    if (this.isOpen && this.state.tab !== 'news' && month === this.month) this.render();
  }

  /** The shown month's events, with the fresher days around today laid over it. */
  events(kind) {
    const m = this.months.get(this.month)?.[kind], near = this.cal?.[kind];
    const key = kind === 'econ' ? (e) => `${e.c}|${e.name}|${e.period}|${e.tbc ? '' : e.t}` : (e) => `${e.s}|${earningsDay(e)}`;
    const out = new Map();
    for (const e of [...(m || []), ...(near || [])]) out.set(key(e), e);
    return m || near ? [...out.values()].sort((a, b) => a.t - b.t) : null;
  }

  onChange(e) {
    const f = e.target.dataset.f;
    if (f === 'minCap') { this.state.minCap = Number(e.target.value); this.save(); this.render(); }
    if (f === 'mine') { this.state.mine = e.target.checked; this.save(); this.render(); }
    if (f === 'region') {
      this.state.region = e.target.value;
      this.save();
      this.news = null; // a different set of headlines
      this.seen = null;
      this.company = null;
      this.render();
      this.loadNews();
    }
    const cc = e.target.dataset.cc;
    if (cc) {
      const all = this.calCountries().map(([c]) => c);
      let list = this.state.countries.includes('*') ? all : [...this.state.countries];
      list = e.target.checked ? [...new Set([...list, cc])] : list.filter((c) => c !== cc);
      this.state.countries = list;
      this.save();
      this.render();
    }
  }

  setPick(open) { this.pickOpen = open; this.render(); }

  /** Countries in the calendar data: [[code, count in the current tab]], major economies first. */
  calCountries() {
    const [econ, earn] = [this.events('econ') || [], this.events('earnings') || []];
    const counts = new Map();
    for (const e of this.state.tab === 'calendar' ? econ : earn) counts.set(e.c, (counts.get(e.c) || 0) + 1);
    for (const e of [...econ, ...earn]) if (!counts.has(e.c)) counts.set(e.c, 0);
    const rank = (x) => { const i = MAJOR.indexOf(x); return i < 0 ? 1000 : i; };
    return [...counts].sort((a, b) => rank(a[0]) - rank(b[0]) || countryName(a[0]).localeCompare(countryName(b[0])));
  }

  goDay(day, focus = false) {
    if (day.slice(0, 7) !== this.month) this.toDay = true;
    this.day = day;
    if (day.slice(0, 7) !== this.month) { this.month = day.slice(0, 7); this.loadMonth(); }
    this.render();
    if (focus) this.body.querySelector(`[data-day="${day}"]`)?.focus();
  }

  /** Arrow keys walk through the days of a month. */
  onKey(e) {
    const day = e.target.closest?.('[data-day]')?.dataset.day;
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!day || !by) return;
    e.preventDefault();
    e.stopPropagation();
    this.goDay(new Date(Date.parse(`${day}T00:00:00Z`) + by * 86400e3).toISOString().slice(0, 10), true);
  }

  onClick(e) {
    const on = (sel) => e.target.closest(sel);
    const tab = on('[data-nw-tab]');
    if (tab) { this.showTab(tab.dataset.nwTab); return; }
    const tk = on('[data-full]');
    if (tk) { e.preventDefault(); this.onPick(tk.dataset.full); return; }
    const view = on('[data-view]');
    if (view) {
      this.state.view = view.dataset.view;
      this.company = null;
      this.save();
      if (this.state.view === 'symbol') this.symbolNews = null;
      this.render();
      this.loadNews();
      return;
    }
    const topic = on('[data-topic]');
    if (topic) { this.state.topic = topic.dataset.topic; this.company = null; this.save(); this.render(); return; }
    const mood = on('[data-mood]');
    if (mood) { this.state.mood = mood.dataset.mood; this.save(); this.render(); return; }
    const co = on('[data-co]');
    if (co) { this.company = this.company === co.dataset.co ? null : co.dataset.co || null; this.render(); return; }
    const lv = on('[data-level]');
    if (lv) { this.state.level = Number(lv.dataset.level); this.save(); this.render(); return; }
    const day = on('[data-day]');
    if (day) { this.goDay(day.dataset.day, true); return; }
    const mo = on('[data-month]')?.dataset.month;
    if (mo) {
      const today = dayOf(Date.now() / 1000);
      if (mo === 'today') this.goDay(today);
      else { const m = shiftMonth(this.month, Number(mo)); this.goDay(m === today.slice(0, 7) ? today : `${m}-01`); }
      this.body.querySelector(`[data-month="${mo}"]`)?.focus();
      return;
    }
    if (on('.nw-pick')) { this.setPick(!this.pickOpen); return; }
    const set = on('[data-ccset]');
    if (set) {
      this.state.countries = { major: DEFAULT_COUNTRIES, all: ['*'], us: ['US'] }[set.dataset.ccset] || DEFAULT_COUNTRIES;
      this.save();
      this.render();
    }
  }

  chip(s, quotes) {
    const q = quotes?.[s];
    const full = q?.full || `YAHOO:${s}`;
    const move = q?.c != null ? `<b class="${cls(q.c)}">${q.session === 'pre' ? t('news.chipPre', { pct: pct(q.c) }) : pct(q.c)}</b>` : '';
    return `<button class="nw-tk" data-full="${esc(full)}" title="${esc(t('news.openChart', { symbol: plainTicker(s) }))}">${esc(plainTicker(s))}${move}</button>`;
  }

  render() {
    if (!this.isOpen || this.offline) return;
    // Redrawing must not lose the reader's place in a list.
    const keep = [...this.body.querySelectorAll('[data-keep]')].map((x) => [x.dataset.keep, x.scrollTop]);
    if (this.state.tab === 'news') this.renderNews();
    else this.renderMonth();
    for (const [k, top] of keep) { const x = this.body.querySelector(`[data-keep="${k}"]`); if (x) x.scrollTop = top; }
    // Open a month at the chosen day's week.
    const day = this.toDay && this.body.querySelector('.mo-day[aria-selected=true]'), wrap = day && day.closest('.mo-wrap');
    if (wrap) { this.toDay = false; const row = day.closest('.mo-row'); wrap.scrollTop = Math.max(0, row.offsetTop + row.offsetHeight + 24 - wrap.clientHeight); }
  }

  renderNews() {
    const st = this.state;
    const sym = this.symbol;
    this.renderedSymbol = sym;
    const symbolView = st.view === 'symbol';
    const data = symbolView ? this.symbolNews : this.news;
    let stories = data ? filterStories(data.stories, symbolView ? { view: 'latest' } : st) : [];
    const mood = moodOf(stories);
    if (this.company) stories = stories.filter((s) => s.tickers.includes(this.company));
    const counts = Object.fromEntries(TOPICS.map(([id]) => [id, this.news ? filterStories(this.news.stories, { topic: id }).length : 0]));
    const fresh = new Set();
    if (!symbolView && this.news) {
      const ids = this.news.stories.map((s) => s.id);
      if (this.seen) for (const id of ids) if (!this.seen.has(id)) fresh.add(id);
      this.seen = new Set([...(this.seen || []), ...ids]);
    }
    const now = Date.now() / 1000;
    const row = (s) => {
      const also = s.sources.slice(1).map((x) => `${x.source}: ${x.title}`).join('\n');
      const flag = s.breaking ? `<span class="nw-flag breaking">${t('news.breaking')}</span>` : s.hot ? `<span class="nw-flag hot">${t('news.hot')}</span>` : '';
      const tone = toneOf(s.title);
      return `<div class="nw-row${s.hot && !symbolView ? ' hot' : ''}${fresh.has(s.id) ? ' fresh' : ''}">
        <span class="nw-time" data-t="${s.t}" title="${esc(new Date(s.t * 1000).toLocaleString(locale))}">${ago(s.t, now)}</span>
        <div class="nw-main">
          <a class="nw-title" href="${/^https?:\/\//.test(s.link) ? esc(s.link) : '#'}" target="_blank" rel="noopener noreferrer" title="${esc(t('news.openArticle'))}">${symbolView ? '' : flag}${esc(s.title)}</a>
          <div class="nw-meta">${tone ? `<span class="nw-tone ${tone > 0 ? 'good' : 'bad'}"><i></i>${TONE[tone]}</span>` : ''}<span class="nw-src">${esc(s.source)}</span>${s.sources.length > 1 ? `<span class="nw-more" title="${esc(also)}">${t('news.moreSources', { n: s.sources.length - 1 })}</span>` : ''}${s.tickers.map((tk) => this.chip(tk, data.quotes)).join('')}</div>
        </div>
      </div>`;
    };
    const updated = data ? instantText(data.updated, appZone(), locale) : '';
    const sourcesNote = data && !symbolView ? `${t('news.sourcesNote', { ok: data.feeds.ok, total: data.feeds.total })} ` : '';
    let list;
    if (!data) list = `<div class="st-empty"><b>${this.error ? t('news.loadError') : t('common.loading')}</b><span>${esc(this.error || '')}</span></div>`;
    else if (!stories.length) list = `<div class="st-empty"><b>${t('news.empty')}</b><span>${symbolView ? esc(t('news.emptySymbol', { symbol: plainTicker(sym) })) : t('news.emptyTopic')}</span></div>`;
    else list = stories.slice(0, 150).map(row).join('');
    this.body.innerHTML = `<div class="nw-feed">
      <div class="nw-tools">
        <div class="nw-seg" role="group" aria-label="Which headlines">
          <button data-view="top" class="${st.view === 'top' ? 'on' : ''}" title="${esc(t('news.topTitle'))}">${t('news.top')}</button>
          <button data-view="latest" class="${st.view === 'latest' ? 'on' : ''}" title="${esc(t('news.latestTitle'))}">${t('news.latest')}</button>
          <button data-view="symbol" class="${symbolView ? 'on' : ''}" title="${esc(t('news.symbolTitle'))}"${sym ? '' : ' disabled'}>${esc(plainTicker(sym) || t('common.symbol'))}</button>
        </div>
        ${symbolView ? '' : `<div class="nw-topics">${TOPICS.map(([id, label]) => `<button data-topic="${id}" class="${st.topic === id ? 'on' : ''}">${label}<span>${counts[id]}</span></button>`).join('')}</div>`}
        <span class="spacer"></span>
        ${symbolView ? '' : `<select class="select" data-f="region" aria-label="${esc(t('news.regionLabel'))}" title="${esc(t('news.regionTitle'))}">${REGIONS.map(([id, label]) => `<option value="${id}"${st.region === id ? ' selected' : ''}>${label}</option>`).join('')}</select>`}
        <span class="muted nw-updated" title="${esc(sourcesNote + t('news.refreshNote'))}">${this.error && data ? `${t('news.offline')} · ` : ''}${updated ? t('news.updated', { time: updated }) : ''}</span>
      </div>
      ${this.company ? `<div class="nw-only"><span>Only headlines about <b>${esc(plainTicker(this.company))}</b></span><button class="link-btn" data-co="">Show all</button><button class="link-btn" data-full="${esc(this.fullOf(this.company, data))}">Open chart</button></div>` : ''}
      <div class="nw-list" data-keep="news" tabindex="-1">${list}</div>
    </div>
    <aside class="nw-side" data-keep="mood" aria-label="Mood by company">${this.moodHtml(mood, data)}</aside>`;
    if (st.mood === 'reddit') this.loadBuzz();
  }

  fullOf(s, data) { return data?.quotes?.[s]?.full || `YAHOO:${s}`; }

  /** The bars beside the headlines: good and bad news per company, or how much Reddit talks about each. */
  moodHtml({ all, companies }, data) {
    const reddit = this.state.mood === 'reddit';
    const head = `<div class="nw-seg" role="group" aria-label="What the bars show"><button data-mood="news" class="${reddit ? '' : 'on'}">News mood</button><button data-mood="reddit" class="${reddit ? 'on' : ''}">Reddit talk</button></div>`;
    if (reddit) {
      const rows = this.buzz?.rows || [], top = rows[0]?.count || 1;
      const change = (r) => { if (!r.before) return 'new today'; const c = Math.round(((r.count - r.before) / r.before) * 100); return c ? `${c > 0 ? 'up' : 'down'} ${Math.abs(c)}% from yesterday` : 'same as yesterday'; };
      const max = Math.max(top, ...rows.map((r) => r.count));
      return `${head}<p class="nw-hint">How often each company was named on Reddit in the last 24 hours. Busy does not mean good.</p>
        ${!this.buzz ? `<div class="st-empty"><b>${t('common.loading')}</b></div>` : !rows.length ? '<div class="st-empty"><b>Reddit counts are not available right now</b><span>Nova tries again in a moment.</span></div>'
    : rows.map((r) => `<button class="nw-co" data-full="YAHOO:${esc(r.s)}" title="Open the ${esc(plainTicker(r.s))} chart">${logoHtml(`YAHOO:${r.s}`, r.n)}<span class="nw-co-t"><b>${esc(plainTicker(r.s))}</b><small>${esc(r.n)}</small></span><span class="nw-co-n">${r.count}</span>
          <span class="nw-bar"><i class="talk" style="width:${((r.count / max) * 100).toFixed(1)}%"></i></span><small class="nw-co-s">${plural(r.count, 'mention')}, ${change(r)}</small></button>`).join('')}
        ${rows.length ? '<p class="nw-hint">Counted by ApeWisdom. Tickers that are also everyday words are left out.</p>' : ''}`;
    }
    const total = all.good + all.flat + all.bad;
    if (!total) return `${head}<div class="st-empty"><b>${data ? 'No headlines to read yet' : t('common.loading')}</b></div>`;
    const parts = (c, whole) => ['good', 'flat', 'bad'].filter((k) => c[k]).map((k) => `<i class="${k}" style="width:${((c[k] / whole) * 100).toFixed(1)}%"></i>`).join('');
    const say3 = (c) => [c.good && `${c.good} good`, c.flat && `${c.flat} neutral`, c.bad && `${c.bad} bad`].filter(Boolean).join(', ');
    const max = companies[0]?.n || 1;
    return `${head}<div class="nw-all"><span>All ${plural(total, 'headline')}</span><span class="nw-bar tall">${parts(all, total)}</span>
        <span class="nw-key"><span><i class="good"></i>${all.good} good</span><span><i class="flat"></i>${all.flat} neutral</span><span><i class="bad"></i>${all.bad} bad</span></span></div>
      ${companies.length ? companies.map((c) => { const q = data.quotes?.[c.s]; return `<button class="nw-co${this.company === c.s ? ' on' : ''}" data-co="${esc(c.s)}" aria-pressed="${this.company === c.s}" title="Show only headlines about ${esc(plainTicker(c.s))}">${logoHtml(this.fullOf(c.s, data))}<span class="nw-co-t"><b>${esc(plainTicker(c.s))}</b></span><span class="nw-co-n ${cls(q?.c)}">${q?.c != null ? pct(q.c) : ''}</span>
        <span class="nw-bar">${parts(c, max)}</span><small class="nw-co-s">${say3(c)}</small></button>`; }).join('') : '<div class="st-empty"><b>No company is named in these headlines</b></div>'}
      <p class="nw-hint">Read from the words in each headline, so it can be wrong. It is not a view on the share price.</p>`;
  }

  // --- the two calendars -------------------------------------------------------------------------

  renderMonth() {
    const st = this.state, econ = st.tab === 'calendar', now = Date.now() / 1000, today = dayOf(now);
    const kept = this.months.get(this.month), raw = this.events(econ ? 'econ' : 'earnings');
    const mine = new Set(this.getWatchlist());
    const near = (raw || []).filter((e) => inCountries(e.c, st.countries));
    const items = (econ || !raw ? near : onePerCompany(near)).filter((e) => ( (econ ? e.tier >= st.level : st.mine ? mine.has(`YAHOO:${e.s}`) : (e.m || 0) >= st.minCap)));
    const days = byDay(items, econ ? (e) => (e.tbc ? dayOf(e.t, 'UTC') : dayOf(e.t)) : earningsDay);
    for (const d of Object.values(days)) d.sort(econ ? (a, b) => b.tier - a.tier || a.t - b.t : (a, b) => mine.has(`YAHOO:${b.s}`) - mine.has(`YAHOO:${a.s}`) || (b.m || 0) - (a.m || 0));
    const many = st.countries.length !== 1 || st.countries[0] === '*';
    const cell = econ
      ? (list) => `<span class="mo-list">${list.slice(0, 3).map((e) => `<span class="mo-ev t${e.tier}${e.t < now ? ' past' : ''}">${level(e.tier)}<span>${many ? `<em>${esc(countryLabel(e.c))}</em> ` : ''}${esc(e.name)}</span></span>`).join('')}</span>${list.length > 3 ? `<span class="mo-more">+${list.length - 3} more</span>` : ''}`
      : (list) => `<span class="mo-cos">${list.slice(0, 4).map((e) => `<span class="mo-co${mine.has(`YAHOO:${e.s}`) ? ' mine' : ''}">${logoHtml(`YAHOO:${e.s}`, e.n)}<span>${esc(e.s.split('.')[0])}</span></span>`).join('')}</span>${list.length > 4 ? `<span class="mo-more">+${list.length - 4} more</span>` : ''}`;
    const count = econ ? (l) => (l.length ? `${plural(l.length, 'release')}, ${l.filter((e) => e.tier === 3).length} high importance` : 'no releases') : (l) => (l.length ? `${plural(l.length, 'company', 'companies')} reporting` : 'no reports');

    // The next release, and the next high-impact one if that's a different event.
    const ahead = econ ? items.filter((e) => e.t > now - 60 && e.actual == null && !e.tbc) : [];
    const soon = ahead[0], big = ahead.find((e) => e.tier === 3);
    const part = (e, label) => `<button class="nw-next-item" data-next="${e.t}" data-day="${dayOf(e.t)}" title="${esc(t('news.nextTitle', { country: countryName(e.c), event: e.name, time: new Date(e.t * 1000).toLocaleString(locale, { weekday: 'short', hour: '2-digit', minute: '2-digit' }) }))}">${label} <span class="nw-count">${countdown(e.t, now)}</span> <b>${e.c === 'US' ? '' : `${esc(countryLabel(e.c))} `}${esc(e.name)}</b></button>`;
    const next = soon ? `<div class="nw-next">${part(soon, t('news.next'))}${big && big !== soon ? part(big, t('news.highImpact')) : ''}</div>` : '';

    const wait = !raw ? (kept?.error ? `<div class="st-empty"><b>${t('news.calError')}</b><span>${esc(kept.error)}</span></div>` : `<div class="st-empty"><b>${t('news.calLoading')}</b></div>`) : '';
    this.body.innerHTML = `<div class="nw-month">
      <div class="nw-tools">
        <div class="mo-nav"><button class="tb-btn" data-month="-1" aria-label="Previous month" title="Previous month">‹</button><b>${esc(say(`${this.month}-01`, { month: 'long', year: 'numeric' }))}</b><button class="tb-btn" data-month="1" aria-label="Next month" title="Next month">›</button><button class="tb-btn mo-today" data-month="today">Today</button></div>
        ${kept?.loading && raw ? '<span class="muted">Loading the whole month</span>' : kept?.error && raw ? '<span class="muted">Only the days around today could load</span>' : ''}
        <span class="spacer"></span>
        ${econ ? `<div class="nw-seg" role="group" aria-label="Importance">${LEVELS.map(([n, label]) => `<button data-level="${n}" class="${st.level === n ? 'on' : ''}" aria-pressed="${st.level === n}">${label}</button>`).join('')}</div>`
    : `<label class="nw-check"><input type="checkbox" data-f="mine"${st.mine ? ' checked' : ''}> My watchlist only</label><select class="select" data-f="minCap" aria-label="${esc(t('news.marketCap'))}"${st.mine ? ' disabled' : ''}>${CAPS.map(([v, l]) => `<option value="${v}"${st.minCap === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`}
        <button class="nw-pick${this.pickOpen ? ' on' : ''}" aria-expanded="${this.pickOpen}" title="${esc(t('news.countriesTitle'))}">${esc(countriesSummary(st.countries))} <span aria-hidden="true">▾</span></button>
      </div>
      ${next}
      <div class="mo-wrap" data-keep="month">${wait || monthHtml({ month: this.month, days, picked: this.day, today, cell, count })}</div>
      ${this.pickHtml()}
    </div>
    <aside class="nw-side" data-keep="${this.day}" aria-label="The chosen day">${raw ? this.dayHtml(econ, days, now, mine) : ''}</aside>`;
  }

  /** The chosen day; when it is empty, the next day that has something. */
  dayHtml(econ, days, now, mine) {
    const show = (day) => (econ ? this.dayEcon(days[day] || [], now, day) : this.dayEarnings(days[day] || [], mine, day));
    const next = days[this.day]?.length ? null : Object.keys(days).sort().find((d) => d > this.day);
    return show(this.day) + (next ? `<div class="dy-next"><span>Next</span>${show(next)}</div>` : '');
  }

  dayHead(line, day) { return `<div class="dy-head"><h3>${esc(say(day, { weekday: 'long', day: 'numeric', month: 'long' }))}</h3><p>${line}</p></div>`; }

  dayEcon(list, now, day) {
    const high = list.filter((e) => e.tier === 3).length;
    const row = (e) => {
      const why = e.tier >= 2 ? meaningOf(e.name) : '';
      const num3 = [['Actual', e.actual], [t('news.forecast'), e.forecast], [t('news.previous'), e.prior]];
      return `<div class="dy-ev t${e.tier}${e.t < now && !e.tbc ? ' past' : ''}">
        <div class="dy-top"><b>${e.tbc ? 'Time not set' : time(e.t)}</b><span title="${esc(countryName(e.c))}">${esc(countryName(e.c))}</span>${level(e.tier, true)}</div>
        <div class="dy-name">${esc(e.name)}${e.period ? ` <span class="muted">${esc(e.period)}</span>` : ''}</div>
        ${why ? `<p>${why}</p>` : ''}
        ${e.fed ? `<p>${e.sep ? 'Comes with new forecasts, then a press conference.' : 'A press conference follows.'}</p>` : `<div class="dy-num">${num3.map(([k, v]) => `<span>${k}<b>${fmtEcon(v, e.name)}</b></span>`).join('')}</div>`}
      </div>`;
    };
    const sorted = [...list].sort((a, b) => (a.tbc ? 1 : 0) - (b.tbc ? 1 : 0) || a.t - b.t);
    return `${this.dayHead(list.length ? `${plural(list.length, 'release')}${high ? `, ${high} of high importance` : ''}. Times are yours.` : 'Nothing planned with these filters.', day)}${sorted.map(row).join('')}`;
  }

  dayEarnings(list, mine, day) {
    const row = (e) => `<button class="dy-co" data-full="YAHOO:${esc(e.s)}" title="${esc(t('news.openChart', { symbol: plainTicker(e.s) }))}">
        ${logoHtml(`YAHOO:${e.s}`, e.n)}<span class="dy-co-t"><b>${esc(plainTicker(e.s))}</b>${mine.has(`YAHOO:${e.s}`) ? '<em>On your watchlist</em>' : ''}<small>${esc(e.n)}</small></span><span class="muted">${fmtCap(e.m)}</span>
        <span class="dy-num"><span>Expected<b>${e.est ?? '—'}</b></span><span>Reported<b>${e.act ?? '—'}</b></span><span>Surprise<b class="${e.act != null ? cls(e.surprise) : ''}">${e.act != null && e.surprise != null ? pct(e.surprise) : '—'}</b></span></span>
      </button>`;
    const group = (name, l) => (l.length ? `<h4>${name}</h4>${l.map(row).join('')}` : '');
    return `${this.dayHead(list.length ? `${plural(list.length, 'company reports', 'companies report')}. Profit per share, in each company's own currency.` : 'No reports with these filters.', day)}
      ${group(t('news.beforeOpen'), list.filter((e) => e.when === 'bmo'))}${group(t('news.afterClose'), list.filter((e) => e.when === 'amc'))}${group('Time not set', list.filter((e) => !e.when))}`;
  }

  pickHtml() {
    if (!this.pickOpen) return '';
    const st = this.state, countries = this.calCountries();
    const row = ([cc, n]) => `<label class="nw-pop-row"><input type="checkbox" data-cc="${esc(cc)}"${inCountries(cc, st.countries) ? ' checked' : ''}>
      <span class="nw-cc">${esc(countryLabel(cc))}</span><span class="nw-pop-name">${esc(countryName(cc))}</span><span class="muted">${n || ''}</span></label>`;
    const majors = countries.filter(([cc]) => MAJOR.includes(cc));
    const others = countries.filter(([cc]) => !MAJOR.includes(cc));
    return `<div class="nw-pop" role="dialog" aria-label="${esc(t('news.countriesLabel'))}">
        <div class="nw-pop-sets"><button data-ccset="major">${t('news.setMajor')}</button><button data-ccset="us">${t('news.setUs')}</button><button data-ccset="all">${t('common.all')}</button></div>
        <div class="nw-pop-list" data-keep="pop">${countries.length ? `<div class="nw-pop-head">${t('news.majorEconomies')}</div>${majors.map(row).join('')}${others.length ? `<div class="nw-pop-head">${t('news.moreCountries')}</div>${others.map(row).join('')}` : ''}` : `<div class="nw-pop-head">${t('common.loading')}</div>`}</div>
      </div>`;
  }

  renderClock() {
    const now = Date.now() / 1000;
    this.body.querySelectorAll('.nw-time[data-t]').forEach((el) => { el.textContent = ago(Number(el.dataset.t), now); });
    this.body.querySelectorAll('.nw-next-item[data-next]').forEach((el) => { el.querySelector('.nw-count').textContent = countdown(Number(el.dataset.next), now); });
  }
}
