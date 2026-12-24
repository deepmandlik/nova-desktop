"""Demo data for a fresh install, so every screen has something to show. Marked as sample in settings."""

from __future__ import annotations

import json
import math
import random
from datetime import date, timedelta

from .db import DB, now
from .nav import unitize

POSITIONS = [
    ("NVDA", 40, 98.2, 182.4, "Tech"), ("MSFT", 14, 402.0, 468.1, "Tech"), ("AVGO", 3, 171.0, 241.2, "Tech"),
    ("AAPL", 18, 201.5, 226.9, "Tech"), ("COST", 3, 860.0, 912.4, "Staples"), ("LLY", 4, 720.0, 798.3, "Health"),
    ("JPM", 10, 210.0, 248.6, "Financials"), ("XOM", 16, 108.0, 112.3, "Energy"), ("AMD", 15, 150.0, 139.8, "Tech"),
    ("VOO", 10, 480.0, 552.0, "ETF"),
]


# id, symbol, side, entry, stop, target, qty, reasons, strategy
CALLS = [
    ("c_seed0", "AVGO", "buy", 241.2, 229.5, 266.0, 3, ["Broadcom closed above its 20-day high with 1.8 times the usual trading.",
                                                         "Its longer trend is up, and chip stocks are leading the market."], "20-day breakout"),
    ("c_seed1", "MSFT", "trim", 468.1, 0, None, 10, ["Microsoft grew well past your limit for one holding.",
                                                      "Nothing is wrong with the company. The position is just too big."], "Your position limit"),
    ("c_seed2", "AMD", "buy", 140.5, 132.0, 158.0, 6, ["AMD beat its earnings forecast and raised its outlook."], "Earnings drift"),
    ("c_seed3", "NVDA", "trim", 182.4, 0, None, 29, ["NVIDIA is your biggest holding, far past your limit for one stock."], "Your position limit"),
    ("c_seed4", "AAPL", "sell", 226.9, 0, None, 18, ["Apple has used its 90 days and stopped short of its target.",
                                                      "The rule leaves instead of hoping."], "Quality on pullback"),
]


def _add_call(db: DB, c: tuple, t: str) -> None:
    cid, s, side, e, st, tg, q, rs, strat = c
    db.x("INSERT OR IGNORE INTO calls (id, created_at, symbol, side, entry, stop, target, qty, reasons, strategy) VALUES (?,?,?,?,?,?,?,?,?,?)",
         (cid, t, s, side, e, st, tg, q, json.dumps(rs), strat))


def refresh_sample_calls(db: DB) -> None:
    """Older installs hold sample plans whose text no longer matches the sample book. Only untouched sample rows change."""
    if not db.setting("sample_data") or db.setting("sample_calls", 1) >= 2:
        return
    t = now()
    for c in CALLS:
        cid, s, side, e, st, tg, q, rs, strat = c
        old = db.one("SELECT status FROM calls WHERE id=?", (cid,))
        if old and old["status"] == "new":
            db.x("UPDATE calls SET side=?, entry=?, stop=?, target=?, qty=?, reasons=?, strategy=? WHERE id=?",
                 (side, e, st, tg, q, json.dumps(rs), strat, cid))
        elif not old and db.one("SELECT 1 AS x FROM positions WHERE account_id='paper-1' AND symbol=? AND qty>=?", (s, q)):
            _add_call(db, c, t)
    db.set_setting("sample_calls", 2)
    db.audit("system", "seed.refresh_calls", {})


def refresh_sample_benchmarks(db: DB) -> None:
    """Sample SPY and QQQ that move with the sample book the way a real market would, so beta and the rest make sense."""
    if not db.setting("sample_data") or db.setting("sample_bench", 1) >= 2:
        return
    rnd, rows = random.Random(11), db.q("SELECT date, nav_per_unit FROM nav_daily ORDER BY date")
    spy = qqq = 100.0
    prev = None
    for r in rows:
        if prev:
            m = 0.0002 + 0.6 * (r["nav_per_unit"] / prev - 1) + rnd.gauss(0, 0.0045)
            spy *= 1 + m
            qqq *= 1 + 0.0001 + 1.2 * m + rnd.gauss(0, 0.0035)
        prev = r["nav_per_unit"]
        db.x("UPDATE nav_daily SET benchmark=?, bench_qqq=? WHERE date=?", (spy, qqq, r["date"]))
    db.set_setting("sample_bench", 2)


