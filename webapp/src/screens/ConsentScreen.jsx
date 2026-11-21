import { useState } from "react";
import { LogoMark } from "../components/kit/layout";
import { postConsent } from "../lib/settingsApi";
import { haptic, hapticSuccess } from "../lib/telegram";
import { useUserSettings } from "../context/UserSettingsContext";
import LegalScreen from "./LegalScreen";

const ITEMS = [
  { id: "c1", parts: ["Я принимаю ", { doc: "terms", text: "Пользовательское соглашение" }] },
  { id: "c2", parts: ["Я ознакомился с ", { doc: "privacy", text: "Политикой конфиденциальности" }, " и согласен на обработку моих данных"] },
  { id: "c3", parts: ["Я понимаю ", { doc: "risks", text: "риски торговли" }, " с кредитным плечом: можно потерять весь депозит"] },
  { id: "c4", parts: ["Мне исполнилось 18 лет"] },
];

function Check() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function ConsentScreen({ consentVersion = 1, onDone, notify }) {
  const { setConsentOk } = useUserSettings();
  const [checked, setChecked] = useState(() => Object.fromEntries(ITEMS.map((i) => [i.id, false])));
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [doc, setDoc] = useState(null);
  const all = ITEMS.every((i) => checked[i.id]);

  const toggle = (id, value) => {
    haptic("light");
    setChecked((c) => ({ ...c, [id]: value }));
  };

  const toggleAll = (value) => {
    haptic("light");
    setChecked(Object.fromEntries(ITEMS.map((i) => [i.id, value])));
  };

  const openDoc = (e, id) => {
    e.preventDefault();
    e.stopPropagation();
    haptic("light");
    setDoc(id);
  };

  async function submit(e) {
    e.preventDefault();
    if (!all || busy) return;
    setBusy(true);
    setSaveError(null);
    try {
      await postConsent(consentVersion);
      hapticSuccess();
      setConsentOk(true);
      onDone?.();
    } catch {
      setSaveError("Не удалось сохранить. Проверьте интернет и попробуйте ещё раз.");
      notify?.("Не удалось сохранить согласие");
    } finally {
      setBusy(false);
    }
  }

  if (doc) {
    return (
      <div className="cs-docs-wrap">
        <LegalScreen initialTab={doc} onBack={() => setDoc(null)} backLabel="Вернуться к согласию" />
      </div>
    );
  }

  return (
    <form className="cs" onSubmit={submit}>
      <div className="cs-body">
        <div className="cs-in cs-logo" style={{ "--i": 0 }}>
          <LogoMark size={72} />
        </div>

        <h1 className="h cs-title cs-in" style={{ "--i": 1 }}>
          Добро пожаловать
          <br />в WhaleUnion
        </h1>
        <p className="cs-sub cs-in" style={{ "--i": 2 }}>
          Перед первым входом примите условия.
          <br />
          Это нужно сделать один раз.
        </p>

        <div className="cs-card cs-in" style={{ "--i": 3 }}>
          {ITEMS.map((item) => (
            <label key={item.id} className={`cs-item ${checked[item.id] ? "on" : ""}`} htmlFor={item.id}>
              <input
                id={item.id}
                type="checkbox"
                checked={checked[item.id]}
                onChange={(e) => toggle(item.id, e.target.checked)}
              />
              <span className="cs-box">
                <Check />
              </span>
              <span>
                {item.parts.map((p, i) =>
                  typeof p === "string" ? (
                    p
                  ) : (
                    <a key={i} href="#" className="cs-link" onClick={(e) => openDoc(e, p.doc)}>
                      {p.text}
                    </a>
                  ),
                )}
              </span>
            </label>
          ))}
        </div>

        <label className={`cs-card cs-item cs-all cs-in ${all ? "on" : ""}`} style={{ "--i": 4 }} htmlFor="c-all">
          <input id="c-all" type="checkbox" checked={all} onChange={(e) => toggleAll(e.target.checked)} />
          <span className="cs-box">
            <Check />
          </span>
          <span>Принять всё</span>
        </label>
      </div>

      <div className="cs-foot cs-in" style={{ "--i": 5 }}>
        <button type="submit" className={`btn btn-pri lg btn-block cs-cta ${all ? "ready" : ""}`} disabled={!all || busy}>
          {busy ? "Сохраняем…" : saveError ? "Повторить" : "Войти на биржу"}
        </button>
        <p className={`cs-foot-note ${saveError ? "dn" : ""}`}>
          {saveError || (all ? "Всё готово" : "Отметьте все пункты, чтобы продолжить")}
        </p>
        <p className="cs-privacy">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          Мы не передаём ваши данные третьим лицам без вашего согласия
        </p>
      </div>
    </form>
  );
}
