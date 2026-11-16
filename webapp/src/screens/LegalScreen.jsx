import { KitScreen } from "../components/kit/layout";

export default function LegalScreen({ onBack }) {
  return (
    <KitScreen className="col gap12">
      <header className="between">
        <button type="button" className="ib" onClick={onBack}>←</button>
        <span className="h t18">Документы</span>
        <span style={{ width: 40 }} />
      </header>
      <div className="card col gap12" style={{ padding: 16 }}>
        <p className="lbl">Пользовательское соглашение, политика конфиденциальности и раскрытие рисков — актуальные тексты в канале проекта и в боте поддержки.</p>
        <p className="lbl">Торговля деривативами сопряжена с риском потери капитала.</p>
      </div>
    </KitScreen>
  );
}