def seed(db: DB) -> None:
    if db.one("SELECT 1 AS x FROM accounts"):
        refresh_sample_calls(db)
        refresh_sample_benchmarks(db)
        return
    t = now()
    db.x("INSERT INTO accounts VALUES (?,?,?,?,?,?,?,?)", ("paper-1", "paper", "Nova Paper", "USD", "paper", 1, None, t))
    db.x("INSERT INTO accounts VALUES (?,?,?,?,?,?,?,?)", ("nisa-1", "paper", "NISA (locked)", "JPY", "paper", 0, None, t))
    for s, q, avg, last, sec in POSITIONS:
        db.x("INSERT INTO positions VALUES (?,?,?,?,?,?,?)", ("paper-1", s, q, avg, last, sec, t))
    invested = sum(q * avg for _, q, avg, _, _ in POSITIONS)
    db.x("INSERT INTO transactions (account_id, ts, type, amount, source, source_id) VALUES (?,?,?,?,?,?)",
         ("paper-1", "2024-07-01T00:00:00+00:00", "deposit", invested + 6200, "seed", "dep-1"))
    db.x("INSERT INTO transactions (account_id, ts, type, amount, source, source_id) VALUES (?,?,?,?,?,?)",
         ("paper-1", "2024-07-01T00:00:01+00:00", "trade", -invested, "seed", "buy-all"))
    for i, (s, amt) in enumerate([("MSFT", 11.6), ("AAPL", 4.5), ("JPM", 11.5), ("XOM", 15.2), ("COST", 3.5)]):
        db.x("INSERT INTO transactions (account_id, ts, type, symbol, amount, source, source_id) VALUES (?,?,?,?,?,?,?)",
             ("paper-1", f"2026-1{i % 2}-15T00:00:00+00:00", "dividend", s, amt, "seed", f"div-{i}"))
    rnd = random.Random(7)
    # Sample history that ends exactly at today's book (positions + cash), so the Value chart and the KPIs agree.
    target = sum(q * last for _, q, _, last, _ in POSITIONS) + 6200
    d, b, steps, bench = date(2024, 7, 1), 100.0, [], []
    while d <= date.today():
        if d.weekday() < 5:
            r = 0.0003 + rnd.gauss(0, 0.0095) + 0.002 * math.sin(len(steps) / 40)
            b *= 1 + 0.00045 + rnd.gauss(0, 0.009)
            steps.append((d.isoformat(), r, 500.0 if d.day <= 3 and steps and steps[-1][0][:7] != d.isoformat()[:7] else 0.0))
            bench.append(b)
        d += timedelta(days=1)
    steps[-1] = (steps[-1][0], 0.004, 0.0)  # calm last day: the demo never starts inside a daily-loss halt
    growth = math.prod(1 + r for _, r, _ in steps)
    tail, flows_fv = 1.0, 0.0
    for _, r, flow in reversed(steps):
        tail *= 1 + r
        flows_fv += flow * tail
    v = (target - flows_fv) / growth
    rows = []
    for dt, r, flow in steps:
        v = v * (1 + r) + flow
        rows.append((dt, round(v, 2), flow))
    for r, bm in zip(unitize(rows), bench, strict=True):
        db.x("INSERT INTO nav_daily (date, value, units, nav_per_unit, net_flow, benchmark) VALUES (?,?,?,?,?,?)",
             (r["date"], r["value"], r["units"], r["nav_per_unit"], r["net_flow"], bm))
    for c in CALLS:
        _add_call(db, c, t)
    for kind, title, body in [("brief", "Briefing ready", "5 ideas: 2 trims, 1 exit, 2 buys."),
                              ("alert", "AAPL near stop", "Within 1% of 224."),
                              ("call", "New call: BUY AVGO", "Closed above its 20-day high.")]:
        db.x("INSERT INTO notifications (ts, kind, title, body) VALUES (?,?,?,?)", (t, kind, title, body))
    db.set_setting("sample_data", True)
    db.set_setting("sample_calls", 2)
    refresh_sample_benchmarks(db)
    db.set_setting("brain", {"kind": "claude-code"})
    db.audit("system", "seed", {"positions": len(POSITIONS)})
