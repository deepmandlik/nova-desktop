import { useEffect, useRef } from "react";
import { api, Note, useData } from "../api";

/** What happened lately, under the bell. What to be told about lives in Settings. */
export function Bell({ onClose, onRead, openSettings }: { onClose: () => void; onRead: () => void; openSettings: () => void }) {
  const n = useData<Note[]>("/v1/notifications");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => { const t = e.target as HTMLElement; if (!box.current?.contains(t) && !t.closest("[data-bell]")) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [onClose]);
  const rows = n.data ?? [];
  return (
    <div className="bell nodrag" role="dialog" aria-label="Notifications" ref={box}>
      <div className="row"><h2>Notifications</h2>
        {rows.some((x) => !x.read) && <button className="linkbtn" onClick={async () => { await api.post("/v1/notifications/read"); n.reload(); onRead(); }}>Mark all read</button>}
        <button className="linkbtn" onClick={openSettings}>Settings</button></div>
      {rows.length ? <ul>{rows.slice(0, 30).map((x) => <li key={x.id} className={x.read ? "" : "new"}><div className="row"><b style={{ flex: 1 }}>{x.title}</b><span className="mut" style={{ fontSize: 12 }}>{new Date(x.ts).toLocaleDateString()}</span></div>{x.body && <small>{x.body}</small>}</li>)}</ul>
        : <p className="empty">{n.data ? "Nothing new." : "Loading…"}</p>}
    </div>
  );
}
