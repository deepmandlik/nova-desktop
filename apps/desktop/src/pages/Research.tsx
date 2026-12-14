import { Header } from "../components/ui";

export function Research() {
  return (
    <>
      <Header title="Research" />
      <div className="page">
        <div className="grid k3">
          {[["What changed", "Filings, guidance and rating changes on your holdings since yesterday."], ["Reports inbox", "Drop broker PDFs here; Nova summarises them."], ["Consensus", "Analyst targets and estimate revisions."]].map(([t, s]) => (
            <section key={t} className="card pad"><h2>{t}</h2><p className="mut" style={{ margin: 0 }}>{s}</p></section>))}
        </div>
        <section className="card empty">Connect a research source in Settings → Research sources to fill this page.</section>
      </div>
    </>
  );
}
