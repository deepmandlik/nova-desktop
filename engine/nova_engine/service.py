"""Business logic on top of the DB. The API and the MCP server both call this; neither touches brokers directly."""

from __future__ import annotations

import json
import uuid

from . import analytics
from .brokers import get_adapter
from .db import DB, now
from .nav import max_drawdown, twr
from .risk import BookState, Limits, OrderIntent, check_order, passed
from .strategies import SECTORS, STRATEGIES, by_sector, one_company, resolve, review

BENCH = {"SPY": "benchmark", "QQQ": "bench_qqq"}


class Service:
    def __init__(self, db: DB):
        self.db = db

    # ---------- accounts & portfolio
    def accounts(self) -> list[dict]:
        return self.db.q("SELECT * FROM accounts ORDER BY created_at")

    def positions(self, account_id: str | None = None) -> list[dict]:
        sql = "SELECT *, qty*last AS value, (last-avg_cost)*qty AS pnl FROM positions"
        rows = self.db.q(sql + (" WHERE account_id=?" if account_id else "") + " ORDER BY qty*last DESC",
                         (account_id,) if account_id else ())
        return rows

    def cash(self) -> float:
        row = self.db.one("SELECT COALESCE(SUM(amount),0) AS c FROM transactions")
        return round(row["c"], 2) if row else 0.0

    def nav(self) -> list[dict]:
        return self.db.q("SELECT * FROM nav_daily ORDER BY date")

    def bench(self) -> str:
        b = self.db.setting("benchmark")
        return b if b in BENCH else "SPY"

    def performance(self) -> dict:
        """Every performance number, against the benchmark the user picked."""
        name = self.bench()
        navs = [n for n in self.nav() if n[BENCH[name]]]
        value: dict[str, float] = {}
        for p in self.positions():
            value[p["symbol"]] = value.get(p["symbol"], 0.0) + p["value"]
        sectors = {p["symbol"]: p["sector"] for p in self.positions() if p["sector"]}
        rep = analytics.report([n["date"] for n in navs], [n["nav_per_unit"] for n in navs], [n[BENCH[name]] for n in navs], name) if len(navs) > 2 else None
        return {"report": rep, "mix": analytics.risk_mix(value, sectors), "sample": bool(self.db.setting("sample_data"))}

    def summary(self) -> dict:
        pos = self.positions()
        invested = sum(p["value"] for p in pos)
        cash = self.cash()
        total = invested + cash
        navs = self.nav()
        series = [n["nav_per_unit"] for n in navs]
        col = BENCH[self.bench()]
        bench = [n[col] for n in navs if n[col]]
        day = (series[-1] / series[-2] - 1) if len(series) > 1 else 0.0
        return {
            "total": round(total, 2), "cash": cash, "invested": round(invested, 2),
            "day_pct": day, "day_abs": round(total * day, 2),
            "twr": twr(series), "bench_twr": twr(bench), "bench": self.bench(), "max_dd": max_drawdown(series) if series else 0.0,
            "now_dd": max(0.0, 1 - series[-1] / max(series)) if series else 0.0,
            "nav_per_unit": series[-1] if series else 100.0, "positions": len(pos),
            "unrealized": round(sum(p["pnl"] for p in pos), 2),
        }

    # ---------- limits
    def limits(self) -> Limits:
        row = self.db.one("SELECT * FROM limits ORDER BY version DESC LIMIT 1")
        if not row:
            return Limits()
        return Limits(row["position_pct"], row["sector_pct"], row["stop_pct"], row["dd_halt_pct"])

    def set_limits(self, new: Limits, confirmed: bool) -> Limits:
        cur = self.limits()
        loosens = any(getattr(new, f) > getattr(cur, f) for f in vars(cur))
        if loosens and not confirmed:
            raise PermissionError("loosening limits needs confirmation in the app")
        self.db.x(
            "INSERT INTO limits (position_pct, sector_pct, stop_pct, dd_halt_pct, created_at) VALUES (?,?,?,?,?)",
            (new.position_pct, new.sector_pct, new.stop_pct, new.dd_halt_pct, now()),
        )
        self.db.audit("user", "limits.set", vars(new))
        return new

    # ---------- calls & orders
    def calls(self, status: str | None = None) -> list[dict]:
        rows = self.db.q("SELECT * FROM calls" + (" WHERE status=?" if status else "") + " ORDER BY created_at DESC",
                         (status,) if status else ())
        for r in rows:
            r["reasons"] = json.loads(r["reasons"])
        off = set(self.db.setting("ideas_off") or [])
        if off:  # a strategy the user switched off sends no new ideas; what is already decided stays
            rows = [r for r in rows if r["status"] != "new" or (resolve(r["strategy"]) or {"id": None})["id"] not in off]
        return rows

    def propose_call(self, symbol: str, side: str, entry: float, stop: float, target: float | None, qty: float,
                     reasons: list[str], strategy: str | None, actor: str = "brain") -> dict:
        cid = "c_" + uuid.uuid4().hex[:8]
        self.db.x(
            "INSERT INTO calls (id, created_at, symbol, side, entry, stop, target, qty, reasons, strategy) VALUES (?,?,?,?,?,?,?,?,?,?)",
            (cid, now(), symbol.upper(), side, entry, stop, target, qty, json.dumps(reasons), strategy),
        )
        self.db.audit(actor, "call.propose", {"id": cid, "symbol": symbol, "side": side, "qty": qty})
        self.notify("call", f"New call: {side.upper()} {symbol.upper()}", reasons[0] if reasons else "")
        return self.db.one("SELECT * FROM calls WHERE id=?", (cid,))

    def sectors(self) -> dict[str, str]:
        return {**SECTORS, **{p["symbol"]: p["sector"] for p in self.positions() if p["sector"]}}

    def _book(self, symbol: str, value: dict[str, float] | None = None) -> BookState:
        """The real portfolio as the risk gate sees it. Pass `value` to ask about a changed one."""
        s = self.summary()
        if value is None:
            value = {}
            for p in self.positions():
                value[p["symbol"]] = value.get(p["symbol"], 0.0) + p["value"]
        last = self.db.one("SELECT last FROM positions WHERE symbol=?", (symbol,))
        return BookState(equity=s["total"], position_value=value, sector_value=by_sector(value, self.sectors()),
                         drawdown_pct=100 * s["now_dd"], last_price=last["last"] if last else None)

    def draft_order(self, call_id: str, account_id: str, actor: str = "user") -> dict:
        call = self.db.one("SELECT * FROM calls WHERE id=?", (call_id,))
        acct = self.db.one("SELECT * FROM accounts WHERE id=?", (account_id,))
        if not call or not acct:
            raise KeyError("call or account not found")
        checks = check_order(OrderIntent(call["symbol"], call["side"], call["qty"], call["entry"], call["stop"],
                                         self.sectors().get(call["symbol"])),
                             acct, self.limits(), self._book(call["symbol"]), live=bool(self.db.setting("live_mode", False)))
        oid = "o_" + uuid.uuid4().hex[:8]
        state = "checked" if passed(checks) else "blocked"
        self.db.x(
            "INSERT INTO orders (id, call_id, account_id, symbol, side, qty, limit_price, stop, state, checks, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (oid, call_id, account_id, call["symbol"], call["side"], call["qty"], call["entry"], call["stop"], state,
             json.dumps([c.as_dict() for c in checks]), now(), now()),
        )
        self.db.audit(actor, "order.draft", {"id": oid, "state": state})
        return self.order(oid)

    def order(self, oid: str) -> dict:
        o = self.db.one("SELECT * FROM orders WHERE id=?", (oid,))
        if o:
            o["checks"] = json.loads(o["checks"])
        return o

    def orders(self) -> list[dict]:
        rows = self.db.q("SELECT * FROM orders ORDER BY created_at DESC")
        for r in rows:
            r["checks"] = json.loads(r["checks"])
        return rows

    def place(self, oid: str, user_confirmed: bool) -> dict:
        """Only reachable from the UI's Place button. The MCP server has no route to this."""
        if not user_confirmed:
            raise PermissionError("placing needs the user's click")
        o = self.order(oid)
        if not o or o["state"] != "checked":
            raise PermissionError(f"order is {o['state'] if o else 'missing'}, not checked")
        acct = self.db.one("SELECT * FROM accounts WHERE id=?", (o["account_id"],))
        conn = self.db.one("SELECT * FROM connections WHERE id=?", (acct["connection_id"],)) if acct["connection_id"] else None
        adapter = get_adapter(acct["broker"], json.loads(conn["config"]) if conn else {})
        fill = adapter.place(o["symbol"], o["side"], o["qty"], o["limit_price"], o["stop"])
        state = {"filled": "filled", "submitted": "placed"}.get(fill.status, "rejected")
        self.db.x("UPDATE orders SET state=?, broker_order_id=?, reject_reason=?, updated_at=? WHERE id=?",
                  (state, fill.broker_order_id, fill.reason, now(), oid))
        if o["call_id"]:
            self.db.x("UPDATE calls SET status='placed' WHERE id=?", (o["call_id"],))
        if state == "filled":
            self._apply_fill(acct["id"], o["symbol"], o["side"], fill.filled_qty, fill.avg_price, fill.broker_order_id)
        self.db.audit("user", "order.place", {"id": oid, "state": state, "broker_order_id": fill.broker_order_id})
        self.notify("fill" if state != "rejected" else "reject",
                    f"{'Filled' if state == 'filled' else state.title()}: {o['side'].upper()} {o['qty']:g} {o['symbol']}",
                    fill.reason or f"{acct['label']} · {acct['kind']}")
        return self.order(oid)

    def plans(self) -> dict:
        """Every call with Nova's advice, and what the book looks like if the user follows it."""
        calls, s, limits, pos = self.calls(), self.summary(), self.limits(), self.positions()
        acct = next((a for a in self.accounts() if a["kind"] == "paper" and a["tradable"]), None)
        value: dict[str, float] = {}
        for p in pos:
            value[p["symbol"]] = value.get(p["symbol"], 0.0) + p["value"]
        sectors, who = self.sectors(), acct or {"kind": "paper", "tradable": 0}
        judge = lambda c, freed=None: review(c, who, limits, self._book(c["symbol"], value), s["cash"], sectors, freed)  # noqa: E731
        sales = {c["id"]: judge(c) for c in calls if c["side"] != "buy"}
        freed = dict(value)  # the portfolio once the sales Nova agrees with are done
        for c in calls:
            n = sales.get(c["id"])
            if n and c["status"] == "new" and n["verdict"] == "do":
                freed[c["symbol"]] = freed.get(c["symbol"], 0.0) - n["cash_change"]
        out = [{**c, "nova": sales.get(c["id"]) or judge(c, self._book(c["symbol"], freed))} for c in calls]
        rank = {"trim": 0, "sell": 1, "buy": 2}
        out.sort(key=lambda c: (c["nova"]["verdict"] == "skip", rank[c["side"]], -c["nova"]["impact"]["position"][0]))
        after, cash = dict(value), s["cash"]
        for c in out:
            if c["status"] == "new" and c["nova"]["verdict"] == "do":
                after[c["symbol"]] = after.get(c["symbol"], 0.0) - c["nova"]["cash_change"]
                cash += c["nova"]["cash_change"]
        eq = s["total"] or 1

        def top(v: dict) -> dict | None:
            k = max(v, key=v.get, default=None)
            return {"name": k, "pct": 100 * v[k] / eq} if k else None

        def stocks(v: dict) -> dict:
            return {k: x for k, x in v.items() if one_company(k, sectors)}

        big = top({k: v for k, v in by_sector(value, sectors).items() if k != "ETF"})
        cap = limits.position_pct
        return {
            "account": acct, "position_limit": cap, "sector_limit": limits.sector_pct, "plans": out,
            "over_limit": [{"symbol": k, "pct": 100 * v / eq} for k, v in sorted(value.items(), key=lambda t: -t[1]) if 100 * v / eq > cap and one_company(k, sectors)],
            "over_after": sum(1 for k, v in after.items() if 100 * v / eq > cap + 1e-9 and one_company(k, sectors)),
            "before": {"position": top(stocks(value)), "sector": big, "cash": 100 * s["cash"] / eq},
            "after": {"position": top(stocks(after)), "cash": 100 * cash / eq,
                      "sector": {"name": big["name"], "pct": 100 * by_sector(after, sectors).get(big["name"], 0) / eq} if big else None},
        }

    def strategies(self) -> list[dict]:
        """What Nova follows, with how many signals each one has sent."""
        seen: dict[str, dict] = {}
        for c in self.calls():
            st = resolve(c["strategy"])
            if st:
                n = seen.setdefault(st["id"], {"signals": 0, "waiting": 0, "placed": 0, "skipped": 0})
                n["signals"] += 1
                key = {"new": "waiting", "placed": "placed", "skipped": "skipped"}.get(c["status"])
                if key:
                    n[key] += 1
        zero = {"signals": 0, "waiting": 0, "placed": 0, "skipped": 0}
        return [{**{k: v for k, v in st.items() if k != "aliases"}, "sample": True, **seen.get(st["id"], zero)} for st in STRATEGIES]

    def restore_call(self, call_id: str) -> None:
        """Undo a skip. A placed call can't come back."""
        c = self.db.one("SELECT status FROM calls WHERE id=?", (call_id,))
        if not c:
            raise KeyError("call not found")
        if c["status"] != "skipped":
            raise PermissionError("only a skipped plan can be brought back")
        self.db.x("UPDATE calls SET status='new' WHERE id=?", (call_id,))
        self.db.audit("user", "call.restore", {"id": call_id})

    def skip_call(self, call_id: str) -> None:
        self.db.x("UPDATE calls SET status='skipped' WHERE id=?", (call_id,))
        self.db.audit("user", "call.skip", {"id": call_id})

    def _apply_fill(self, account_id, symbol, side, qty, price, ref):
        sign = 1 if side == "buy" else -1
        self.db.x("INSERT INTO transactions (account_id, ts, type, symbol, qty, price, amount, source, source_id) VALUES (?,?,?,?,?,?,?,?,?)",
                  (account_id, now(), "trade", symbol, sign * qty, price, -sign * qty * price, "nova", ref))
        cur = self.db.one("SELECT * FROM positions WHERE account_id=? AND symbol=?", (account_id, symbol))
        if cur:
            nq = cur["qty"] + sign * qty
            avg = (cur["avg_cost"] * cur["qty"] + price * qty) / nq if sign > 0 and nq else cur["avg_cost"]
            if nq <= 0:
                self.db.x("DELETE FROM positions WHERE account_id=? AND symbol=?", (account_id, symbol))
            else:
                self.db.x("UPDATE positions SET qty=?, avg_cost=?, last=?, as_of=? WHERE account_id=? AND symbol=?",
                          (nq, avg, price, now(), account_id, symbol))
        elif sign > 0:
            self.db.x("INSERT INTO positions VALUES (?,?,?,?,?,?,?)", (account_id, symbol, qty, price, price, SECTORS.get(symbol), now()))

    # ---------- notifications, alerts
    def notify(self, kind: str, title: str, body: str) -> None:
        self.db.x("INSERT INTO notifications (ts, kind, title, body) VALUES (?,?,?,?)", (now(), kind, title, body))

    def notifications(self) -> list[dict]:
        return self.db.q("SELECT * FROM notifications ORDER BY id DESC LIMIT 100")

    def mark_read(self) -> None:
        self.db.x("UPDATE notifications SET read=1")

    # ---------- users (Apple / Google sign-in result, verified by the app)
    def upsert_user(self, uid: str, provider: str, email: str | None, name: str | None) -> dict:
        self.db.x(
            "INSERT INTO users (id, provider, email, name, created_at, last_login) VALUES (?,?,?,?,?,?) "
            "ON CONFLICT(id) DO UPDATE SET last_login=excluded.last_login, email=COALESCE(excluded.email, users.email), "
            "name=COALESCE(excluded.name, users.name)",
            (uid, provider, email, name, now(), now()),
        )
        self.db.audit("user", "auth.signin", {"provider": provider, "id": uid})
        return self.db.one("SELECT * FROM users WHERE id=?", (uid,))

    def current_user(self) -> dict | None:
        return self.db.one("SELECT * FROM users ORDER BY last_login DESC LIMIT 1")
