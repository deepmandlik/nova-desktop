"""The strategies Nova follows. The user never picks one: Nova reads their signals, checks each against the book
and the limits, and says what it would do and why. Results are sample figures until a market-data source is connected."""

from __future__ import annotations

from .risk import BookState, Limits, OrderIntent, check_order

# trust: 0 = not used, 1 = still testing (Nova says skip), 2-5 = Nova may back its signals.
STRATEGIES = [
    {"id": "limit", "name": "Your position limit", "kind": "rule", "trust": 5, "win": None, "avg": None, "n": None,
     "rule": "Trims any holding that grows past your own limit.", "aliases": ["Position cap"]},
    {"id": "core", "name": "Monthly top-up", "kind": "signal", "trust": 5, "win": None, "avg": 1.4, "n": 12,
     "rule": "Buys the S&P 500 every month, whatever the price.", "aliases": []},
    {"id": "quality", "name": "Quality on pullback", "kind": "signal", "trust": 4, "win": 64, "avg": 7.8, "n": 22,
     "rule": "Buys strong companies after a dip. Leaves at the target, the exit, or after 90 days.",
     "aliases": ["Pullback", "Quality pullback"]},
    {"id": "breakout", "name": "20-day breakout", "kind": "signal", "trust": 3, "win": 51, "avg": 5.1, "n": 18,
     "rule": "Buys when a stock closes above its 20-day high with heavy trading.", "aliases": ["APEX-Swing", "Breakout"]},
    {"id": "drift", "name": "Earnings drift", "kind": "signal", "trust": 1, "win": 43, "avg": -0.6, "n": 12,
     "rule": "Buys after strong earnings and a raised outlook.", "aliases": []},
    {"id": "sector", "name": "Sector rotation", "kind": "signal", "trust": 0, "win": None, "avg": None, "n": 0,
     "rule": "Moves each month to the strongest sectors.", "aliases": []},
]


def resolve(name: str | None) -> dict | None:
    """The known strategy behind a call, by name or an older name."""
    low = (name or "").strip().lower()
    return next((s for s in STRATEGIES if low and low in {s["name"].lower(), s["id"], *(a.lower() for a in s["aliases"])}), None)


FAILED = {
    "position_size": "It would be {w1:.1f}% of your money, over your {position_pct:g}% limit for one holding.",
    "sector_size": "{area} would be {s1:.1f}% of your money, over your {sector_pct:g}% limit for one area.",
    "stop_loss": "The exit is too far away. You could lose more than {stop_pct:g}% on this trade.",
    "has_stop": "The plan has no exit price, so the loss has no floor.",
    "drawdown": "You are {dd:.1f}% below your peak, so Nova pauses new buys.",
    "price_sanity": "The price moved too far from the plan. It needs a fresh look.",
    "account_tradable": "This account is locked. Nova never trades it.",
    "mode": "Live trading is off.",
    "qty_positive": "The plan has no share count.",
    "market_hours": "The market is closed.",
}


# The area of well-known companies, for buys of something the user does not hold yet.
SECTORS = {**dict.fromkeys(("NVDA", "MSFT", "AVGO", "AAPL", "AMD", "ADBE", "INTC", "ORCL", "CRM", "PLTR", "ASML", "IBM"), "Tech"),
           **dict.fromkeys(("GOOGL", "GOOG", "META", "NFLX", "DIS"), "Internet"), **dict.fromkeys(("AMZN", "TSLA", "NKE", "MCD", "HD"), "Consumer"),
           **dict.fromkeys(("COST", "WMT", "KO", "PEP", "PG"), "Staples"), **dict.fromkeys(("LLY", "JNJ", "UNH", "PFE", "MRK", "ABBV"), "Health"),
           **dict.fromkeys(("JPM", "BAC", "GS", "V", "MA", "BRK.B"), "Financials"), **dict.fromkeys(("XOM", "CVX"), "Energy"),
           **dict.fromkeys(("BA", "CAT", "GE"), "Industry"), **dict.fromkeys(("VOO", "SPY", "QQQ", "TQQQ", "VTI"), "ETF")}


LEVERAGED = {"TQQQ", "SQQQ", "UPRO", "SPXL", "SOXL", "QLD", "SSO"}


def one_company(sym: str, sectors: dict[str, str]) -> bool:
    """Does the per-stock limit describe this holding? Plain index funds already hold many companies. The order gate
    itself stays stricter and checks every buy, funds included."""
    return sym in LEVERAGED or (sectors.get(sym) or SECTORS.get(sym)) != "ETF"


def by_sector(value: dict[str, float], sectors: dict[str, str]) -> dict[str, float]:
    out: dict[str, float] = {}
    for sym, v in value.items():
        area = sectors.get(sym) or SECTORS.get(sym) or "Other"
        out[area] = out.get(area, 0.0) + v
    return out


