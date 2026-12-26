import sqlite3

import pytest
from fastapi.testclient import TestClient

from nova_engine import claude_code
from nova_engine.api import create_app
from nova_engine.strategies import STRATEGIES, resolve


@pytest.fixture
def client(tmp_path):
    return TestClient(create_app(str(tmp_path / "t.db"), token="t"), headers={"Authorization": "Bearer t"})


def by_id(client):
    r = client.get("/v1/plans").json()
    return r, {p["id"]: p["nova"] for p in r["plans"]}


def test_advice_uses_the_real_book(client):
    r, p = by_id(client)
    assert p["c_seed1"]["verdict"] == "do" and p["c_seed1"]["impact"]["position"][1] < r["position_limit"]
    assert p["c_seed0"]["verdict"] == "do" and p["c_seed0"]["risk"] == pytest.approx(35.1)
    assert p["c_seed4"]["impact"]["position"][1] == pytest.approx(0)
    assert r["after"]["position"]["pct"] < r["before"]["position"]["pct"]
    assert r["after"]["cash"] > r["before"]["cash"]
    assert r["over_after"] < len(r["over_limit"])


def test_skip_when_limit_breaks_or_signal_unproven(client):
    r, p = by_id(client)
    texts = " ".join(x["text"] for x in p["c_seed2"]["points"])
    assert p["c_seed2"]["verdict"] == "skip" and "limit" in texts and "not proven" in texts
    assert r["plans"][-1]["id"] == "c_seed2"  # skips go last
    client.post("/v1/calls", json={"symbol": "NEW", "side": "buy", "entry": 100, "stop": 95, "qty": 2, "strategy": "Earnings drift"})
    new = next(x["nova"] for x in client.get("/v1/plans").json()["plans"] if x["symbol"] == "NEW")
    assert new["verdict"] == "skip" and [x["text"] for x in new["points"]] == ["This kind of signal is not proven yet."]


def test_advice_agrees_with_the_order_gate(client):
    _, p = by_id(client)
    for cid, n in p.items():
        o = client.post("/v1/orders/draft", json={"call_id": cid, "account_id": "paper-1"}).json()
        assert (o["state"] == "checked") == all(c["ok"] for c in n["checks"])
        if n["verdict"] == "do":
            assert (o["state"] == "checked") != n["wait"]


def approve(client, cid):
    o = client.post("/v1/orders/draft", json={"call_id": cid, "account_id": "paper-1"}).json()
    return client.post(f"/v1/orders/{o['id']}/place", json={"confirmed": True}) if o["state"] == "checked" else o


def test_a_buy_waits_for_the_sales_that_make_room(client):
    _, p = by_id(client)
    assert p["c_seed0"]["wait"] and "sales" in p["c_seed0"]["why"]
    assert approve(client, "c_seed0")["state"] == "blocked"  # the gate only trusts the real book
    for cid in ("c_seed3", "c_seed1", "c_seed4"):
        assert approve(client, cid).status_code == 200
    _, p = by_id(client)
    assert not p["c_seed0"]["wait"] and approve(client, "c_seed0").json()["state"] == "filled"


def test_old_limits_keep_the_users_numbers(tmp_path):
    from nova_engine.db import DB, SCHEMA
    path = str(tmp_path / "v2.db")
    con = sqlite3.connect(path)
    con.executescript("".join(SCHEMA[:2]) + "PRAGMA user_version=2;"
                      "INSERT INTO limits (position_pct, risk_pct, open_risk_pct, daily_loss_pct, dd_halt_pct, created_at) VALUES (8,1,6,2,15,'x');")
    con.close()
    db = DB(path)
    row = db.one("SELECT * FROM limits")
    assert (row["position_pct"], row["sector_pct"], row["stop_pct"], row["dd_halt_pct"]) == (8, 25, 10, 15)
    assert db.one("SELECT daily_loss_pct FROM limits_v1")["daily_loss_pct"] == 2


