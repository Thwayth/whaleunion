import { useState } from "react";
import { KitScreen, KitTopBar } from "../components/kit/layout";
import { haptic } from "../lib/telegram";

const STRATEGIES = [
  {
    title: "Торговля по тренду",
    tags: ["trend"],
    icon: "trend",
    when: "Есть понятное направление: выше и выше, или ниже и ниже.",
    steps: [
      "Смотри старший таймфрейм, 1ч или 4ч. Если цена выше средней — ищешь только лонг, если ниже — только шорт.",
      "Не входи на самом пике. Жди откат к зоне средней или к прошлому уровню.",
      "Вход после того, как свеча снова пошла в сторону тренда.",
      "Стоп ставь за последний локальный минимум для лонга или максимум для шорта.",
      "Тейк — следующий уровень или 2 размера стопа. Если тренд сломался, выходи.",
    ],
    risk: "Поздний вход и резкий разворот. Плечо 2–5x.",
  },
  {
    title: "Пробой уровня",
    tags: ["range"],
    icon: "target",
    when: "Цена долго ходит в диапазоне и потом выходит из него.",
    steps: [
      "Отметь уровень, который цена уже несколько раз не смогла пройти.",
      "Жди закрытия свечи за уровнем, а не просто касания.",
      "Безопаснее входить на возврате к пробитому уровню, а не в первом импульсе.",
      "Стоп — обратно внутрь диапазона. Если цена вернулась, сетап отменён.",
      "Цель — высота прошлого диапазона, отложенная от точки пробоя.",
    ],
    risk: "Ложный пробой. Не усредняйся против возврата в диапазон.",
  },
  {
    title: "Возврат к средней",
    tags: ["range"],
    icon: "pulse",
    when: "Рынок боковой, без сильного тренда.",
    steps: [
      "Найди середину диапазона: где цена чаще всего возвращается.",
      "Если цена сильно ушла вверх от середины — ищи шорт. Сильно вниз — лонг.",
      "Подтверждение: длинная тень, замедление, отказ идти дальше.",
      "Тейк — середина диапазона, не дальний уровень.",
      "Стоп — за крайним выносом. Если вынос превращается в тренд, сетап не работает.",
    ],
    risk: "В сильном тренде возврат не случается. Эту стратегию не используй на новостях.",
  },
  {
    title: "Риск и размер",
    tags: ["newbie"],
    icon: "shield",
    when: "Перед любой сделкой, независимо от сетапа.",
    steps: [
      "Один стоп — не больше 1–2% счёта. Сначала стоп, потом размер позиции.",
      "Плечо держи низким: для старта 2–5x. Высокое плечо не делает сетап лучше.",
      "Не открывай вторую сделку, пока первая без стопа.",
      "Если три сделки подряд в минус — остановись и перечитай правила, не увеличивай размер.",
      "Тейк и стоп ставь до входа. После входа не двигай стоп дальше от цены.",
    ],
    risk: "Самый частый слив — увеличить размер после убытка.",
  },
];

const FILTERS = [
  { id: "all", label: "Все" },
  { id: "trend", label: "Тренд" },
  { id: "range", label: "Диапазон" },
  { id: "newbie", label: "Для новичков" },
];

const ICONS = {
  trend: (
    <>
      <path d="M3 17l5-5 4 3 8-8" />
      <path d="M15 7h5v5" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.5" />
    </>
  ),
  pulse: <path d="M3 12h4l2.5-6 5 12 2.5-6h4" />,
  shield: (
    <>
      <path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
};

export default function StrategiesScreen({ closeScreen, goTab }) {
  const [filter, setFilter] = useState("all");
  const list = filter === "all" ? STRATEGIES : STRATEGIES.filter((s) => s.tags.includes(filter));
  return (
    <KitScreen noNav className="overflow-x-hidden" style={{ maxWidth: "100%" }}>
      <KitTopBar title="Стратегии" onBack={closeScreen} />
      <div className="lbl t13" style={{ marginTop: -6 }}>
        Короткие инструкции: когда входить, где стоп и где тейк.
      </div>
      <div className="hist-chips">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={filter === f.id ? "on" : ""}
            onClick={() => {
              haptic("light");
              setFilter(f.id);
            }}
          >
            {f.label}
          </button>
        ))}
      </div>
      {list.map((s) => (
        <article key={s.title} className="card col gap12">
          <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>
            <span className="tile-ic" style={{ width: 44, height: 44 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {ICONS[s.icon]}
              </svg>
            </span>
            <div className="grow">
              <h2 className="h t18">{s.title}</h2>
              <div className="lbl t13">Когда использовать: {s.when.charAt(0).toLowerCase() + s.when.slice(1)}</div>
            </div>
          </div>
          <ol className="col gap10" style={{ margin: 0, padding: 0, listStyle: "none" }}>
            {s.steps.map((step, i) => (
              <li key={step} className="row gap10" style={{ alignItems: "flex-start" }}>
                <span
                  className="num xb t12 ac"
                  style={{
                    width: 22,
                    height: 22,
                    flex: "none",
                    borderRadius: 7,
                    background: "var(--ac-soft)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {i + 1}
                </span>
                <span className="t13" style={{ lineHeight: 1.5 }}>
                  {step}
                </span>
              </li>
            ))}
          </ol>
          <div className="inset row gap8 t12" style={{ background: "rgba(245,184,61,.10)", borderColor: "rgba(245,184,61,.35)", alignItems: "flex-start" }}>
            <span style={{ color: "var(--gold)" }}>⚠</span>
            <span>
              <b style={{ color: "var(--gold)" }}>Риск:</b> {s.risk}
            </span>
          </div>
          <button type="button" className="btn btn-sec btn-block" onClick={() => goTab("trade")}>
            Открыть терминал
          </button>
        </article>
      ))}
      <p className="lbl t12" style={{ textAlign: "center", lineHeight: 1.5 }}>
        Это учебные схемы, а не сигнал. Сначала прочитай шаги, потом открой график и найди сетап сам.
      </p>
    </KitScreen>
  );
}