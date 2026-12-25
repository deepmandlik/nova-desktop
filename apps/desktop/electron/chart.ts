import path from "node:path";
import { pathToFileURL } from "node:url";
import { app } from "electron";

type Started = { port: number };
type Options = { port: number; host: string; dataDir: string };
let started: Promise<string> | null = null;

/** The charts' MCP server is off until it is turned on in the chart settings. It is read-only and answers this Mac only. Starts the chart's small web server on this Mac only (127.0.0.1). The port stays the same between runs, because saved charts, watchlists and scripts belong to the address. */
export function chartUrl(): Promise<string> {
  started ??= (async () => {
    process.env.NOVA_FRAME = process.env.NOVA_DEV ? "http://localhost:5173" : "file:";
    const { startServer } = (await import(pathToFileURL(path.join(__dirname, "../chart/server.mjs")).href)) as { startServer: (o: Options) => Promise<Started> };
    let last: unknown;
    for (const port of [47831, 47832, 47833]) {
      try { return `http://127.0.0.1:${(await startServer({ port, host: "127.0.0.1", dataDir: path.join(app.getPath("userData"), "chart") })).port}`; } catch (e) { last = e; }
    }
    throw new Error(`The chart could not start: ${(last as Error)?.message ?? "no free port"}`);
  })();
  started.catch(() => { started = null; });
  return started;
}
