/** Один и тот же in-flight запрос по ключу — без дублирования. */

const inflight = new Map();

export function fetchDedupe(key, factory) {
  const existing = inflight.get(key);
  if (existing) return existing;
  const promise = Promise.resolve()
    .then(factory)
    .finally(() => {
      if (inflight.get(key) === promise) inflight.delete(key);
    });
  inflight.set(key, promise);
  return promise;
}

export function clearDedupe(key) {
  inflight.delete(key);
}