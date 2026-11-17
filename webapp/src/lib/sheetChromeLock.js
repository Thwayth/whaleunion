/** Счётчик открытых BottomSheet — скрывает нижний chrome через body.sheet-open. */

let openCount = 0;

function syncBody() {
  if (typeof document === "undefined") return;
  document.body.classList.toggle("sheet-open", openCount > 0);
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