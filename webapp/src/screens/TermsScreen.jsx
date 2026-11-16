import { KitScreen } from "../components/kit/layout";

export default function TermsScreen({ onBack }) {
  return (
    <KitScreen className="col gap12">
      <header className="between">
        <button type="button" className="ib" onClick={onBack}>←</button>
        <span className="h t18">Условия начисления</span>
        <span style={{ width: 40 }} />
      </header>
      <div className="card" style={{ padding: 16 }}>
        <p className="lbl">Ставка начисления на баланс USDT зависит от суммы депозита (уровни listing). Подробности — в блоке «Ставка» на главной и в разделе «Стратегии».</p>
      </div>
    </KitScreen>
  );
}