import { useEffect } from "react";

const KB_THRESHOLD_PX = 48;

/** body.keyboard-open — скрывает нижнюю nav, пока поднята клавиатура (visualViewport). */
export function useKeyboardChromeHide() {
  useEffect(() => {
    const sync = () => {
      const vv = window.visualViewport;
      if (!vv) {
        document.body.classList.remove("keyboard-open");
        return;
      }
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.body.classList.toggle("keyboard-open", inset >= KB_THRESHOLD_PX);
    };
    sync();
    const vv = window.visualViewport;
    vv?.addEventListener("resize", sync);
    vv?.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    return () => {
      vv?.removeEventListener("resize", sync);
      vv?.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      document.body.classList.remove("keyboard-open");
    };
  }, []);
}