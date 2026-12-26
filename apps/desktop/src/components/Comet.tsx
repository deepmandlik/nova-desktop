export type Mood = "" | "listen" | "think" | "happy";
const INK = "#1B1530";
const eyes = (x1: number, x2: number, y: number, rx: number, ry: number) => <>{[x1, x2].map((x) => <g key={x}><ellipse className="ceye" cx={x} cy={y} rx={rx} ry={ry} fill={INK} style={{ transformOrigin: `${x}px ${y}px` }} /><circle cx={x + 1.8} cy={y - 2.6} r="1.9" fill="#fff" /></g>)}</>;

/** The drawing of Nova the comet, for a 120 by 120 view. */
export function CometArt({ mood = "" }: { mood?: Mood }) {
  return <>
    <path d="M110 10C86 11 64 19 45 31A40.500 40.500 0 1 0 89 78C99 58 107 35 110 10z" fill="#FF7A2B" stroke="#FF7A2B" strokeWidth="4" strokeLinejoin="round" />
    <path d="M100 20C84 23 70 29 60 36C71 41 80 50 84 61C92 48 97 34 100 20z" fill="#FFB066" />
    {mood === "happy" ? <><path d="M31 69q7-9 14 0M55 69q7-9 14 0" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" /><path d="M41 78q9 14 18 0z" fill={INK} stroke={INK} strokeWidth="2" strokeLinejoin="round" /></>
      : mood === "listen" ? <>{eyes(38, 62, 66, 7, 9)}<ellipse cx="50" cy="86" rx="5" ry="4" fill={INK} /></>
      : mood === "think" ? <>{eyes(41, 65, 62, 5.5, 7)}<path d="M45 84h11" stroke={INK} strokeWidth="3.500" strokeLinecap="round" /></>
      : <>{eyes(38, 62, 68, 5.5, 7.5)}<path d="M43 81Q50 88 57 81" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" /></>}
    <circle cx="27" cy="80" r="4.500" fill="#FFC79A" /><circle cx="73" cy="80" r="4.500" fill="#FFC79A" />
  </>;
}
export const Comet = ({ size, mood }: { size: number; mood?: Mood }) => <svg className="comet" width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Nova"><CometArt mood={mood} /></svg>;

/** The app's logo: the comet on a white tile. */
export const Logo = ({ size = 30 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" style={{ display: "block", flexShrink: 0 }}>
  <rect x="1.500" y="1.500" width="117" height="117" rx="31" fill="#FFFFFF" stroke="#DADDE3" vectorEffect="non-scaling-stroke" /><g transform="translate(13.500 14.500) scale(.79)"><CometArt /></g></svg>;
