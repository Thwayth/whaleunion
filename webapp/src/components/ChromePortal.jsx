import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ensureChromePortalRoot } from "../lib/chromePortalRoot";

/** Фиксированный chrome на `body` (#wu-chrome-portal), вне `.app-shell-scroll`. */
export default function ChromePortal({ children }) {
  const [host, setHost] = useState(null);
  useEffect(() => {
    const sync = () => setHost(ensureChromePortalRoot());
    sync();
    const obs = new MutationObserver(sync);
    const app = document.querySelector(".app.ui-v2");
    if (app) obs.observe(app, { attributes: true, attributeFilter: ["data-theme", "class"] });
    return () => obs.disconnect();
  }, []);
  if (!host) return null;
  return createPortal(children, host);
}