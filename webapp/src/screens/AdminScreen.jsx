import { useEffect, useState } from "react";
import { Button, Field, ScreenHeader } from "../components/ui";
import { clearHoldingsOverride, clearPriceFactor, loadHoldingsOverride, loadPriceFactor, saveHoldingsOverride, savePriceFactor } from "../lib/admin";
import { hapticSuccess } from "../lib/telegram";
import { usePaper } from "../paper/PaperContext";

const ASSETS = ["USDT", "USDC", "BTC", "ETH", "SOL", "BNB"];

export default function AdminScreen({ onBack, notify }) {
  const paper = usePaper();
  const [asset, setAsset] = useState("USDT");
  const [amount, setAmount] = useState("");
  const [factor, setFactor] = useState(() => loadPriceFactor());

  useEffect(() => {
    const sync = () => setFactor(loadPriceFactor());
    window.addEventListener("wu-admin", sync);
    return () => window.removeEventListener("wu-admin", sync);
  }, []);

  const paintBalance = () => {
    const value = Number(String(amount).replace(",", "."));
    if (!Number.isFinite(value) || value < 0) {
      notify("Введите количество");
      return;
    }
    const next = { ...(loadHoldingsOverride() || {}), [asset]: value };
    saveHoldingsOverride(next);
    hapticSuccess();
    notify(`${asset}: ${value}`);
  };

  const paintChart = (next) => {
    const factor = Math.max(0.2, Math.min(5, next));
    savePriceFactor(factor);
    setFactor(factor);
    hapticSuccess();
    notify(`График ×${factor.toFixed(2)}`);
  };

  return (
    <>
      <ScreenHeader title="Админ" subtitle="Баланс и график терминала" onBack={onBack} />
      <main className="mt-5 space-y-3">
        <section className="wu-card space-y-3 p-4">
          <h2 className="text-sm font-semibold text-white">Баланс</h2>
          <div className="grid grid-cols-3 gap-1.5">
            {ASSETS.map((item) => (
              <button key={item} type="button" onClick={() => setAsset(item)} className={`rounded-lg py-2 text-xs font-semibold ${asset === item ? "bg-accent/20 text-accent-soft" : "bg-ink text-slate-400"}`}>{item}</button>
            ))}
          </div>
          <Field label="Количество" inputMode="decimal" value={amount} placeholder="1000" onChange={(e) => setAmount(e.target.value)} hint={`Сейчас в интерфейсе: ${paper.holdings?.[asset] ?? 0}`} />
          <Button onClick={paintBalance}>Выписать баланс</Button>
          <Button variant="secondary" onClick={() => { clearHoldingsOverride(); notify("Баланс снова с сервера"); }}>Сбросить правку</Button>
        </section>
        <section className="wu-card space-y-3 p-4">
          <h2 className="text-sm font-semibold text-white">График терминала</h2>
          <p className="text-xs text-slate-400">Множитель цены на этом устройстве. Свечи, стакан и сделки берут ту же цену.</p>
          <div className="text-2xl font-semibold text-white">×{factor.toFixed(2)}</div>
          <input type="range" min="0.5" max="1.5" step="0.01" value={factor} onChange={(e) => paintChart(Number(e.target.value))} className="w-full" />
          <div className="grid grid-cols-3 gap-2">
            <Button variant="secondary" onClick={() => paintChart(factor * 0.98)}>−2%</Button>
            <Button variant="secondary" onClick={() => paintChart(1)}>Сброс</Button>
            <Button variant="secondary" onClick={() => paintChart(factor * 1.02)}>+2%</Button>
          </div>
          <Button variant="ghost" onClick={() => { clearPriceFactor(); setFactor(1); notify("График сброшен"); }}>Убрать множитель</Button>
        </section>
      </main>
    </>
  );
}
