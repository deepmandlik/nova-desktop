# Changelog

## 0.0.10 — 2026-12-24
- Ideas replaces Plans: see Nova's helpers at work, a clear list, and a full page for each idea with candles, both sides of the argument, and Approve or Skip
- Talk redesigned: helpers check your portfolio and limits while you wait, answers come with charts, and past talks are kept on this Mac
- Pick your AI: Claude Code, Codex, or an API key from six providers. Keys are locked with the macOS Keychain
- Four safety limits with sliders, and a long-term goal you scroll to pick
- Nova has new moves and stands on every page, clear of the charts
- Portfolio: new Performance and Trades tabs, clearer Cash flow, and real company logos
- Chart: drawing tools, a new watchlist and screener, and one price
- Research: market mood, what changed for companies you own, and one list of all companies (sample data)
- Settings: MCP finds your brokers by itself, nine simpler tabs
- Index funds no longer count as "one stock" in the over-limit list
- Prices, news and research are still sample data until a real source is connected

## 0.0.9 — 2026-12-22
- New look: warm paper and deep green in light, soft charcoal and lilac in dark, on every screen
- Nova picks the signals: nothing to select in Strategies, and Nova explains what it did with each one
- Plans show Nova's advice, the signal behind each trade, and your portfolio before and after; skipped plans can be brought back
- Onboarding redesigned, with a light/dark button on every step
- Settings → Tools (MCP) lists your servers right away, with live status
- Portfolio: timeframe beside the tabs, portfolio news on Overview (sample headlines), tabs renamed to Performance and Cash flow
- Fixed: Portfolio cards were squeezed and Holdings scrolled inside itself
- Fixed: "Open Nova" did nothing at the end of onboarding if you were already signed in
- Fixed: "Money put in, by quarter" now adds up to the total

## 0.0.8 — 2026-12-20
- Fixed: Nova couldn't find Claude Code when opened from Finder, or said "Not logged in"
- Sign in with Claude opens Terminal and runs Claude Code's own login (same as /login)
- Settings → Tools: choose which of your MCP servers Nova's chats may use; only Nova is on by default
- Pick the model (Opus, Sonnet, Haiku) in Talk and Settings
- Choose your main broker for trade plans
- New Home, AI & voice settings, all five Portfolio tabs (new Trades tab), Strategies and strategy detail (sample data)

## 0.0.7 — 2026-12-19
- Connect Claude Code: Nova finds it, signs in through Claude's own browser login, and asks you what it may do
- See your Claude Code MCP servers, and add Nova's own MCP server to Claude Code (read and propose plans only)
- Error screens: engine stopped, data didn't load, a screen crashed, offline, Claude Code missing or signed out
- Trade plans replace Orders: plan cards, chart with target and exit, plain words, approve then confirm
- TradingView-style chart: Indicators menu, alerts, watchlist, screener, full view, Ask Nova
- Portfolio: Value / Performance chart, sector ring chart, position map, company logo tiles
- Research: a page for each company with revenue, earnings, financial health and Nova's take (sample data)
- New peach Nova buddy and two-panel onboarding; new logo

## 0.0.6 — 2026-12-19
- New look: bright, calm light theme and warm charcoal dark theme
- Top bar with sidebar toggle (⌘\\), theme switch, notifications and account
- Collapsible sidebar with a Set up Nova checklist
- Settings is now a window with General, AI & voice, Brokers & limits, Research, Prompt, Account, Notifications, Data & privacy
- Onboarding redesigned as one centred card; the side image is gone

## 0.0.5 — 2026-12-16
- Google sign-in live (Supabase web client)
- CI and release actions updated to their latest versions

## 0.0.4 — 2026-12-14
- New: sign in or create an account with email and password (Supabase Auth)
- Forgot password sends a reset link; email users can change their password in Settings → Account

## 0.0.3 — 2026-12-14
- Sign-in moved to Supabase Auth (Apple and Google), session encrypted on the Mac
- New: Continue without an account — everything stays on this Mac
- Sign out now ends the Supabase session

## 0.0.2 — 2026-12-14
- Fix: app icon had a white square behind it; the corners are now transparent
- Fix: macOS called the downloaded app "damaged"; builds are now ad-hoc signed, so it opens via Privacy & Security → Open Anyway

## 0.0.1 — 2026-12-14
First preview.
- Python engine: SQLite storage, risk gate, paper / Alpaca / IBKR Client Portal adapters, Nova MCP server, brain runner
- Mac app: onboarding with Apple and Google sign-in, Home, Talk, Portfolio, Chart, Orders, Strategies, Research, Settings
- Paper trading by default; every order needs a click; accounts can be locked from trading
- CI on every PR; tagged releases build a DMG
