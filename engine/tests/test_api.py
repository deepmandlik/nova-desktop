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
    o = client.post("/v1/orders/draft", json={"call_id": "c_seed0", "account_id": "paper-1"}).json()
    assert o["state"] == "checked", o["checks"]
    assert client.post(f"/v1/orders/{o['id']}/place", json={"confirmed": False}).status_code == 403
    placed = client.post(f"/v1/orders/{o['id']}/place", json={"confirmed": True}).json()
    assert placed["state"] == "filled"


def test_nisa_order_blocked(client):
    o = client.post("/v1/orders/draft", json={"call_id": "c_seed0", "account_id": "nisa-1"}).json()
    assert o["state"] == "blocked"
    assert client.post(f"/v1/orders/{o['id']}/place", json={"confirmed": True}).status_code == 403


def test_loosen_limits_needs_confirm(client):
    body = {"position_pct": 10, "risk_pct": 1, "open_risk_pct": 6, "daily_loss_pct": 2, "dd_halt_pct": 25}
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
