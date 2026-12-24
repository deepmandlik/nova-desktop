"""Brains that run on the user's own API key. Keys live in memory only: the app keeps them encrypted with the macOS
Keychain and hands them over when the engine starts. They are never written to the database, the log or an error."""

from __future__ import annotations

import asyncio
import json
import re

import anthropic
import httpx

from . import mcp_server

# models: which of the provider's models can chat with tools. best: the family Nova starts with, newest version first.
PROVIDERS: dict[str, dict] = {
    "anthropic": {"label": "Anthropic", "makes": "Claude", "keys": "https://platform.claude.com/settings/keys"},
    "openai": {"label": "OpenAI", "makes": "GPT", "url": "https://api.openai.com/v1", "keys": "https://platform.openai.com/api-keys",
               "models": r"gpt-\d+(\.\d+)?(-mini|-nano)?", "best": r"gpt-\d+(\.\d+)?"},
    "google": {"label": "Google", "makes": "Gemini", "url": "https://generativelanguage.googleapis.com/v1beta/openai", "keys": "https://aistudio.google.com/apikey",
               "models": r"gemini-\d+(\.\d+)?-(pro|flash|flash-lite)(-preview)?", "best": r"gemini-\d+(\.\d+)?-(pro|flash)(-preview)?"},
    "xai": {"label": "xAI", "makes": "Grok", "url": "https://api.x.ai/v1", "keys": "https://console.x.ai", "models": r"grok-\d[\w.\-]*", "best": r"grok-\d+(\.\d+)?"},
    "deepseek": {"label": "DeepSeek", "makes": "DeepSeek", "url": "https://api.deepseek.com", "keys": "https://platform.deepseek.com/api_keys", "models": r"deepseek-.+", "best": r"deepseek-.+"},
    "openrouter": {"label": "OpenRouter", "makes": "Many models", "url": "https://openrouter.ai/api/v1", "keys": "https://openrouter.ai/keys", "models": r".+/.+", "best": r"openrouter/auto"},
}
KEYS: dict[str, str] = {}
MODELS: dict[str, list[dict]] = {}
MAX_STEPS = 12  # look-ups in one answer, so a confused model can't run up a bill
# These can answer with another Claude model when one declines a request.
FALLBACK = ("claude-fable-5-2", "claude-opus-5-6", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-6", "claude-sonnet-5-5")


class ProviderError(RuntimeError):
    pass


def _why(provider: str, status: int, body: str = "") -> ProviderError:
    name = PROVIDERS[provider]["label"]
    low = body.lower()
    if status in (401, 403) or (status == 400 and "api key" in low):
        return ProviderError(f"{name} did not accept this key. Check that you copied all of it.")
    if status == 402 or "credit" in low or "quota" in low or "billing" in low:
        return ProviderError(f"Your {name} account has no credit left for this. Add some on their site.")
    if status == 429:
        return ProviderError(f"{name} is asking you to slow down. Wait a minute and try again.")
    if status >= 500:
        return ProviderError(f"{name} is having trouble right now. Try again in a few minutes.")
    return ProviderError(f"{name} refused the request (error {status}).")


def _http(provider: str, key: str, method: str, path: str, **kw) -> dict:
    try:
        r = httpx.request(method, PROVIDERS[provider]["url"] + path, headers={"Authorization": f"Bearer {key}"}, timeout=180 if method == "POST" else 20, **kw)
        if r.status_code >= 400:
            raise _why(provider, r.status_code, r.text[:2000])
        return r.json()
    except httpx.HTTPError as e:
        raise ProviderError(f"Nova could not reach {PROVIDERS[provider]['label']}. Check your internet connection.") from e
    except ValueError as e:
        raise ProviderError(f"{PROVIDERS[provider]['label']} sent an answer Nova could not read.") from e


def _claude(key: str) -> anthropic.Anthropic:
    return anthropic.Anthropic(api_key=key, auth_token=None, base_url="https://api.anthropic.com", timeout=180)


def _claude_errors(fn):
    try:
        return fn()
    except anthropic.APIStatusError as e:
        raise _why("anthropic", e.status_code, str(e.message)) from None
    except anthropic.APIConnectionError as e:
        raise ProviderError("Nova could not reach Anthropic. Check your internet connection.") from e


def _version(mid: str) -> tuple:
    return tuple(int(x) for x in re.findall(r"\d+", mid)[:2])


def pick(provider: str, ids: list[str]) -> list[dict]:
    """The provider's chat models, the one Nova starts with first."""
    p = PROVIDERS[provider]
    ids = [i.removeprefix("models/") for i in ids]
    ok = sorted((i for i in dict.fromkeys(ids) if re.fullmatch(p["models"], i)), key=_version, reverse=provider != "openrouter")
    best = next((i for i in ok if re.fullmatch(p["best"], i) and "lite" not in i), None)
    rows = ([best] if best else []) + [i for i in ok if i != best]
    return [{"id": i, "label": i, "note": "Nova starts with this one" if i == best else "", "group": p["label"]} for i in rows[:40]]


def check(provider: str, key: str) -> list[dict]:
    """Asks the provider for its model list, which is free. Raises ProviderError when the key does not work."""
    if provider not in PROVIDERS:
        raise ProviderError("Nova does not know that provider.")
    key = key.strip()
    if len(key) < 8 or not key.isascii() or any(c.isspace() for c in key):
        raise ProviderError("That does not look like a key. Copy it again from the provider's site.")
    if provider == "anthropic":
        have = {m.id for m in _claude_errors(lambda: list(_claude(key).models.list(limit=100)))}
        from .brain import MODELS as KNOWN
        rows = [m for m in KNOWN if m["id"] in have]
    else:
        if provider == "openrouter":  # its model list is open to everyone, so it says nothing about the key
            _http(provider, key, "GET", "/key")
        rows = pick(provider, [str(m.get("id", "")) for m in _http(provider, key, "GET", "/models").get("data", [])])
    if not rows:
        raise ProviderError(f"This key works, but {PROVIDERS[provider]['label']} offers no model Nova can use with it.")
    KEYS[provider], MODELS[provider] = key, rows
    return rows


def models(provider: str) -> list[dict]:
    if provider not in MODELS and provider in KEYS:
        check(provider, KEYS[provider])
    return MODELS.get(provider, [])


def _tools() -> list:
    return asyncio.run(mcp_server.mcp.list_tools())


def _run(name: str, args: dict) -> tuple[str, bool]:
    """One look-up, through the same guarded routes the other brains use."""
    try:
        r = asyncio.run(mcp_server.mcp.call_tool(name, args))
        parts = r[0] if isinstance(r, tuple) else r
        return "\n".join(getattr(c, "text", "") for c in parts)[:60_000], True
    except Exception as e:  # noqa: BLE001 - the model gets the reason and can try something else
        return str(e)[:500], False


def ask(provider: str, prompt: str, system: str, model: str | None, engine_url: str, token: str) -> str:
    key = KEYS.get(provider)
    if not key:
        raise ProviderError(f"Nova has no {PROVIDERS.get(provider, {}).get('label', 'API')} key. Add it in Settings → AI and voice.")
    have = models(provider)
    model = model if model in {m["id"] for m in have} else have[0]["id"]
    ctx = mcp_server.TARGET.set((engine_url, token))
    try:
        return (_ask_claude if provider == "anthropic" else _ask_chat)(provider, key, prompt, system, model)
    finally:
        mcp_server.TARGET.reset(ctx)


def _ask_claude(provider: str, key: str, prompt: str, system: str, model: str) -> str:
    client = _claude(key)
    tools = [{"name": t.name, "description": t.description or "", "input_schema": t.inputSchema} for t in _tools()]
    messages: list = [{"role": "user", "content": prompt}]
    extra = {"betas": ["server-side-fallback-2026-07-01"], "fallbacks": "default"} if model in FALLBACK else {}
    for _ in range(MAX_STEPS):
        r = _claude_errors(lambda: client.beta.messages.create(model=model, max_tokens=16_000, system=system, tools=tools, messages=messages,  # noqa: B023
                                                                output_config={"effort": "medium"}, **extra))
        if r.stop_reason == "refusal":
            raise ProviderError("Claude declined to answer this one. Try asking it another way.")
        calls = [b for b in r.content if b.type == "tool_use"]
        if r.stop_reason != "tool_use" or not calls:
            return "\n".join(b.text for b in r.content if b.type == "text").strip() or "I have no answer for that."
        messages.append({"role": "assistant", "content": r.content})
        out = [(b.id, *_run(b.name, dict(b.input))) for b in calls]
        messages.append({"role": "user", "content": [{"type": "tool_result", "tool_use_id": i, "content": t, "is_error": not ok} for i, t, ok in out]})
    raise ProviderError("That took too many look-ups. Try a smaller question.")


def _ask_chat(provider: str, key: str, prompt: str, system: str, model: str) -> str:
    tools = [{"type": "function", "function": {"name": t.name, "description": t.description or "", "parameters": t.inputSchema}} for t in _tools()]
    messages: list = [{"role": "system", "content": system}, {"role": "user", "content": prompt}]
    for _ in range(MAX_STEPS):
        r = _http(provider, key, "POST", "/chat/completions", json={"model": model, "messages": messages, "tools": tools})
        try:
            m = r["choices"][0]["message"]
        except (KeyError, IndexError, TypeError) as e:
            raise ProviderError(f"{PROVIDERS[provider]['label']} sent an answer Nova could not read.") from e
        if not m.get("tool_calls"):
            return (m.get("content") or m.get("refusal") or "I have no answer for that.").strip()
        messages.append(m)
        for c in m["tool_calls"]:
            try:
                args = json.loads(c["function"].get("arguments") or "{}")
                text = _run(c["function"]["name"], args)[0] if isinstance(args, dict) else "Arguments must be an object."
            except ValueError:
                text = "The arguments were not valid JSON."
            messages.append({"role": "tool", "tool_call_id": c["id"], "content": text})
    raise ProviderError("That took too many look-ups. Try a smaller question.")