def test_approved_plan_is_reported_not_judged_again(client):
    o = client.post("/v1/orders/draft", json={"call_id": "c_seed1", "account_id": "paper-1"}).json()
    assert client.post(f"/v1/orders/{o['id']}/place", json={"confirmed": True}).json()["state"] == "filled"
    _, p = by_id(client)
    n = p["c_seed1"]
    assert n["title"] == "You approved this" and n["cash_change"] == pytest.approx(4681) and n["checks"] == []
    assert n["impact"]["position"][0] == n["impact"]["position"][1]


def test_cannot_sell_what_you_do_not_own(client):
    client.post("/v1/calls", json={"symbol": "ZZZ", "side": "sell", "entry": 10, "stop": 0, "qty": 5})
    n = next(x["nova"] for x in client.get("/v1/plans").json()["plans"] if x["symbol"] == "ZZZ")
    assert n["verdict"] == "skip" and n["cash_change"] == 0


def test_skip_and_restore(client):
    client.post("/v1/calls/c_seed0/skip")
    assert len(client.get("/v1/calls?status=new").json()) == 4
    assert client.post("/v1/calls/c_seed0/restore").status_code == 200
    assert client.post("/v1/calls/c_seed0/restore").status_code == 403
    assert client.post("/v1/calls/nope/restore").status_code == 404


def test_strategies_count_signals(client):
    rows = {s["id"]: s for s in client.get("/v1/strategies").json()}
    assert len(rows) == len(STRATEGIES) and rows["limit"]["waiting"] == 2 and rows["sector"]["signals"] == 0
    assert resolve("APEX-Swing")["id"] == "breakout" and resolve(None) is None and resolve("mine") is None


def test_old_sample_plans_are_refreshed_but_decisions_kept(tmp_path):
    path = str(tmp_path / "o.db")
    db = create_app(path, token="t").state.svc.db
    db.set_setting("sample_calls", 1)
    db.x("DELETE FROM calls WHERE id IN ('c_seed3','c_seed4')")
    db.x("UPDATE calls SET qty=4, reasons='[\"Position is 6.1% of book\"]' WHERE id='c_seed1'")
    db.x("UPDATE calls SET qty=99, status='skipped' WHERE id='c_seed0'")
    db.x("DELETE FROM positions WHERE symbol='AAPL'")
    db2 = create_app(path, token="t").state.svc.db
    q = {r["id"]: r for r in db2.q("SELECT * FROM calls")}
    assert q["c_seed1"]["qty"] == 10 and "6.1" not in q["c_seed1"]["reasons"]
    assert q["c_seed0"]["qty"] == 99 and q["c_seed0"]["status"] == "skipped"
    assert "c_seed3" in q and "c_seed4" not in q


def test_quick_mcp_list_never_leaks_config(monkeypatch, client):
    monkeypatch.setattr(claude_code, "user_servers", lambda: {"x": {"url": "https://h/?key=SECRET"}, "y": {"command": "c", "env": {"K": "SECRET"}}})
    r = client.get("/v1/claude/mcp?check=false")
    assert [(m["name"], m["transport"]) for m in r.json()["servers"]] == [("x", "http"), ("y", "stdio")] and "SECRET" not in r.text


def test_a_strategy_switched_off_sends_no_new_ideas(client):
    ids = lambda: {p["id"] for p in client.get("/v1/plans").json()["plans"]}  # noqa: E731
    before = ids()
    assert "c_seed2" in before
    assert client.put("/v1/settings/ideas_off", json={"value": ["drift"]}).status_code == 200
    assert ids() == before - {"c_seed2"}
    assert "c_seed2" not in {c["id"] for c in client.get("/v1/calls?status=new").json()}
    assert client.put("/v1/settings/ideas_off", json={"value": ["limit"]}).status_code == 422  # the safety rule always runs
    client.put("/v1/settings/ideas_off", json={"value": []})
    assert ids() == before
