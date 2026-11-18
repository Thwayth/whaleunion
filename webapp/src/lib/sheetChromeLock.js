/** Счётчик открытых BottomSheet — скрывает нижний chrome через body.sheet-open. */

let openCount = 0;

function syncBody() {
  if (typeof document === "undefined") return;
  const on = openCount > 0;
  document.body.classList.toggle("sheet-open", on);
  document.documentElement.classList.toggle("sheet-open", on);
  if (typeof window !== "undefined" && window.__WU_SHEET_OPEN_LOG__) {
    console.info("[wu] sheet-open", on, { openCount });
  }
}

/** Вызвать в useEffect при open; cleanup при закрытии. */
export function registerSheetOpen() {
  openCount += 1;
  syncBody();
  return () => {
    openCount = Math.max(0, openCount - 1);
    syncBody();
  };
}