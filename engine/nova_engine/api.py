"""Local HTTP API on 127.0.0.1. Every request needs the per-launch token the app passes in."""

from __future__ import annotations

import json
import os
import secrets
import time
from dataclasses import asdict

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from pydantic import BaseModel

from . import __version__, brain, claude_code
from .db import DB
from .risk import Limits
from .seed import seed
from .service import Service


class CallIn(BaseModel):
    symbol: str
    side: str
    entry: float
    stop: float
    target: float | None = None
    qty: float
    reasons: list[str] = []
    strategy: str | None = None


class DraftIn(BaseModel):
    call_id: str
    account_id: str


class PlaceIn(BaseModel):
    confirmed: bool = False


class LimitsIn(BaseModel):
    position_pct: float
    risk_pct: float
    open_risk_pct: float
    daily_loss_pct: float
    dd_halt_pct: float
    confirmed: bool = False


class UserIn(BaseModel):
    id: str
    provider: str
    email: str | None = None
    name: str | None = None


class AskIn(BaseModel):
    prompt: str
    model: str = "default"


class ConsentIn(BaseModel):
    scopes: list[str]


# What Claude Code may do through Nova's MCP token: read, and propose a call. Nothing that places, cancels or changes limits.
MCP_ROUTES = {("GET", "/v1/summary"), ("GET", "/v1/positions"), ("GET", "/v1/nav"), ("GET", "/v1/calls"),
              ("GET", "/v1/limits"), ("GET", "/v1/accounts"), ("POST", "/v1/calls")}
SCOPES = {"read_portfolio", "propose_plans"}


