"""Built-in paper broker: fills limit orders immediately at the limit price. Default for every new user."""

from __future__ import annotations

import uuid

from .base import BrokerAdapter, Fill


class PaperBroker(BrokerAdapter):
    name = "paper"
    capabilities = {"paper": True, "fractional": True, "bracket": False}

    def session_status(self) -> str:
        return "ok"

    def positions(self) -> list[dict]:
        return []

    def cash(self) -> float:
        return float(self.config.get("cash", 0))

    def place(self, symbol, side, qty, limit_price, stop) -> Fill:
        if limit_price is None or limit_price <= 0:
            return Fill(str(uuid.uuid4()), "rejected", reason="paper broker needs a limit price")
        return Fill(f"paper-{uuid.uuid4().hex[:10]}", "filled", qty, limit_price)
