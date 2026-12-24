"""Risk gate. Pure code, no prompt can change it. Every order passes here before a broker sees it."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Limits:
    position_pct: float = 5.0  # most in one company
    sector_pct: float = 25.0  # most in one area, like tech
    stop_pct: float = 10.0  # furthest an exit may sit below the buy price
    dd_halt_pct: float = 25.0  # no new buys this far below the peak


# Funds already spread money over many areas, so the area limit does not apply to them.
SPREAD = {"ETF"}


@dataclass
class OrderIntent:
    symbol: str
    side: str  # buy | sell | trim
    qty: float
    price: float
    stop: float | None = None
    sector: str | None = None


@dataclass
class BookState:
    equity: float
    position_value: dict[str, float] = field(default_factory=dict)
    sector_value: dict[str, float] = field(default_factory=dict)  # holdings with no known area sit under "Other"
    drawdown_pct: float = 0.0
    last_price: float | None = None
    market_open: bool = True


@dataclass
class Check:
    rule: str
    ok: bool
    detail: str

    def as_dict(self) -> dict:
        return {"rule": self.rule, "ok": self.ok, "detail": self.detail}


def check_order(
    order: OrderIntent, account: dict, limits: Limits, book: BookState, live: bool = False
) -> list[Check]:
    c: list[Check] = []
    tradable = bool(account.get("tradable", 1))
    c.append(Check("account_tradable", tradable, f"{account.get('label', '?')} " + ("is tradable" if tradable else "is locked (e.g. NISA)")))
    c.append(Check("mode", account.get("kind") == "paper" or live, "paper" if account.get("kind") == "paper" else "live needs live mode on"))
    c.append(Check("qty_positive", order.qty > 0, f"qty {order.qty}"))
    if order.side == "buy":
        c.append(Check("has_stop", order.stop is not None and order.stop < order.price, f"stop {order.stop} below {order.price}"))
        new_value = book.position_value.get(order.symbol, 0.0) + order.qty * order.price
        pct = 100 * new_value / book.equity if book.equity else 100
        c.append(Check("position_size", pct <= limits.position_pct + 1e-9, f"{pct:.2f}% of book, limit {limits.position_pct}%"))
        area = order.sector or "Other"
        if area not in SPREAD:
            sec = 100 * (book.sector_value.get(area, 0.0) + order.qty * order.price) / book.equity if book.equity else 100
            c.append(Check("sector_size", sec <= limits.sector_pct + 1e-9, f"{area} {sec:.2f}% of book, limit {limits.sector_pct}%"))
        loss = 100 * (1 - (order.stop or 0) / order.price) if order.price else 100
        c.append(Check("stop_loss", loss <= limits.stop_pct + 1e-9, f"exit {loss:.2f}% below entry, limit {limits.stop_pct}%"))
        # Only buys pause: a big fall must never stop the user from selling.
        c.append(Check("drawdown", book.drawdown_pct < limits.dd_halt_pct, f"{book.drawdown_pct:.1f}% below peak, pause at {limits.dd_halt_pct}%"))
    if book.last_price:
        dev = abs(order.price / book.last_price - 1) * 100
        c.append(Check("price_sanity", dev <= 5, f"{dev:.1f}% from last"))
    c.append(Check("market_hours", book.market_open, "market open" if book.market_open else "market closed"))
    return c


def passed(checks: list[Check]) -> bool:
    return all(x.ok for x in checks)
