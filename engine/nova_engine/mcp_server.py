"""nova-mcp: the tools an AI brain may call. Read, analyse, propose. There is deliberately no place/cancel tool."""

from __future__ import annotations

import json
import os
from contextvars import ContextVar

import httpx
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("nova", instructions=(
    "Nova is the user's local investing app. These tools read their portfolio and can propose a trade plan. "
    "Nova never places orders from here: the user approves every plan inside Nova. All amounts are the user's private data."))


TARGET: ContextVar[tuple[str, str] | None] = ContextVar("target", default=None)  # set when the engine itself runs a tool


def _target() -> tuple[str, dict]:
    """Inside Nova the engine passes URL and token directly. From Claude Code they come from the discovery file
    the running engine writes, so a restart of Nova (new port) needs no reinstall."""
    if TARGET.get():
        url, token = TARGET.get()
        return url, {"Authorization": f"Bearer {token}"}
    disc = os.environ.get("NOVA_DISCOVERY")
    if disc:
        try:
            with open(disc) as fh:
                d = json.load(fh)
        except (OSError, ValueError) as e:
            raise RuntimeError("Nova is not running. Open the Nova app on this Mac and try again.") from e
        return d["url"], {"Authorization": f"Bearer {d['token']}"}
    return os.environ.get("NOVA_ENGINE_URL", "http://127.0.0.1:8765"), {"Authorization": f"Bearer {os.environ.get('NOVA_TOKEN', '')}"}


def _call(method: str, path: str, **kw):
    url, headers = _target()
    try:
        r = httpx.request(method, url + path, headers=headers, timeout=15, **kw)
    except httpx.ConnectError as e:
        raise RuntimeError("Nova is not running. Open the Nova app on this Mac and try again.") from e
    if r.status_code in (401, 403):
        detail = r.json().get("detail") if r.headers.get("content-type", "").startswith("application/json") else None
        raise RuntimeError(detail if isinstance(detail, str) else "Nova did not allow this. Check Settings → AI in Nova.")
    r.raise_for_status()
    return r.json()


def _get(path: str, **params):
    return _call("GET", path, params=params)


@mcp.tool()
def get_portfolio() -> dict:
    """Total value, cash, today's change, return since start vs the benchmark in `bench`, max drawdown."""
    return _get("/v1/summary")


@mcp.tool()
def get_positions() -> list:
    """Every open position with qty, average cost, last price, value and unrealized P&L."""
    return _get("/v1/positions")


@mcp.tool()
def get_nav() -> list:
    """Daily unitized NAV series (flow-immune) with SPY and QQQ. Long: prefer get_performance."""
    return _get("/v1/nav")[-260:]


@mcp.tool()
def get_performance() -> dict:
    """Return by month next to the user's benchmark (SPY or QQQ), plus Sharpe, Sortino, beta, worst drop and which holdings cause the risk.
    Best source for any question about performance over time. Sample data when `sample` is true."""
    r = _get("/v1/performance")
    if r.get("report"):  # the daily and histogram series are for the app's charts, and too long to read
        r["report"] = {k: v for k, v in r["report"].items() if k not in {"drawdown", "hist"}}
    return r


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
    """Propose a trade idea. It appears in Nova's Ideas; the user must approve it. side: buy | sell | trim."""
    return _call("POST", "/v1/calls", json={
        "symbol": symbol, "side": side, "entry": entry, "stop": stop, "qty": qty, "reasons": reasons,
        "target": target, "strategy": strategy})


def main() -> None:
    mcp.run()


if __name__ == "__main__":
    main()
