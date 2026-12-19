import { useMemo, useState } from "react";
import { Position, Summary, usd, useData } from "../api";
import { Header, Tile } from "../components/ui";

const NAMES: Record<string, [string, string]> = {
  VOO: ["Vanguard S&P 500 ETF", "ETF · US large caps"], QQQ: ["Invesco QQQ", "ETF · Nasdaq 100"], TQQQ: ["ProShares UltraPro QQQ", "ETF · 3× Nasdaq 100"],
  MSFT: ["Microsoft", "Software"], AAPL: ["Apple", "Consumer tech"], NVDA: ["NVIDIA", "Semiconductors"], AVGO: ["Broadcom", "Semiconductors"],
  COST: ["Costco", "Retail"], GOOGL: ["Alphabet", "Internet"], AMZN: ["Amazon", "Internet retail"], AMD: ["AMD", "Semiconductors"], META: ["Meta", "Internet"],
};

/** Research: your holdings as a list; each opens a company page with the numbers that matter. */
export function Research() {
  const pos = useData<Position[]>("/v1/positions");
  const sum = useData<Summary>("/v1/summary");
  const [sym, setSym] = useState<string | null>(null);
  const p = pos.data?.find((x) => x.symbol === sym);
  if (sym) return <StockDetail symbol={sym} position={p} total={sum.data?.total ?? 0} back={() => setSym(null)} />;
  return (
    <>
      <Header title="Research"><span className="pill warn">Sample data</span></Header>
      <div className="page">
        <p className="mut" style={{ margin: "-10px 0 0" }}>Open any company for its revenue, earnings, financial health and Nova's take in plain words.</p>
        <div className="res-grid">{(pos.data ?? []).map((x) => (
          <button key={x.symbol} className="card res-card" onClick={() => setSym(x.symbol)}>
            <Tile symbol={x.symbol} size={40} />
            <span style={{ flex: 1, textAlign: "left" }}><b>{NAMES[x.symbol]?.[0] ?? x.symbol}</b><small className="mut">{x.symbol} · {NAMES[x.symbol]?.[1] ?? x.sector ?? ""}</small></span>
            <span style={{ textAlign: "right" }}><b>{x.last.toFixed(2)}</b><small className={x.pnl >= 0 ? "up" : "down"}>{((x.last / x.avg_cost - 1) * 100).toFixed(1)}%</small></span>
          </button>))}</div>
      </div>
    </>
  );
}

/** Deterministic sample fundamentals until a data source is connected (Settings → Research sources). */
function sample(symbol: string, price: number) {
  let seed = [...symbol].reduce((a, c) => a + c.charCodeAt(0) * 7, 3);
  const r = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const base = 5 + r() * 40, growth = 0.02 + r() * 0.12;
  const rev = Array.from({ length: 8 }, (_, i) => base * Math.pow(1 + growth, i));
  const epsBase = price / (20 + r() * 30) / 4;
  const eps = rev.map((_, i) => { const est = epsBase * Math.pow(1 + growth, i); return { est, act: est * (0.97 + r() * 0.09) }; });
  const pe = price / eps.slice(-4).reduce((a, e) => a + e.act, 0);
  return { rev, eps, pe, cap: price * (2e8 + r() * 6e9), cash: base * (1 + r() * 2), debt: base * r() * 0.9, equity: base * (2 + r() * 3),
    gross: 40 + r() * 40, net: 10 + r() * 40, roe: 10 + r() * 60, div: r() * 2, lo: price * (0.55 + r() * 0.2), hi: price * (1.02 + r() * 0.1), growthPct: (Math.pow(1 + growth, 4) - 1) * 100 };
}
const big = (n: number) => (n >= 1e12 ? `$${(n / 1e12).toFixed(1)}T` : `$${(n / 1e9).toFixed(0)}B`);

