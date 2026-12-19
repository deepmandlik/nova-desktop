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


def seed(db: DB) -> None:
    if db.one("SELECT 1 AS x FROM accounts"):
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
        db.x("INSERT INTO nav_daily VALUES (?,?,?,?,?,?)",
             (r["date"], r["value"], r["units"], r["nav_per_unit"], r["net_flow"], bm))
    calls = [
        ("AVGO", "buy", 241.2, 229.5, 266.0, 3, ["Closed above the 20-day high on 1.8× volume", "Weekly trend up, above 10 and 30-week lines",
                                                 "Sector strong: semis leading the market", "Risk 0.9% of book at the stop"], "APEX-Swing"),
        ("MSFT", "trim", 468.1, 0, None, 4, ["Position is 6.1% of book, over the 5% cap", "Trim back to 5%, keep the core"], "Position cap"),
        ("AMD", "buy", 140.5, 132.0, 158.0, 6, ["Pullback into the 140–141 support zone", "Higher low on the daily chart"], "Pullback"),
    ]
    for i, (s, side, e, st, tg, q, rs, strat) in enumerate(calls):
        db.x("INSERT INTO calls (id, created_at, symbol, side, entry, stop, target, qty, reasons, strategy) VALUES (?,?,?,?,?,?,?,?,?,?)",
             (f"c_seed{i}", t, s, side, e, st, tg, q, json.dumps(rs), strat))
    for kind, title, body in [("brief", "Briefing ready", "2 setups, 1 trim, Fed at 04:00."),
                              ("alert", "AAPL near stop", "Within 1% of 224."),
                              ("call", "New call: BUY AVGO", "20-day breakout, APEX-Swing 5/5.")]:
        db.x("INSERT INTO notifications (ts, kind, title, body) VALUES (?,?,?,?)", (t, kind, title, body))
    db.set_setting("sample_data", True)
    db.set_setting("brain", {"kind": "claude-code"})
    db.audit("system", "seed", {"positions": len(POSITIONS)})
