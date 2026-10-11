import { useState } from "react";

const SLIDES = [
  {
    title: "WhaleUnion",
    lead: "Закрытая площадка для депозита, торговли и автоматических сетапов.",
    text: "Здесь ваш USDT работает в одном счёте: пополнение, ручная торговля, торговый бот и начисления со скрытых листингов.",
  },
  {
    title: "С чего начать",
    lead: "Сначала депозит, потом инструменты.",
    text: "Откройте кошелёк, выберите сеть TRC20, BEP20 или ERC20 и отправьте любую сумму. Она зачислится на баланс и станет доступна в торговле и боте.",
  },
  {
    title: "Что внутри",
    lead: "Четыре вещи, которыми вы управляете.",
    text: "Кошелёк хранит депозит. Торговля даёт график и сделки. Бот открывает сетапы сам. Скрытые листинги начисляют процент на депозит.",
  },
];

const GUIDES = [
  {
    id: "wallet",
    title: "Кошелёк",
    text: "Пополнение без заявки: выбрали сеть, скопировали адрес, отправили сумму. Вывод и история транзакций в том же разделе.",
  },
  {
    id: "trade",
    title: "Торговля",
    text: "Фьючерсы и спот по вашему балансу. На графике можно приблизить свечи и тапнуть, чтобы поставить тейк.",
  },
  {
    id: "bot",
    title: "Торговый бот",
    text: "Бот берёт маржу из вашего баланса и ведёт сессию, даже если закрыть приложение. После трёх плюсовых сетапов может предложить усиленный вход.",
  },
  {
    id: "listings",
    title: "Скрытые листинги",
    text: "Депозит подключается к внутренним размещениям. Процент зависит от суммы или назначается отдельно на ваш аккаунт.",
  },
];

function Art({ id }) {
  const common = "h-28 w-full rounded-2xl bg-[#10192B]";
  if (id === "wallet") {
    return (
      <div className={`${common} flex items-center justify-between px-4`}>
        <div>
          <div className="text-[10px] text-slate-500">USDT</div>
          <div className="text-lg font-semibold">11.00</div>
        </div>
        <div className="rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-white">Пополнить</div>
      </div>
    );
  }
  if (id === "trade") {
    return (
      <div className={`${common} flex items-end gap-1 px-4 pb-4`}>
        {[40, 55, 48, 70, 62, 80, 74].map((h, i) => (
          <span key={i} className={`w-3 rounded-sm ${i % 2 ? "bg-down" : "bg-up"}`} style={{ height: h }} />
        ))}
      </div>
    );
  }
  if (id === "bot") {
    return (
      <div className={`${common} flex items-center gap-3 px-4`}>
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent/20 text-lg font-semibold text-accent-soft">B</span>
        <div>
          <div className="text-sm font-semibold">ETHUSDT · SHORT</div>
          <div className="text-[11px] text-slate-500">сессия идёт</div>
        </div>
      </div>
    );
  }
  return (
    <div className={`${common} flex items-center px-4`}>
      <div className="h-2 flex-1 rounded-full bg-slate-800">
        <div className="h-2 w-2/3 rounded-full bg-accent" />
      </div>
      <span className="ml-3 text-xs text-accent-soft">1%</span>
    </div>
  );
}

export default function Onboarding({ onDone }) {
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState(false);
  const slide = SLIDES[step];

  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-[#0B1120] text-slate-100">
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <span className="text-xs uppercase tracking-[0.2em] text-slate-500">WhaleUnion</span>
        <button type="button" onClick={onDone} className="text-xs text-slate-500">Пропустить</button>
      </div>
      {!details ? (
        <div className="flex flex-1 flex-col px-4 pb-6">
          <div className="mt-8">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-accent-soft">Первый вход</p>
            <h1 className="mt-2 text-3xl font-semibold">{slide.title}</h1>
            <p className="mt-3 text-base text-slate-200">{slide.lead}</p>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">{slide.text}</p>
          </div>
          <div className="mt-auto space-y-3">
            <div className="flex gap-1.5">
              {SLIDES.map((_, i) => (
                <span key={i} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-accent" : "bg-slate-800"}`} />
              ))}
            </div>
            <button
              type="button"
              onClick={() => (step < SLIDES.length - 1 ? setStep(step + 1) : setDetails(true))}
              className="w-full rounded-2xl bg-accent py-3.5 text-sm font-semibold text-white"
            >
              {step < SLIDES.length - 1 ? "Дальше" : "Подробнее"}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-6">
          <h1 className="text-2xl font-semibold">Как пользоваться</h1>
          <p className="text-sm text-slate-400">Коротко по главным инструментам.</p>
          {GUIDES.map((guide) => (
            <section key={guide.id} className="wu-card overflow-hidden">
              <Art id={guide.id} />
              <div className="px-4 py-3">
                <h2 className="text-sm font-semibold">{guide.title}</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-slate-400">{guide.text}</p>
              </div>
            </section>
          ))}
          <button type="button" onClick={onDone} className="w-full rounded-2xl bg-accent py-3.5 text-sm font-semibold text-white">
            Открыть счёт
          </button>
        </div>
      )}
    </div>
  );
}
