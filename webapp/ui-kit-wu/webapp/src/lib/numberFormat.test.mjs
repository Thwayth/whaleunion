import assert from "node:assert/strict";
import { formatCompact, formatPercent, formatPrice, formatQty, formatUsd } from "./numberFormat.js";

assert.equal(formatPrice(82355.8), "82 355,8");
assert.equal(formatUsd(121717.29), "121 717,29");
assert.equal(formatPercent(1.31), "+1,31%");
assert.equal(formatPercent(-0.82), "−0,82%");
assert.equal(formatPercent(0), "0,00%");
assert.equal(formatCompact(295117970), "295,12M");
assert.equal(formatCompact(1250), "1,25K");
assert.equal(formatQty(0.2412, 0.0001), "0,2412");

console.log("numberFormat.test.mjs OK");
