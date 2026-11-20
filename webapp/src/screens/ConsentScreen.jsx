import { useState } from "react";
import { postConsent } from "../lib/settingsApi";
import { haptic, hapticSuccess } from "../lib/telegram";
import { useUserSettings } from "../context/UserSettingsContext";

const ITEMS = [
  { id: "c1", text: "Принимаю пользовательское соглашение" },
  { id: "c2", text: "Согласен с политикой конфиденциальности" },
  { id: "c3", text: "Понимаю риски торговли с плечом" },
  { id: "c4", text: "Подтверждаю, что мне исполнилось 18 лет" },
];

function Check() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function ConsentScreen({ consentVersion = 1, onDone, openScreen, notify }) {
  const { setConsentOk } = useUserSettings();
  const [checked, setChecked] = useState(() => Object.fromEntries(ITEMS.map((i) => [i.id, false])));
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const done = ITEMS.filter((i) => checked[i.id]).length;
  const all = done === ITEMS.length;

  const toggle = (id, value) => {
    haptic("light");
    setChecked((c) => ({ ...c, [id]: value }));
  };

  const toggleAll = () => {
    haptic("light");
    setChecked(Object.fromEntries(ITEMS.map((i) => [i.id, !all])));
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

  return (
    <form className="cs" onSubmit={submit}>
      <div className="cs-body">
        <div className="cs-badge cs-in" style={{ "--i": 0 }} aria-hidden="true">
          <svg viewBox="0 0 24 24" width="30" height="30">
            <path
              d="M12 3l7 3v5.5c0 4.4-3 8.3-7 9.5-4-1.2-7-5.1-7-9.5V6l7-3z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path d="M8.8 12.2l2.2 2.2 4.4-4.6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>

        <h1 className="h cs-title cs-in" style={{ "--i": 1 }}>
          Согласие с условиями
        </h1>
        <p className="cs-sub cs-in" style={{ "--i": 2 }}>
          Перед началом торговли подтвердите пункты ниже
        </p>

        <div className="cs-card cs-in" style={{ "--i": 3 }}>
          <button type="button" className={`cs-all ${all ? "on" : ""}`} onClick={toggleAll}>
            <span className="cs-box">
              <Check />
            </span>
            <span className="grow">Принять все</span>
            <span className="cs-count num">
              {done}/{ITEMS.length}
            </span>
          </button>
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
              <span>{item.text}</span>
            </label>
          ))}
        </div>

        <button type="button" className="cs-docs cs-in" style={{ "--i": 4 }} onClick={() => openScreen?.("legal")}>
          <span>Читать документы</span>
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      <div className="cs-foot cs-in" style={{ "--i": 5 }}>
        <div className="cs-progress" aria-hidden="true">
          <i style={{ transform: `scaleX(${done / ITEMS.length})` }} />
        </div>
        <button type="submit" className={`btn btn-pri lg btn-block cs-cta ${all ? "ready" : ""}`} disabled={!all || busy}>
          {busy ? "Сохраняем…" : saveError ? "Повторить" : "Войти на биржу"}
        </button>
        <p className={`cs-foot-note ${saveError ? "dn" : ""}`}>
          {saveError || (all ? "Всё готово" : "Отметьте все пункты, чтобы продолжить")}
        </p>
      </div>
    </form>
  );
}
