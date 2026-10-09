import { useEffect, useRef, useState } from "react";
import { money, pct, signed, tone } from "../lib/format";
import { IconArrowDown, IconArrowUp } from "./Icons";
import { DemoBadge } from "./ui";
import DepositRateBar from "./DepositRateBar";

/** Плавный «доезд» числа до нового значения (ease-out, ~0.8 c). */
function useCountUp(target, duration = 800) {
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    const from = fromRef.current;
    if (from === target) return;
    const start = performance.now();
    let raf;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(from + (target - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      fromRef.current = target;
    };
  }, [target, duration]);

  return value;
}

function PnlCell({ label, value }) {
  const Arrow = value >= 0 ? IconArrowUp : IconArrowDown;
  return (
    <div className="rounded-xl border border-line/70 bg-ink/40 px-3.5 py-3">
      <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">{label}</div>
      <div className={`mt-1 flex items-center gap-1 text-[15px] font-semibold ${tone(value)}`}>
        <Arrow size={15} />
        {signed(value)}
        <span className="text-xs font-medium text-slate-500">USDT</span>
      </div>
    </div>
  );
}

/** Главная карточка: общий баланс, ползунок депозита, изменение за 24ч, PNL. */
export default function BalanceCard({
  data,
  loading,
  demo = true,
  badge = "Демо — не реальный баланс",
  changeLabel = "за 24 ч",
  deposit = 0,
  onInfo,
}) {
  const animated = useCountUp(data.balance);
  const [whole, cents] = money(animated).split(",");
  const ch = data.change24h;

  return (
    <section
      className="relative overflow-hidden rounded-3xl border border-accent/20 bg-gradient-to-br from-[#13213F] via-card to-card p-5 shadow-glow animate-fade-up"
      style={{ animationDelay: "60ms" }}
    >
      <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-accent/20 blur-3xl" />

      {loading && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="h-full w-1/2 animate-shimmer bg-gradient-to-r from-transparent via-white/5 to-transparent" />
        </div>
      )}

      <div className="relative">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-slate-400">Общий баланс</span>
          {demo && <DemoBadge>{badge}</DemoBadge>}
        </div>

        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="text-[40px] font-bold leading-none tracking-tight text-white">
            {whole}
            <span className="text-2xl text-slate-400">,{cents}</span>
          </span>
          <span className="text-sm font-medium text-accent-soft">USDT</span>
        </div>

        <DepositRateBar deposit={deposit} onInfo={onInfo} />

        <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-ink/50 px-2.5 py-1 text-xs">
          <span className={`font-semibold ${tone(ch.value)}`}>
            {signed(ch.value)} USDT · {pct(ch.pct)}
          </span>
          <span className="text-slate-500">{changeLabel}</span>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <PnlCell label="Нереализ. PNL" value={data.unrealizedPnl} />
          <PnlCell label="Реализ. PNL" value={data.realizedPnl} />
        </div>
      </div>
    </section>
  );
}
