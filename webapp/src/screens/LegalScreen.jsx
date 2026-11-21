import { useState } from "react";
import { KitScreen, KitSeg, KitTopBar } from "../components/kit/layout";

export const LEGAL_DOCS = {
  terms: {
    tab: "Соглашение",
    title: "Пользовательское соглашение",
    sections: [
      { h: "1. Общие положения", p: "WhaleUnion — торговый терминал внутри Telegram. Открывая счёт, вы соглашаетесь с этими правилами." },
      { h: "2. Счёт и доступ", p: "Счёт привязан к вашему Telegram-аккаунту. Не передавайте доступ к Telegram третьим лицам." },
      { h: "3. Пополнение и вывод", p: "Пополнение и вывод — в USDT через поддерживаемые сети. Комиссии сети указаны в форме вывода." },
      { h: "4. Торговля", p: "Сделки исполняются по рыночным ценам. Вы сами принимаете торговые решения и несёте за них ответственность." },
      { h: "5. Ограничения", ph: "[Запрещённые действия, основания блокировки счёта — заполняет юрист]" },
      { h: "6. Ответственность сторон", ph: "[Пределы ответственности платформы, форс-мажор — заполняет юрист]" },
      { h: "7. Реквизиты", ph: "[Юридическое лицо, юрисдикция, адрес — заполняет юрист]" },
    ],
  },
  privacy: {
    tab: "Конфиденциальность",
    title: "Политика конфиденциальности",
    sections: [
      { h: "1. Какие данные мы получаем", p: "Данные Telegram-профиля (ID, имя пользователя, язык), история операций и сделок, адреса кошельков для пополнения и вывода, технические данные устройства." },
      { h: "2. Зачем мы их используем", p: "Чтобы открыть и вести ваш счёт, исполнять сделки, проводить пополнения и выводы, начислять бонусы, отвечать в поддержке и защищать аккаунт от мошенничества." },
      { h: "3. Хранение и защита", ph: "[Где и сколько хранятся данные, как защищены — заполняет юрист]" },
      { h: "4. Передача третьим лицам", ph: "[Кому и в каких случаях передаются данные: платёжные провайдеры, ликвидность, госорганы по запросу]" },
      { h: "5. Ваши права", p: "Вы можете запросить копию своих данных, исправить их или удалить аккаунт, написав в поддержку." },
      { h: "6. Контакты", ph: "[Юридическое лицо, адрес, e-mail для запросов по данным]" },
    ],
  },
  risks: {
    tab: "Риски",
    title: "Раскрытие рисков",
    sections: [
      { h: "1. Волатильность", p: "Цены криптоактивов могут резко меняться за минуты. Прошлая доходность не гарантирует будущую." },
      { h: "2. Кредитное плечо", p: "Плечо увеличивает и прибыль, и убыток. При движении цены против позиции её могут принудительно закрыть — вы можете потерять весь депозит." },
      { h: "3. Ликвидация", p: "Если маржи не хватает для поддержания позиции, она закрывается по цене ликвидации без дополнительного уведомления." },
      { h: "4. Торговый бот", p: "Бот действует по алгоритму и не гарантирует прибыль. Сессии бота могут завершаться в минус." },
      { h: "5. Технические риски", ph: "[Сбои сети, задержки данных, ошибки блокчейна — заполняет юрист]" },
      { h: "6. Рекомендация", p: "Торгуйте только средствами, потерю которых вы готовы принять." },
    ],
  },
};

const TABS = Object.entries(LEGAL_DOCS).map(([id, d]) => ({ id, label: d.tab }));

function downloadDoc(doc) {
  const text = [doc.title, "Редакция 1.0", "", ...doc.sections.flatMap((s) => [s.h, s.p || s.ph, ""])].join("\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `WhaleUnion — ${doc.title}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function LegalScreen({ onBack, initialTab = "terms", backLabel }) {
  const [tab, setTab] = useState(LEGAL_DOCS[initialTab] ? initialTab : "terms");
  const doc = LEGAL_DOCS[tab];

  return (
    <KitScreen className="col gap14 legal" noNav={Boolean(backLabel)}>
      <KitTopBar title="Документы" onBack={onBack} />
      <KitSeg value={tab} onChange={setTab} options={TABS} />

      <div className="between">
        <div className="row gap6">
          <span className="chip">Редакция 1.0</span>
          <span className="chip">от [ДАТА]</span>
        </div>
        <button type="button" className="ib bare" aria-label="Скачать документ" onClick={() => downloadDoc(doc)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 20h14" />
          </svg>
        </button>
      </div>

      <article className="card doc" key={tab}>
        <h2 className="h t22 legal-title">{doc.title}</h2>
        {doc.sections.map((s) => (
          <section key={s.h}>
            <h3>{s.h}</h3>
            {s.p ? <p>{s.p}</p> : <p className="ph">{s.ph}</p>}
          </section>
        ))}
      </article>

      <div className="legal-note">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8h.01" />
        </svg>
        <p>Текст — шаблон структуры. Окончательную редакцию всех трёх документов должен подготовить юрист.</p>
      </div>

      {backLabel ? (
        <button type="button" className="btn btn-sec btn-block" onClick={onBack}>
          {backLabel}
        </button>
      ) : null}
    </KitScreen>
  );
}
