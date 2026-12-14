"""nova-mcp: the tools an AI brain may call. Read, analyse, propose. There is deliberately no place/cancel tool."""

from __future__ import annotations

import os

import httpx
from mcp.server.fastmcp import FastMCP

URL = os.environ.get("NOVA_ENGINE_URL", "http://127.0.0.1:8765")
HEADERS = {"Authorization": f"Bearer {os.environ.get('NOVA_TOKEN', '')}"}
mcp = FastMCP("nova")


def _get(path: str, **params):
    r = httpx.get(URL + path, headers=HEADERS, params=params, timeout=15)
    r.raise_for_status()
    return r.json()


@mcp.tool()
def get_portfolio() -> dict:
    """Total value, cash, today's change, return since start vs SPY, max drawdown."""
    return _get("/v1/summary")


@mcp.tool()
def get_positions() -> list:
    """Every open position with qty, average cost, last price, value and unrealized P&L."""
    return _get("/v1/positions")


@mcp.tool()
def get_nav() -> list:
    """Daily unitized NAV series (flow-immune) with SPY benchmark."""
    return _get("/v1/nav")[-260:]


@mcp.tool()
def get_calls() -> list:
    """Nova's open and past calls with reasons and status."""
    return _get("/v1/calls")


@mcp.tool()
def get_limits() -> dict:
    """The user's hard risk limits. Read-only for the AI."""
    return _get("/v1/limits")


@mcp.tool()
def propose_call(symbol: str, side: str, entry: float, stop: float, qty: float, reasons: list[str],
                 target: float | None = None, strategy: str | None = None) -> dict:
    """Propose a trade idea. It appears in the Orders screen; the user must press Place. side: buy | sell | trim."""
    r = httpx.post(URL + "/v1/calls", headers=HEADERS, timeout=15, json={
        "symbol": symbol, "side": side, "entry": entry, "stop": stop, "qty": qty, "reasons": reasons,
        "target": target, "strategy": strategy})
    r.raise_for_status()
    return r.json()


def main() -> None:
    mcp.run()


if __name__ == "__main__":
    main()
