import { KitScreen } from "../components/kit/layout";

const DOCS = [
  { title: "Пользовательское соглашение", hint: "Правила использования биржи и бота" },
  { title: "Политика конфиденциальности", hint: "Как обрабатываем данные Telegram и сделки" },
  { title: "Раскрытие рисков", hint: "Деривативы и маржинальная торговля" },
];

export default function LegalScreen({ onBack }) {
  return (
    <KitScreen className="col gap12">
      <header className="between">
        <button type="button" className="ib" onClick={onBack} aria-label="Назад">
          ←
        </button>
        <span className="h t18">Документы</span>
        <span style={{ width: 40 }} />
      </header>

      <p className="lbl t13" style={{ lineHeight: 1.5 }}>
        Полные юридические тексты готовятся. Ниже — разделы, которые появятся в приложении.
      </p>

      {DOCS.map((d) => (
        <section key={d.title} className="card col gap8" style={{ padding: 16, textAlign: "left" }}>
          <h2 className="h t16">{d.title}</h2>
          <p className="lbl">{d.hint}</p>
          <span className="chip gold" style={{ alignSelf: "flex-start", fontSize: 12 }}>
            Текст готовится
          </span>
        </section>
      ))}

      <section className="card col gap8" style={{ padding: 16 }}>
        <p className="lbl" style={{ lineHeight: 1.55 }}>
          Торговля деривативами сопряжена с риском потери капитала. Используйте только средства, которые готовы потерять.
        </p>
      </section>
    </KitScreen>
  );
}