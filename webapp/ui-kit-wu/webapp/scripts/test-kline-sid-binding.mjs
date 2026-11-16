/** Регрессия: свечи не должны «течь» между pairKey (масштаб BTC на альтах). */

import { candlesPlausibleForPair, clampCandlesToPair } from "../src/lib/chartCandleSanitize.js";

function visibleCandles(boundSid, sid, candles, pair) {
  const boundOk = boundSid === sid;
  const ok = boundOk && candlesPlausibleForPair(candles, pair);
  return ok && Array.isArray(candles) ? candles : [];
}

const btcSid = "futures:futures:BTC:BTC:1:15m";
const aaveSid = "futures:futures:AAVE:AAVE:1:15m";
const btcCandles = [{ c: 80500, t: 1 }];

let boundSid = btcSid;
let candles = btcCandles;

// Переключились на AAVE до layout-синка
const aavePair = { base: "AAVE", price: 134 };
let out = visibleCandles(boundSid, aaveSid, candles, aavePair);
if (out.length !== 0) throw new Error("expected empty candles before bind");

if (candlesPlausibleForPair(btcCandles, aavePair)) throw new Error("BTC candles must not pass on AAVE");

const adaBar = { o: 0.23, h: 85000, l: 0.22, c: 0.234, t: 1 };
const adaPair = { base: "ADA", price: 0.234 };
const fixed = clampCandlesToPair([adaBar], adaPair)[0];
if (fixed.h > 1) throw new Error("foreign wick should be clamped");

boundSid = aaveSid;
candles = [];
out = visibleCandles(boundSid, aaveSid, candles, aavePair);
if (out.length !== 0) throw new Error("expected empty until fetch");

candles = [{ c: 134.5, t: 1, o: 134, h: 135, l: 133 }];
out = visibleCandles(boundSid, aaveSid, candles, aavePair);
if (out[0].c !== 134.5) throw new Error("expected AAVE price");

console.log("PASS kline sid binding");
