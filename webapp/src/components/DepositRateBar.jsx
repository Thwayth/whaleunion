import { formatUsd, listingStep } from "../lib/listingRate";

/** Ползунок одного шага. Ставить сразу под числом баланса. */
export default function DepositRateBar({ deposit = 0, rate, onInfo }) {
  const step = listingStep(deposit);
  const shown = rate != null ? rate : step.rate;
  const width = `${Math.min(100, Math.max(0, step.progress * 100))}%`;

  return (
    <div className="mt-3">
      <div className="flex items-center justify-between text-[11px] text-slate-500">
        <span>{formatUsd(step.from)} $</span>
        <span>
          {formatUsd(step.to)} $ · {String(step.nextRate).replace(".", ",")}%
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink/70">
        <div className="h-full rounded-full bg-accent-soft transition-all" style={{ width }} />
      </div>
      <div className="mt-1.5 text-center text-[11px] text-slate-400">
        ставка {String(shown).replace(".", ",")}%
        {rate == null ? ` · до ${String(step.nextRate).replace(".", ",")}% осталось ${formatUsd(step.left)} $` : " · скрытый листинг"}
      </div>
      <button
        type="button"
        onClick={onInfo}
        className="mt-1 block w-full text-center text-xs font-medium text-accent-soft"
      >
        Подробнее
      </button>
    </div>
  );
}
