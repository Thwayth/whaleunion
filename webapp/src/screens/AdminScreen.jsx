import { useEffect, useState } from "react";
import { Button, Field, ScreenHeader } from "../components/ui";
import { clearMove, loadMove, saveMove } from "../lib/admin";
import { unitPrice } from "../data/markets";
import { getInitData, hapticSuccess } from "../lib/telegram";

const COINS = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "PEPE", "WIF"];

export default function AdminScreen({ onBack, notify }) {
  const [coin, setCoin] = useState("BTC");
  const [target, setTarget] = useState("");
  const [minutes, setMinutes] = useState("2");
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const price = unitPrice(coin, now);
  const move = loadMove(coin);

  const slide = async () => {
    const to = Number(String(target).replace(",", "."));
    if (!(to > 0)) {
      notify("Введите цену тейка");
      return;
    }
    const res = await fetch(`${(import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "")}/api/admin/spike`, {
      method: "POST",
      headers: { Authorization: `tma ${getInitData()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ asset: coin, price: to, seconds: 8 }),
    });
    if (!res.ok) {
      notify(`Сервер ${res.status}`);
      return;
    }
    hapticSuccess();
    notify(`${coin} пролит к ${to} на 8 секунд`);
  };

  return (
    <>
      <ScreenHeader title="Админ" subtitle="Тейк на графике" onBack={onBack} />
      <main className="mt-5 space-y-3">
        <section className="wu-card space-y-3 p-4">
          <h2 className="text-sm font-semibold text-white">Монета</h2>
          <div className="grid grid-cols-4 gap-1.5">
            {COINS.map((item) => (
              <button key={item} type="button" onClick={() => setCoin(item)} className={`rounded-lg py-2 text-xs font-semibold ${coin === item ? "bg-accent/20 text-accent-soft" : "bg-ink text-slate-400"}`}>{item}</button>
            ))}
          </div>
          <p className="text-xs text-slate-400">Сейчас {price ? price.toLocaleString("ru-RU", { maximumFractionDigits: 6 }) : "—"}</p>
          <Field label="Цена тейка" inputMode="decimal" value={target} placeholder="65000" onChange={(e) => setTarget(e.target.value)} hint="Последние свечи доедут до этой цены" />
          <div className="grid grid-cols-4 gap-1.5">
            {["0.5", "2", "5", "15"].map((item) => (
              <button key={item} type="button" onClick={() => setMinutes(item)} className={`rounded-lg py-2 text-xs font-semibold ${minutes === item ? "bg-accent/20 text-accent-soft" : "bg-ink text-slate-400"}`}>{item} мин</button>
            ))}
          </div>
          <Button onClick={slide}>Пролить тейк на 8 секунд</Button>
          <Button variant="secondary" onClick={() => { clearMove(coin); notify(`${coin} сброшен`); }}>Убрать движение</Button>
          {move && <p className="text-xs text-slate-500">Цель {move.to} · старт {new Date(move.startedAt).toLocaleTimeString("ru-RU")}</p>}
        </section>
      </main>
    </>
  );
}
