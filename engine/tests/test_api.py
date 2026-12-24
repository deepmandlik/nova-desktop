import sqlite3

import pytest
from fastapi.testclient import TestClient

from nova_engine.api import create_app
from nova_engine.nav import max_drawdown, unitize


@pytest.fixture
def client(tmp_path):
    return TestClient(create_app(str(tmp_path / "t.db"), token="t"), headers={"Authorization": "Bearer t"})


def test_token_required(tmp_path):
    c = TestClient(create_app(str(tmp_path / "a.db"), token="t"))
    assert c.get("/v1/summary").status_code == 401


def test_summary_and_positions(client):
    s = client.get("/v1/summary").json()
    assert s["total"] > 0 and s["positions"] == 10
    assert len(client.get("/v1/nav").json()) > 100


def test_draft_and_place_paper(client):
    o = client.post("/v1/orders/draft", json={"call_id": "c_seed1", "account_id": "paper-1"}).json()
    assert o["state"] == "checked", o["checks"]
    assert client.post(f"/v1/orders/{o['id']}/place", json={"confirmed": False}).status_code == 403
    placed = client.post(f"/v1/orders/{o['id']}/place", json={"confirmed": True}).json()
    assert placed["state"] == "filled"


def test_nisa_order_blocked(client):
    o = client.post("/v1/orders/draft", json={"call_id": "c_seed0", "account_id": "nisa-1"}).json()
    assert o["state"] == "blocked"
    assert client.post(f"/v1/orders/{o['id']}/place", json={"confirmed": True}).status_code == 403


def test_loosen_limits_needs_confirm(client):
    body = {"position_pct": 10, "sector_pct": 25, "stop_pct": 10, "dd_halt_pct": 25}
    assert client.put("/v1/limits", json=body).status_code == 403
    assert client.put("/v1/limits", json={**body, "confirmed": True}).status_code == 200


def test_audit_append_only(client):
    db = client.app.state.svc.db
    with pytest.raises(sqlite3.IntegrityError):
        db.x("DELETE FROM audit_log")


def test_signin_upsert(client):
    u = client.post("/v1/auth/user", json={"id": "apple|1", "provider": "apple", "email": "a@b.c"}).json()
    assert u["provider"] == "apple"
    assert client.get("/v1/auth/user").json()["id"] == "apple|1"


def test_nav_flow_immune():
    rows = unitize([("d1", 100, 0), ("d2", 300, 200), ("d3", 300, 0)])
    assert abs(rows[1]["nav_per_unit"] - 100) < 1e-9
    assert max_drawdown([100, 120, 90, 130]) == pytest.approx(0.25)


def test_claude_mcp_token_scoped(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient

    from nova_engine import claude_code
    from nova_engine.api import create_app

    app = create_app(str(tmp_path / "n.db"), token="T")
    c = TestClient(app)
    full = {"Authorization": "Bearer T"}
    mt = app.state.svc.db.setting("mcp_token")
    mh = {"Authorization": f"Bearer {mt}"}
    assert c.get("/v1/summary", headers=mh).status_code == 403  # no consent yet
    assert c.post("/v1/claude/consent", json={"scopes": ["propose_plans"]}, headers=full).status_code == 400
    assert c.post("/v1/claude/consent", json={"scopes": ["read_portfolio"]}, headers=full).status_code == 200
    assert c.get("/v1/summary", headers=mh).status_code == 200
    assert c.get("/v1/performance", headers=mh).status_code == 200
    assert c.get("/v1/orders", headers=mh).status_code == 403
    assert c.put("/v1/limits", json={}, headers=mh).status_code == 403
    assert c.post("/v1/calls", json={"symbol": "X", "side": "buy", "entry": 1, "stop": 0.9, "qty": 1}, headers=mh).status_code == 403
    app.state.write_discovery("http://127.0.0.1:1")
    assert (tmp_path / "engine.json").stat().st_mode & 0o777 == 0o600
    c.post("/v1/claude/revoke", headers=full)
    assert c.get("/v1/summary", headers=mh).status_code == 403
    monkeypatch.setattr(claude_code, "_bin", lambda: (_ for _ in ()).throw(claude_code.ClaudeError("not_installed", "no")))
    assert c.get("/v1/claude/status", headers=full).json()["state"] == "not_installed"
    assert c.get("/v1/claude/mcp", headers=full).status_code == 424


def test_parse_mcp_list():
    from nova_engine.claude_code import parse_mcp_list

    rows = parse_mcp_list("Checking MCP server health…\n\nclaude.ai Notion: https://x - ✔ Connected\n"
                          "nova: /a/py -m nova_engine mcp - ✔ Connected\nctrader: http://127.0.0.1:9876/mcp/ (HTTP) - ✗ Failed to connect\n"
                          "gh: npx gh - ! Needs authentication\n")
    assert [r["state"] for r in rows] == ["connected", "connected", "failed", "needs_auth"]
    assert rows[0]["source"] == "claude.ai" and rows[1]["is_nova"] and rows[2]["transport"] == "http"
