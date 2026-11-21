import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isTelegram } from "../../lib/telegram";
import { useTelegramBackButton } from "../../hooks/useTelegramBackButton.js";
import { SheetKeyboardContext } from "../../context/SheetKeyboardContext.jsx";
import { ensureSheetPortalRoot } from "../../lib/sheetPortalRoot.js";
import { getAppScrollEl } from "../../lib/scrollChrome.js";
import { registerSheetOpen } from "../../lib/sheetChromeLock.js";

function readVisualViewport() {
  const vv = typeof window !== "undefined" ? window.visualViewport : null;
  if (!vv) {
    return { top: 0, left: 0, width: window.innerWidth, height: window.innerHeight };
  }
  return {
    top: vv.offsetTop,
    left: vv.offsetLeft,
    width: vv.width,
    height: vv.height,
  };
}

/**
 * Нижняя шторка: привязка к visualViewport (клавиатура iOS), блокировка body.
 */
export default function BottomSheet({
  open,
  onClose,
  title,
  header,
  children,
  footer,
  zIndex,
  maxHeight = "90vh",
  kitUi = false,
  showClose = true,
  fit = false,
}) {
  const [dragY, setDragY] = useState(0);
  const [kbInset, setKbInset] = useState(0);
  const [entered, setEntered] = useState(false);
  const [visible, setVisible] = useState(open);
  const [exiting, setExiting] = useState(false);
  const [vp, setVp] = useState(() => readVisualViewport());
  const dragRef = useRef(null);
  const scrollRef = useRef(null);
  const scrollYRef = useRef(0);

  useEffect(() => {
    if (open) {
      setVisible(true);
      setExiting(false);
    } else if (visible) {
      setExiting(true);
      setEntered(false);
      const t = setTimeout(() => {
        setVisible(false);
        setExiting(false);
        setDragY(0);
        setKbInset(0);
      }, 200);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [open, visible]);

  useEffect(() => {
    if (!open || !visible) return undefined;
    const main = getAppScrollEl();
    if (main) {
      scrollYRef.current = main.scrollTop;
      const prevOverflow = main.style.overflow;
      main.style.overflow = "hidden";
      requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
      return () => {
        main.style.overflow = prevOverflow;
        main.scrollTop = scrollYRef.current;
      };
    }
    scrollYRef.current = window.scrollY;
    const prevOverflow = document.body.style.overflow;
    const prevPos = document.body.style.position;
    const prevTop = document.body.style.top;
    const prevWidth = document.body.style.width;
    document.body.style.overflow = "hidden";
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollYRef.current}px`;
    document.body.style.width = "100%";
    requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.position = prevPos;
      document.body.style.top = prevTop;
      document.body.style.width = prevWidth;
      window.scrollTo(0, scrollYRef.current);
    };
  }, [open, visible]);

  useTelegramBackButton(open && visible, onClose);

  useEffect(() => {
    if (!open || !visible) return undefined;
    return registerSheetOpen();
  }, [open, visible]);

  useEffect(() => {
    if (!open) return undefined;
    const sync = () => {
      const box = readVisualViewport();
      setVp(box);
      setKbInset(Math.max(0, window.innerHeight - box.height - box.top));
    };
    const vv = window.visualViewport;
    sync();
    vv?.addEventListener("resize", sync);
    vv?.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    return () => {
      vv?.removeEventListener("resize", sync);
      vv?.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, [open]);

  if (!visible) return null;

  const sheetZ = zIndex ?? 70;
  const sheetH = kbInset > 40 ? vp.height : Math.min(vp.height * 0.92, vp.height);

  const onTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    dragRef.current = { y0: e.touches[0].clientY, at: Date.now(), x0: e.touches[0].clientX };
  };

  const onTouchMove = (e) => {
    if (!dragRef.current || e.touches.length !== 1) return;
    const dx = Math.abs(e.touches[0].clientX - dragRef.current.x0);
    const dy = Math.max(0, e.touches[0].clientY - dragRef.current.y0);
    if (dx > dy && dx > 8) return;
    setDragY(dy);
  };

  const onTouchEnd = (e) => {
    if (!dragRef.current) return;
    const dy = Math.max(0, (e.changedTouches[0]?.clientY ?? dragRef.current.y0) - dragRef.current.y0);
    const dt = Date.now() - dragRef.current.at;
    dragRef.current = null;
    if (dy > 80 || (dy > 40 && dt < 220)) onClose();
    else setDragY(0);
  };

  const dismissKeyboard = () => {
    const el = document.activeElement;
    if (el && typeof el.blur === "function") el.blur();
  };

  const sheet = (
    <SheetKeyboardContext.Provider value={kbInset}>
      <div
        className="fixed flex max-w-[100vw] items-end justify-center overflow-hidden overscroll-x-none"
        style={{
          zIndex: sheetZ,
          top: vp.top,
          left: vp.left,
          width: vp.width,
          height: vp.height,
        }}
        role="dialog"
        aria-modal="true"
      >
        <button
          type="button"
          aria-label="Закрыть"
          className={`absolute inset-0 bg-black/70 backdrop-blur-[2px] ${exiting ? "sheet-backdrop-out" : "sheet-backdrop-in"}`}
          onClick={onClose}
        />
        <div
          className={`relative flex w-full min-w-0 max-w-md flex-col overflow-hidden overscroll-x-none rounded-t-2xl border-t shadow-2xl ${
            kitUi ? "term-kit border-[var(--bd)]" : "border-line"
          } ${exiting ? "sheet-panel-out" : "sheet-panel-in"}`}
          style={{
            height: fit ? "auto" : sheetH,
            maxHeight: sheetH,
            transform: dragY ? `translateY(${dragY}px)` : entered ? "translateY(0)" : "translateY(100%)",
            background: "var(--s1, #111113)",
          }}
        >
          <div
            className="shrink-0 touch-none"
            style={{ touchAction: "none" }}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
          >
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-slate-600" />
            {header ? (
              <div className="flex min-w-0 items-center gap-2 px-4 pb-2 pt-2">
                <div className="min-w-0 w-full flex-1 overflow-hidden">{header}</div>
                {!isTelegram() && showClose ? (
                  <button
                    type="button"
                    aria-label="Закрыть"
                    onClick={onClose}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-lg text-slate-400 active:bg-white/10"
                  >
                    ×
                  </button>
                ) : null}
              </div>
            ) : title ? (
              <div className="flex min-w-0 items-center justify-between gap-2 px-4 pb-2 pt-2">
                <h3 className="min-w-0 truncate text-sm font-semibold text-white">{title}</h3>
                {!isTelegram() ? (
                  <button type="button" onClick={onClose} className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-slate-400">
                    Закрыть
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
          <div
            ref={scrollRef}
            className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-4 pb-2"
            style={{ WebkitOverflowScrolling: "touch" }}
          >
            {children}
          </div>
          {footer ? (
            <div
              className="min-w-0 shrink-0 border-t border-line/60 bg-[var(--s1)] px-4 py-3"
              style={{
                paddingBottom: `max(12px, calc(env(safe-area-inset-bottom) + ${kbInset > 40 ? kbInset : 0}px))`,
              }}
            >
              {footer}
              {kbInset > 40 ? (
                <button
                  type="button"
                  className="mt-2 w-full text-center text-sm font-semibold"
                  style={{ color: "var(--ac)" }}
                  onClick={dismissKeyboard}
                >
                  Скрыть клавиатуру
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </SheetKeyboardContext.Provider>
  );

  const portalRoot = typeof document !== "undefined" ? ensureSheetPortalRoot() : null;
  return portalRoot ? createPortal(sheet, portalRoot) : sheet;
}
