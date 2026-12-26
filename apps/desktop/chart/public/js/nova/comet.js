// Nova the comet, the same drawing as in the app (src/components/Comet.tsx), for a 120 by 120 view.
const INK = '#1B1530';
const eyes = (x1, x2, y, rx, ry) => [x1, x2].map((x) => `<g><ellipse class="ceye" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${INK}" style="transform-origin:${x}px ${y}px"/><circle cx="${x + 1.8}" cy="${y - 2.6}" r="1.9" fill="#fff"/></g>`).join('');
const FACE = {
  listen: `${eyes(38, 62, 66, 7, 9)}<ellipse cx="50" cy="86" rx="5" ry="4" fill="${INK}"/>`,
  think: `${eyes(41, 65, 62, 5.5, 7)}<path d="M45 84h11" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`,
  '': `${eyes(38, 62, 68, 5.5, 7.5)}<path d="M43 81Q50 88 57 81" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
};
/** flip: the tail points up and to the left, so its tip can touch what Nova draws. */
export const comet = (size, mood = '', flip = false) => `<svg class="comet" viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true"><g${flip ? ' transform="translate(120 0) scale(-1 1)"' : ''}>
  <path d="M110 10C86 11 64 19 45 31A40.500 40.500 0 1 0 89 78C99 58 107 35 110 10z" fill="#FF7A2B" stroke="#FF7A2B" stroke-width="4" stroke-linejoin="round"/><path d="M100 20C84 23 70 29 60 36C71 41 80 50 84 61C92 48 97 34 100 20z" fill="#FFB066"/>${FACE[mood]}<circle cx="27" cy="80" r="4.500" fill="#FFC79A"/><circle cx="73" cy="80" r="4.500" fill="#FFC79A"/></g></svg>`;
