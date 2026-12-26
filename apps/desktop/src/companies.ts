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
const tk = (s: string) => s.replace(/^[A-Z]+:/, "").replace(/\.(NS|BO)$/, "");
export const coName = (s: string) => CO[s]?.name ?? s;
/** The short name people use: "NVIDIA" for "NVIDIA Corporation". */
export const plainName = (s: string, long?: string) => (coName(tk(s)) !== tk(s) ? coName(tk(s)) : (long ?? tk(s)).replace(/,? (Inc|Incorporated|Corporation|Corp|Limited|Ltd|Company|Co|plc|N\.V|S\.A|Holdings)\b\.?.*$/i, ""));
export const isFund = (s: string, sector?: string | null) => sector === "ETF" || !!CO[s]?.kind.startsWith("Fund");

const LEVERAGED = new Set(["TQQQ", "SQQQ", "UPRO", "SPXL", "SOXL", "QLD", "SSO"]);
/** Holdings the per-stock limit is about. A plain index fund already holds many companies. */
export const oneCompany = (s: string, sector?: string | null) => LEVERAGED.has(s) || !isFund(s, sector);

export const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
