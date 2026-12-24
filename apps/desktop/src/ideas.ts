import { Plan, Plans, planTitle, usd } from "./api";
import { coName } from "./companies";

/** What each analyst says about an idea. Strategy and risk are worked out from the user's real book and limits.
 *  Chart, news and social are sample notes for the sample ideas, because no such source is connected yet. */
export type Voice = 1 | 0 | -1; // for the idea, neutral, against it
export type View = { who: Who; v: Voice; h: string; p: string; from: string };
export type Turn = { who: Who; t: string };
export type Who = "Strategy" | "Chart" | "News" | "Social" | "Risk";
export const ICON: Record<Who, string> = { Strategy: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5", Chart: "M3 17l6-6 4 4 8-8M15 7h6v6", News: "M5 4h14v16H5zM9 9h6M9 13h6M9 17h3", Social: "M4 5h16v11H10l-5 4v-4H4z", Risk: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" };

const p1 = (n: number) => `${n.toFixed(1)}%`;
const sg = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}%`;
export const ideaTitle = (c: Plan) => planTitle(c).replace(c.symbol, coName(c.symbol));

type Note = [Voice, string, string];
type Sample = { chart: Note; news: Note; social: Note; pro: Turn[]; con: Turn[] };
const SAMPLE: Record<string, Sample> = {
  c_seed0: { chart: [1, "It broke above its 20-day high", "And 1.8 times the usual number of shares were traded that day."], news: [1, "No surprises coming soon", "The next earnings report is still weeks away."], social: [0, "More talk than usual", "Interest is growing, but it can fade quickly. It gets little weight."],
    pro: [{ who: "Chart", t: "It broke above its 20-day high, with 1.8 times the usual shares traded." }, { who: "News", t: "No earnings report soon, so the move has time to work." }], con: [{ who: "Social", t: "Everyone is talking about it now. You may be late." }, { who: "Risk", t: "You would hold even more technology." }] },
  c_seed1: { chart: [0, "The price still looks strong", "That is why you keep part of it."], news: [0, "No bad news", "Nothing in the news asks you to sell. This is only about size."], social: [0, "People still like it", "The mood is good, but that is no reason to hold too much of it."],
    pro: [], con: [{ who: "Chart", t: "The price still looks strong. You may miss some of the next rise." }, { who: "News", t: "There is no bad news. Nothing forces you to sell today." }, { who: "Social", t: "People still like the stock." }] },
  c_seed2: { chart: [0, "No clear signal yet", "The chart alone does not say buy or stay away."], news: [1, "It beat its forecast", "AMD earned more than expected and raised its outlook."], social: [0, "People are excited", "There is a lot of happy talk. That often comes after the easy gains."],
    pro: [{ who: "News", t: "AMD beat its forecast and raised its outlook." }, { who: "Social", t: "People are excited, and that can push the price up." }], con: [{ who: "Chart", t: "The price has already moved since the report, so the easy part may be over." }] },
  c_seed3: { chart: [0, "The price still looks strong", "That is why you keep some of it."], news: [0, "No bad news", "Nothing in the news asks you to sell. This is only about size."], social: [0, "People still like it", "The mood is good, but that is no reason to hold too much of it."],
    pro: [], con: [{ who: "Chart", t: "The price still looks strong. You may miss some of the next rise." }, { who: "News", t: "There is no bad news. Nothing forces you to sell today." }, { who: "Social", t: "Many people still expect it to rise." }] },
  c_seed4: { chart: [1, "It lost its speed", "The price rose at first, then stopped before the goal."], news: [0, "Nothing new to wait for", "There is no fresh news that changes the picture."], social: [-1, "Many fans expect a rise", "People online are still hopeful. Hope alone is not a reason to stay."],
    pro: [{ who: "Chart", t: "It stopped short of its goal, and the push behind it is gone." }], con: [{ who: "Social", t: "Many people online still expect it to rise." }, { who: "News", t: "There is no bad news either. It could still turn." }, { who: "Chart", t: "You are leaving before it reached the goal." }] },
};

export const record = (c: Plan) => {
  const s = c.nova.strategy;
  return s.win != null && s.n ? `${s.win}% of ${s.n} sample trades won, ${sg(s.avg ?? 0)} on average.` : s.avg != null && s.n ? `${s.n} sample buys so far, ${sg(s.avg)} on average.` : "";
};

export function views(c: Plan, d: Plans): View[] {
  const n = c.nova, s = n.strategy, x = SAMPLE[c.id], lim = d.position_limit, [w0, w1] = n.impact.position, settled = c.status !== "new" && c.status !== "skipped";
  const bad = n.points.filter((q) => !q.ok && !/not proven/.test(q.text));
  const strategy: View = { who: "Strategy", from: s.id === "limit" ? `Rule: your ${lim}% limit` : `Strategy: ${s.name}`, ...(
    s.id === "limit" ? { v: 1 as Voice, h: "Your own rule says sell some", p: `You said no single holding should pass ${lim}% of your money.` }
      : s.trust == null ? { v: 0 as Voice, h: "A one-off idea", p: "It does not come from a strategy with a track record." }
        : s.trust < 2 ? { v: -1 as Voice, h: (s.avg ?? 0) < 0 ? "This signal loses money so far" : "This signal is not proven", p: record(c) || s.rule }
          : c.side === "sell" ? { v: 1 as Voice, h: "The rule that bought it says leave", p: s.rule }
            : { v: 1 as Voice, h: "A signal with a good record", p: record(c) || s.rule }) };
  const risk: View = { who: "Risk", from: "From: your safety limits", ...(
    settled ? { v: 0 as Voice, h: "Already done", p: `${coName(c.symbol)} is ${p1(w0)} of your money now.` }
      : bad.length ? { v: -1 as Voice, h: "It breaks a limit", p: bad[0].text }
        : n.wait ? { v: 0 as Voice, h: "It fits after the sales", p: "One of your limits has no room until the suggested sales are done." }
          : c.side === "buy" ? { v: 1 as Voice, h: "It fits your limits", p: `It would be ${p1(w1)} of your money, and your limit is ${lim}%.` }
            : w0 > lim ? { v: 1 as Voice, h: "Too much in one stock", p: `It is ${p1(w0)} of your money. One bad day would hurt more than it should.` }
              : { v: 0 as Voice, h: "It is inside your limits", p: `It is ${p1(w0)} of your money.` }) };
  const note = (who: Who, a: Note | undefined, from: string, none: string): View => a ? { who, v: a[0], h: a[1], p: a[2], from: `${from} (sample)` } : { who, v: 0, h: "Nothing to read yet", p: none, from: "Not connected" };
  return [strategy, note("Chart", x?.chart, "From: price chart", "Nova has no live prices yet."), note("News", x?.news, "From: news", "Nova has no news source yet."), note("Social", x?.social, "From: public posts", "Nova does not read public posts yet."), risk];
}

export const tally = (v: View[]) => { const n = (k: Voice) => v.filter((x) => x.v === k).length; return `${n(1)} agree${n(-1) ? `, ${n(-1)} against` : ""}`; };

export function debate(c: Plan, d: Plans) {
  const n = c.nova, x = SAMPLE[c.id], v = views(c, d), go = n.verdict === "do", [w0, w1] = n.impact.position;
  const own: Turn[] = [], against: Turn[] = [];
  for (const k of [v[0], v[4]]) (k.v < 0 ? against : k.v > 0 ? own : []).push({ who: k.who, t: k.who === "Strategy" && c.side === "buy" ? `${k.h}: ${k.p}` : k.p });
  if (c.side === "trim" && c.status === "new") own.push({ who: "Risk", t: `After the sale it is ${p1(w1)}. You still gain if it keeps rising.` });
  if (c.side === "buy" && n.risk != null) against.push({ who: "Strategy", t: `It can fail. Then you lose about ${usd(n.risk)}.` });
  const pro = [...(x?.pro ?? c.reasons.slice(0, 2).map((t) => ({ who: "Strategy" as Who, t }))), ...own].slice(0, 3);
  const con = [...against, ...(x?.con ?? [])].slice(0, 3);
  if (!con.length) con.push({ who: "Risk", t: "Nobody found a strong reason against it." });
  const sides = c.side === "trim" ? ["Sell some", "Keep all"] : c.side === "sell" ? ["Sell", "Keep"] : go ? ["Buy", "Wait"] : ["Buy", "Skip"];
  const win = go ? { trim: "Selling some wins", sell: "Selling wins", buy: "The buy side wins" }[c.side] : c.side === "buy" ? "The skip side wins" : "Keeping it wins";
  const because = !go ? n.points[0]?.text ?? n.why : c.side === "trim" ? `Nothing is wrong with ${coName(c.symbol)}. The only problem is its size, ${p1(w0)} of your money.` : c.side === "sell" ? "The plan had an end, and it has come." : n.wait ? "It is a good idea, once the sales make room for it." : "The signal is good and the size is small.";
  return { pro, con, sides, win, because };
}

export function mind(c: Plan, d: Plans): [string, string] {
  if (c.status === "skipped") return ["You skipped this", "Nothing was sent. You can bring it back whenever you like."];
  if (c.status !== "new") return ["You approved this", "The order went to your paper account. See it on the Trades page in Portfolio."];
  if (c.nova.verdict === "skip") return ["I will change my mind if", /not proven/.test(c.nova.points.map((x) => x.text).join()) ? "This kind of signal starts to win in testing, and the size fits your limits." : "It fits inside every limit you set."];
  if (c.side === "trim") return ["If you skip it", `${coName(c.symbol)} stays at ${p1(c.nova.impact.position[0])} of your money, over your ${d.position_limit}% limit.`];
  if (c.side === "sell") return ["If you sell and it rises", "You miss that part. The rule leaves on time so that one stock never becomes a hope."];
  return ["I will change my mind if", c.stop ? `The price drops to ${usd(c.stop, 2)}. Then the plan failed, and you get out.` : "The reason for buying it goes away."];
}
