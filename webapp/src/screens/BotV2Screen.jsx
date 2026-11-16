import BotScreen from "../components/BotScreen";
import { KitScreen } from "../components/kit/layout";
import { usePaper } from "../paper/PaperContext";

export default function BotV2Screen({ onBack, notify, openScreen }) {
  const paper = usePaper();
  const balance = Number(paper.state?.balance?.available ?? 0);

  return (
    <KitScreen className="col gap12">
      <header className="between">
        <button type="button" className="ib" aria-label="Назад" onClick={onBack}>←</button>
        <span className="h t18">Торговый бот</span>
        <span style={{ width: 40 }} />
      </header>
      <BotScreen
        balance={balance}
        onClose={onBack}
        onDeposit={() => openScreen("usdt")}
        notify={notify}
      />
    </KitScreen>
  );
}