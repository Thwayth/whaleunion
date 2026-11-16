/** Нормализация пула пар MEXC для терминала. */

export function normalizeMarketPool(block) {
  if (!block || typeof block !== "object") return { major: [], meme: [] };
  return {
    major: Array.isArray(block.major) ? block.major : [],
    meme: Array.isArray(block.meme) ? block.meme : [],
  };
}

export function allMarketPairs(pairs) {
  const p = normalizeMarketPool(pairs);
  const seen = new Set();
  const out = [];
  for (const row of [...p.major, ...p.meme]) {
    if (!row?.key || seen.has(row.key)) continue;
    seen.add(row.key);
    out.push(row);
  }
  return out;
}

export function findPairByKey(pairs, key) {
  if (!key) return null;
  return allMarketPairs(pairs).find((p) => p.key === key) ?? null;
}
