import json

import httpx
import pytest
from fastapi.testclient import TestClient

from nova_engine import brain, mcp_server, providers
from nova_engine.api import create_app


@pytest.fixture()
def client(tmp_path):
    providers.KEYS.clear()
    providers.MODELS.clear()
    c = TestClient(create_app(str(tmp_path / "t.db"), token="tok"))
    c.headers["Authorization"] = "Bearer tok"
    yield c
    providers.KEYS.clear()
    providers.MODELS.clear()


def test_pick_starts_with_the_newest_main_model():
    rows = providers.pick("openai", ["text-embedding-3", "gpt-4.1", "gpt-9-mini", "gpt-9", "gpt-9-2026-01-01", "whisper-1"])
    assert [r["id"] for r in rows] == ["gpt-9", "gpt-9-mini", "gpt-4.1"]
    assert providers.pick("google", ["models/gemini-3-pro", "models/gemini-2.5-flash-lite", "models/embedding-1"])[0]["id"] == "gemini-3-pro"


def test_a_bad_key_is_explained_and_never_repeated(client, monkeypatch):
    monkeypatch.setattr(providers.httpx, "request", lambda *a, **k: httpx.Response(400, json={"error": "Incorrect API key provided: sk-secret-123"}))
    r = client.post("/v1/brain/key", json={"provider": "xai", "key": "sk-secret-123"})
    assert r.status_code == 400 and "did not accept" in r.json()["detail"]["message"] and "secret" not in r.text
    assert "xai" not in providers.KEYS
    assert client.post("/v1/brain/choose", json={"kind": "key", "provider": "xai"}).status_code == 400


def test_key_brain_looks_things_up_and_never_stores_the_key(client, monkeypatch, tmp_path):
    sent = []

    def fake(method, url, **kw):
        if url.endswith("/models"):
            return httpx.Response(200, json={"data": [{"id": "gpt-9"}]})
        if url.startswith("http://engine"):  # the tool goes back through Nova's own guarded routes
            r = client.request(method, url.removeprefix("http://engine"), headers=kw["headers"])
            return httpx.Response(r.status_code, json=r.json(), request=httpx.Request(method, url))
        sent.append(kw["json"])
        if len(sent) == 1:
            return httpx.Response(200, json={"choices": [{"message": {"role": "assistant", "tool_calls": [
                {"id": "c1", "type": "function", "function": {"name": "get_limits", "arguments": "{}"}}]}}]})
        return httpx.Response(200, json={"choices": [{"message": {"role": "assistant", "content": "Your limit is 5%."}}]})

    monkeypatch.setattr(httpx, "request", fake)
    monkeypatch.setenv("NOVA_ENGINE_URL", "http://engine")
    assert client.post("/v1/brain/key", json={"provider": "openai", "key": "sk-secret-123"}).json()["models"] == 1
    assert client.post("/v1/brain/choose", json={"kind": "key", "provider": "openai"}).status_code == 200
    r = client.post("/v1/brain/ask", json={"prompt": "limits?", "model": "claude-opus-5-6"}).json()
    assert r == {"answer": "Your limit is 5%.", "looked": ["limits"]}
    assert sent[0]["model"] == "gpt-9" and json.loads(sent[1]["messages"][-1]["content"])["position_pct"] == 5
    assert b"sk-secret-123" not in b"".join(p.read_bytes() for p in tmp_path.iterdir())


def test_no_tool_can_place_an_order(client):
    names = {t.name for t in providers._tools()}
    assert names and not any(w in n for n in names for w in ("place", "cancel", "order", "set_"))
    assert mcp_server.TARGET.get() is None


def test_codex_gets_only_nova_and_no_token_in_the_command(monkeypatch):
    seen = {}

    def run(cmd, **k):
        seen["cmd"] = cmd
        path = next(c for c in cmd if "NOVA_DISCOVERY" in c).split('"')[1]
        seen["file"], seen["path"] = json.load(open(path)), path
        return brain.subprocess.CompletedProcess(cmd, 0, "ok", "")

    monkeypatch.setattr(brain.claude_code, "find", lambda b: "/bin/" + b)
    monkeypatch.setattr(brain.subprocess, "run", run)
    assert brain.ask("hi", "codex", "http://e", "tok-secret") == "ok"
    assert {"--ignore-user-config", "--ephemeral", "read-only"} <= set(seen["cmd"]) and "tok-secret" not in " ".join(seen["cmd"])
    assert seen["file"]["token"] == "tok-secret"
    import os
    assert not os.path.exists(seen["path"])


def test_the_ask_token_is_narrow_and_dies_after_the_answer(client, monkeypatch):
    client.post("/v1/brain/choose", json={"kind": "claude-code"})
    got = {}

    def ask(prompt, kind, url, token, **k):
        h = {"Authorization": f"Bearer {token}"}
        got["token"], got["read"], got["loosen"] = token, client.get("/v1/summary", headers=h).status_code, client.put("/v1/limits", headers=h, json={}).status_code
        return "fine"

    monkeypatch.setattr(brain, "ask", ask)
    assert client.post("/v1/brain/ask", json={"prompt": "x"}).json() == {"answer": "fine", "looked": ["summary"]}
    assert (got["read"], got["loosen"]) == (200, 403)
    assert client.get("/v1/summary", headers={"Authorization": f"Bearer {got['token']}"}).status_code == 401
