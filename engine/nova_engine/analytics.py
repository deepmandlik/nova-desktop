"""Performance numbers from the unitized NAV, so deposits never count as return. Pure functions, no DB."""

from __future__ import annotations

from math import sqrt

RISK_FREE = 0.05
DAYS = 252


def _mean(a: list[float]) -> float:
    return sum(a) / len(a) if a else 0.0


def _sd(a: list[float]) -> float:
    m = _mean(a)
    return sqrt(sum((x - m) ** 2 for x in a) / (len(a) - 1)) if len(a) > 1 else 0.0


def _cov(a: list[float], b: list[float]) -> float:
    ma, mb = _mean(a), _mean(b)
    return sum((x - ma) * (y - mb) for x, y in zip(a, b, strict=True)) / (len(a) - 1) if len(a) > 1 else 0.0


def returns(v: list[float]) -> list[float]:
    return [b / a - 1 for a, b in zip(v, v[1:], strict=False)]


def _yearly(v: list[float]) -> float:
    return (v[-1] / v[0]) ** (DAYS / (len(v) - 1)) - 1 if len(v) > 1 else 0.0


def _ratio(a: float, b: float) -> float | None:
    return a / b if b > 1e-12 else None


def drawdowns(v: list[float]) -> list[float]:
    out, peak = [], float("-inf")
    for x in v:
        peak = max(peak, x)
        out.append(x / peak - 1)
    return out


def basics(v: list[float]) -> dict:
    """The numbers that make sense for one series on its own."""
    r = returns(v)
    vol = _sd(r) * sqrt(DAYS)
    rf = RISK_FREE / DAYS
    down = sqrt(_mean([min(0.0, x - rf) ** 2 for x in r])) * sqrt(DAYS)
    excess = _mean(r) * DAYS - RISK_FREE
    dd = drawdowns(v)
    worst = -min(dd, default=0.0)
    return {"total": v[-1] / v[0] - 1 if len(v) > 1 else 0.0, "yearly": _yearly(v), "vol": vol, "down_vol": down, "max_dd": worst,
            "sharpe": _ratio(excess, vol), "sortino": _ratio(excess, down), "calmar": _ratio(_yearly(v), worst)}


def months(dates: list[str], v: list[float]) -> dict[str, float]:
    """Return per calendar month, from the last value of the month before."""
    out: dict[str, float] = {}
    base = prev = v[0] if v else 0.0
    cur = dates[0][:7] if dates else ""
    for d, x in zip(dates, v, strict=True):
        if d[:7] != cur:
            cur, base = d[:7], prev
        out[cur] = x / base - 1
        prev = x
    return out


def report(dates: list[str], nav: list[float], bench: list[float], name: str) -> dict:
    r, b = returns(nav), returns(bench)
    me, them = basics(nav), basics(bench)
    dd = drawdowns(nav)
    longest = run = 0
    for x in dd:
        run = run + 1 if x < -1e-9 else 0
        longest = max(longest, run)
    srt = sorted(r)
    cut = max(1, round(len(srt) * 0.05))
    beta = _cov(r, b) / _sd(b) ** 2 if _sd(b) else 0.0
    gap = [x - y for x, y in zip(r, b, strict=True)]
    track = _sd(gap) * sqrt(DAYS)
    up = [(x, y) for x, y in zip(r, b, strict=True) if y > 0]
    dn = [(x, y) for x, y in zip(r, b, strict=True) if y < 0]
    capture = lambda s: _ratio(abs(_mean([x for x, _ in s])), abs(_mean([y for _, y in s]))) if s else None  # noqa: E731
    mine, theirs = months(dates, nav), months(dates, bench)
    step = 0.005
    hist = [{"lo": k * step, "n": sum(1 for x in r if (x >= k * step or k == -6) and (x < (k + 1) * step or k == 5))} for k in range(-6, 6)]
    return {
        "bench": name, "since": dates[0] if dates else None, "days": len(r), "you": me, "them": them,
        "best_day": max(r, default=0.0), "worst_day": min(r, default=0.0), "green_days": sum(1 for x in r if x > 0) / (len(r) or 1),
        "longest_dd": longest, "now_dd": dd[-1] if dd else 0.0, "var95": -srt[cut - 1] if srt else 0.0, "cvar95": -_mean(srt[:cut]),
        "beta": beta, "alpha": _mean(r) * DAYS - (RISK_FREE + beta * (_mean(b) * DAYS - RISK_FREE)),
        "corr": _cov(r, b) / (_sd(r) * _sd(b)) if _sd(r) and _sd(b) else 0.0,
        "tracking": track, "info": _ratio(_mean(gap) * DAYS, track), "up_capture": capture(up), "down_capture": capture(dn),
        "months": [{"m": k, "you": x, "them": theirs.get(k, 0.0)} for k, x in mine.items()],
        "drawdown": [{"d": d, "v": x} for d, x in zip(dates, dd, strict=True)], "hist": hist,
    }


# Sample swings (moves with the market, own yearly swing) until real price history is connected.
SWING = {"ETF": (1.0, 0.02), "Tech": (1.35, 0.24), "Staples": (0.7, 0.14), "Health": (0.75, 0.2), "Financials": (1.1, 0.16), "Energy": (0.9, 0.2)}
OWN = {"NVDA": (1.8, 0.36), "AMD": (1.75, 0.38), "AVGO": (1.5, 0.32), "MSFT": (1.1, 0.15), "AAPL": (1.15, 0.18)}
MARKET_VOL = 0.16


def risk_mix(value: dict[str, float], sectors: dict[str, str]) -> dict:
    """How much of the swing each holding causes, and the same holdings weighted so each causes an equal share."""
    syms = [s for s, v in value.items() if v > 0]
    total = sum(value[s] for s in syms)
    if len(syms) < 2:
        return {"rows": [], "vol": None, "even_vol": None}
    p = [OWN.get(s) or SWING.get(sectors.get(s, ""), (1.1, 0.25)) for s in syms]
    cov = [[a[0] * b[0] * MARKET_VOL**2 + (a[1] ** 2 if i == j else 0.0) for j, b in enumerate(p)] for i, a in enumerate(p)]

    def split(w: list[float]) -> tuple[float, list[float]]:
        m = [sum(c * x for c, x in zip(row, w, strict=True)) for row in cov]
        var = sum(x * y for x, y in zip(w, m, strict=True))
        return sqrt(var), [x * y / var for x, y in zip(w, m, strict=True)]

    now = [value[s] / total for s in syms]
    even = [1 / len(syms)] * len(syms)
    for _ in range(200):
        share = split(even)[1]
        even = [w * sqrt((1 / len(syms)) / s) for w, s in zip(even, share, strict=True)]
        t = sum(even)
        even = [w / t for w in even]
    vol, share = split(now)
    rows = [{"symbol": s, "weight": w, "risk": k, "even": e} for s, w, k, e in zip(syms, now, share, even, strict=True)]
    return {"rows": sorted(rows, key=lambda x: -x["risk"]), "vol": vol, "even_vol": split(even)[0]}
