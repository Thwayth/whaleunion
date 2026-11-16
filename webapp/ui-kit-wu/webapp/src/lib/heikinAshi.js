/** Heikin Ashi из OHLC свечей. */
export function toHeikinAshi(candles) {
  if (!candles?.length) return [];
  const out = [];
  let haOpen = candles[0].o;
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const haClose = (c.o + c.h + c.l + c.c) / 4;
    if (i === 0) haOpen = (c.o + c.c) / 2;
    else haOpen = (out[i - 1].o + out[i - 1].c) / 2;
    const haHigh = Math.max(c.h, haOpen, haClose);
    const haLow = Math.min(c.l, haOpen, haClose);
    out.push({ t: c.t, o: haOpen, h: haHigh, l: haLow, c: haClose, v: c.v });
  }
  return out;
}
