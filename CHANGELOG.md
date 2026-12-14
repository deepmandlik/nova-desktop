# Changelog

## 0.0.2 — 2026-12-14
- Fix: app icon had a white square behind it; the corners are now transparent
- Fix: macOS called the downloaded app "damaged"; builds are now ad-hoc signed, so it opens via Privacy & Security → Open Anyway

## 0.0.1 — 2026-12-14
First preview.
- Python engine: SQLite storage, risk gate, paper / Alpaca / IBKR Client Portal adapters, Nova MCP server, brain runner
- Mac app: onboarding with Apple and Google sign-in, Home, Talk, Portfolio, Chart, Orders, Strategies, Research, Settings
- Paper trading by default; every order needs a click; accounts can be locked from trading
- CI on every PR; tagged releases build a DMG
