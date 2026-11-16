import { sma } from "./chartMath.js";
import { bollinger, ema, macd, rsi, vwap } from "./chartIndicators.js";

function zipLine(times, values) {
  const out = [];
  for (let i = 0; i < times.length; i++) {
    const v = values[i];
    if (v == null || !Number.isFinite(v)) continue;
    out.push({ time: times[i], value: v });
  }
  return out;
}

export function computeLwcIndicators(candles, lwcBars) {
  const n = Math.min(candles.length, lwcBars.length);
  if (n <= 0) {
    return {
      ma7: [],
      ma14: [],
      ma28: [],
      ema12: [],
      bollMid: [],
      bollUp: [],
      bollLo: [],
      vwap: [],
      macdLine: [],
      macdSig: [],
      macdHist: [],
      rsi: [],
      volMa5: [],
      volMa10: [],
    };
  }
  const sliceCandles = candles.slice(-n);
  const sliceTimes = lwcBars.slice(-n).map((b) => b.time);
  const sliceClose = sliceCandles.map((c) => c.c);

  const boll = bollinger(sliceClose, 20, 2);
  const macdAll = macd(sliceClose);
  const rsiAll = rsi(sliceClose, 14);
  const vwapAll = vwap(sliceCandles);

  return {
    ma7: zipLine(sliceTimes, sma(sliceClose, 7)),
    ma14: zipLine(sliceTimes, sma(sliceClose, 14)),
    ma28: zipLine(sliceTimes, sma(sliceClose, 28)),
    ema12: zipLine(sliceTimes, ema(sliceClose, 12)),
    bollMid: zipLine(sliceTimes, boll.mid),
    bollUp: zipLine(sliceTimes, boll.upper),
    bollLo: zipLine(sliceTimes, boll.lower),
    vwap: zipLine(sliceTimes, vwapAll),
    macdLine: zipLine(sliceTimes, macdAll.line),
    macdSig: zipLine(sliceTimes, macdAll.signal),
    macdHist: zipLine(sliceTimes, macdAll.hist),
    rsi: zipLine(sliceTimes, rsiAll),
    volMa5: zipLine(sliceTimes, sma(candles.slice(-n).map((c) => c.v), 5)),
    volMa10: zipLine(sliceTimes, sma(candles.slice(-n).map((c) => c.v), 10)),
  };
}
