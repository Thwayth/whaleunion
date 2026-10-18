/** Маржа для ROI в истории fut_close (старые записи без margin — оценка из qty/entry/leverage). */

export function closeMarginFromHistory(h) {
  const m = Number(h?.margin);
  if (Number.isFinite(m) && m > 0) return m;
  const qty = Number(h?.qty);
  const entry = Number(h?.entry);
  const lev = Number(h?.leverage);
  if (qty > 0 && entry > 0 && lev > 0) return (qty * entry) / lev;
  return 0;
}

export function closeRoiPct(h) {
  const pnl = Number(h?.pnl);
  const margin = closeMarginFromHistory(h);
  if (!Number.isFinite(pnl) || margin <= 0) return null;
  return (pnl / margin) * 100;
}
