import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ensureSheetPortalRoot } from "../../lib/sheetPortalRoot";
import { registerSheetOpen } from "../../lib/sheetChromeLock.js";

const KEYS = {
  home: "wu-tip-home",
  assets: "wu-tip-assets",
  trade: "wu-tip-futures",
  referral: "wu-tip-referrals",
  usdt: "wu-tip-wallet",
};

function TipSheet({ title, body, onClose }) {
  const [dragY, setDragY] = useState(0);
  const dragRef = useRef(null);

  const onTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    dragRef.current = { y0: e.touches[0].clientY, at: Date.now() };
  };
  const onTouchMove = (e) => {
    if (!dragRef.current || e.touches.length !== 1) return;
    setDragY(Math.max(0, e.touches[0].clientY - dragRef.current.y0));
  };
  const onTouchEnd = (e) => {
    if (!dragRef.current) return;
    const dy = Math.max(0, (e.changedTouches[0]?.clientY ?? dragRef.current.y0) - dragRef.current.y0);
    const dt = Date.now() - dragRef.current.at;
    dragRef.current = null;
    if (dy > 72 || (dy > 36 && dt < 260)) onClose();
    else setDragY(0);
  };

  return (
    <div
      className="screen-tip-root fixed inset-0 flex items-end justify-center"
      style={{ zIndex: "var(--z-tip)" }}
      role="dialog"
      aria-modal="true"
    >
      <button type="button" aria-label="Закрыть" className="absolute inset-0 bg-black/55" onClick={onClose} />
      <div
        className="tip-sheet-panel relative w-full max-w-md rounded-t-3xl border-t border-[var(--bd)] bg-[var(--s1)] p-5 shadow-2xl"
        style={{
          marginBottom: "calc(var(--nav-chrome-height) + env(safe-area-inset-bottom) + 8px)",
          transform: dragY ? `translateY(${dragY}px)` : undefined,
          transition: dragY ? "none" : "transform 200ms cubic-bezier(.2,.8,.2,1)",
        }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--bd)]" aria-hidden />
        <h2 className="h t18">{title}</h2>
        <p className="lbl mt2">{body}</p>
        <button type="button" className="btn btn-pri btn-block mt4" onClick={onClose}>
          Понятно
        </button>
      </div>
    </div>
  );
}

export function ScreenTip({ id, title, body, onDismiss }) {
  const key = KEYS[id];
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState(null);

  useEffect(() => {
    if (!key || localStorage.getItem(key) === "1") return;
    setOpen(true);
  }, [key]);

  useEffect(() => {
    if (!open) return undefined;
    setHost(ensureSheetPortalRoot());
    return undefined;
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    return registerSheetOpen();
  }, [open]);

  if (!open || !host) return null;

  function close() {
    if (key) localStorage.setItem(key, "1");
    setOpen(false);
    onDismiss?.();
  }

  return createPortal(<TipSheet title={title} body={body} onClose={close} />, host);
}

export const TIP_COPY = {
  home: { title: "Главная", body: "Баланс, бот и последние сделки — здесь. Период графика влияет на PnL за интервал." },
  assets: { title: "Активы", body: "Спот-портфель и быстрые действия по монетам." },
  trade: { title: "Фьючерсы", body: "Лонг/шорт внизу. Тап по цене в стакане подставит её в лимит." },
  referral: { title: "Рефералы", body: "Делитесь ссылкой — начисления после квалификации друга." },
  usdt: { title: "Кошелёк", body: "Пополнение и вывод реального USDT." },
};