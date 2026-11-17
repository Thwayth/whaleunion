const STAGES = ["js", "auth", "profile", "ui"];

export function bootStage(name) {
  if (typeof window !== "undefined") window.__wuBoot?.stage?.(name);
}

export function bootComplete(name) {
  if (typeof window !== "undefined") window.__wuBoot?.complete?.(name);
}

export function bootFinish() {
  if (typeof window !== "undefined") window.__wuBoot?.finish?.();
}

/** Показать загрузочный экран минимум minMs, затем снять оверлей. */
export function dismissBootWhenPainted(minMs = 1100) {
  if (typeof window === "undefined") return;
  bootComplete("profile");
  bootComplete("ui");
  const t0 = performance.now();
  const run = () => {
    const wait = Math.max(0, minMs - (performance.now() - t0));
    window.setTimeout(() => bootFinish(), wait);
  };
  requestAnimationFrame(() => requestAnimationFrame(run));
}

export function bootFail() {
  if (typeof window !== "undefined") window.__wuBoot?.fail?.();
}

export function scheduleHomeCascade() {
  try {
    sessionStorage.setItem("wu-home-cascade", "1");
  } catch {
    /* */
  }
}

export { STAGES };