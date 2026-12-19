"""Claude Code bridge: sign-in status, the user's MCP servers, and installing Nova's own MCP server into Claude Code.

Nova never sees or stores the Claude login. Sign-in is Claude Code's own OAuth (`claude auth login` opens the browser).
Everything here shells out to the user's installed `claude` CLI, with timeouts, and turns failures into plain states."""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys

MCP_NAME = "nova"


class ClaudeError(RuntimeError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def _bin() -> str:
    path = shutil.which("claude")
    if not path:
        for p in ("~/.local/bin/claude", "~/.claude/local/claude", "/opt/homebrew/bin/claude", "/usr/local/bin/claude"):
            p = os.path.expanduser(p)
            if os.path.exists(p):
                return p
        raise ClaudeError("not_installed", "Claude Code is not installed on this Mac.")
    return path


def _run(args: list[str], timeout: int = 30) -> subprocess.CompletedProcess:
    try:
        return subprocess.run([_bin(), *args], capture_output=True, text=True, timeout=timeout, cwd=os.path.expanduser("~"))
    except subprocess.TimeoutExpired as e:
        raise ClaudeError("timeout", f"Claude Code did not answer within {timeout} seconds.") from e
    except OSError as e:
        raise ClaudeError("failed", f"Could not run Claude Code: {e}") from e


def status() -> dict:
    """installed / signed in / plan. Never raises."""
    out: dict = {"installed": False, "signed_in": False, "version": None, "method": None, "plan": None, "email": None, "state": "not_installed", "error": None}
    try:
        v = _run(["--version"], 15)
        out["installed"] = True
        out["version"] = (v.stdout.strip().split(" ") or [None])[0]
        a = _run(["auth", "status", "--json"], 20)
        d = json.loads(a.stdout or "{}")
        out["signed_in"] = bool(d.get("loggedIn"))
        out["method"] = d.get("authMethod")
        out["plan"] = d.get("subscriptionType")
        out["email"] = d.get("email")
        out["state"] = "ready" if out["signed_in"] else "not_signed_in"
    except ClaudeError as e:
        out["state"] = e.code if e.code == "not_installed" else "error"
        out["error"] = str(e)
    except (ValueError, TypeError):
        out["state"] = "error"
        out["error"] = "Claude Code gave an answer Nova could not read. Updating Claude Code usually fixes this."
    return out


def login() -> dict:
    """Starts Claude Code's own browser sign-in. The UI polls status() until signed_in."""
    try:
        subprocess.Popen([_bin(), "auth", "login"], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         start_new_session=True, cwd=os.path.expanduser("~"))
    except OSError as e:
        raise ClaudeError("failed", f"Could not start Claude Code sign-in: {e}") from e
    return {"started": True}


_STATES = [("connected", "connected"), ("needs authentication", "needs_auth"), ("pending approval", "pending"),
           ("failed", "failed"), ("not checked", "not_checked"), ("disabled", "disabled")]


def parse_mcp_list(text: str) -> list[dict]:
    rows = []
    for line in text.splitlines():
        line = line.strip()
        if ": " not in line or " - " not in line or line.lower().startswith("checking"):
            continue
        name, rest = line.split(": ", 1)
        target, st = rest.rsplit(" - ", 1)
        low = st.lower()
        state = next((v for k, v in _STATES if k in low), "unknown")
        remote = target.startswith("http")
        source = "claude.ai" if name.startswith("claude.ai ") else "plugin" if name.startswith("plugin:") else "local"
        rows.append({"name": name.removeprefix("claude.ai "), "source": source, "transport": "http" if remote else "stdio",
                     "state": state, "status": re.sub(r"^[^\w]+", "", st).strip(), "is_nova": name == MCP_NAME})
    return rows


def list_mcp() -> list[dict]:
    r = _run(["mcp", "list"], 90)
    if r.returncode != 0 and not r.stdout.strip():
        raise ClaudeError("failed", (r.stderr.strip() or "Claude Code could not list its MCP servers.")[-300:])
    return parse_mcp_list(r.stdout)


def nova_command(discovery: str) -> list[str]:
    """How Claude Code should start Nova's MCP server: the bundled engine binary, or the dev venv."""
    base = [sys.executable, "mcp"] if getattr(sys, "frozen", False) else [sys.executable, "-m", "nova_engine", "mcp"]
    return ["-e", f"NOVA_DISCOVERY={discovery}", "--", *base]


def install_nova(discovery: str) -> dict:
    _run(["mcp", "remove", MCP_NAME, "--scope", "user"], 30)  # fine if it was not there
    r = _run(["mcp", "add", "--scope", "user", MCP_NAME, *nova_command(discovery)], 30)
    if r.returncode != 0:
        raise ClaudeError("failed", (r.stderr.strip() or r.stdout.strip() or "Claude Code refused to add Nova.")[-300:])
    return {"installed": True}


def remove_nova() -> dict:
    r = _run(["mcp", "remove", MCP_NAME, "--scope", "user"], 30)
    return {"removed": r.returncode == 0}
