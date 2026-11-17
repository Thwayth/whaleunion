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