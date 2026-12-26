import { CSSProperties } from "react";
import { CometArt } from "./Comet";
import "../nova.css";

export type Act = "hello" | "stroll" | "look" | "point" | "think" | "coin" | "hide" | "guard" | "party";
const LABEL: Record<Act, string> = { hello: "Nova hopping and waving hello", stroll: "Nova hopping along the cards", look: "Nova looking around", point: "Nova pointing at something for you", think: "Nova thinking",
  coin: "Nova tossing a coin", hide: "Nova covering both eyes", guard: "Nova holding a shield", party: "Nova jumping for joy" };
const PAPER: [number, number, string, number][] = [[18, 50, "#FFB066", 0], [48, 26, "#E0A93B", .7], [82, 40, "#2F6BD8", 1.5], [140, 30, "#D9634F", .35], [172, 46, "#FFB066", 1.1], [204, 28, "#E0A93B", 1.9], [4, 20, "#D9634F", 2.3], [118, 16, "#3E5C8A", 2.7]];
/** Nova, the one and only character. Each page picks one move. `big` puts the words in a bubble above, otherwise they sit to the left. */
export function Nova({ act = "look", size = 220, say = "", big = false, dx = 120 }: { act?: Act; size?: number; say?: string; big?: boolean; dx?: number }) {
  const h = Math.round(size * 240 / 220), lift = act === "party" ? 78 : act === "guard" ? 42 : 14;
  const mood = act === "think" ? "think" : act === "party" || act === "coin" ? "happy" : "";
  const bubble = (t: string, c: string) => <div className={"bub big " + c} style={{ marginBottom: lift }}><div>{t}</div></div>;
  return (
    <div className={"nvb " + act} style={{ width: size, height: h, "--dx": `${dx}px` } as CSSProperties}>
      <div className="in"><div className="tx" style={{ position: "relative" }}>
        {act === "hello" && say && <>{bubble("Hey! Over here!", "b1")}{bubble("I read the market, so you can relax.", "b2")}{bubble(say, "b3 keep")}</>}
        {act !== "hello" && say && (big ? bubble(say, "keep") : <div className={"bub small b0" + (act === "stroll" ? "" : " keep")}>{say}</div>)}
        <svg width={size} height={h} viewBox="0 0 220 240" role="img" aria-label={LABEL[act]}>
          <ellipse className="sh" cx="110" cy="226" rx="56" ry="8" opacity="0.12" />
          {act === "party" && PAPER.map(([x, y, c, t]) => <g key={x} transform={`translate(${x} ${y})`}><rect className="cf" width="9" height="13" rx="2" fill={c} style={{ animationDelay: `-${t}s`, transformBox: "fill-box", transformOrigin: "center" }} /></g>)}
          <g className="jy"><g className="spin"><g className="sq">
            <g transform="translate(12 28) scale(1.6)"><CometArt mood={mood} /></g>
            {act === "think" && <><circle className="dot" cx="190" cy="110" r="5" fill="#FFB066" /><circle className="dot d2" cx="204" cy="92" r="6.500" fill="#FFB066" /></>}
            {act === "guard" && <g className="shield"><path d="M150 136 L182 148 V172 C182 192 168 204 150 210 C132 204 118 192 118 172 V148z" fill="#2962D9" stroke="#FFFFFF" strokeWidth="4" strokeLinejoin="round" /><path d="M137 172l9 9 18-19" fill="none" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></g>}
          </g></g></g>
        </svg>
      </div></div>
    </div>);
}

const PAPERS = Array.from({ length: 70 }, (_, i) => ({ left: `${(i * 61.8 % 100).toFixed(1)}%`, animationDelay: `${(i * 37 % 100 / 100).toFixed(2)}s`, background: ["#FFB066", "#E0A93B", "#2F6BD8", "#D9634F", "#3E9C8A"][i % 5] }));
/** Paper falling over the whole window, once. */
export function Papers() {
  return <div className="papers" aria-hidden="true">{PAPERS.map((s, i) => <i key={i} style={s} />)}</div>;
}

/** Nova standing on the top edge of the first card. Put it right before the page area. `x` is how far along, in percent. */
export function Stand({ act = "look", size = 70, x = 55, say, dx = 0, drop = 0 }: { act?: Act; size?: number; x?: number; say?: string; dx?: number; drop?: number }) {
  return <div className="stand" aria-hidden="true"><div style={{ left: `${x}%`, bottom: -20 - drop }}><Nova act={act} size={size} say={say} dx={dx} /></div></div>;
}
