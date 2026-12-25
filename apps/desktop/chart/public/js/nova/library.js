// The ready strategies: what each one does in plain words, and its Pine code. All of them run on this Mac.
import { PRESETS, toPine } from './builder.js';

const START = 'initial_capital = 10000, commission_type = strategy.commission.percent, commission_value = 0.1';
const HEAD = (name, size = 'default_qty_type = strategy.percent_of_equity, default_qty_value = 100') => `//@version=6
strategy("${name}", overlay = true, ${START}, ${size})
`;
const FLAT = 'strategy.position_size == 0', IN = 'strategy.position_size > 0';
const AGE = 'bar_index - strategy.opentrades.entry_bar_index(strategy.opentrades - 1)';
const ready = (name) => toPine(PRESETS.find((p) => p.name === name));

/** data: what a chart needs besides prices. steps: [title, text]. why: the reason it can work. Drawings are in how.js. */
export const LIBRARY = [
  { id: 'drift', group: 'Nova', name: 'Earnings drift', short: 'Follows a stock after a very good report', data: 'earnings',
    why: 'Big investors need weeks to buy a large position, and many people change their mind slowly. So a real surprise can keep pushing the price for a while.',
    steps: [['Read the report', 'Profit beats what experts expected by 5% or more.'], ['Buy after the jump', 'The price also closes higher that day. Good news often keeps lifting a stock for some weeks.'], ['Leave on time', 'Sell after 40 candles, or when the whole jump is lost.']],
    good: 'Investors were slow to believe the company was improving.', bad: 'Everyone already expected good news, so the price has nowhere to go.',
    code: `${HEAD('Earnings drift')}
minBeat = input.float(5, "Beat the forecast by at least (%)", minval = 0)
hold = input.int(40, "Hold for this many candles", minval = 1)

// The report shows on the first candle that could react to it
actual = request.earnings(syminfo.tickerid, earnings.actual, barmerge.gaps_on)
forecast = request.earnings(syminfo.tickerid, earnings.estimate, barmerge.gaps_on)
beat = not na(actual) and not na(forecast) and forecast != 0 and (actual - forecast) / math.abs(forecast) * 100 >= minBeat

var float before = na
if beat and close > close[1] and ${FLAT}
    before := close[1]
    strategy.entry("Buy", strategy.long)
if ${IN}
    if ${AGE} >= hold
        strategy.close("Buy", comment = "Time")
    else if close < before
        strategy.close("Buy", comment = "Jump lost")

plotshape(beat, "Beat", shape.circle, location.belowbar, color.teal)
` },
  { id: 'quality', group: 'Nova', name: 'Quality on pullback', short: 'Buys strong companies when they go on sale',
    why: 'Good companies fall too, often because the whole market is nervous. Buying then gives a better price, and the 200 day average keeps you away from companies in real trouble.',
    steps: [['Start with a strong company', 'You choose the company. This rule only picks the moment.'], ['Wait for a sale', 'Buy when it closes 10% under its recent high while it is still above its 200 day average.'], ['Know when to leave', 'Sell at 15% profit, at 7% loss, or after 90 candles. Whatever comes first.']],
    good: 'The market is rising with normal dips along the way.', bad: 'Prices rise fast and nothing goes on sale.',
    code: `${HEAD('Quality on pullback')}
dip = input.float(10, "Fall from the high (%)", minval = 1)
target = input.float(15, "Take profit (%)", minval = 1)
stop = input.float(7, "Stop loss (%)", minval = 1)
hold = input.int(90, "Leave after this many candles", minval = 1)

trend = ta.sma(close, 200)
top = ta.highest(high, 60)
sale = close <= top * (1 - dip / 100) and close > trend

if sale and not sale[1] and ${FLAT}
    strategy.entry("Buy", strategy.long)
if ${IN}
    avg = strategy.position_avg_price
    strategy.exit("Protect", "Buy", stop = avg * (1 - stop / 100), limit = avg * (1 + target / 100))
    if ${AGE} >= hold
        strategy.close("Buy", comment = "Time")

plot(trend, "200 day average", color = color.orange)
plot(top, "Recent high", color = color.new(color.blue, 40))
` },
  { id: 'breakout', group: 'Nova', name: '20-day breakout', short: 'Joins a stock that starts to run',
    why: 'At a new high, nobody who bought lately is losing money, so few people rush to sell. High volume says big buyers are in, not just noise.',
    steps: [['Find a new high', 'The stock closes above its highest price of the last 20 candles.'], ['Check the crowd', 'Trading is at least 1.5 times the usual, so the move has real buyers behind it.'], ['Protect the trade', 'Leave when it falls 3% back under the breakout, or closes under its 10 candle low.']],
    good: 'The market is trending up and one group of stocks leads it.', bad: 'The market moves sideways. Many breakouts fail and small losses add up.',
    code: `${HEAD('20-day breakout')}
length = input.int(20, "New high of", minval = 2)
crowd = input.float(1.5, "Volume against usual", minval = 0)
out = input.int(10, "Leave under the low of", minval = 2)

top = ta.highest(high, length)[1]
bottom = ta.lowest(low, out)[1]
busy = volume > ta.sma(volume, 20)[1] * crowd

var float level = na
if close > top and busy and ${FLAT}
    level := top
    strategy.entry("Buy", strategy.long)
if ${IN} and (close < level * 0.97 or close < bottom)
    strategy.close("Buy")

plot(top, "Breakout line", color = color.blue)
plot(bottom, "Exit line", color = color.orange)
` },
  { id: 'sector', group: 'Nova', name: 'Sector rotation', short: 'Holds what has been strong for six months',
    why: 'Money moves between parts of the market slowly. What has led for half a year often leads a little longer.',
    steps: [['Look once a month', 'On the first candle of each month.'], ['Hold the strong ones', 'Own it when it is up over the last 6 months and above its 200 day average.'], ['Move on', 'Sell at the next monthly look when that is no longer true.']],
    good: 'One theme leads the market for many months.', bad: 'Leadership changes every few weeks. You buy late and sell late.', many: 'Made for many stocks. Pick Sector funds and hold at most 3: the strongest get in first.',
    code: `${HEAD('Sector rotation')}
look = input.int(126, "Strength over this many candles", minval = 10)

trend = ta.sma(close, 200)
strong = close > close[look] and close > trend
newMonth = month != month[1]

if newMonth and strong and ${FLAT}
    strategy.entry("Buy", strategy.long)
if newMonth and not strong
    strategy.close("Buy")

plot(trend, "200 day average", color = color.orange)
` },
  { id: 'core', group: 'Nova', name: 'Monthly top-up', short: 'Buys a little every month, whatever the price',
    why: 'The same money buys more shares when the price is low and fewer when it is high. You never have to guess the right day.',
    steps: [['Same time each month', 'Buys for 100 of the 10,000 starting money on the first candle of the month.'], ['Ignore the price', 'High or low, the plan stays the same. No guessing about timing.'], ['Hold', 'There is no exit rule. It stops when the starting money is used.']],
    good: 'You have many years ahead. Time does most of the work.', bad: 'You need the money soon. The market can stay down for years.',
    code: `${HEAD('Monthly top-up', 'default_qty_type = strategy.cash, default_qty_value = 100, pyramiding = 100')}
newMonth = month != month[1]
if newMonth and strategy.opentrades < 100
    strategy.entry("Buy", strategy.long)

plot(strategy.position_avg_price, "Average price paid", color = color.blue)
` },
  { id: 'cross', group: 'Trend', name: 'Average cross', short: 'In when the fast average is above the slow one',
    why: 'An average hides the daily noise. When the fast one passes the slow one, the direction has really changed, not just for a day.',
    steps: [['Two averages', 'A fast one of 20 candles and a slow one of 50.'], ['Buy the cross', 'Buy when the fast one crosses above the slow one.'], ['Sell the cross back', 'Sell when it crosses below, or at a 5% stop.']],
    good: 'Long, clean moves in one direction.', bad: 'Sideways markets, where the averages cross again and again.', code: ready('Average cross') },
  { id: 'supertrend', group: 'Trend', name: 'Supertrend', short: 'Follows one line that flips with the trend',
    why: 'The line keeps a distance that grows with the size of the daily swings. Small dips do not throw you out, a real turn does.',
    steps: [['One line', 'Supertrend sits under the price in a rise and above it in a fall.'], ['Buy the flip up', 'Buy when the price closes above the line.'], ['Sell the flip down', 'Sell when it closes below.']],
    good: 'Strong trends with small pauses.', bad: 'Choppy weeks with many false flips.', code: ready('Supertrend') },
  { id: 'yearhigh', group: 'Trend', name: '52-week high', short: 'Buys strength and gives it room',
    why: 'People often wait to buy at a high because it feels expensive. That makes strong stocks rise slowly instead of all at once.',
    steps: [['A new yearly high', 'The stock closes above its highest price of the last 252 candles.'], ['Give it room', 'It stays in through normal dips.'], ['Leave when the trend breaks', 'Sell under the lowest price of the last 50 candles.']],
    good: 'Big winners that run for a year or more.', bad: 'Late in a bull market, when new highs fail.',
    code: `${HEAD('52-week high')}
length = input.int(252, "New high of", minval = 20)
out = input.int(50, "Leave under the low of", minval = 5)

top = ta.highest(high, length)[1]
bottom = ta.lowest(low, out)[1]
if close > top and ${FLAT}
    strategy.entry("Buy", strategy.long)
if close < bottom
    strategy.close("Buy")

plot(top, "Yearly high", color = color.blue)
plot(bottom, "Exit line", color = color.orange)
` },
  { id: 'dip', group: 'Dips', name: 'Buy the dip', short: 'Buys when RSI turns up again',
    why: 'RSI shows how one-sided the last days were. When it turns up from very low, the rush to sell is often over.',
    steps: [['Only in a rise', 'The price is above its 200 day average.'], ['Buy the turn', 'Buy when RSI crosses back above 30.'], ['Take the bounce', 'Sell when RSI is above 65, at 10% profit or at 5% loss.']],
    good: 'Strong stocks with short scares.', bad: 'A real fall that starts as a dip.', code: ready('Buy the dip') },
  { id: 'rsi2', group: 'Dips', name: 'Two-day RSI', short: 'Buys a sharp drop, sells the bounce',
    why: 'After a few hard down days in a rising stock, short-term sellers run out and the price often jumps back a little.',
    steps: [['Only in a rise', 'The price is above its 200 day average.'], ['Buy the drop', 'Buy when the 2 candle RSI is under 10.'], ['Sell the bounce', 'Sell when the price closes above its 5 candle average.']],
    good: 'Calm rising markets. Trades last a few days.', bad: 'Crashes. There is no stop, so a loss can grow.',
    code: `${HEAD('Two-day RSI')}
low2 = input.int(10, "Buy when RSI is under", minval = 1, maxval = 50)

trend = ta.sma(close, 200)
quick = ta.sma(close, 5)
if ta.rsi(close, 2) < low2 and close > trend and ${FLAT}
    strategy.entry("Buy", strategy.long)
if close > quick
    strategy.close("Buy")

plot(trend, "200 day average", color = color.orange)
plot(quick, "5 day average", color = color.blue)
` },
  { id: 'momentum', group: 'Quant', name: '12-1 momentum', short: 'Last year’s winners, without the last month',
    why: 'Winners tend to keep winning for some months. The newest month is left out because it often swings back.',
    steps: [['Measure the year', 'The return over the last 12 months, leaving out the newest one.'], ['Look once a month', 'Own it while that number is above zero.'], ['Step aside', 'Sell at the monthly look when it falls under zero.']],
    good: 'Trends that last many months.', bad: 'Sharp turns, such as a crash followed by a fast recovery.', many: 'Made for many stocks. With a limit on how many to hold, the strongest get in first.',
    code: `${HEAD('12-1 momentum')}
year = input.int(252, "Candles in a year", minval = 30)
skip = input.int(21, "Leave out the last", minval = 0)

score = close[skip] / close[year] - 1
newMonth = month != month[1]
if newMonth and score > 0 and ${FLAT}
    strategy.entry("Buy", strategy.long)
if newMonth and score <= 0
    strategy.close("Buy")

plot(close[year], "Price a year ago", color = color.orange)
` },
  { id: 'zscore', group: 'Quant', name: 'Back to average', short: 'Buys when price is unusually far below normal',
    why: 'Most days the price stays near its average. A move of 2 standard deviations is rare, and without real news it often comes back.',
    steps: [['Measure the distance', 'How far the price is from its 20 candle average, counted in standard deviations.'], ['Buy the extreme', 'Buy at 2 below, while the 200 day average says the trend is up.'], ['Sell at normal', 'Sell when it is back at the average, or at an 8% loss.']],
    good: 'Prices that swing around a steady level.', bad: 'News that changes what the company is worth.',
    code: `${HEAD('Back to average')}
length = input.int(20, "Average of", minval = 5)
far = input.float(2, "Buy this far below", minval = 0.5, step = 0.1)
stop = input.float(8, "Stop loss (%)", minval = 1)

mid = ta.sma(close, length)
dev = ta.stdev(close, length)
trend = ta.sma(close, 200)
z = (close - mid) / dev
if z < -far and close > trend and ${FLAT}
    strategy.entry("Buy", strategy.long)
if z >= 0
    strategy.close("Buy")
if ${IN}
    strategy.exit("Protect", "Buy", stop = strategy.position_avg_price * (1 - stop / 100))

plot(mid, "Average", color = color.blue)
plot(mid - far * dev, "Buy line", color = color.teal)
` },
  { id: 'voltarget', group: 'Quant', name: 'Steady-risk trend', short: 'Buys less when price swings are big',
    why: 'Big swings hurt most when you own a lot. Owning less in wild times keeps the ride about equally bumpy all year.',
    steps: [['Follow the trend', 'Buy when the price crosses above its 100 day average.'], ['Size by risk', 'The bigger the daily swings, the less it buys. It aims for 15% a year of movement.'], ['Leave with the trend', 'Sell when it closes below the average.']],
    good: 'Wild stocks, where a full position would hurt.', bad: 'Slow markets that cross the average often.',
    code: `${HEAD('Steady-risk trend')}
aim = input.float(15, "Yearly movement to aim for (%)", minval = 1)
length = input.int(100, "Trend average", minval = 10)

trend = ta.sma(close, length)
swing = ta.stdev(close / close[1] - 1, 20) * math.sqrt(252) * 100
share = math.min(1, aim / swing)
if ta.crossover(close, trend) and ${FLAT} and not na(share)
    strategy.entry("Buy", strategy.long, qty = strategy.equity * share / close)
if close < trend
    strategy.close("Buy")

plot(trend, "Trend", color = color.orange)
` },
  { id: 'monthturn', group: 'Quant', name: 'Turn of the month', short: 'Owns only the days around month end',
    why: 'Salaries and savings plans reach funds around month end, and the funds buy shares with that money.',
    steps: [['Buy near the end', 'Buy on the first candle from the 26th.'], ['Hold over the turn', 'New money often reaches funds in these days.'], ['Sell early in the month', 'Sell from the 4th.']],
    good: 'Broad index funds such as SPY.', bad: 'Single stocks with their own news. Fees add up with 12 trades a year.',
    code: `${HEAD('Turn of the month')}
from = input.int(26, "Buy from day", minval = 15, maxval = 31)
to = input.int(4, "Sell from day", minval = 1, maxval = 14)

if dayofmonth >= from and ${FLAT}
    strategy.entry("Buy", strategy.long)
if dayofmonth >= to and dayofmonth < 15
    strategy.close("Buy")
` },
  { id: 'squeeze', group: 'Quant', name: 'Quiet, then loud', short: 'Buys the move out of a very calm stretch',
    why: 'Calm and wild times take turns. After a very quiet stretch, a bigger move is more likely, and the break shows its direction.',
    steps: [['Find the calm', 'Bollinger bands are the narrowest they have been in 100 candles.'], ['Buy the break', 'Buy when the price closes above the upper band soon after.'], ['Leave at the middle', 'Sell when it closes under the middle line.']],
    good: 'The start of a new move after a long pause.', bad: 'A first break that turns around.',
    code: `${HEAD('Quiet, then loud')}
length = input.int(20, "Band length", minval = 5)
look = input.int(100, "Narrowest in", minval = 20)

[mid, upper, lower] = ta.bb(close, length, 2)
width = (upper - lower) / mid
calm = ta.barssince(width <= ta.lowest(width, look)) <= 5
if calm and close > upper and ${FLAT}
    strategy.entry("Buy", strategy.long)
if close < mid
    strategy.close("Buy")

plot(upper, "Upper band", color = color.blue)
plot(mid, "Middle", color = color.orange)
` },
];

