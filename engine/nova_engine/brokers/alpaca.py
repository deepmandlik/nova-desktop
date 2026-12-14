"""Alpaca trading API v2. Key + secret come from the macOS Keychain via the app, never from disk."""

from __future__ import annotations

import httpx

from .base import BrokerAdapter, BrokerError, Fill


class AlpacaBroker(BrokerAdapter):
    name = "alpaca"
    capabilities = {"paper": True, "fractional": True, "bracket": True}

    def __init__(self, config: dict):
        super().__init__(config)
        base = "https://paper-api.alpaca.markets" if config.get("paper", True) else "https://api.alpaca.markets"
        self.http = httpx.Client(
            base_url=config.get("base_url", base),
            headers={"APCA-API-KEY-ID": config.get("key", ""), "APCA-API-SECRET-KEY": config.get("secret", "")},
            timeout=10,
        )

    def _get(self, path: str):
        r = self.http.get(path)
        if r.status_code == 401:
            raise BrokerError("alpaca: key rejected")
        r.raise_for_status()
        return r.json()

    def session_status(self) -> str:
        try:
            self._get("/v2/account")
            return "ok"
        except Exception as e:  # noqa: BLE001
            return f"error: {e}"

    def positions(self) -> list[dict]:
        return [
            {"symbol": p["symbol"], "qty": float(p["qty"]), "avg_cost": float(p["avg_entry_price"]),
             "last": float(p["current_price"])}
            for p in self._get("/v2/positions")
        ]

    def cash(self) -> float:
        return float(self._get("/v2/account")["cash"])

    def place(self, symbol, side, qty, limit_price, stop) -> Fill:
        body = {"symbol": symbol, "qty": str(qty), "side": "buy" if side == "buy" else "sell",
                "type": "limit" if limit_price else "market", "time_in_force": "day"}
        if limit_price:
            body["limit_price"] = str(limit_price)
        if stop and side == "buy":
            body.update(order_class="oto", stop_loss={"stop_price": str(stop)})
        r = self.http.post("/v2/orders", json=body)
        if r.status_code >= 400:
            return Fill("", "rejected", reason=r.json().get("message", r.text))
        o = r.json()
        return Fill(o["id"], "submitted" if o["status"] != "filled" else "filled")

    def cancel(self, broker_order_id: str) -> None:
        self.http.delete(f"/v2/orders/{broker_order_id}").raise_for_status()
