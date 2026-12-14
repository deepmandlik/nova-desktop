"""Brain runner. Drives the user's own installed CLI (Claude Code or Codex) with Nova's MCP server attached.
Nova never sees the CLI's login. Order-changing tools are never exposed, so the brain can only propose."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile

SYSTEM = (
    "You are Nova, a calm investing assistant inside a Mac app. Use the nova tools to read the user's portfolio. "
    "You can propose calls but never place orders: the user presses Place. Keep answers short and plain."
)


def detect() -> list[dict]:
    out = []
    for kind, binary in (("claude-code", "claude"), ("codex", "codex"), ("hermes", "hermes")):
        path = shutil.which(binary)
        out.append({"kind": kind, "installed": bool(path), "path": path})
    out.append({"kind": "local", "installed": bool(shutil.which("ollama")), "path": shutil.which("ollama")})
    return out


def _mcp_config(engine_url: str, token: str) -> str:
    args = ["mcp"] if getattr(sys, "frozen", False) else ["-m", "nova_engine", "mcp"]
    cfg = {"mcpServers": {"nova": {"command": sys.executable, "args": args,
                                   "env": {"NOVA_ENGINE_URL": engine_url, "NOVA_TOKEN": token}}}}
    f = tempfile.NamedTemporaryFile("w", suffix=".json", delete=False)
    json.dump(cfg, f)
    f.close()
    return f.name


def ask(prompt: str, kind: str, engine_url: str, token: str, timeout: int = 180) -> str:
    if kind == "claude-code":
        if not shutil.which("claude"):
            raise RuntimeError("Claude Code is not installed")
        cmd = ["claude", "-p", prompt, "--append-system-prompt", SYSTEM, "--mcp-config", _mcp_config(engine_url, token),
               "--allowedTools", "mcp__nova", "--output-format", "text"]
    elif kind == "codex":
        if not shutil.which("codex"):
            raise RuntimeError("Codex is not installed")
        cmd = ["codex", "exec", f"{SYSTEM}\n\n{prompt}"]
    else:
        raise RuntimeError(f"brain '{kind}' is not wired up yet")
    env = dict(os.environ)
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, env=env)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip()[-400:] or "brain failed")
    return r.stdout.strip()
