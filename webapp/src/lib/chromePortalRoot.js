/** #wu-chrome-portal на body — тема как у .app, без transform-предков у fixed. */

export function ensureChromePortalRoot() {
  if (typeof document === "undefined") return null;
  let el = document.getElementById("wu-chrome-portal");
  if (!el) {
    el = document.createElement("div");
    el.id = "wu-chrome-portal";
    el.className = "wu-chrome-portal";
    document.body.appendChild(el);
  }
  const app = document.querySelector(".app.ui-v2");
  if (app) {
    el.className = "wu-chrome-portal app ui-v2";
    el.setAttribute("data-theme", app.getAttribute("data-theme") || "ocean");
  } else {
    el.className = "wu-chrome-portal app ui-v2";
    el.setAttribute("data-theme", "ocean");
  }
  return el;
}