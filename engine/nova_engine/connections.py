"""Which MCP servers matter to Nova (brokers and research), what Nova may call on them, and finding new ones.

Read-only by construction: Nova's chats only ever get tools whose names start with a look-up word, so a broker server
that can also place orders stays look-only. Nothing here is a prompt rule."""

from __future__ import annotations

import re
from urllib.parse import urlsplit

import httpx

from . import claude_code
from .claude_code import ClaudeError

REGISTRY = "https://registry.modelcontextprotocol.io/v0/servers"
READ = ["get_*", "list_*", "search_*", "read_*", "fetch_*", "find_*", "lookup_*", "view_*"]

# Built into Nova itself, so never offered as an outside server.
BUILT_IN = {"nova", "vibe-trading"}

# id, label, kind, name pattern, official address (None = found only, not offered), note, tools Nova may call
KNOWN: list[dict] = [
    {"id": "ibkr", "label": "Interactive Brokers", "kind": "broker", "match": r"\bibkr\b|interactive brokers", "url": "https://api.ibkr.com/v1/api/mcp-public", "note": "US and world stocks, funds and options", "allow": READ},
    {"id": "indmoney", "label": "INDmoney", "kind": "broker", "match": r"ind ?money", "url": "https://mcp.indmoney.com/mcp", "note": "Indian and US holdings in one place", "allow": [*READ, "networth_*"]},
    {"id": "zerodha", "label": "Zerodha Kite", "kind": "broker", "match": r"\bkite\b|zerodha", "url": "https://mcp.kite.trade/mcp", "note": "Indian stocks and funds", "allow": [*READ, "login"]},
    {"id": "dhan", "label": "Dhan", "kind": "broker", "match": r"\bdhan\b", "url": "https://mcp.dhan.co/mcp", "note": "Indian stocks and options", "allow": READ},
    {"id": "alpaca", "label": "Alpaca", "kind": "broker", "match": r"\balpaca\b", "url": None, "note": "US stocks and crypto", "allow": READ},
    {"id": "robinhood", "label": "Robinhood", "kind": "broker", "match": r"\brobinhood\b", "url": None, "note": "US stocks", "allow": READ},
    {"id": "schwab", "label": "Charles Schwab", "kind": "broker", "match": r"\bschwab\b", "url": None, "note": "US stocks and funds", "allow": READ},
    {"id": "groww", "label": "Groww", "kind": "broker", "match": r"\bgroww\b", "url": None, "note": "Indian stocks and funds", "allow": READ},
    {"id": "upstox", "label": "Upstox", "kind": "broker", "match": r"\bupstox\b", "url": None, "note": "Indian stocks", "allow": READ},
    {"id": "alphavantage", "label": "Alpha Vantage", "kind": "research", "match": r"alpha ?vantage", "url": None, "note": "Prices, company numbers and news", "allow": ["*"]},
    {"id": "fmp", "label": "Financial Modeling Prep", "kind": "research", "match": r"financial modeling prep|\bfmp\b", "url": None, "note": "Price targets and ratings", "allow": READ},
    {"id": "polygon", "label": "Polygon", "kind": "research", "match": r"\bpolygon\b", "url": None, "note": "Market prices", "allow": READ},
]
MONEY = re.compile(r"broker|portfolio|equit|market data|ticker|earnings|etf|sec filing|invest|trading|stock price|stock quote|ohlc|financial|fundamentals", re.I)
_BY_ID = {k["id"]: k for k in KNOWN}


def identify(name: str) -> dict | None:
    flat = re.sub(r"[-_.]+", " ", name).lower()
    return next((k for k in KNOWN if re.search(k["match"], flat)), None)


def key(row: dict) -> str:
    """How a server is stored in the user's choices. A Claude connector and a local server may share a name."""
    return f"claude.ai {row['name']}" if row["source"] == "claude.ai" else row["name"]


def rows(raw: list[dict]) -> list[dict]:
    """The user's servers Nova can use, tagged broker / research / other. Plugins and built-ins are left out."""
    out = []
    for m in raw:
        if m["is_nova"] or m["name"].lower() in BUILT_IN or not (m["source"] == "claude.ai" or m.get("usable")):
            continue
        k = identify(m["name"])
        out.append({**m, "usable": True, "key": key(m), "kind": k["kind"] if k else "other", "known": k["id"] if k else None,
                    "label": k["label"] if k else m["name"], "note": k["note"] if k else ""})
    return out


