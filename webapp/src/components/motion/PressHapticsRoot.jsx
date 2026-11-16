import { useEffect } from "react";
import { haptic, hapticSuccess } from "../../lib/telegram";
import { hapticError, hapticSelect } from "../../lib/hapticsBridge";

function resolveHaptic(target) {
  if (!(target instanceof Element)) return null;
  const marked = target.closest("[data-haptic]");
  if (marked) {
    const v = marked.getAttribute("data-haptic");
    if (v) return v;
  }
  if (target.closest(".btn-long, .btn-short, [data-haptic-medium]")) return "medium";
  if (target.closest(".nav button, .seg button, .pill, .unitsw button, .lev-presets button, .side button, [data-haptic-select]")) {
    return "select";
  }
  if (target.closest("button, .navrow, .li[role='button'], .act, .ib, .btn, .pill, .chip")) return "light";
  return null;
}

/** Делегирование лёгкой вибрации по data-haptic и типовым kit-классам. */
export default function PressHapticsRoot({ children }) {
  useEffect(() => {
    const root = document.querySelector(".app.ui-v2");
    if (!root) return undefined;

    const onDown = (e) => {
      if (e.button != null && e.button !== 0) return;
      const el = e.target;
      const btn = el.closest?.("button, a[href], [role='button']");
      if (!btn || btn.disabled || btn.getAttribute("aria-disabled") === "true") return;
      const kind = resolveHaptic(el);
      if (!kind) return;
      if (kind === "select") hapticSelect();
      else if (kind === "medium") haptic("medium");
      else if (kind === "success") hapticSuccess();
      else if (kind === "error") hapticError();
      else haptic("light");
    };

    root.addEventListener("pointerdown", onDown, { passive: true });
    return () => root.removeEventListener("pointerdown", onDown);
  }, []);

  return children;
}