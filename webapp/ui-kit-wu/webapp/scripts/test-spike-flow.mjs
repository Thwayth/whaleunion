/**
 * Симуляция: админ пролил → терминал открылся через 2 с (спайк уже кончился).
 */
import { applySpikeToCandles } from "../src/lib/chartMath.js";
import {
  ingestSingleSpike,
  getSpikeForCandles,
  getSpikeForBase,
  isSpikeActive,
} from "../src/lib/marketSpikes.js";

const now = Date.now();
const serverTime = now - 2000;
const serverSpike = {
  asset: "BTC",
  to: 95000,
  fromPrice: 80724,
  startedAt: serverTime - 700,
  until: serverTime,
  durationMs: 700,
};

ingestSingleSpike(serverSpike, serverTime);

console.log("active immediately after ingest (sim late open):", isSpikeActive("BTC"));
console.log("wick spike for candles:", getSpikeForCandles("BTC")?.to);
console.log("BTCUSDT alias:", getSpikeForCandles("BTCUSDT")?.to);

const candles = [{ t: 1, o: 80600, h: 80800, l: 80500, c: 80724, v: 10 }];
const wSpike = getSpikeForCandles("BTC");
const after = applySpikeToCandles(candles, wSpike, 80724);
const last = after[after.length - 1];

console.log("last candle after wick apply:", { c: last.c, h: last.h, l: last.l, spikeSettled: last.spikeSettled });
const wickOk = last.h >= 95000 && last.c <= 80800;
console.log(wickOk ? "PASS: wick to 95000" : "FAIL: no wick");

if (!wickOk) process.exit(1);
