// Round company logos for search, the watchlist and the markets list. The best known ones ship with Nova;
// the others come through Nova's own server (lib/nova-data.mjs), which keeps them on this Mac.
import { parseSymbol, displayTicker } from '../datafeed.js';
import { isServerMode, apiUrl } from '../env.js';
import { esc, store } from '../util.js';

const OWN = new Set('AAPL ABBV ADBE AMD AMZN ARM ASML AVGO BA BAC CAT COIN COST CRM CSCO CVX DIS GE GOOGL HD HOOD IBM INTC JNJ JPM KO LLY MA MCD META MRK MSFT MU NFLX NKE NVDA ORCL PEP PFE PG PLTR QCOM QQQ SBUX SHOP SMCI TQQQ TSLA TSM UBER UNH V VOO WMT XOM'.split(' '));
const DARK = new Set('AAPL AMZN PLTR V UNH DIS NKE ABBV BA CAT IBM UBER ASML INTC'.split(' '));
const looks = new Map(); // address -> 'full' | 'dark' | 'light' | 'none'

/** The name a logo is filed under, or null (indices, currencies, futures). */
export function logoKey(source, ticker) {
  const s = String(ticker || '').toUpperCase();
  if (source === 'YAHOO') {
    const coin = /^([A-Z0-9]{2,10})-USD$/.exec(s);
    if (coin) return `${coin[1]}USD`;
    return /^[A-Z0-9][A-Z0-9&-]{0,14}(\.[A-Z]{1,3})?$/.test(s) && !s.includes('&') ? s : null;
  }
  if (source === 'VCI' || source === 'CRYPTOCAP') return null;
  const base = /^([A-Z0-9]+?)[-_/]?(USDT|USDC|USD|EUR|BTC|ETH|FDUSD)([-.]?(P|PERP|SWAP))?$/.exec(s);
  return base ? `${base[1].replace(/^1000+/, '')}USD` : null;
}

/** Whether a picture fills its square, or is a light or a dark shape on nothing (RGBA pixels, w by w). */
export function lookOf(px, w) {
  const at = (x, y) => (y * w + x) * 4, edge = [at(1, 1), at(w - 2, 1), at(1, w - 2), at(w - 2, w - 2)];
  if (edge.every((i) => px[i + 3] > 200)) return 'full';
  let sum = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 128) { sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; n++; }
  return n && sum / n > 200 ? 'dark' : 'light';
}

export const logosShown = () => store.get('logos', true) !== false;
export const setLogosShown = (on) => store.set('logos', !!on);

export function logoHtml(full, name = '') {
  const { source, ticker } = parseSymbol(full), shown = displayTicker(full);
  const letter = (shown || name).replace(/[^\p{L}\p{N}]/gu, '').slice(0, 1).toUpperCase() || '#';
  const own = source === 'YAHOO' ? (ticker === 'GOOG' ? 'GOOGL' : ticker) : '';
  const key = logoKey(source, ticker);
  const src = OWN.has(own) ? `logos/${own}.png` : key && isServerMode() && logosShown() ? apiUrl(`api/nova/logo?s=${encodeURIComponent(key)}`) : '';
  if (src && OWN.has(own)) looks.set(src, DARK.has(own) ? 'dark' : 'light');
  const look = looks.get(src);
  let hue = 0; for (const c of shown) hue = (hue * 31 + c.charCodeAt(0)) % 360;
  return `<span class="co-logo${look && look !== 'none' ? ` ok ${look}` : ''}" style="--h:${hue}" aria-hidden="true"><i>${esc(letter)}</i>${src && look !== 'none' ? `<img src="${esc(src)}" alt="" decoding="async">` : ''}</span>`;
}

if (typeof document !== 'undefined') {
  document.addEventListener('load', (e) => {
    const img = e.target, box = img.tagName === 'IMG' && img.closest('.co-logo');
    if (!box || box.classList.contains('ok')) return;
    const src = img.getAttribute('src');
    if (!looks.has(src)) {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 24;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, 24, 24);
        looks.set(src, lookOf(g.getImageData(0, 0, 24, 24).data, 24));
      } catch { looks.set(src, 'light'); }
    }
    box.classList.add('ok', looks.get(src));
  }, true);
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img.tagName !== 'IMG' || !img.closest('.co-logo')) return;
    looks.set(img.getAttribute('src'), 'none'); // the letter stays
    img.remove();
  }, true);
}
