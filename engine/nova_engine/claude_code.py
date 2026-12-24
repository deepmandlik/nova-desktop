"""Claude Code bridge: sign-in status, the user's MCP servers, and installing Nova's own MCP server into Claude Code.

Nova never sees or stores the Claude login. Sign-in is Claude Code's own OAuth (`claude auth login` opens the browser).
Everything here shells out to the user's installed `claude` CLI, with timeouts, and turns failures into plain states."""

from __future__ import annotations

import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile

MCP_NAME = "nova"


class ClaudeError(RuntimeError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


# An app opened from Finder gets a bare PATH (/usr/bin:/bin...), so the CLI the user installed is not on it.
EXTRA_DIRS = ["~/.local/bin", "~/.claude/local", "/opt/homebrew/bin", "/usr/local/bin", "~/.npm-global/bin", "~/.bun/bin", "~/.volta/bin",
              "/Applications/Codex.app/Contents/Resources", "~/Applications/Codex.app/Contents/Resources"]


def search_path() -> str:
    dirs = [os.path.expanduser(d) for d in EXTRA_DIRS]
    nvm = os.path.expanduser("~/.nvm/versions/node")
    if os.path.isdir(nvm):
        dirs += [os.path.join(nvm, v, "bin") for v in sorted(os.listdir(nvm), reverse=True)]
    return os.pathsep.join([os.environ.get("PATH", ""), *dirs])


def env() -> dict:
    e = dict(os.environ)
    e["PATH"] = search_path()
    # The CLI finds its saved login in the macOS keychain by user name; without USER it reports "Not logged in".
    import pwd
    name = pwd.getpwuid(os.getuid()).pw_name
    e.setdefault("USER", name)
    e.setdefault("LOGNAME", name)
    e.setdefault("HOME", os.path.expanduser("~"))
    return e


def find(binary: str) -> str | None:
    return shutil.which(binary, path=search_path())


def _bin() -> str:
    path = find("claude")
    if not path:
        raise ClaudeError("not_installed", "Claude Code is not installed on this Mac.")
    return path


def _run(args: list[str], timeout: int = 30) -> subprocess.CompletedProcess:
    try:
        return subprocess.run([_bin(), *args], capture_output=True, text=True, timeout=timeout, cwd=os.path.expanduser("~"), env=env())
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


def _terminal(args: list[str], title: str, slug: str, exe: str | None = None) -> dict:
    """Runs a Claude Code command in Terminal. Sign-ins ask questions and open the browser, so they need a real terminal: run hidden they just hung."""
    exe = exe or _bin()
    script = os.path.join(tempfile.gettempdir(), f"nova-{slug}.command")
    with open(script, "w") as fh:
        fh.write(f"#!/bin/zsh\nclear\necho {shlex.quote(f'Nova: {title}. Follow the steps, then come back to Nova.')}\n"
                 f"{shlex.join([exe, *args])}\necho\necho 'Done. You can close this window.'\n")
    os.chmod(script, 0o700)
    try:
        subprocess.run(["open", "-a", "Terminal", script], check=True, timeout=15, env=env())
    except (OSError, subprocess.SubprocessError) as e:
        raise ClaudeError("failed", f"Could not open Terminal for the sign-in. Run `{os.path.basename(exe)} {shlex.join(args)}` yourself. ({e})") from e
    return {"started": True}


def login() -> dict:
    """Same as /login inside Claude Code. The UI polls status() until signed_in."""
    return _terminal(["auth", "login"], "signing in to Claude Code", "claude-login")


def mcp_login(server: str) -> dict:
    return _terminal(["mcp", "login", "--", server], f"signing in to {server}", "mcp-login")


def user_servers() -> dict:
    """MCP servers the user added with --scope user. Only these can be handed to Nova's chats one by one;
    claude.ai connectors and plugins are managed by Claude itself."""
    try:
        with open(os.path.expanduser("~/.claude.json")) as fh:
            m = json.load(fh).get("mcpServers") or {}
        return {k: v for k, v in m.items() if k != MCP_NAME and isinstance(v, dict)}
    except (OSError, ValueError):
        return {}


_STATES = [("connected", "connected"), ("needs authentication", "needs_auth"), ("pending approval", "pending"),
           ("failed", "failed"), ("not checked", "not_checked"), ("disabled", "disabled")]


def parse_mcp_list(text: str, users: set | None = None) -> list[dict]:
    users = users or set()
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
        rows.append({"name": name.removeprefix("claude.ai "), "source": source, "usable": source == "local" and name in users, "transport": "http" if remote else "stdio",
                     "state": state, "status": re.sub(r"^[^\w]+", "", st).strip(), "is_nova": name == MCP_NAME})
    return rows


def list_mcp() -> list[dict]:
    r = _run(["mcp", "list"], 90)
    if r.returncode != 0 and not r.stdout.strip():
        raise ClaudeError("failed", (r.stderr.strip() or "Claude Code could not list its MCP servers.")[-300:])
    return parse_mcp_list(r.stdout, set(user_servers()))


def quick_mcp() -> list[dict]:
    """The user's own servers by name only, without starting them. No URLs, commands or keys leave this function."""
    return [{"name": k, "source": "local", "usable": True, "transport": "http" if v.get("url") else "stdio",
             "state": "not_checked", "status": "Checking", "is_nova": False} for k, v in user_servers().items()]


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
