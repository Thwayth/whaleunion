export const num = (v) => {
  const n = parseFloat(String(v).replace(",", ".").replace(/\s/g, ""));
  return Number.isFinite(n) ? n : NaN;
};

export const stepDecimals = (step) => Math.max(0, Math.round(-Math.log10(step)));
export const fmtQty = (v, step) => v.toLocaleString("ru-RU", { maximumFractionDigits: stepDecimals(step) });
export const cleanInput = (s) => s.replace(/[^\d.,]/g, "").replace(/([.,].*)[.,]/g, "$1");
export const tooManyDecimals = (raw, d) => (String(raw).replace(",", ".").split(".")[1] ?? "").length > d;

export function fundingCountdownMs(now = Date.now()) {
  const period = 8 * 3600 * 1000;
  return Math.ceil(now / period) * period - now;
}

export function fmtFundingTimer(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
