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

Sign-in needs your own OAuth client IDs: copy `apps/desktop/.env.example` to `.env` and fill them in.
See `docs/` for the system design, `CONTRIBUTING.md` for branch and commit rules.

Status: 0.0.1 — early preview. Figures in the app are sample data until you connect a broker.
