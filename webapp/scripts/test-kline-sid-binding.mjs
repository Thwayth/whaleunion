/** Регрессия: свечи не должны «течь» между pairKey (масштаб BTC на альтах). */

function visibleCandles(boundSid, sid, candles) {
  const boundOk = boundSid === sid;
  return boundOk && Array.isArray(candles) ? candles : [];
}

const btcSid = "futures:futures:BTC:BTC:1:15m";
const aaveSid = "futures:futures:AAVE:AAVE:1:15m";
const btcCandles = [{ c: 80500, t: 1 }];

let boundSid = btcSid;
let candles = btcCandles;

// Переключились на AAVE до layout-синка
let out = visibleCandles(boundSid, aaveSid, candles);
if (out.length !== 0) throw new Error("expected empty candles before bind");

boundSid = aaveSid;
candles = [];
out = visibleCandles(boundSid, aaveSid, candles);
if (out.length !== 0) throw new Error("expected empty until fetch");

candles = [{ c: 134.5, t: 1 }];
out = visibleCandles(boundSid, aaveSid, candles);
if (out[0].c !== 134.5) throw new Error("expected AAVE price");

console.log("PASS kline sid binding");
