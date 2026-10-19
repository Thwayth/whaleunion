import { useEffect, useRef, useState } from "react";
import { bindTelegramBackButton, isTelegram } from "../../lib/telegram";

/**
 * Общая нижняя шторка: фон, свайп, BackButton, блокировка скролла страницы.
 */
export default function BottomSheet({
  open,
  onClose,
  title,
  children,
  footer,
  zIndex = 65,
  maxHeight = "90vh",
}) {
  const [dragY, setDragY] = useState(0);
  const dragRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setDragY(0);
      return undefined;
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    return bindTelegramBackButton(onClose);
  }, [open, onClose]);

  if (!open) return null;

  const onTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    dragRef.current = { y0: e.touches[0].clientY, at: Date.now() };
  };

  const onTouchMove = (e) => {
    if (!dragRef.current || e.touches.length !== 1) return;
    const dy = Math.max(0, e.touches[0].clientY - dragRef.current.y0);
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

  return (
    <div className="fixed inset-0 flex items-end justify-center" style={{ zIndex }} role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label="Закрыть"
        className="absolute inset-0 bg-black/60 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div
        className="relative flex w-full max-w-md flex-col rounded-t-2xl border-t border-line bg-[#0F172A] shadow-2xl transition-transform duration-200 ease-out"
        style={{
          maxHeight,
          transform: dragY ? `translateY(${dragY}px)` : undefined,
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-600" />
        {title ? (
          <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-2 pt-2">
            <h3 className="min-w-0 text-sm font-semibold text-white">{title}</h3>
            {!isTelegram ? (
              <button type="button" onClick={onClose} className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-slate-400">
                Закрыть
              </button>
            ) : null}
          </div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-2">{children}</div>
        {footer ? <div className="shrink-0 border-t border-line/60 bg-[#0F172A] px-4 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}
