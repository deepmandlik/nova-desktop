// The tone of a headline, read from its words: good, bad or neither. It is a word count, not an opinion:
// it says how the news about a company sounds, never what its share price will do.

const words = (s) => s.trim().split(/\s+/).join('|');
const GOOD = new RegExp(`\\b(${words(`
  beats? beating tops? topped topping surges? surged surging soars? soared soaring jumps? jumped jumping rall(?:y|ies|ied|ying) climbs? climbed climbing
  gains? gained gaining rises? rose rising wins won winning skyrockets? skyrocketed skyrocketing upgrades? upgraded raises? raised boosts? boosted boosting record-high outperforms? outperformed
  strong stronger strongest profitable breakthrough approval approved approves expands? expanded expanding rebounds? rebounded recovers? recovered recovery
  bullish upbeat optimis(?:m|tic) exceeds? exceeded buyback doubles? doubled triples? tripled accelerates? accelerated lifts? lifted advances? advanced
  milestone partnership undervalued outpaces? outpaced`)})\\b`, 'gi');
const BAD = new RegExp(`\\b(${words(`
  miss(?:es|ed)? falls? fell falling drops? dropped dropping plunges? plunged plunging sinks? sank sinking slumps? slumped slumping tumbles? tumbled tumbling
  slides? slid sliding declines? declined declining loss(?:es)? loses? lost losing downgrades? downgraded cuts? cutting slashes slashed layoffs? lawsuits? sued sues
  probes? probed investigations? investigated fraud recalls? recalled warns? warned warning weak weaker weakest weakness bearish crash(?:es|ed)? selloff sell-off
  bankruptcy bankrupt halts? halted delays? delayed fines? fined ban(?:s|ned)? fears? worr(?:y|ies|ied) risks? slows? slowed slowdown struggles? struggled
  disappoints? disappointed disappointing underperforms? underperformed overvalued breach hacked shortage tariffs? plummets? plummeted erases? erased concerns?`)})\\b`, 'gi');
// Phrases whose words would mislead when counted one by one.
const TURNS = [
  [/\b(narrow(?:s|ed|er)?|smaller|cuts?|reduc(?:es|ed)|trims?) (?:[\w']+ ){0,3}loss(?:es)?\b/gi, ' upgraded '],
  [/\b(rate|price|tax|cost)s? cuts?\b/gi, ' '], [/\bcuts? (?:interest )?(?:rates?|costs?)\b/gi, ' '], [/\b(cuts?|lowers?|slashes|trims?) (?:its |the )?(?:\w+ )?(outlook|forecast|guidance|dividend|target)\b/gi, ' downgraded '],
  [/\b(raises?|lifts?|hikes?|boosts?) (?:its |the )?(?:\w+ )?(outlook|forecast|guidance|dividend|target)\b/gi, ' upgraded '],
  [/\b(unemployment|jobless claims|inflation|costs|deficit|debt)(?: rate)? (rises?|rose|jumps?|jumped|climbs?|climbed|surges?|surged|soars?|soared)\b/gi, ' warned '],
  [/\b(unemployment|jobless claims|inflation|costs|deficit|debt)(?: rate)? (falls?|fell|drops?|dropped|declines?|declined|slows?|slowed)\b/gi, ' gained '],
  [/\b(raises?|raised) \$/gi, ' $'], [/\brisk[- ]on\b/gi, ' gained '], [/\brisk[- ]free\b/gi, ' '], [/\brecord (?:low|loss)\b/gi, ' plunged '], [/\brecord\b/gi, ' gained '],
  [/\b52-week high\b|\btrading (?:higher|up)\b/gi, ' gained '], [/\b52-week low\b|\btrading (?:lower|down)\b/gi, ' plunged '],
  [/\bstop[- ]loss\b/gi, ' '], [/\bshort interest\b/gi, ' '],
];
const NOT = /\b(?:not|no|never|fails? to|failed to|isn't|won't|doesn't|unlikely to|despite|without)\s+(?:\w+\s+)?$/i;

/** 1 good, -1 bad, 0 neither (or both at once). */
export function toneOf(title) {
  let s = ` ${String(title || '').replace(/[’‘]/g, "'")} `;
  for (const [re, as] of TURNS) s = s.replace(re, as);
  let score = 0;
  for (const [re, side] of [[GOOD, 1], [BAD, -1]]) for (const m of s.matchAll(re)) score += NOT.test(s.slice(0, m.index)) ? -side : side;
  return Math.sign(score);
}

export const TONE = { 1: 'Good news', 0: 'Neutral', '-1': 'Bad news' };

/** Good, neutral and bad headlines per company, the most written about first. */
export function moodOf(stories, max = 12) {
  const by = new Map(), all = { good: 0, flat: 0, bad: 0 };
  for (const s of stories || []) {
    const side = { 1: 'good', 0: 'flat', '-1': 'bad' }[toneOf(s.title)];
    all[side]++;
    for (const id of new Set(s.tickers)) {
      const c = by.get(id) || { s: id, good: 0, flat: 0, bad: 0, n: 0, last: 0 };
      c[side]++; c.n++; c.last = Math.max(c.last, s.t || 0);
      by.set(id, c);
    }
  }
  return { all, companies: [...by.values()].sort((a, b) => b.n - a.n || (b.good + b.bad) - (a.good + a.bad) || b.last - a.last).slice(0, max) };
}
