"""IBKR Client Portal Gateway, running on the user's Mac (https://localhost:5000). The user signs in
with 2FA in their browser; Nova keeps the session alive with /tickle and never sees the password."""

from __future__ import annotations

import httpx

from .base import BrokerAdapter, BrokerError, Fill


class IbkrClientPortal(BrokerAdapter):
    name = "ibkr"
    capabilities = {"paper": True, "fractional": False, "bracket": True}

    def __init__(self, config: dict):
        super().__init__(config)
        self.account = config.get("account_id", "")
        self.http = httpx.Client(base_url=config.get("base_url", "https://localhost:5000/v1/api"), verify=False, timeout=10)

    def session_status(self) -> str:
        try:
            r = self.http.post("/tickle")
            auth = r.json().get("iserver", {}).get("authStatus", {})
            return "ok" if auth.get("authenticated") else "expired"
        except httpx.HTTPError:
            return "gateway_offline"

    def positions(self) -> list[dict]:
        r = self.http.get(f"/portfolio/{self.account}/positions/0")
        r.raise_for_status()
        return [
            {"symbol": p.get("contractDesc"), "qty": p["position"], "avg_cost": p["avgCost"], "last": p["mktPrice"],
             "conid": p["conid"]}
            for p in r.json()
        ]

    def cash(self) -> float:
        r = self.http.get(f"/portfolio/{self.account}/ledger")
        r.raise_for_status()
        return float(r.json().get("BASE", {}).get("cashbalance", 0))

    def _conid(self, symbol: str) -> int:
        r = self.http.get("/iserver/secdef/search", params={"symbol": symbol})
        r.raise_for_status()
        hits = r.json()
        if not hits:
            raise BrokerError(f"no IBKR contract for {symbol}")
        return int(hits[0]["conid"])

    def place(self, symbol, side, qty, limit_price, stop) -> Fill:
        order = {"conid": self._conid(symbol), "side": "BUY" if side == "buy" else "SELL", "quantity": qty,
                 "orderType": "LMT" if limit_price else "MKT", "price": limit_price, "tif": "DAY"}
        r = self.http.post(f"/iserver/account/{self.account}/orders", json={"orders": [order]})
        data = r.json()
        # IBKR answers with confirmation questions; the user already confirmed in Nova, so reply once.
        while isinstance(data, list) and data and "id" in data[0] and "order_id" not in data[0]:
            r = self.http.post(f"/iserver/reply/{data[0]['id']}", json={"confirmed": True})
            data = r.json()
        if r.status_code >= 400 or not isinstance(data, list):
            return Fill("", "rejected", reason=str(data))
        return Fill(str(data[0].get("order_id")), "submitted")