export const GROUPS = [['Nova', 'Nova’s strategies'], ['Trend', 'Follow the trend'], ['Dips', 'Buy the dip'], ['Quant', 'Quant']];
const PRE = 'nova:';
export const scriptIdOf = (s) => PRE + s.id;
export const ofScript = (id) => (typeof id === 'string' && id.startsWith(PRE) ? LIBRARY.find((s) => s.id === id.slice(PRE.length)) ?? null : null);
const bare = (code) => String(code ?? '').split('\n').filter((l) => !/^\s*(\/\/|plot\w*\()/.test(l)).join('\n').replace(/strategy\(\s*(["']).*?\1/, 'strategy(').replace(/\s+/g, ' ').trim();
/** The ready strategy a script was copied from, as long as only its name, notes or drawn lines were changed. */
export const sameAs = (code) => LIBRARY.find((s) => bare(s.code) === bare(code)) ?? null;
/** A ready strategy as a script the chart can run. */
export const libraryScript = (id) => { const s = ofScript(id); return s ? { id, name: s.name, code: s.code, ready: true } : null; };

/** The strategy a sentence names, such as "test earnings drift on Google". */
export function named(text, mine = []) {
  const plain = (x) => ` ${String(x).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `, q = plain(text);
  const all = [...mine.map((s) => ({ id: s.id, name: s.name })), ...LIBRARY.map((s) => ({ id: scriptIdOf(s), name: s.name }))];
  return all.filter((s) => plain(s.name).trim() && q.includes(plain(s.name))).sort((a, b) => b.name.length - a.name.length)[0] ?? null;
}
