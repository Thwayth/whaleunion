/** Синхронизирует #wu-sheet-portal с .app (тема + ui-v2), чтобы портальные шторки видели CSS-переменные. */

export function ensureSheetPortalRoot() {
  if (typeof document === "undefined") return null;
  let el = document.getElementById("wu-sheet-portal");
  if (!el) {
    el = document.createElement("div");
    el.id = "wu-sheet-portal";
    document.body.appendChild(el);
  }
  const app = document.querySelector(".app");
  if (app) {
    el.className = ["wu-sheet-portal", ...app.classList].filter(Boolean).join(" ");
    const theme = app.getAttribute("data-theme") || "ocean";
    el.setAttribute("data-theme", theme);
  } else {
    el.className = "wu-sheet-portal";
    el.setAttribute("data-theme", "ocean");
  }
  return el;
}