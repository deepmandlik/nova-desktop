"""Local HTTP API on 127.0.0.1. Every request needs the per-launch token the app passes in."""

from __future__ import annotations

import base64
import binascii
import json
import os
import secrets
import time
from dataclasses import asdict
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from pydantic import BaseModel, Field

from . import __version__, brain, claude_code, connections, providers
from .db import DB
from .models import Models
from .risk import Limits
from .seed import seed
from .service import BENCH, Service
from .strategies import STRATEGIES
from .voice import VOICES, Voice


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
    position_pct: float = Field(ge=1, le=50)
    sector_pct: float = Field(ge=5, le=100)
    stop_pct: float = Field(ge=1, le=30)
    dd_halt_pct: float = Field(ge=5, le=50)
    confirmed: bool = False


class UserIn(BaseModel):
    id: str
    provider: str
    email: str | None = None
    name: str | None = None


class AskIn(BaseModel):
    prompt: str
    model: str = "default"
    id: str | None = None  # lets the screen follow the look-ups while the answer is being made


class BrainIn(BaseModel):
    kind: str
    provider: str | None = None


class KeyIn(BaseModel):
    provider: str
    key: str
    test: bool = True


class ServerIn(BaseModel):
    id: str


class SearchIn(BaseModel):
    q: str


class ConsentIn(BaseModel):
    scopes: list[str]


class SayIn(BaseModel):
    text: str = Field(max_length=1200)
    voice: str = "F2"
    speed: float = 1.0


class HearIn(BaseModel):
    pcm: str = Field(max_length=6_000_000)  # base64, 16 kHz, 16 bit