def create_app(db_path: str | None = None, token: str | None = None, demo: bool = True) -> FastAPI:
    db = DB(db_path or os.environ.get("NOVA_DB", os.path.expanduser("~/Library/Application Support/Nova/nova.db")))
    if demo:
        seed(db)
    svc = Service(db)
    secret = token if token is not None else os.environ.get("NOVA_TOKEN", "")
    app = FastAPI(title="Nova engine", version=__version__)
    app.state.svc = svc
    if os.environ.get("NOVA_DEV_ORIGIN"):  # only for UI work in a plain browser; the app itself uses IPC
        from fastapi.middleware.cors import CORSMiddleware

        app.add_middleware(CORSMiddleware, allow_origins=[os.environ["NOVA_DEV_ORIGIN"]], allow_methods=["*"], allow_headers=["*"])

    mcp_token = db.setting("mcp_token") or secrets.token_hex(24)
    db.set_setting("mcp_token", mcp_token)
    discovery = os.path.join(os.path.dirname(os.path.abspath(db.path)), "engine.json")

    def write_discovery(url: str):
        # Claude Code starts Nova's MCP server on its own; this file tells it where the running engine is.
        fd = os.open(discovery, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as fh:
            json.dump({"url": url, "token": mcp_token, "pid": os.getpid()}, fh)

    app.state.write_discovery = write_discovery

    def auth(request: Request, authorization: str = Header(default="")):
        if not secret or authorization == f"Bearer {secret}":
            return
        if authorization == f"Bearer {mcp_token}":
            consent = db.setting("claude_consent") or {}
            if not consent.get("scopes"):
                raise HTTPException(403, "Claude Code is not approved in Nova. Open Nova → Settings → AI to approve it.")
            if (request.method, request.url.path) not in MCP_ROUTES:
                raise HTTPException(403, "Claude Code may only read and propose plans in Nova.")
            if request.method == "POST" and "propose_plans" not in consent["scopes"]:
                raise HTTPException(403, "You did not allow Claude Code to propose plans.")
            db.audit("claude-code", "mcp", {"route": request.url.path})
            return
        raise HTTPException(401, "bad token")

    def guard(fn):
        try:
            return fn()
        except PermissionError as e:
            raise HTTPException(403, str(e)) from e
        except KeyError as e:
            raise HTTPException(404, str(e)) from e

    deps = [Depends(auth)]

    @app.get("/v1/health")
    def health():
        return {"ok": True, "version": __version__}

    @app.get("/v1/summary", dependencies=deps)
    def summary():
        return svc.summary()

    @app.get("/v1/accounts", dependencies=deps)
    def accounts():
        return svc.accounts()

    @app.get("/v1/positions", dependencies=deps)
    def positions(account_id: str | None = None):
        return svc.positions(account_id)

    @app.get("/v1/nav", dependencies=deps)
    def nav():
        return svc.nav()

    @app.get("/v1/transactions", dependencies=deps)
    def transactions():
        return db.q("SELECT * FROM transactions ORDER BY ts DESC LIMIT 500")

    @app.get("/v1/calls", dependencies=deps)
    def calls(status: str | None = None):
        return svc.calls(status)

    @app.post("/v1/calls", dependencies=deps)
    def propose(c: CallIn):
        return svc.propose_call(c.symbol, c.side, c.entry, c.stop, c.target, c.qty, c.reasons, c.strategy)

    @app.post("/v1/calls/{cid}/skip", dependencies=deps)
    def skip(cid: str):
        svc.skip_call(cid)
        return {"ok": True}

    @app.post("/v1/calls/{cid}/restore", dependencies=deps)
    def restore(cid: str):
        guard(lambda: svc.restore_call(cid))
        return {"ok": True}

    @app.get("/v1/plans", dependencies=deps)
    def plans():
        return svc.plans()

    @app.get("/v1/strategies", dependencies=deps)
    def strategies():
        return svc.strategies()

    @app.get("/v1/orders", dependencies=deps)
    def orders():
        return svc.orders()

    @app.post("/v1/orders/draft", dependencies=deps)
    def draft(d: DraftIn):
        return guard(lambda: svc.draft_order(d.call_id, d.account_id))

    @app.post("/v1/orders/{oid}/place", dependencies=deps)
    def place(oid: str, p: PlaceIn):
        return guard(lambda: svc.place(oid, p.confirmed))

    @app.get("/v1/limits", dependencies=deps)
    def limits():
        return asdict(svc.limits())

    @app.put("/v1/limits", dependencies=deps)
    def set_limits(li: LimitsIn):
        d = li.model_dump()
        confirmed = d.pop("confirmed")
        return guard(lambda: asdict(svc.set_limits(Limits(**d), confirmed)))

    @app.get("/v1/notifications", dependencies=deps)
    def notifications():
        return svc.notifications()

    @app.post("/v1/notifications/read", dependencies=deps)
    def read_all():
        svc.mark_read()
        return {"ok": True}

    @app.post("/v1/auth/user", dependencies=deps)
    def user(u: UserIn):
        return svc.upsert_user(u.id, u.provider, u.email, u.name)

    @app.get("/v1/auth/user", dependencies=deps)
    def me():
        return svc.current_user()

    @app.get("/v1/settings/{key}", dependencies=deps)
    def get_setting(key: str):
        return {"key": key, "value": db.setting(key)}

    @app.put("/v1/settings/{key}", dependencies=deps)
    def put_setting(key: str, body: dict):
        if key in {"mcp_token", "claude_consent"}:
            raise HTTPException(403, "not settable here")
        if key in {"live_mode"} and not body.get("confirmed"):
            raise HTTPException(403, "needs confirmation")
        db.set_setting(key, body.get("value"))
        db.audit("user", "settings.set", {"key": key})
        return {"ok": True}

    @app.get("/v1/brain/detect", dependencies=deps)
    def detect():
        return brain.detect()

    def claude_guard(fn):
        try:
            return fn()
        except claude_code.ClaudeError as e:
            raise HTTPException(424 if e.code == "not_installed" else 504 if e.code == "timeout" else 502, {"code": e.code, "message": str(e)}) from e

    @app.get("/v1/claude/status", dependencies=deps)
    def claude_status():
        st = claude_code.status()
        st["consent"] = db.setting("claude_consent")
        return st

    @app.post("/v1/claude/login", dependencies=deps)
    def claude_login():
        return claude_guard(claude_code.login)

    @app.get("/v1/claude/mcp", dependencies=deps)
    def claude_mcp(check: bool = True):
        # check=false answers at once from Claude Code's own config; the full list health-checks every server.
        return claude_guard(claude_code.list_mcp if check else claude_code.quick_mcp)

    @app.post("/v1/claude/mcp/install", dependencies=deps)
    def claude_install():
        if not (db.setting("claude_consent") or {}).get("scopes"):
            raise HTTPException(403, {"code": "no_consent", "message": "Approve Claude Code first."})
        r = claude_guard(lambda: claude_code.install_nova(discovery))
        db.audit("user", "claude.mcp.install", {})
        return r

    @app.post("/v1/claude/mcp/remove", dependencies=deps)
    def claude_remove():
        db.audit("user", "claude.mcp.remove", {})
        return claude_guard(claude_code.remove_nova)

    @app.post("/v1/claude/consent", dependencies=deps)
    def claude_consent(c: ConsentIn):
        bad = set(c.scopes) - SCOPES
        if bad or "read_portfolio" not in c.scopes:
            raise HTTPException(400, {"code": "bad_scopes", "message": "Reading the portfolio is required."})
        value = {"scopes": sorted(c.scopes), "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
        db.set_setting("claude_consent", value)
        db.set_setting("brain", {"kind": "claude-code"})
        db.audit("user", "claude.consent", value)
        return value

    @app.post("/v1/claude/revoke", dependencies=deps)
    def claude_revoke():
        db.set_setting("claude_consent", None)
        db.set_setting("mcp_token", secrets.token_hex(24))  # old token dies with the next engine start
        db.audit("user", "claude.revoke", {})
        return {"ok": True}

    @app.post("/v1/brain/ask", dependencies=deps)
    def ask(a: AskIn):
        if (db.setting("brain") or {}).get("kind", "claude-code") == "claude-code" and not (db.setting("claude_consent") or {}).get("scopes"):
            raise HTTPException(403, {"code": "no_consent", "message": "Approve Claude Code in Settings → AI first."})
        kind = (db.setting("brain") or {}).get("kind", "claude-code")
        url = os.environ.get("NOVA_ENGINE_URL", "http://127.0.0.1:8765")
        try:
            if a.model not in brain.MODELS:
                raise HTTPException(400, "unknown model")
            return {"answer": brain.ask(a.prompt, kind, url, secret, model=a.model, use=db.setting("mcp_use") or [])}
        except HTTPException:
            raise
        except Exception as e:  # noqa: BLE001
            raise HTTPException(503, str(e)) from e

    @app.get("/v1/audit", dependencies=deps)
    def audit():
        return db.q("SELECT * FROM audit_log ORDER BY id DESC LIMIT 200")

    return app