def review(call: dict, account: dict, limits: Limits, book: BookState, cash: float, sectors: dict[str, str], freed: BookState | None = None) -> dict:
    """Nova's advice on one call: the same risk gate an order passes, plus how far the signal is trusted.
    `freed` is the book after the sales Nova suggests. A buy that only fits once those are done is still a yes,
    but `checks` always describe the real book, so the order stays blocked until the sales have happened."""
    sym, eq = call["symbol"], book.equity or 1
    held = book.position_value.get(sym, 0.0)
    sign = 1 if call["side"] == "buy" else -1
    amount = call["qty"] * call["entry"]
    settled = call.get("status") not in (None, "new", "skipped")  # already ordered: report it, don't judge it again
    if settled:
        after = held
    elif sign < 0:
        amount = min(amount, held)
        after = held - amount
    else:
        after = held + amount
    w0, w1 = 100 * held / eq, 100 * after / eq
    sector = sectors.get(sym) or SECTORS.get(sym)
    sec0 = book.sector_value.get(sector, 0.0) if sector else 0.0
    strat = resolve(call["strategy"])
    intent = OrderIntent(sym, call["side"], call["qty"], call["entry"], call["stop"], sector)
    checks = [] if settled else check_order(intent, account, limits, book)
    failed = [c for c in checks if not c.ok]
    still = {c.rule for c in check_order(intent, account, limits, freed) if not c.ok} if failed and freed and sign > 0 else {c.rule for c in failed}
    wait = bool(failed) and not still  # only the sales stand between this buy and the limits
    points: list[dict] = []
    for c in failed:
        if c.rule in still:
            points.append({"ok": False, "text": FAILED.get(c.rule, c.detail).format(
                w1=w1, s1=100 * (sec0 + amount) / eq, area=sector or "This area", dd=book.drawdown_pct, **vars(limits))})
    if sign < 0 and held <= 0 and not settled:
        points.append({"ok": False, "text": f"You do not own any {sym} to sell."})
    if strat and strat["trust"] < 2 and not settled:
        points.append({"ok": False, "text": "This kind of signal is not proven yet."})
    verdict = "skip" if points else "do"

    lim = limits.position_pct
    risk = call["qty"] * (call["entry"] - call["stop"]) if sign > 0 and call["stop"] else None
    if settled:
        title, why = "You approved this", f"The order went to your paper account. {sym} is now {w0:.1f}% of your money."
    elif verdict == "skip":
        title, why = "I would skip this", points[0]["text"]
    elif call["side"] == "trim":
        title = "Trim it back"
        why = f"{sym} is {w0:.1f}% of your money and your limit is {lim:g}%. One bad day there would hurt you more than it should."
        points.append({"ok": True, "text": f"Brings it down to {w1:.1f}%" + (", still over your limit" if w1 > lim else ", inside your limit")})
        points.append({"ok": True, "text": "You keep the rest"})
    elif call["side"] == "sell":
        title, why = "Let it go", f"The rule that bought {sym} now says leave. Selling frees ${amount:,.0f} for a stronger idea."
        points.append({"ok": True, "text": f"Takes {w0:.1f}% out of one stock"})
    else:
        title = "Good fit"
        why = (f"It fits once you make the sales above. {sector or 'This area'} is over your {limits.sector_pct:g}% limit until then." if wait
               else f"It passes every limit you set. {sym} would be {w1:.1f}% of your money.")
        points.append({"ok": True, "text": f"Under your {lim:g}% limit for one holding"})
        if risk is not None:
            points.append({"ok": True, "text": f"If it fails you lose about ${risk:,.0f}, or {100 * risk / eq:.1f}%"})
    return {
        "verdict": verdict, "wait": wait and verdict == "do", "title": title, "why": why, "points": points, "checks": [c.as_dict() for c in checks],
        "strategy": {k: strat[k] for k in ("id", "name", "rule", "trust", "win", "avg", "n")} if strat
        else {"id": "other", "name": call["strategy"] or "Nova's own idea", "rule": "", "trust": None, "win": None, "avg": None, "n": None},
        "cash_change": round(-sign * amount, 2), "sector": sector,
        "impact": {
            "position": [w0, w1], "sector": [100 * sec0 / eq, 100 * (sec0 + after - held) / eq] if sector else None,
            "cash": [100 * cash / eq, 100 * (cash + held - after) / eq],
        },
        "risk": round(risk, 2) if risk is not None else None,
        "reward": round(call["qty"] * (call["target"] - call["entry"]), 2) if sign > 0 and call["target"] else None,
    }