# What Claude Code may do through Nova's MCP token: read, and propose a call. Nothing that places, cancels or changes limits.
MCP_ROUTES = {("GET", "/v1/summary"), ("GET", "/v1/positions"), ("GET", "/v1/nav"), ("GET", "/v1/calls"), ("GET", "/v1/performance"),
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

    asks: dict[str, list[str]] = {}  # one token per question, with what it looked up. Same narrow rights as Claude Code.

    def auth(request: Request, authorization: str = Header(default="")):
        if not secret or authorization == f"Bearer {secret}":
            return
        looked = asks.get(authorization.removeprefix("Bearer "))
        if looked is not None:
            if (request.method, request.url.path) not in MCP_ROUTES:
                raise HTTPException(403, "The AI may only read and suggest in Nova.")
            looked.append(request.url.path.removeprefix("/v1/"))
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

    def about() -> str:
        goal = db.setting("goal")
        return "\n".join(x for x in (db.setting("system_prompt") or "", f"Their long-term goal is ${goal:,.0f}." if goal else "") if x)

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

    @app.get("/v1/performance", dependencies=deps)
    def performance():
        return svc.performance()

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
        if key in {"mcp_token", "claude_consent", "mcp_seen", "mcp_added", "brain"}:
            raise HTTPException(403, "not settable here")
        value = body.get("value")
        if key == "goal" and value is not None and not (isinstance(value, int | float) and not isinstance(value, bool) and 0 < value < 1e12):
            raise HTTPException(422, "The goal needs to be an amount above zero.")
        if key == "benchmark" and value not in BENCH:
            raise HTTPException(422, "Pick SPY or QQQ.")
        if key == "ideas_off" and not (isinstance(value, list) and {str(x) for x in value} <= {s["id"] for s in STRATEGIES if s["kind"] == "signal"}):
            raise HTTPException(422, "Only strategies that send signals can be switched off.")
        if key in {"live_mode"} and not body.get("confirmed"):
            raise HTTPException(403, "needs confirmation")
        db.set_setting(key, body.get("value"))
        db.audit("user", "settings.set", {"key": key})
        return {"ok": True}

    @app.get("/v1/brain/detect", dependencies=deps)
    def detect():
        return brain.detect()

    def mind() -> dict:
        return {"kind": "claude-code", "provider": None, **(db.setting("brain") or {})}

    def engine_url() -> str:
        return os.environ.get("NOVA_ENGINE_URL", "http://127.0.0.1:8765")

    def key_guard(fn):
        try:
            return fn()
        except providers.ProviderError as e:
            raise HTTPException(400, {"code": "key", "message": str(e)}) from e

    @app.get("/v1/brain/models", dependencies=deps)
    def models():
        m = mind()
        if m["kind"] == "codex":
            return [{"id": "codex", "label": "Codex default", "note": "Codex picks the model", "group": "Codex"}]
        return key_guard(lambda: providers.models(m["provider"])) if m["kind"] == "key" else brain.MODELS

    @app.get("/v1/brain/providers", dependencies=deps)
    def provider_list():
        return [{"id": k, "label": p["label"], "makes": p["makes"], "keys": p["keys"], "saved": k in providers.KEYS} for k, p in providers.PROVIDERS.items()]

    @app.get("/v1/brain/status", dependencies=deps)
    def brain_status(kind: str = "claude-code"):
        """Found and signed in? Free and quick: nothing is asked of the AI."""
        if kind == "codex":
            return brain.codex_status()
        return {**claude_code.status(), "path": claude_code.find("claude")}

    @app.post("/v1/brain/login", dependencies=deps)
    def brain_login(b: BrainIn):
        return claude_guard(brain.codex_login if b.kind == "codex" else claude_code.login)

    @app.post("/v1/brain/key", dependencies=deps)
    def brain_key(k: KeyIn):
        """The app sends the key here after the user types it, and again when the engine starts (test=false)."""
        if k.test:
            return {"models": len(key_guard(lambda: providers.check(k.provider, k.key)))}
        if k.provider in providers.PROVIDERS:
            providers.KEYS[k.provider] = k.key.strip()
        return {"models": None}

    @app.post("/v1/brain/key/forget", dependencies=deps)
    def brain_key_forget(b: BrainIn):
        providers.KEYS.pop(b.provider or "", None)
        providers.MODELS.pop(b.provider or "", None)
        if mind()["kind"] == "key" and mind()["provider"] == b.provider:
            db.set_setting("brain", None)
        db.audit("user", "brain.key.forget", {"provider": b.provider})
        return {"ok": True}

    @app.post("/v1/brain/test", dependencies=deps)
    def brain_test(b: BrainIn):
        token = secrets.token_hex(24)
        looked = asks[token] = []
        try:
            return brain.test(b.kind, engine_url(), token, looked, b.provider)
        finally:
            asks.pop(token, None)

    @app.post("/v1/brain/choose", dependencies=deps)
    def brain_choose(b: BrainIn):
        """The user picked this AI. For Claude Code that is also their yes to reading the portfolio and suggesting ideas."""
        if b.kind not in {"claude-code", "codex", "key"} or (b.kind == "key" and b.provider not in providers.KEYS):
            raise HTTPException(400, {"code": "bad_brain", "message": "Connect this AI first."})
        value = {"kind": b.kind, "provider": b.provider if b.kind == "key" else None}
        if b.kind == "claude-code" and not (db.setting("claude_consent") or {}).get("scopes"):
            db.set_setting("claude_consent", {"scopes": sorted(SCOPES), "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())})
        db.set_setting("brain", value)
        db.audit("user", "brain.choose", value)
        return value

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
        # check=false answers at once from what Nova saw last time; the full list health-checks every server.
        if not check:
            seen = db.setting("mcp_seen")
            raw = [{**m, "state": "not_checked", "status": "Checking"} for m in seen] if seen else claude_guard(claude_code.quick_mcp)
        else:
            raw = claude_guard(claude_code.list_mcp)
            db.set_setting("mcp_seen", raw)  # names and states only: no addresses or keys
        found = connections.rows(raw)
        have = {r["known"] for r in found}
        added = db.setting("mcp_added") or []
        return {"nova": next((m["state"] for m in raw if m["is_nova"]), None), "servers": [{**r, "added": r["key"] in added} for r in found],
                "suggested": [x for x in connections.suggestions() if x["id"] not in have]}

    @app.post("/v1/claude/mcp/search", dependencies=deps)
    def mcp_search(b: SearchIn):
        return claude_guard(lambda: connections.search(b.q))

    @app.post("/v1/claude/mcp/add", dependencies=deps)
    def mcp_add(b: ServerIn):
        r = claude_guard(lambda: connections.add(b.id))
        db.set_setting("mcp_added", sorted({*(db.setting("mcp_added") or []), r["key"]}))
        db.audit("user", "claude.mcp.add", {"id": b.id})
        return r

    @app.post("/v1/claude/mcp/drop", dependencies=deps)
    def mcp_drop(b: ServerIn):
        added = db.setting("mcp_added") or []
        if b.id not in added:
            raise HTTPException(403, {"code": "not_ours", "message": "Nova only removes servers you added here."})
        r = claude_guard(lambda: connections.remove(b.id))
        db.set_setting("mcp_added", [x for x in added if x != b.id])
        db.set_setting("mcp_use", [x for x in db.setting("mcp_use") or [] if x != b.id])
        db.audit("user", "claude.mcp.drop", {"id": b.id})
        return r

    @app.post("/v1/claude/mcp/login", dependencies=deps)
    def mcp_login(b: ServerIn):
        known = {connections.key(m) for m in db.setting("mcp_seen") or []} | set(claude_code.user_servers())
        if b.id not in known:
            raise HTTPException(404, {"code": "not_found", "message": "Nova can't find that server."})
        return claude_guard(lambda: claude_code.mcp_login(b.id))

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

    progress: dict[str, list[str]] = {}

    @app.post("/v1/brain/ask", dependencies=deps)
    def ask(a: AskIn):
        m = mind()
        if m["kind"] == "claude-code":
            if not (db.setting("claude_consent") or {}).get("scopes"):
                raise HTTPException(403, {"code": "no_consent", "message": "Connect your AI in Settings → AI and voice first."})
            if not brain.model_id(a.model):
                raise HTTPException(400, "unknown model")
        token = secrets.token_hex(24)
        looked = asks[token] = []
        if a.id:
            progress[a.id] = looked
        try:
            answer = brain.ask(a.prompt, m["kind"], engine_url(), token, model=a.model, use=db.setting("mcp_use") or [], about=about(), provider=m["provider"])
            return {"answer": answer, "looked": list(dict.fromkeys(looked))}
        except Exception as e:  # noqa: BLE001
            raise HTTPException(503, str(e)) from e
        finally:
            asks.pop(token, None)
            progress.pop(a.id or "", None)

    @app.get("/v1/brain/ask/{ask_id}", dependencies=deps)
    def ask_progress(ask_id: str):
        """What the answer being made has looked up so far."""
        return {"looked": list(dict.fromkeys(progress.get(ask_id, [])))}

    @app.get("/v1/audit", dependencies=deps)
    def audit():
        return db.q("SELECT * FROM audit_log ORDER BY id DESC LIMIT 200")

    # ---- Nova's voice and ears, both on this Mac --------------------------------------
    store = Models(Path(os.environ.get("NOVA_MODELS") or Path(db.path).absolute().parent / "models"))
    voice = Voice(store)
    app.state.models, app.state.voice = store, voice

    def need(pack: str):
        if not store.ready(pack):
            raise HTTPException(409, {"code": "not_downloaded", "message": "Download Nova's voice first. It is in Settings, under AI and voice."})

    @app.get("/v1/voice", dependencies=deps)
    def voice_status():
        return {**store.status(), "voices": VOICES}

    @app.post("/v1/voice/download", dependencies=deps)
    def voice_download():
        return store.start()

    @app.post("/v1/voice/stop", dependencies=deps)
    def voice_stop():
        return store.stop()

    @app.post("/v1/voice/say", dependencies=deps)
    def voice_say(s: SayIn):
        need("voice")
        return {"wav": base64.b64encode(voice.say(s.text, s.voice, s.speed)).decode()}

    @app.post("/v1/voice/warm", dependencies=deps)
    def voice_warm():
        need("ears")
        voice.warm()
        return {"ok": True}

    @app.post("/v1/voice/hear", dependencies=deps)
    def voice_hear(h: HearIn):
        need("ears")
        try:
            pcm = base64.b64decode(h.pcm, validate=True)
        except binascii.Error as e:
            raise HTTPException(400, "bad audio") from e
        return {"text": voice.hear(pcm)}

    return app
