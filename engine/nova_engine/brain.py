"""Brain runner. Drives the user's own installed CLI (Claude Code or Codex) with Nova's MCP server attached.
Nova never sees the CLI's login. Order-changing tools are never exposed, so the brain can only propose."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile

from . import claude_code

SYSTEM = (
    "You are Nova, a calm investing assistant inside a Mac app. Use the nova tools to read the user's portfolio. "
    "You can propose calls but never place orders: the user presses Place. Keep answers short and plain."
)


def detect() -> list[dict]:
    out = []
    for kind, binary in (("claude-code", "claude"), ("codex", "codex"), ("hermes", "hermes")):
        path = claude_code.find(binary)
        out.append({"kind": kind, "installed": bool(path), "path": path})
    out.append({"kind": "local", "installed": bool(claude_code.find("ollama")), "path": claude_code.find("ollama")})
    return out


def _mcp_config(engine_url: str, token: str) -> str:
    args = ["mcp"] if getattr(sys, "frozen", False) else ["-m", "nova_engine", "mcp"]
    cfg = {"mcpServers": {"nova": {"command": sys.executable, "args": args,
                                   "env": {"NOVA_ENGINE_URL": engine_url, "NOVA_TOKEN": token}}}}
    f = tempfile.NamedTemporaryFile("w", suffix=".json", delete=False)
    json.dump(cfg, f)
    f.close()
    return f.name


MODELS = {"default": None, "opus": "opus", "sonnet": "sonnet", "haiku": "haiku"}


def ask(prompt: str, kind: str, engine_url: str, token: str, timeout: int = 180, model: str = "default") -> str:
    if kind == "claude-code":
        exe = claude_code.find("claude")
        if not exe:
            raise RuntimeError("Claude Code is not installed on this Mac. Install it from claude.com/code, then reopen Nova.")
        cmd = [exe, "-p", prompt, "--append-system-prompt", SYSTEM, "--mcp-config", _mcp_config(engine_url, token),
               "--allowedTools", "mcp__nova", "--output-format", "text"]
        if MODELS.get(model):
            cmd += ["--model", MODELS[model]]
    elif kind == "codex":
        exe = claude_code.find("codex")
        if not exe:
            raise RuntimeError("Codex is not installed")
        cmd = [exe, "exec", f"{SYSTEM}\n\n{prompt}"]
    else:
        raise RuntimeError(f"brain '{kind}' is not wired up yet")
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, env=claude_code.env(), cwd=os.path.expanduser("~"))
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip()[-400:] or "brain failed")
    return r.stdout.strip()
