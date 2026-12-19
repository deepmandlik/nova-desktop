# Nova

A local-first Mac app for investing and swing trading. Your portfolio, keys and orders stay on your Mac.

- **apps/desktop** — Electron + React UI, Apple / Google sign-in, starts the engine
- **engine** — Python: SQLite storage, risk gate, broker adapters (paper, Alpaca, IBKR Client Portal), Nova MCP server, brain runner

Orders are always confirmed by you. The AI can propose, never place. Paper trading is the default.

## Run it

```bash
# engine
cd engine && python3 -m venv .venv && .venv/bin/pip install -e ".[dev]" && .venv/bin/pytest
# app
cd apps/desktop && npm install && npm run dev
```

Sign-in uses Supabase Auth (see `docs/sign-in.md`); you can also continue without an account.
See `docs/` for the system design, `CONTRIBUTING.md` for branch and commit rules.

Status: 0.0.1 — early preview. Figures in the app are sample data until you connect a broker.

## Try changes locally before a release

```bash
./dev.sh            # whole app from source, UI hot-reloads
./dev.sh --finder   # same, with the bare PATH an app opened from Finder gets
```