def suggestions() -> list[dict]:
    return [{"id": k["id"], "label": k["label"], "note": k["note"], "kind": k["kind"]} for k in KNOWN if k["url"]]


def tool_prefix(server_key: str) -> str:
    """The name Claude Code gives a server inside tool names."""
    s = re.sub(r"[^a-zA-Z0-9_-]", "_", server_key)
    return "mcp__" + (re.sub(r"_+", "_", s).strip("_") if server_key.startswith("claude.ai ") else s)


def allowed_tools(server_key: str) -> list[str]:
    k = identify(server_key)
    return [f"{tool_prefix(server_key)}__{p}" for p in (k["allow"] if k else READ)]


def chosen(use: list | None) -> list[str]:
    return [u for u in (use or []) if isinstance(u, str) and u.lower() not in BUILT_IN]


# ---------- finding and adding

def _remote(server: dict) -> str | None:
    """Only hosted servers with a fixed https address. Packages would run someone else's code on this Mac."""
    for r in server.get("remotes") or []:
        url = str(r.get("url", ""))
        needs_key = any(h.get("isRequired") for h in r.get("headers") or [])
        if r.get("type") == "streamable-http" and url.startswith("https://") and "{" not in url and not needs_key:
            return url
    return None


def _query(q: str) -> list[dict]:
    try:
        r = httpx.get(REGISTRY, params={"search": q, "limit": 50, "version": "latest"}, timeout=15)
        r.raise_for_status()
        return [e["server"] for e in r.json().get("servers") or [] if e.get("server")]
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as e:
        raise ClaudeError("search_failed", "Could not reach the MCP directory. Check your internet and try again.") from e


def _row(s: dict, url: str) -> dict:
    return {"id": s["name"], "label": (s.get("title") or re.sub(r"[-_]+", " ", s["name"].split("/")[-1]).capitalize())[:60], "note": (s.get("description") or "")[:160],
            "maker": s["name"].split("/")[0], "host": urlsplit(url).hostname}


def search(q: str) -> list[dict]:
    q = q.strip()[:60]
    if len(q) < 2:
        return []
    out = [{"id": k["id"], "label": k["label"], "note": k["note"], "maker": None, "host": urlsplit(k["url"]).hostname}
           for k in KNOWN if k["url"] and (q.lower() in k["label"].lower() or q.lower() in k["id"])]
    have = {r["host"] for r in out}
    hits = []
    for s in _query(q):
        url = _remote(s)
        if url and urlsplit(url).hostname not in have:
            have.add(urlsplit(url).hostname)
            hits.append(_row(s, url))
    # The directory covers everything ("stock" also finds warehouse stock), so investing tools go first.
    return (out + sorted(hits, key=lambda r: not MONEY.search(f"{r['label']} {r['note']}")))[:12]


def _resolve(ident: str) -> tuple[str, str]:
    """(name, address) for something the user picked. The address is always looked up here, never taken from the UI."""
    if ident in _BY_ID and _BY_ID[ident]["url"]:
        return ident, _BY_ID[ident]["url"]
    s = next((x for x in _query(ident) if x.get("name") == ident), None)
    url = _remote(s) if s else None
    if not url:
        raise ClaudeError("not_found", "That server is no longer in the directory.")
    return re.sub(r"[^a-z0-9-]+", "-", ident.split("/")[-1].lower()).strip("-")[:40] or "server", url


def add(ident: str) -> dict:
    name, url = _resolve(ident)
    if name in claude_code.user_servers() or name in BUILT_IN:
        raise ClaudeError("exists", f"You already have a server called {name}.")
    r = claude_code._run(["mcp", "add", "--scope", "user", "--transport", "http", name, url], 30)
    if r.returncode != 0:
        raise ClaudeError("failed", (r.stderr.strip() or r.stdout.strip() or "Claude Code refused to add it.")[-300:])
    return {"key": name}


def remove(name: str) -> dict:
    r = claude_code._run(["mcp", "remove", name, "--scope", "user"], 30)
    if r.returncode != 0:
        raise ClaudeError("failed", (r.stderr.strip() or "Claude Code could not remove it.")[-300:])
    return {"removed": True}
