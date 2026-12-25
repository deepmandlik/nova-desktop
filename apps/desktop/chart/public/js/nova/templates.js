// Pine Script starters written for Nova.
import { PRESETS, toPine } from './builder.js';

export const PINE_TEMPLATES = [
  { label: 'Pine: averages', code: `//@version=6
indicator("Averages", overlay = true)

fast = input.int(20, "Fast length", minval = 1)
slow = input.int(50, "Slow length", minval = 1)

a = ta.ema(close, fast)
b = ta.ema(close, slow)
plot(a, "Fast", color = color.blue, linewidth = 2)
plot(b, "Slow", color = color.orange, linewidth = 2)
plotshape(ta.crossover(a, b), "Up", shape.triangleup, location.belowbar, color.teal, text = "Up")
plotshape(ta.crossunder(a, b), "Down", shape.triangledown, location.abovebar, color.red, text = "Down")
` },
  { label: 'Pine: order blocks', code: `//@version=6
indicator("Order blocks", overlay = true, max_boxes_count = 40)

size = input.int(5, "Turning point size", minval = 2, maxval = 20)
keep = input.int(4, "Blocks to show each way", minval = 1, maxval = 10)
buyColor = input.color(color.teal, "Buyers")
sellColor = input.color(color.red, "Sellers")

var float top = na
var float bottom = na
var array<box> buyers = array.new<box>()
var array<box> sellers = array.new<box>()

ph = ta.pivothigh(size, size)
pl = ta.pivotlow(size, size)
if not na(ph)
    top := ph
if not na(pl)
    bottom := pl

// The last candle against the move, before price broke out
findBlock(bool up) =>
    int found = 0
    for i = 1 to 30
        if up ? close[i] < open[i] : close[i] > open[i]
            found := i
            break
    found

if close > top
    k = findBlock(true)
    if k > 0
        buyers.push(box.new(bar_index - k, high[k], bar_index, low[k], border_color = buyColor, bgcolor = color.new(buyColor, 80)))
        if buyers.size() > keep
            old = buyers.shift()
            old.delete()
    top := na
if close < bottom
    k = findBlock(false)
    if k > 0
        sellers.push(box.new(bar_index - k, high[k], bar_index, low[k], border_color = sellColor, bgcolor = color.new(sellColor, 80)))
        if sellers.size() > keep
            old = sellers.shift()
            old.delete()
    bottom := na

// Stretch the blocks that still stand, and drop the broken ones
if buyers.size() > 0
    for i = buyers.size() - 1 to 0
        b = buyers.get(i)
        if close < b.get_bottom()
            b.delete()
            buyers.remove(i)
        else
            b.set_right(bar_index)
if sellers.size() > 0
    for i = sellers.size() - 1 to 0
        b = sellers.get(i)
        if close > b.get_top()
            b.delete()
            sellers.remove(i)
        else
            b.set_right(bar_index)
` },
  { label: 'Pine: RSI', code: `//@version=6
indicator("RSI with zones")

length = input.int(14, "Length", minval = 1)
r = ta.rsi(close, length)
plot(r, "RSI", color = r > 70 ? color.red : r < 30 ? color.teal : color.purple, linewidth = 2)
top = hline(70, "High")
low = hline(30, "Low")
fill(top, low, color = color.new(color.purple, 92))
` },
  ...PRESETS.map((p) => ({ label: `Pine: ${p.name.toLowerCase()}`, code: toPine(p) })),
];