function StockDetail({ symbol, position, total, back }: { symbol: string; position?: Position; total: number; back: () => void }) {
  const price = position?.last ?? 100;
  const f = useMemo(() => sample(symbol, price), [symbol, price]);
  const [name, kind] = NAMES[symbol] ?? [symbol, position?.sector ?? ""];
  const q = ["Q1 25", "Q2 25", "Q3 25", "Q4 25", "Q1 26", "Q2 26", "Q3 26", "Q4 26"];
  const maxRev = Math.max(...f.rev), maxEps = Math.max(...f.eps.map((e) => Math.max(e.act, e.est))) * 1.1;
  const beats = f.eps.filter((e) => e.act >= e.est).length;
  const weight = position ? position.value / (total || 1) : 0;
  const stats: [string, string, string][] = [["Market value", big(f.cap), ""], ["P/E ratio", f.pe.toFixed(1), "price ÷ yearly profit per share"],
    ["EPS, last 12 months", `$${f.eps.slice(-4).reduce((a, e) => a + e.act, 0).toFixed(2)}`, ""], ["Dividend yield", `${f.div.toFixed(2)}%`, ""],
    ["52-week range", `${f.lo.toFixed(0)}–${f.hi.toFixed(0)}`, price > f.hi * 0.95 ? "near the high" : ""], ["You own", position ? `${position.qty} shares` : "None", position ? `${usd(position.value)} · ${(weight * 100).toFixed(1)}%` : ""]];
  return (
    <>
      <header className="head drag" style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}>
        <button className="linkbtn nodrag" style={{ alignSelf: "flex-start", padding: 0 }} onClick={back}>← Research</button>
        <div className="row" style={{ gap: 14 }}>
          <Tile symbol={symbol} size={52} />
          <div style={{ flex: 1 }}><h1 style={{ margin: 0 }}>{name}</h1><span className="mut">{symbol} · {kind}</span></div>
          <div style={{ textAlign: "right" }}><b style={{ fontSize: 24 }}>{price.toFixed(2)}</b></div>
          <span className="pill warn">Sample data</span>
        </div>
      </header>
      <div className="page">
        <div className="grid" style={{ gridTemplateColumns: "repeat(6, 1fr)", gap: 14 }}>{stats.map(([t, v, s]) => (
          <section key={t} className="card" style={{ padding: "14px 16px" }}><div className="mut" style={{ fontSize: 12.5 }}>{t}</div><b style={{ fontSize: 19, display: "block", marginTop: 4 }}>{v}</b>{s && <small className="mut">{s}</small>}</section>))}</div>
        <div className="grid k3">
          <section className="card pad"><div className="row"><h2 style={{ flex: 1, margin: 0 }}>Revenue</h2><span className="up" style={{ fontSize: 12.5, fontWeight: 600 }}>+{f.growthPct.toFixed(0)}% in a year</span></div>
            <div className="bars" role="img" aria-label="Revenue by quarter">{f.rev.map((v, i) => <div key={i}><small>${v.toFixed(0)}B</small><i style={{ height: `${(v / maxRev) * 78}%`, background: i > 3 ? "var(--accent)" : "var(--accent-soft)" }} /><small>{q[i]}</small></div>)}</div></section>
          <section className="card pad"><div className="row"><h2 style={{ flex: 1, margin: 0 }}>Earnings per share</h2><span className="mut" style={{ fontSize: 12 }}>● actual ○ expected</span></div>
            <div className="bars" role="img" aria-label="EPS actual versus expected">{f.eps.map((e, i) => <div key={i}><span className="dots"><b style={{ bottom: `${(e.est / maxEps) * 100}%` }} className="est" /><b style={{ bottom: `${(e.act / maxEps) * 100}%`, background: e.act >= e.est ? "var(--up)" : "var(--down)" }} /></span><small>{q[i].slice(0, 2)}</small></div>)}</div>
            <small className="mut">Beat expectations in {beats} of the last 8 quarters</small></section>
          <section className="card pad"><h2>Financial health</h2>
            {([["Cash and investments", f.cash, "var(--up)"], ["Total debt", f.debt, "var(--down)"], ["Shareholder equity", f.equity, "var(--accent)"]] as [string, number, string][]).map(([t, v, c]) => (
              <div key={t} style={{ marginBottom: 12, fontSize: 13 }}><div className="row"><span style={{ flex: 1 }}>{t}</span><b>${v.toFixed(1)}B</b></div>
                <div style={{ height: 8, borderRadius: 4, background: "var(--card2)", marginTop: 6 }}><div style={{ width: `${(v / Math.max(f.cash, f.debt, f.equity)) * 100}%`, height: "100%", borderRadius: 4, background: c }} /></div></div>))}
            <div className="grid k3" style={{ gap: 8 }}>{([["Gross margin", f.gross], ["Net margin", f.net], ["Return on equity", f.roe]] as [string, number][]).map(([t, v]) => (
              <div key={t} className="soft" style={{ textAlign: "center", padding: 10 }}><b style={{ fontSize: 17 }}>{v.toFixed(0)}%</b><div className="mut" style={{ fontSize: 11.5 }}>{t}</div></div>))}</div></section>
        </div>
        <section className="card pad" style={{ background: "var(--accent-soft)" }}>
          <h2>Nova's take, in plain words</h2>
          <p style={{ margin: 0, lineHeight: 1.6 }}>{name} grew sales about {f.growthPct.toFixed(0)}% in a year and keeps about {f.net.toFixed(0)} cents of every dollar as profit.
            {f.debt < f.cash ? " It has more cash than debt." : " It carries more debt than cash, so watch interest costs."} You pay {f.pe.toFixed(0)}× yearly profit for each share
            {f.pe > 35 ? ", which is expensive: a slowdown could hit the price hard." : ", which is reasonable for its growth."}
            {position ? ` You own ${(weight * 100).toFixed(1)}% of your book${weight > 0.05 ? ", over your 5% cap." : ", under your 5% cap."}` : ""} These figures are samples until you connect a research source.</p>
        </section>
      </div>
    </>
  );
}
