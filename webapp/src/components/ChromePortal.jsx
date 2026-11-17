import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** Chrome в `.app` (тема/токены), вне скролл-контейнера. */
export default function ChromePortal({ children }) {
  const [host, setHost] = useState(null);
  useEffect(() => {
    setHost(document.querySelector(".app.ui-v2") || document.body);
  }, []);
  if (!host) return null;
  return createPortal(children, host);
}