import subprocess

import pytest
from fastapi.testclient import TestClient

from nova_engine import brain, claude_code, connections
from nova_engine.api import create_app


def row(name, source="local", **k):
    return {"name": name, "source": source, "usable": source == "local", "transport": "http", "state": "connected", "status": "", "is_nova": name == "nova", **k}


@pytest.fixture
def client(tmp_path):
    return TestClient(create_app(str(tmp_path / "n.db"), token="T"), headers={"Authorization": "Bearer T"})


def test_only_brokers_and_research_are_tagged():
    got = {r["key"]: r["kind"] for r in connections.rows([
        row("Interactive Brokers (IBKR)", "claude.ai"), row("Indmoney", "claude.ai"), row("AlphaVantage", "claude.ai"), row("Gmail", "claude.ai"),
        row("vibe-trading"), row("nova"), row("plugin:x:slack", "plugin"), row("kite")])}
    assert got == {"claude.ai Interactive Brokers (IBKR)": "broker", "claude.ai Indmoney": "broker", "claude.ai AlphaVantage": "research",
                   "claude.ai Gmail": "other", "kite": "broker"}


def test_broker_tools_are_look_only():
    ibkr = connections.allowed_tools("claude.ai Interactive Brokers (IBKR)")
    assert "mcp__claude_ai_Interactive_Brokers_IBKR__get_*" in ibkr
    for k in connections.KNOWN:
        if k["kind"] == "broker":
            assert not any(t.startswith(("*", "place", "create", "cancel", "modify", "delete")) for t in k["allow"])
    assert all("__*" not in t for t in connections.allowed_tools("something-new"))


def test_ask_command_is_locked_down(monkeypatch):
    seen = []
    monkeypatch.setattr(claude_code, "find", lambda b: "/bin/claude")
    monkeypatch.setattr(claude_code, "user_servers", lambda: {"vibe-trading": {"command": "v"}, "kite": {"url": "u"}})
    monkeypatch.setattr(brain, "_mcp_config", lambda u, t, extra: ",".join(extra))
    monkeypatch.setattr(brain.subprocess, "run", lambda cmd, **k: seen.append(cmd) or subprocess.CompletedProcess(cmd, 0, "ok", ""))
    brain.ask("hi", "claude-code", "u", "t", model="default", use=["vibe-trading", "kite"])
    brain.ask("hi", "claude-code", "u", "t", model="claude-sonnet-5-5", use=["claude.ai Indmoney"], about="I never use options.")
    a, b = seen
    assert a[a.index("--mcp-config") + 1] == "kite" and "--strict-mcp-config" in a and a[a.index("--model") + 1] == "claude-opus-5-6"
    assert "--strict-mcp-config" not in b and b[b.index("--model") + 1] == "claude-sonnet-5-5"
    assert "I never use options." in b[b.index("--append-system-prompt") + 1] and "about themselves" not in a[a.index("--append-system-prompt") + 1]
    for c in seen:
        assert c[c.index("--permission-mode") + 1] == "dontAsk" and c[c.index("--setting-sources") + 1] == "" and c[c.index("--tools") + 1] == "ToolSearch"


def test_search_hides_servers_that_run_code_or_need_keys(monkeypatch):
    monkeypatch.setattr(connections, "_query", lambda q: [
        {"name": "io.x/pkg", "packages": [{}]}, {"name": "io.x/http", "remotes": [{"type": "streamable-http", "url": "http://a.com"}]},
        {"name": "io.x/tpl", "remotes": [{"type": "streamable-http", "url": "https://{h}/mcp"}]},
        {"name": "io.x/key", "remotes": [{"type": "streamable-http", "url": "https://k.com", "headers": [{"name": "A", "isRequired": True}]}]},
        {"name": "io.x/ok", "title": "Fine", "remotes": [{"type": "streamable-http", "url": "https://ok.com/mcp"}]}])
    assert [r["id"] for r in connections.search("dhan")] == ["dhan", "io.x/ok"]


def test_add_and_drop(client, monkeypatch):
    ran = []
    monkeypatch.setattr(claude_code, "user_servers", lambda: {})
    monkeypatch.setattr(claude_code, "_run", lambda a, t=30: ran.append(a) or subprocess.CompletedProcess(a, 0, "", ""))
    assert client.post("/v1/claude/mcp/drop", json={"id": "mine"}).status_code == 403
    assert client.post("/v1/claude/mcp/add", json={"id": "indmoney"}).json() == {"key": "indmoney"}
    assert ran[-1][-2:] == ["indmoney", "https://mcp.indmoney.com/mcp"]
    assert client.post("/v1/claude/mcp/drop", json={"id": "indmoney"}).status_code == 200
    assert client.post("/v1/claude/mcp/login", json={"id": "nope"}).status_code == 404
    assert client.put("/v1/settings/mcp_added", json={"value": ["mine"]}).status_code == 403


def test_models_have_versions(client):
    m = client.get("/v1/brain/models").json()
    assert all(any(ch.isdigit() for ch in x["label"]) for x in m) and brain.model_id("nope") is None
