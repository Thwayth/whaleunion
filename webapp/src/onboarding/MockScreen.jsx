/** Стилизованные «скриншоты» с подсветкой до появления реальных снимков. */

const HIGHLIGHT =
  "ring-2 ring-accent ring-offset-2 ring-offset-[#0a1220] shadow-[0_0_20px_rgba(59,130,246,0.45)]";

export default function MockScreen({ variant }) {
  const frame = "mx-auto w-full max-w-[280px] overflow-hidden rounded-[1.25rem] border border-white/10 bg-[#10192B] shadow-lg";
  const bar = "flex h-7 items-center justify-center border-b border-white/5 bg-black/30 text-[10px] text-slate-500";

  switch (variant) {
    case "telegramOpen":
      return (
        <div className={frame}>
          <div className={bar}>Telegram</div>
          <div className="space-y-2 p-3">
            <div className="rounded-lg bg-white/5 px-2 py-2 text-[11px] text-slate-400">WhaleUnion Bot</div>
            <div className={`rounded-xl bg-accent px-3 py-2.5 text-center text-[12px] font-semibold text-white ${HIGHLIGHT}`}>
              Открыть WhaleUnion
            </div>
          </div>
        </div>
      );
    case "home":
      return (
        <div className={frame}>
          <div className={bar}>Главная</div>
          <div className="p-3">
            <div className="rounded-xl bg-white/5 p-3 text-[11px] text-slate-300">Баланс USDT · · ·</div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className={`rounded-lg bg-accent/20 py-2 text-center text-[10px] ${HIGHLIGHT}`}>Торговля</div>
              <div className="rounded-lg bg-white/5 py-2 text-center text-[10px]">Активы</div>
            </div>
          </div>
        </div>
      );
    case "tabBar":
      return (
        <div className={frame}>
          <div className="h-24 bg-[#0B1120]" />
          <div className={`flex justify-around border-t border-white/10 py-2 text-[9px] text-slate-400 ${HIGHLIGHT}`}>
            <span>Главная</span>
            <span className="text-accent">Торговля</span>
            <span>Активы</span>
          </div>
        </div>
      );
    case "tradeBar":
      return (
        <div className={frame}>
          <div className={bar}>BTC/USDT</div>
          <div className="h-20 bg-gradient-to-b from-[#10192B] to-[#0B1120]" />
          <div className="flex gap-2 p-2">
            <div className={`flex-1 rounded-lg bg-up/90 py-2.5 text-center text-[11px] font-semibold text-white ${HIGHLIGHT}`}>
              Лонг
            </div>
            <div className="flex-1 rounded-lg bg-down/90 py-2.5 text-center text-[11px] font-semibold text-white">Шорт</div>
          </div>
        </div>
      );
    case "tpslOpen":
      return (
        <div className={frame}>
          <div className={bar}>Новая сделка</div>
          <div className="space-y-2 p-3 text-[11px]">
            <div className="rounded-lg bg-white/5 px-2 py-1.5">Сумма · Плечо</div>
            <div className={`flex items-center justify-between rounded-lg bg-white/5 px-2 py-2 ${HIGHLIGHT}`}>
              <span>TP / SL</span>
              <span className="h-4 w-8 rounded-full bg-accent" />
            </div>
          </div>
        </div>
      );
    case "tpslEdit":
    case "positionsTab":
      return (
        <div className={frame}>
          <div className={bar}>Позиции</div>
          <div className="p-2">
            <div className={`rounded-lg border border-white/10 p-2 text-[10px] ${HIGHLIGHT}`}>
              <div className="text-up">Лонг · BTC</div>
              <div className="mt-1 text-slate-500">TP · SL · Закрыть</div>
            </div>
          </div>
        </div>
      );
    case "demoToggle":
      return (
        <div className={frame}>
          <div className="flex items-center justify-between px-3 py-2 text-[11px]">
            <span>BTC/USDT</span>
            <span className={`rounded-full bg-amber-500/20 px-2 py-0.5 text-amber-200 ${HIGHLIGHT}`}>ДЕМО</span>
          </div>
          <div className="h-16 bg-[#0B1120]" />
        </div>
      );
    default:
      return (
        <div className={`${frame} flex h-28 items-center justify-center text-[11px] text-slate-500`}>
          Экран приложения
        </div>
      );
  }
}
