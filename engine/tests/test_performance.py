import pytest
from fastapi.testclient import TestClient

from nova_engine import analytics
from nova_engine.api import create_app


@pytest.fixture
def client(tmp_path):
    return TestClient(create_app(str(tmp_path / "t.db"), token="t"), headers={"Authorization": "Bearer t"})


def test_numbers_by_hand():
    dates = ["2026-01-30", "2026-02-02", "2026-02-27", "2026-03-02"]
    nav, bench = [100, 110, 99, 108.9], [100, 105, 99.75, 104.7375]  # you move exactly twice as much as the benchmark
    r = analytics.report(dates, nav, bench, "SPY")
    assert r["you"]["total"] == pytest.approx(0.089) and r["you"]["max_dd"] == pytest.approx(0.1)
    assert r["beta"] == pytest.approx(2) and r["corr"] == pytest.approx(1)
    assert r["up_capture"] == pytest.approx(2) and r["down_capture"] == pytest.approx(2)
    assert [round(m["you"], 4) for m in r["months"]] == [0, -0.01, 0.1]
    assert r["longest_dd"] == 2 and r["var95"] == pytest.approx(0.1) and sum(h["n"] for h in r["hist"]) == 3


def test_flat_series_has_no_ratio():
    assert analytics.basics([100, 100, 100])["sharpe"] is None


def test_even_mix_really_is_even():
    m = analytics.risk_mix({"NVDA": 8000, "VOO": 1000, "XOM": 1000}, {"NVDA": "Tech", "VOO": "ETF", "XOM": "Energy"})
    assert sum(x["weight"] for x in m["rows"]) == pytest.approx(1) and sum(x["risk"] for x in m["rows"]) == pytest.approx(1)
    assert m["rows"][0]["symbol"] == "NVDA" and m["rows"][0]["risk"] > m["rows"][0]["weight"]
    assert sum(x["even"] for x in m["rows"]) == pytest.approx(1) and m["even_vol"] < m["vol"]


def test_benchmark_choice_changes_every_number(client):
    spy = client.get("/v1/performance").json()["report"]
    assert spy["bench"] == "SPY" and 0.5 < spy["beta"] < 2
    assert client.put("/v1/settings/benchmark", json={"value": "DOGE"}).status_code == 422
    client.put("/v1/settings/benchmark", json={"value": "QQQ"})
    qqq = client.get("/v1/performance").json()["report"]
    assert qqq["bench"] == "QQQ" and qqq["them"]["total"] != spy["them"]["total"] and qqq["you"] == spy["you"]
    s = client.get("/v1/summary").json()
    assert s["bench"] == "QQQ" and s["bench_twr"] == pytest.approx(qqq["them"]["total"])


def test_goal_is_the_users_own(client):
    assert client.get("/v1/settings/goal").json()["value"] is None
    for bad in (0, -5, "lots", True):
        assert client.put("/v1/settings/goal", json={"value": bad}).status_code == 422
    assert client.put("/v1/settings/goal", json={"value": 80000}).status_code == 200
    assert client.get("/v1/settings/goal").json()["value"] == 80000


def test_older_install_gets_qqq(tmp_path):
    from nova_engine.db import DB
    from nova_engine.seed import seed
    db = DB(tmp_path / "o.db")
    seed(db)
    db.x("UPDATE nav_daily SET bench_qqq=NULL")
    db.set_setting("sample_bench", 1)
    seed(db)
    assert db.one("SELECT COUNT(*) AS n FROM nav_daily WHERE bench_qqq IS NULL")["n"] == 0
