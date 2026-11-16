/** Типичные шаги плеча на MEXC (фильтруются по maxLeverage пары). */
export const MEXC_LEVERAGE_STEPS = [1, 2, 3, 5, 10, 15, 20, 25, 50, 75, 100, 125, 150, 200, 300, 500];

export function leveragePresetsForMax(maxLev) {
  const cap = Math.max(1, Math.floor(Number(maxLev) || 50));
  const presets = MEXC_LEVERAGE_STEPS.filter((v) => v <= cap);
  if (!presets.length || presets[presets.length - 1] !== cap) {
    if (cap <= 500 && !presets.includes(cap)) presets.push(cap);
    presets.sort((a, b) => a - b);
  }
  return presets;
}

export function snapLeverageToMexc(value, maxLev) {
  const cap = Math.max(1, Math.floor(Number(maxLev) || 50));
  const n = Math.round(Number(value) || 1);
  const target = Math.min(Math.max(1, n), cap);
  const steps = leveragePresetsForMax(cap);
  let best = steps[0];
  let bestD = Infinity;
  for (const s of steps) {
    const d = Math.abs(s - target);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return Math.abs(target - best) <= 2 ? best : target;
}
