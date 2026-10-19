import { useEffect, useRef, useState } from "react";
import { bindTelegramBackButton, isTelegram } from "../../lib/telegram";
import { SheetKeyboardContext } from "../../context/SheetKeyboardContext.jsx";

/**
 * Нижняя шторка: visualViewport, блокировка body без горизонтального сдвига, анимация translateY.
 */
export default function BottomSheet({
  open,
  onClose,
  title,
  header,
  children,
  footer,
  zIndex = 65,
  maxHeight = "90vh",
}) {
  const [dragY, setDragY] = useState(0);
  const [kbInset, setKbInset] = useState(0);
  const [entered, setEntered] = useState(false);
  const dragRef = useRef(null);
  const scrollRef = useRef(null);
  const scrollYRef = useRef(0);

  useEffect(() => {
    if (!open) {
      setDragY(0);
      setKbInset(0);
      setEntered(false);
      return undefined;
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
    requestAnimationFrame(() => setEntered(true));
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.position = prevPos;
      document.body.style.top = prevTop;
      document.body.style.width = prevWidth;
      window.scrollTo(0, scrollYRef.current);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    return bindTelegramBackButton(onClose);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const sync = () => {
      const inset = Math.max(0, window.innerHeight - vv.height - (vv.offsetTop || 0));
      setKbInset(inset);
    };
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    sync();
    return () => {
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
    };
  }, [open]);

  if (!open) return null;

  const sheetMaxH =
    kbInset > 0 && window.visualViewport
      ? `${Math.max(240, window.visualViewport.height - 12)}px`
      : maxHeight;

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

  const sheetTransform = dragY
    ? `translateY(${dragY}px)`
    : entered
      ? "translateY(0)"
      : "translateY(100%)";

  return (
    <SheetKeyboardContext.Provider value={kbInset}>
      <div
        className="fixed inset-0 flex max-w-[100vw] items-end justify-center overflow-x-hidden overscroll-x-none"
        style={{ zIndex, touchAction: "pan-y" }}
        role="dialog"
        aria-modal="true"
      >
        <button
          type="button"
          aria-label="Закрыть"
          className="absolute inset-0 bg-black/60 backdrop-blur-[1px]"
          onClick={onClose}
        />
        <div
          className="relative flex w-full min-w-0 max-w-md flex-col overflow-x-hidden overscroll-x-none rounded-t-2xl border-t border-line bg-[#0F172A] shadow-2xl transition-transform duration-200 ease-out"
          style={{
            maxHeight: sheetMaxH,
            height: sheetMaxH,
            transform: sheetTransform,
            marginBottom: kbInset > 0 ? kbInset : 0,
            paddingBottom: kbInset > 0 ? 0 : "env(safe-area-inset-bottom)",
            touchAction: "pan-y",
          }}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
        >
          <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-600" />
          {header ? (
            <div className="flex min-w-0 shrink-0 items-center gap-2 px-4 pb-2 pt-2">
              <div className="min-w-0 flex-1 overflow-hidden">{header}</div>
              {!isTelegram ? (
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
            <div className="flex min-w-0 shrink-0 items-center justify-between gap-2 px-4 pb-2 pt-2">
              <h3 className="min-w-0 truncate text-sm font-semibold text-white">{title}</h3>
              {!isTelegram ? (
                <button type="button" onClick={onClose} className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-slate-400">
                  Закрыть
                </button>
              ) : null}
            </div>
          ) : null}
          <div
            ref={scrollRef}
            className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-4 pb-2"
            style={{ WebkitOverflowScrolling: "touch" }}
          >
            {children}
          </div>
          {footer ? (
            <div
              className="min-w-0 shrink-0 border-t border-line/60 bg-[#0F172A] px-4 py-3"
              style={{ paddingBottom: kbInset > 0 ? 12 : "max(12px, env(safe-area-inset-bottom))" }}
            >
              {footer}
            </div>
          ) : null}
          {kbInset > 40 ? (
            <div
              className="fixed inset-x-0 z-[80] mx-auto flex max-w-md justify-end border-t border-line/50 bg-[#0F172A]/95 px-4 py-2 backdrop-blur-md"
              style={{ bottom: kbInset }}
            >
              <button type="button" className="text-sm font-semibold text-accent-soft" onClick={dismissKeyboard}>
                Готово
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </SheetKeyboardContext.Provider>
  );
}
