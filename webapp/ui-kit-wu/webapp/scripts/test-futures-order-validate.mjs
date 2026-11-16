import { estimateLiquidation } from "../src/lib/leverageBrackets.js";

/** Логика validateFuturesOrder (liq) — без импорта services/markets для node. */
function liqBlocksOpen({ long, entry, lev, calc, markRef }) {
  if (!calc || !(entry > 0) || !Number.isFinite(calc.liq) || !(lev > 0)) return false;
  const mark = Number(markRef) > 0 ? Number(markRef) : entry;
  const tol = Math.max(entry * 0.0002, 1e-12);
  const liq = calc.liq;
  if (long) {
    if (liq >= entry - tol) return true;
    if (mark <= liq + tol) return true;
  } else {
    if (liq <= entry + tol) return true;
    if (mark >= liq - tol) return true;
  }
  return false;
}

const FEE = 0.0005;
const pair = { base: "BEAT", contractBase: "BEAT", price: 0.52, markPrice: 0.52, maxLeverage: 50, fromMexc: true };

function calcOrder(side, entry, lev, margin) {
  const notional = margin * lev;
  const qty = notional / entry;
  const liq = estimateLiquidation({
    side,
    entry,
    leverage: lev,
    notional,
    closeFeeRate: FEE,
  });
  return { notional, qty, liq, fee: notional * FEE, margin };
}

const margin = 100;
const lev = 50;
const entry = pair.price;
const calc = calcOrder("short", entry, lev, margin);

if (liqBlocksOpen({ long: false, entry, lev, calc, markRef: pair.markPrice })) {
  console.error("FAIL BEAT short 50x 100 USDT — false liq block", { calc });
  process.exit(1);
}

console.log("PASS futures order validate (BEAT short 50x)");
