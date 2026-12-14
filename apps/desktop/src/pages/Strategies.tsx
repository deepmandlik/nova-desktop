import { Page } from "../components/Sidebar";
import { Header, Spark } from "../components/ui";

const S: [string, string, string, string, string, string][] = [
  ["APEX-Swing", "20-day breakout with weekly trend filter", "Daily", "58%", "1.42", "+24.1%"],
  ["Pullback", "Buy the first pullback to the 21-day EMA in an uptrend", "Daily", "55%", "1.31", "+17.8%"],
  ["Position cap", "Trim anything above the 5% position limit", "Rule", "—", "—", "risk"],
  ["Trend exit", "Exit on a close below the 50-day line", "Daily", "47%", "1.18", "+9.2%"],
];

export function Strategies({ go }: { go: (p: Page) => void }) {
  return (
    <>
      <Header title="Strategies"><span className="pill warn">Sample backtests</span></Header>
      <div className="page">
        <section className="card" style={{ overflow: "hidden" }}>
          <table className="t"><thead><tr><th>Strategy</th><th>Timeframe</th><th className="r">Hit rate</th><th className="r">Profit factor</th><th className="r">Backtest 3y</th><th>Equity</th><th /></tr></thead>
            <tbody>{S.map(([n, d, tf, hr, pf, r], i) => (
              <tr key={n}><td><b>{n}</b><div className="mut" style={{ fontSize: 12 }}>{d}</div></td><td>{tf}</td><td className="r">{hr}</td><td className="r">{pf}</td><td className="r up">{r}</td>
                <td><Spark values={Array.from({ length: 30 }, (_, k) => 100 + k * (3 - i * 0.6) + Math.sin(k * (i + 1)) * 6)} color="var(--accent)" /></td>
                <td><button className="btn" onClick={() => go("chart")}>Show on chart</button></td></tr>))}</tbody></table>
        </section>
        <p className="mut" style={{ fontSize: 12.5 }}>Strategies run inside the engine on daily bars. Real backtests arrive with the market-data connection in 0.1.</p>
      </div>
    </>
  );
}
