# Nova's chart desk

Based on [Wickline](https://github.com/keptaduona/wickline) 0.1.31 (commit 4778e47), MIT. See `LICENSE`. The `wickline.*` storage names are kept so upstream changes stay easy to bring in.

How it fits together:

- `server.mjs` runs inside Nova's main process on `127.0.0.1` (port 47831, or the next free one) and fetches prices, news and screener data.
- `public/` is the page. Nova's Chart page shows it in a frame and passes messages: light or dark, questions for the AI, and text to speak. Only Nova's own window may frame it.
- `public/js/nova/` is Nova's own code: chart analysis, the Nova panel, the Strategies panel (`strategies.js`: the list and how each one works, `library.js`: the ready strategies in Pine, `studio.js`: your AI writes the Pine, `many.js` and `portfolio.js`: one strategy on many stocks that share an account), the listening bar (`listen.js`), the tester's analysis page (`report.js`), and the Pine Script engine.
- `lib/nova-data.mjs` serves `/api/nova/logo`, `/events` and `/details`. Earnings, dividends and details come from Yahoo. Logos come from Financial Modeling Prep, which is sent only the ticker; they are kept in the data folder for 60 days. Check that service's terms before a wide release.
- `public/js/nova/shapes.js` holds the extra drawing tools and the toolbar's order. One entry there is one tool.
- The News panel (`public/js/news.js`) uses `mood.js` (the tone of a headline, from its words) and `month.js` (the two calendars). `/api/nova/buzz` counts Reddit mentions through ApeWisdom, without a key; check its terms before a wide release. `/api/calendar?month=2026-12` gives a whole month.
- `public/js/nova/trader.js` is Nova's paper trading: `setup()` decides, `sizeFor()` sizes, and trades go to `paper.js` marked `by: 'nova'`. It has no way to reach a broker.
- `mcp.mjs` and `lib/mcp.mjs` are Nova MCP (`nova-charts`): read-only, this Mac only, off until it is turned on in the chart settings.

To run it on its own: `NOVA_FRAME=http://localhost:5199 PORT=47831 node server.mjs`.

`public/vendor/lightweight-charts.mjs` has one small change (the `rebaseOn` option, noted at the top of the file). Make it again after updating the library.
