import { ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import net from "node:net";
import path from "node:path";
import { app } from "electron";

export type Engine = { url: string; token: string; proc: ChildProcess };

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const port = (s.address() as net.AddressInfo).port;
      s.close(() => resolve(port));
    });
    s.on("error", reject);
  });
}

function command(port: number): [string, string[]] {
  if (app.isPackaged) {
    return [path.join(process.resourcesPath, "engine", "nova-engine"), ["--port", String(port)]];
  }
  const root = path.resolve(__dirname, "../../../engine");
  return [path.join(root, ".venv/bin/python"), ["-m", "nova_engine", "--port", String(port)]];
}

/** Starts the Python engine on a random localhost port with a per-launch token, and restarts it if it dies. */
export async function startEngine(onLog: (line: string) => void): Promise<Engine> {
  const port = await freePort();
  const token = randomBytes(24).toString("hex");
  const db = path.join(app.getPath("userData"), "nova.db");
  const [cmd, args] = command(port);
  const proc = spawn(cmd, args, {
    env: { ...process.env, NOVA_TOKEN: token, NOVA_DB: db, NOVA_PORT: String(port) },
    cwd: app.isPackaged ? undefined : path.resolve(__dirname, "../../../engine"),
  });
  proc.stdout?.on("data", (d) => onLog(String(d)));
  proc.stderr?.on("data", (d) => onLog(String(d)));
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(url + "/v1/health");
      if (r.ok) return { url, token, proc };
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("Nova engine did not start");
}
