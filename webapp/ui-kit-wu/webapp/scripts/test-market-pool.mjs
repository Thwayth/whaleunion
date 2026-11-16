import { allMarketPairs, findPairByKey, normalizeMarketPool } from "../src/lib/marketPool.js";

const pool = normalizeMarketPool({
  major: [{ key: "futures:BTC", base: "BTC" }],
  meme: [{ key: "futures:PEPE", base: "PEPE" }],
});

let key = "futures:BTC";
if (!findPairByKey(pool, key)) key = allMarketPairs(pool)[0].key;
key = "futures:PEPE";
if (!findPairByKey(pool, key)) throw new Error("PEPE not found");
console.log("PASS pair selection keys");
