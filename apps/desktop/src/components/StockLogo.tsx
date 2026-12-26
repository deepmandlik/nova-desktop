import { useEffect, useState } from "react";
import { chartBase, ticker, yahoo } from "../market";
import { hasLogo, Tile } from "./ui";

/** The logo of any stock. The best known ones ship with Nova, the others come through the chart's server and are kept on this Mac. */
export function StockLogo({ symbol, size = 28 }: { symbol: string; size?: number }) {
  const s = yahoo(symbol), own = hasLogo(s), [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    setSrc(null);
    if (own || !/^[A-Z0-9][A-Z0-9-]{0,14}(\.[A-Z]{1,3})?$/.test(s)) return;
    let live = true;
    chartBase().then((b) => live && setSrc(`${b}/api/nova/logo?s=${encodeURIComponent(/-USD$/.test(s) ? s.replace("-USD", "USD") : s)}`), () => {});
    return () => { live = false; };
  }, [s, own]);
  if (own || !src) return <Tile symbol={own ? s : ticker(s)} size={size} />;
  return <span aria-hidden="true" className="logo" style={{ width: size, height: size, flexShrink: 0, borderRadius: Math.round(size * 0.28), display: "grid", placeItems: "center", overflow: "hidden", background: "#FFFFFF" }}><img src={src} alt="" width={size} height={size} style={{ objectFit: "contain", display: "block" }} onError={() => setSrc(null)} /></span>;
}
