const KEY = "wu:pairFav";

export function loadFavorites() {
  try {
    const raw = localStorage.getItem(KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function toggleFavorite(pairKey) {
  const set = new Set(loadFavorites());
  if (set.has(pairKey)) set.delete(pairKey);
  else set.add(pairKey);
  const next = [...set];
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

export function isFavorite(pairKey) {
  return loadFavorites().includes(pairKey);
}
