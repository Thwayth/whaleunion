import { useState } from "react";
import { KitScreen } from "../components/kit/layout";
import { postConsent } from "../lib/settingsApi";
import { hapticSuccess } from "../lib/telegram";
import { useUserSettings } from "../context/UserSettingsContext";

const ITEMS = [
  { id: "c1", text: "Принимаю пользовательское соглашение" },
  { id: "c2", text: "Согласен с политикой конфиденциальности" },
  { id: "c3", text: "Понимаю риски торговли с плечом" },
  { id: "c4", text: "Подтверждаю, что мне исполнилось 18 лет" },
];

export default function ConsentScreen({ consentVersion = 1, onDone, openScreen, notify }) {
  const { setConsentOk } = useUserSettings();
  const [checked, setChecked] = useState(() => Object.fromEntries(ITEMS.map((i) => [i.id, false])));
  const [busy, setBusy] = useState(false);
  const all = ITEMS.every((i) => checked[i.id]);

  async function submit(e) {
    e.preventDefault();
    if (!all || busy) return;
    setBusy(true);
    try {
      await postConsent(consentVersion);
      hapticSuccess();
      setConsentOk(true);
      onDone?.();
    } catch {
      notify?.("Не удалось сохранить согласие");
    } finally {
      setBusy(false);
    }
  }

  return (
    <KitScreen className="col gap16 no-nav">
      <h1 className="h t22">Согласие с условиями</h1>
      <p className="lbl">Для работы на бирже отметьте все пункты ниже.</p>
      <form className="card divide" style={{ padding: "2px 16px" }} onSubmit={submit}>
        {ITEMS.map((item) => (
          <label key={item.id} className="consent" htmlFor={item.id}>
            <input
              id={item.id}
              type="checkbox"
              checked={checked[item.id]}
              onChange={(e) => setChecked((c) => ({ ...c, [item.id]: e.target.checked }))}
            />
            <span className="box" aria-hidden="true">✓</span>
            <span>{item.text}</span>
          </label>
        ))}
        <button type="button" className="btn btn-ghost" onClick={() => openScreen?.("legal")}>Читать документы</button>
        <button type="submit" className="btn btn-pri lg btn-block" disabled={!all || busy}>
          {busy ? "Сохраняем…" : "Войти на биржу"}
        </button>
        {!all && <p className="lbl" style={{ textAlign: "center" }}>Отметьте все пункты, чтобы продолжить</p>}
      </form>
    </KitScreen>
  );
}