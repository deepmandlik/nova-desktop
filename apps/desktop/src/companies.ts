/** Names and plain facts for well-known symbols, plus the sample market data shown until a research source is connected. */
type Co = { name: string; kind: string; founded?: string; home?: string; money?: string; rivals?: string };
export const CO: Record<string, Co> = {
  VOO: { name: "Vanguard S&P 500 ETF", kind: "Fund · US large companies" }, QQQ: { name: "Invesco QQQ", kind: "Fund · Nasdaq 100" }, TQQQ: { name: "ProShares UltraPro QQQ", kind: "Fund · 3× Nasdaq 100" }, SPY: { name: "SPDR S&P 500 ETF", kind: "Fund · US large companies" },
  NVDA: { name: "NVIDIA", kind: "Chips", founded: "1993", home: "Santa Clara, California", money: "Chips that train and run AI, mostly sold to large data centres. Gaming cards come second.", rivals: "AMD, Broadcom, and chips its own customers design" },
  MSFT: { name: "Microsoft", kind: "Software", founded: "1975", home: "Redmond, Washington", money: "Azure cloud, Office subscriptions and Windows.", rivals: "Amazon, Google, Salesforce" },
  AAPL: { name: "Apple", kind: "Consumer tech", founded: "1976", home: "Cupertino, California", money: "The iPhone first, then services such as the App Store and iCloud.", rivals: "Samsung, Google, Xiaomi" },
  AVGO: { name: "Broadcom", kind: "Chips and software", home: "Palo Alto, California", money: "Networking and custom AI chips, plus business software from VMware.", rivals: "NVIDIA, Marvell, Cisco" },
  COST: { name: "Costco", kind: "Retail", founded: "1983", home: "Issaquah, Washington", money: "Goods at thin margins. Much of the profit comes from membership fees.", rivals: "Walmart, Amazon, BJ's" },
  LLY: { name: "Eli Lilly", kind: "Medicine", founded: "1876", home: "Indianapolis, Indiana", money: "Diabetes and weight-loss medicines, then cancer treatments.", rivals: "Novo Nordisk, Pfizer, Merck" },
  JPM: { name: "JPMorgan Chase", kind: "Bank", founded: "1799", home: "New York City", money: "Interest on loans, credit cards, and fees from investment banking.", rivals: "Bank of America, Goldman Sachs, Citi" },
  XOM: { name: "Exxon Mobil", kind: "Energy", founded: "1999 (merger)", home: "Spring, Texas", money: "Pumping and refining oil and gas, plus chemicals.", rivals: "Chevron, Shell, BP" },
  AMD: { name: "AMD", kind: "Chips", founded: "1969", home: "Santa Clara, California", money: "Processors for servers and PCs, and a growing AI chip line.", rivals: "NVIDIA, Intel" },
  GOOGL: { name: "Alphabet", kind: "Internet", founded: "1998", home: "Mountain View, California", money: "Search ads, then YouTube and Google Cloud.", rivals: "Microsoft, Meta, Amazon" },
  AMZN: { name: "Amazon", kind: "Internet retail and cloud", founded: "1994", home: "Seattle, Washington", money: "The store brings most sales. AWS cloud brings most profit.", rivals: "Walmart, Microsoft, Google" },
  META: { name: "Meta", kind: "Internet", founded: "2004", home: "Menlo Park, California", money: "Ads on Facebook and Instagram.", rivals: "TikTok, Google, Snap" },
  TSLA: { name: "Tesla", kind: "Cars and energy", founded: "2003", home: "Austin, Texas", money: "Electric cars, then batteries for homes and power grids.", rivals: "BYD, Ford, Volkswagen" },
  V: { name: "Visa", kind: "Payments", founded: "1958", home: "San Francisco, California", money: "A small fee on every card payment. It does not lend money.", rivals: "Mastercard, American Express" },
  MA: { name: "Mastercard", kind: "Payments", founded: "1966", home: "Purchase, New York", money: "A small fee on every card payment.", rivals: "Visa, American Express" },
  KO: { name: "Coca-Cola", kind: "Drinks", founded: "1886", home: "Atlanta, Georgia", money: "Selling syrup and brands to bottlers around the world.", rivals: "PepsiCo, Keurig Dr Pepper" },
  JNJ: { name: "Johnson & Johnson", kind: "Medicine", founded: "1886", home: "New Brunswick, New Jersey", money: "Medicines, then medical devices.", rivals: "Pfizer, Merck, Medtronic" },
  PG: { name: "Procter & Gamble", kind: "Household goods", founded: "1837", home: "Cincinnati, Ohio", money: "Everyday brands such as Tide, Pampers and Gillette.", rivals: "Unilever, Kimberly-Clark" },
  NFLX: { name: "Netflix", kind: "Streaming", founded: "1997", home: "Los Gatos, California", money: "Monthly subscriptions, with a growing ad plan.", rivals: "YouTube, Disney, Amazon" },
  ADBE: { name: "Adobe", kind: "Software", founded: "1982", home: "San Jose, California", money: "Subscriptions to Photoshop, Acrobat and marketing tools.", rivals: "Canva, Figma, Salesforce" },
  WMT: { name: "Walmart", kind: "Retail", founded: "1962", home: "Bentonville, Arkansas", money: "Groceries and everyday goods at large scale.", rivals: "Amazon, Costco, Target" },
};
/** The stock a chart question is about, such as "analyse Titan" or "support for AAPL". Null when it is not about a chart. */
export function chartStock(q: string): string | null {
  if (!/\b(analy[sz]e|analysis|technical|charts?|order blocks?|support|resistance)\b/i.test(q) || /\b(my|portfolio|limits?|risk)\b/i.test(q)) return null;
  const known = Object.keys(CO).find((s) => (s.length > 1 && new RegExp(`\\b${s}\\b`).test(q)) || q.toLowerCase().includes(CO[s].name.toLowerCase()));
  if (known) return known;
  const ticker = /\b[A-Z][A-Z&-]{1,11}(?:\.(?:NS|BO))?\b/.exec(q)?.[0];
  if (ticker) return ticker;
  const m = /\banaly[sz]e\s+(?:the\s+)?([\w&.' -]+?)(?:\s+(?:stock|share|chart|for me|please))*[?.!]*$/i.exec(q);
  return m && m[1].split(/\s+/).length <= 3 ? m[1] : null;
}
export const coName = (s: string) => CO[s]?.name ?? s;
export const isFund = (s: string, sector?: string | null) => sector === "ETF" || !!CO[s]?.kind.startsWith("Fund");

const LEVERAGED = new Set(["TQQQ", "SQQQ", "UPRO", "SPXL", "SOXL", "QLD", "SSO"]);
/** Holdings the per-stock limit is about. A plain index fund already holds many companies. */
export const oneCompany = (s: string, sector?: string | null) => LEVERAGED.has(s) || !isFund(s, sector);

/** Sample moves in percent over 1 month, 3 months and 1 year, until a price source is connected. */
const MOVES: Record<string, [number, number, number]> = { NVDA: [5.9, 14.5, 38.4], AAPL: [-3.4, -5.1, 6.2], LLY: [3.4, 11.2, 24.8], COST: [1.8, -2.4, 9.7], JPM: [2, 7.9, 21.3], AMD: [13.7, 9.8, -6.3], MSFT: [2.2, 5.4, 18.4], XOM: [-4.2, -7.8, -9.6], AVGO: [5.5, 16.1, 52.7], V: [1.9, 4.4, 15.2],
  MA: [2.4, 5.8, 17.9], GOOGL: [4.1, 12.6, 31.5], JNJ: [3.4, 2.7, 8.1], KO: [3.1, 1.9, 12.4], PG: [1.3, -1.8, -3.9], NKE: [-6.7, -11.3, -14.8], DIS: [-2.1, 3.6, 7.5], UNH: [-5.2, -8.9, -22.6], VOO: [1.4, 4.2, 14], SPY: [1.4, 4.2, 14], QQQ: [2.9, 7.1, 20.6], TQQQ: [8.4, 19.6, 48.9] };
export const change = (s: string, span: number) => { const m = MOVES[s]; if (m) return m[span]; const k = [...s].reduce((a, c) => a * 31 + c.charCodeAt(0), 7 + span * 97) % 997; return Math.round((k / 997 - 0.4) * [90, 200, 500][span]) / 10; };

/** Sample last prices for companies the user does not own. */
export const PRICE: Record<string, number> = { GOOGL: 192.4, AMZN: 221.6, META: 612.3, TSLA: 338.7, V: 312.5, MA: 528.9, KO: 68.4, JNJ: 158.2, PG: 171.8, NFLX: 905.1, ADBE: 446.2, WMT: 92.7 };

/** Sample dates, always a few days ahead so the demo stays sensible. */
export const EVENTS: { s: string; t: string; note: string; in: number }[] = [
  { s: "COST", t: "Costco reports earnings", note: "Watch membership growth", in: 2 }, { s: "VOO", t: "VOO pays its dividend", note: "Goes to your cash", in: 5 },
  { s: "", t: "US inflation report", note: "Can move the whole market", in: 7 }, { s: "JPM", t: "JPMorgan reports earnings", note: "First big bank each quarter", in: 12 },
  { s: "MSFT", t: "Microsoft reports earnings", note: "Watch cloud growth", in: 19 }, { s: "", t: "Fed decides on interest rates", note: "Higher rates weigh on growth stocks", in: 26 },
];
export const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
