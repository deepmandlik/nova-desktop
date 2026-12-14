"""Unitized NAV: deposits buy units at the day's NAV, so flows never show up as performance."""

from __future__ import annotations


def unitize(rows: list[tuple[str, float, float]], start_nav: float = 100.0) -> list[dict]:
    """rows: (date, end_value, net_flow_that_day). Flow is assumed at start of day."""
    out, units = [], 0.0
    prev_nav = start_nav
    for date, value, flow in rows:
        if units == 0:
            units = (value or flow) / start_nav
        elif flow:
            units += flow / prev_nav
        nav = value / units if units else start_nav
        out.append({"date": date, "value": value, "units": units, "nav_per_unit": nav, "net_flow": flow})
        prev_nav = nav
    return out


def twr(navs: list[float]) -> float:
    return navs[-1] / navs[0] - 1 if len(navs) > 1 else 0.0


def max_drawdown(navs: list[float]) -> float:
    peak, dd = float("-inf"), 0.0
    for n in navs:
        peak = max(peak, n)
        dd = max(dd, 1 - n / peak)
    return dd
