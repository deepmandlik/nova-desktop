"""Risk gate. Pure code, no prompt can change it. Every order passes here before a broker sees it."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Limits:
    position_pct: float = 5.0
    risk_pct: float = 1.0
    open_risk_pct: float = 6.0
    daily_loss_pct: float = 2.0
    dd_halt_pct: float = 25.0


@dataclass
class OrderIntent:
    symbol: str
    side: str  # buy | sell | trim
    qty: float
    price: float
    stop: float | None = None


@dataclass
class BookState:
    equity: float
    position_value: dict[str, float] = field(default_factory=dict)
    open_risk: float = 0.0
    day_pnl: float = 0.0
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
        risk = order.qty * (order.price - (order.stop or 0))
        risk_pct = 100 * risk / book.equity if book.equity else 100
        c.append(Check("risk_per_trade", risk_pct <= limits.risk_pct + 1e-9, f"{risk_pct:.2f}% at stop, limit {limits.risk_pct}%"))
        open_pct = 100 * (book.open_risk + risk) / book.equity if book.equity else 100
        c.append(Check("open_risk", open_pct <= limits.open_risk_pct + 1e-9, f"{open_pct:.2f}% total, limit {limits.open_risk_pct}%"))
    day_pct = -100 * book.day_pnl / book.equity if book.equity and book.day_pnl < 0 else 0.0
    c.append(Check("daily_loss", day_pct < limits.daily_loss_pct, f"today −{day_pct:.2f}%, halt at {limits.daily_loss_pct}%"))
    c.append(Check("drawdown", book.drawdown_pct < limits.dd_halt_pct, f"drawdown {book.drawdown_pct:.1f}%, halt at {limits.dd_halt_pct}%"))
    if book.last_price:
        dev = abs(order.price / book.last_price - 1) * 100
        c.append(Check("price_sanity", dev <= 5, f"{dev:.1f}% from last"))
    c.append(Check("market_hours", book.market_open, "market open" if book.market_open else "market closed"))
    return c


def passed(checks: list[Check]) -> bool:
    return all(x.ok for x in checks)
