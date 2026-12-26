# Changelog

## 0.0.12 — 2026-12-26
- New look: one window with tabs along the top instead of the sidebar. Open charts, companies and pages side by side, drag them into order, and find any page or stock with +
- New logo, also in the Dock: an orange comet on white. The same comet is Nova on every page, and it flies over the chart to draw. No purple anywhere
- Home is Nova and one box: ask, talk, or type a stock
- Nova sits in a panel on the left of every page (⌘ \), with questions that fit the page you are on
- Chart layouts: ready ones (Big picture to entry, Day trading, Long term, My watchlist), your own shapes, and saved layouts
- Company page: live price, chart, key numbers, news, a comparison with similar companies, and Nova's short read
- Portfolio: value or performance with the drawdown right below it, and your accounts, limits and goal on the right
- Ideas: a live chart for each idea, what each analyst found, the numbers behind it, and a button to the full chart
- Research runs on live prices: scores, which stocks move together, month by month returns, four tests on past prices, about 960 companies, sectors and a calendar. The old company pages with sample numbers are gone
- Brokers: one page to connect and manage accounts
- Settings in one place with search: 12 short pages, the chart's settings among them, and the setup steps you have left. A dot on the gear shows when something is left
- Switch off a strategy and it sends no new ideas. The position limit always runs
- Theme can follow your Mac
- The chart in dark mode is a softer grey, close to the app around it, instead of near black
- Drag the chart up and down as well as left and right. "Auto" at the bottom, or a double click on the price scale, fits the prices again
- Panels under the chart (Strategies, News, Paper trading and the others) have a full size button; Esc brings the chart back
- When Nova analyses a chart, a glowing line scans the candles first. Then Nova's own pointer draws every average, line, zone and price while it talks. With "Reduce motion" on, the drawings appear at once

## 0.0.11 — 2026-12-25
- Chart rebuilt on Wickline (MIT): live prices for US stocks, ETFs, Indian stocks and crypto, with no key. Yahoo prices can be delayed on some exchanges
- Up to 8 charts at once, charts in their own windows, replay, heatmap, news, a screener for the US and India, paper trading and a strategy tester
- Nova analyses the chart: draws order blocks, breaks, gaps, support, resistance and arrows, explains them, and speaks. Your AI adds a second look when it is connected
- Talk has the same red microphone, listening bar and voice as the chart. Ask out loud and Nova answers out loud, or mute it
- Say "do the technical analysis of Nvidia" and Nova works on the chart step by step while it talks: averages, trend, support and resistance, heavy volume, order blocks, a likely range, then the buy, sell and stop prices or "wait for a pullback". Pause it, or skip to the end
- Nova has its own natural voice, ten to choose from, and hears you with a speech model. Both run on this Mac after one download of about 1 GB
- Pine Script editor (versions 4 to 6) that runs on this Mac
- Talk and Research can open a stock on the live chart
- Averages, bands and RSI stay in place when you zoom, also in the % and 100 scales. The price scale glides to its new range
- New symbol search: logos, two-line results, and filters for stocks, funds, indices, crypto, forex and futures
- Talk to Nova on the chart with the microphone button. Speech becomes words on this Mac only
- Full view shows only the charts (Shift F, Esc to leave), and the side panel can be made wider
- Brighter candles in TradingView's green and red, in every theme but Ink, and one small icon to change the chart type
- Chart settings redesigned: candles, scales, colours, events, data and Nova MCP in one window. Cancel puts colours back
- Nova MCP: let an AI app on this Mac read your open charts. Off until you turn it on, and it can not trade or change anything
- Watchlist redesigned: company logos, one clear header, and a panel with key numbers and performance. Logos in Markets too
- Earnings, dividends and splits marked along the bottom of the chart. Hover one for the details
- Drawing tools open when you hover the left toolbar
- Strategies live on the chart now, in one panel with the tester: 15 ready strategies with their code and a plain explanation, your own, and a builder you talk to. Pick one and its lines and trades show on the chart. The Strategies page is gone
- Markets lists the 500 largest Indian stocks with live prices and a sector filter. Indian names show without .NS
- Markets has Indian ETFs and World ETFs by type: indices, sectors, value, growth, momentum, dividends, countries, gold, silver, bonds and more
- How it works redesigned: a drawing of each strategy with numbered steps, why it can work, its last real trade on your chart, and how often it trades. Nova can explain code you wrote yourself
- Ideas opens on Nova at work
- Onboarding: shorter limit names, and one button for light and dark
- Test one strategy on up to 20 stocks from one account: shared money, a limit on how many to hold, results stock by stock and year by year, and up to 8 of them as charts side by side
- Pine scripts can use company reports (request.earnings) and dividends
- The Nova panel shows what Nova can do, and opens panels or runs a named strategy when you ask
- Strategy tester on one page: numbers, the chart with equity, profit, drawdown and buy and hold, then performance and trades analysis. Opening it brings the trades into view on the chart
- New listening bar with a red microphone, your voice as moving bars, and your words as they are heard. Hold Space to talk
- Pull the line above the company panel to make it taller, shorter or closed
- Chart toolbar in TradingView's order, with over 60 more drawing tools: anchored and fixed range volume profile, pitchforks, Gann, Fibonacci, Elliott waves, patterns, forecast, callouts, icons, an eraser, a ruler, zoom, and a lock for all drawings
- News has three tabs. News shows good, neutral and bad headlines for each company as bars, and how often Reddit names each one. Economic calendar and Earnings are month pages: importance on every release, logos on every report
- Paper trading: Nova finds a trade on the open chart with a stop, a target and a size, and places it when you say so. It can also trade your watchlist on its own (off until you turn it on). Practice money only
- The old chart's saved drawings and alerts are not carried over: they were made on sample prices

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
