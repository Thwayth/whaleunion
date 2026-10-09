import { LISTING_TIERS } from "../lib/listingRate";

/** Полноэкраннаое описание. Открывается с «Подробнее» и «Условия начисления». */
export default function ListingInfoSheet({ open, onClose }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ink text-slate-100">
      <header className="flex items-center gap-3 px-4 pb-3 pt-4">
        <button type="button" onClick={onClose} className="text-lg text-slate-300" aria-label="Назад">
          ‹
        </button>
        <h1 className="flex-1 text-lg font-semibold">Скрытые листинги</h1>
        <span className="rounded-full bg-amber-200/90 px-2.5 py-1 text-[11px] font-semibold text-amber-950">
          Демо-сценарий
        </span>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-4">
        <section className="wu-card px-4 py-4">
          <h2 className="text-base font-semibold">Автоматическое участие</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Ваш депозит может работать, пока вы не торгуете вручную. Функция автоматически направляет
            средства на скрытые листинги платформы. Начисление идёт по фиксированной ставке, которая
            зависит от размера депозита.
          </p>
        </section>

        <section className="wu-card px-4 py-4">
          <h2 className="text-base font-semibold">Как это работает</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            После включения функции доступный депозит подключается к пулу скрытых листингов. Участие
            идёт постоянно, без отдельных заявок и без выбора конкретного листинга. Платформа
            распределяет средства по внутренним размещениям и начисляет доход по статичной ставке
            вашего уровня.
          </p>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Ставка не меняется от сделки к сделке. Она привязана к объёму депозита, который участвует
            в программе: чем выше депозит в рамках тарифа, тем выше процент начисления.
          </p>
        </section>

        <section className="wu-card overflow-hidden">
          {LISTING_TIERS.map((tier) => (
            <div key={tier.amount} className="flex items-center justify-between border-b border-line/50 px-4 py-3 last:border-0">
              <span className="text-sm text-slate-200">{tier.amount}</span>
              {tier.rate && <span className="text-sm font-semibold text-amber-200">{tier.rate}</span>}
            </div>
          ))}
        </section>
      </div>

      <div className="px-4 pb-5 pt-2">
        <button type="button" onClick={onClose} className="w-full rounded-2xl bg-accent py-3.5 text-sm font-semibold text-white">
          Понятно
        </button>
      </div>
    </div>
  );
}
