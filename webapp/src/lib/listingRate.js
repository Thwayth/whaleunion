export const LISTING_STEPS = [
  { amount: 500, rate: 1 },
  { amount: 2000, rate: 2 },
  { amount: 5000, rate: 5 },
  { amount: 10000, rate: 7.5 },
];

/** Ставка в месяц только от суммы пополнений. До 500 — 0. */
export function listingRate(deposit) {
  const value = Number(deposit) || 0;
  if (value < 500) return 0;
  if (value < 10000) return [...LISTING_STEPS].reverse().find((step) => value >= step.amount).rate;
  return 7.5 + Math.floor((value - 10000) / 5000);
}

/** Один отрезок ползунка: текущий порог → следующий. */
export function listingStep(deposit) {
  const value = Math.max(0, Number(deposit) || 0);
  const next = LISTING_STEPS.find((step) => step.amount > value);
  if (next) {
    const from = [...LISTING_STEPS].reverse().find((step) => step.amount <= value)?.amount ?? 0;
    return {
      from,
      to: next.amount,
      rate: listingRate(value),
      nextRate: next.rate,
      left: Math.max(0, next.amount - value),
      progress: (value - from) / (next.amount - from),
    };
  }
  const stepsAfter = Math.floor((value - 10000) / 5000) + 1;
  const to = 10000 + stepsAfter * 5000;
  const from = to - 5000;
  return {
    from,
    to,
    rate: listingRate(value),
    nextRate: listingRate(from) + 1,
    left: Math.max(0, to - value),
    progress: (value - from) / (to - from),
  };
}

export function formatUsd(value) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(Math.round(value));
}

export const LISTING_TIERS = [
  { amount: "500 $", rate: "1%" },
  { amount: "2 000 $", rate: "2%" },
  { amount: "5 000 $", rate: "5%" },
  { amount: "10 000 $", rate: "7,5%" },
  { amount: "далее +1% за каждые 5 000 $", rate: "" },
];
