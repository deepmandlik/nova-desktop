import { CSSProperties } from "react";
import "../nova.css";

export type Act = "hello" | "stroll" | "look" | "point" | "think" | "coin" | "hide" | "guard" | "party";
const LABEL: Record<Act, string> = { hello: "Nova hopping and waving hello", stroll: "Nova hopping along the cards", look: "Nova looking around", point: "Nova pointing at something for you", think: "Nova thinking",
  coin: "Nova tossing a coin", hide: "Nova covering both eyes", guard: "Nova holding a shield", party: "Nova jumping for joy" };
const PAPER: [number, number, string, number][] = [[18, 50, "#8FE0CF", 0], [48, 26, "#E0A93B", .7], [82, 40, "#7A5AC8", 1.5], [140, 30, "#D9634F", .35], [172, 46, "#8FE0CF", 1.1], [204, 28, "#E0A93B", 1.9], [4, 20, "#D9634F", 2.3], [118, 16, "#3E5C8A", 2.7]];
const SKIN = "#F2AE82", DARK = "#1F2A2E";

/** Nova, the one and only character. Each page picks one move. `big` puts the words in a bubble above, otherwise they sit to the left. */
export function Nova({ act = "look", size = 220, say = "", big = false, dx = 120 }: { act?: Act; size?: number; say?: string; big?: boolean; dx?: number }) {
  const h = Math.round(size * 240 / 220), lift = act === "party" ? 78 : act === "guard" ? 42 : 14;
  const mouth = act === "think" ? "M104 144 Q110 152 116 144 Q110 137 104 144" : act === "guard" ? "M102 130 L118 130" : act === "party" ? "M94 140 Q110 162 126 140" : "M98 142 Q110 154 122 142";
  const eye = act === "guard" ? 11.5 : 15;
  const arm = <path className="ar" d="M182 140 Q205 160 196 184" fill="none" stroke={SKIN} strokeWidth="13" strokeLinecap="round" />;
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
            <g className="ant"><path d="M110 56 Q114 40 106 26" fill="none" stroke="#E8946B" strokeWidth="5" strokeLinecap="round" /><g className="bulb"><circle cx="105" cy="22" r="10" fill="#FF8A65" /><circle cx="101" cy="18" r="3.5" fill="#fff" opacity="0.7" /></g></g>
            <path className="al" d="M38 140 Q15 160 24 184" fill="none" stroke={SKIN} strokeWidth="13" strokeLinecap="round" />
            {act !== "think" && arm}
            <ellipse cx="88" cy="206" rx="17" ry="9" fill={SKIN} /><ellipse cx="132" cy="206" rx="17" ry="9" fill={SKIN} />
            <path d="M110 52 C162 52 190 90 190 138 C190 184 158 208 110 208 C62 208 30 184 30 138 C30 90 58 52 110 52z" fill="#FFC9A3" />
            <ellipse cx="110" cy="166" rx="46" ry="30" fill="#FFE6D2" />
            <g className="face"><g className="eye"><ellipse cx="86" cy="120" rx="13" ry={eye} fill={DARK} /><ellipse cx="134" cy="120" rx="13" ry={eye} fill={DARK} /><circle cx="90" cy="114" r="4.5" fill="#fff" /><circle cx="138" cy="114" r="4.5" fill="#fff" /></g>
              <path className="smile" d={mouth} fill="none" stroke={DARK} strokeWidth="4" strokeLinecap="round" />
              <g className="mv" opacity="0"><ellipse className="mo" cx="110" cy="146" rx="10" ry="9" fill="#7A2E2A" style={{ opacity: 1 }} /></g>
              <circle cx="64" cy="142" r="9" fill="#FF8F8F" opacity="0.75" /><circle cx="156" cy="142" r="9" fill="#FF8F8F" opacity="0.75" /></g>
            {act === "think" && <>{arm}<circle className="dot" cx="176" cy="52" r="5" fill="#8FE0CF" /><circle className="dot d2" cx="193" cy="40" r="6.5" fill="#8FE0CF" /><circle className="dot d3" cx="212" cy="26" r="8" fill="#8FE0CF" /></>}
            {act === "hide" && <><g className="hand"><circle cx="84" cy="120" r="21" fill={SKIN} /><path d="M38 150 Q46 122 72 122" fill="none" stroke={SKIN} strokeWidth="13" strokeLinecap="round" /></g>
              <g className="hand h2"><circle cx="136" cy="120" r="21" fill={SKIN} /><path d="M182 150 Q174 122 148 122" fill="none" stroke={SKIN} strokeWidth="13" strokeLinecap="round" /></g></>}
            {act === "coin" && <g className="money"><g className="flip"><circle cx="206" cy="118" r="15" fill="#E0A93B" /><circle cx="206" cy="118" r="10" fill="none" stroke="#FFE9B8" strokeWidth="2.5" /></g></g>}
            {act === "guard" && <g className="shield"><path d="M110 136 L142 148 V172 C142 192 128 204 110 210 C92 204 78 192 78 172 V148z" fill="#0E4A43" stroke="#8FE0CF" strokeWidth="4" strokeLinejoin="round" /><path d="M97 172l9 9 18-19" fill="none" stroke="#8FE0CF" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></g>}
          </g></g></g>
        </svg>
      </div></div>
    </div>);
}

const PAPERS = Array.from({ length: 70 }, (_, i) => ({ left: `${(i * 61.8 % 100).toFixed(1)}%`, animationDelay: `${(i * 37 % 100 / 100).toFixed(2)}s`, background: ["#8FE0CF", "#E0A93B", "#7A5AC8", "#D9634F", "#3E9C8A"][i % 5] }));
/** Paper falling over the whole window, once. */
export function Papers() {
  return <div className="papers" aria-hidden="true">{PAPERS.map((s, i) => <i key={i} style={s} />)}</div>;
}

/** Nova standing on the top edge of the first card. Put it right before the page area. `x` is how far along, in percent. */
export function Stand({ act = "look", size = 70, x = 55, say, dx = 0, drop = 0 }: { act?: Act; size?: number; x?: number; say?: string; dx?: number; drop?: number }) {
  return <div className="stand" aria-hidden="true"><div style={{ left: `${x}%`, bottom: -20 - drop }}><Nova act={act} size={size} say={say} dx={dx} /></div></div>;
}
