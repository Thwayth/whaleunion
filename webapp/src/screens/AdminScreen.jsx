import { useEffect, useState } from "react";
import { Button, Field, ScreenHeader } from "../components/ui";
import { unitPrice } from "../data/markets";
import { getInitData, hapticSuccess } from "../lib/telegram";

const COINS = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "PEPE", "WIF"];
const API = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

export default function AdminScreen({ onBack, notify }) {
  const [coin, setCoin] = useState("BTC");
  const [target, setTarget] = useState("");
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const price = unitPrice(coin, now);
  const slide = async () => {
    const to = Number(String(target).replace(",", "."));
    if (!(to > 0)) { notify("Введите цену тейка"); return; }
    const res = await fetch(`${API}/api/admin/spike`, { method: "POST", headers: { Authorization: `tma ${getInitData()}`, "Content-Type": "application/json" }, body: JSON.stringify({ asset: coin, price: to, seconds: 8 }) });
    if (!res.ok) { notify("Сервер не принял пролив"); return; }
    hapticSuccess();
    notify(`${coin} пролит к ${to} на 8 секунд`);
  };
  return (
    <>
      <ScreenHeader title="Админ" subtitle="Пролив тейка для всех" onBack={onBack} />
      <main className="mt-5 space-y-3">
        <section className="wu-card space-y-3 p-4">
          <div className="grid grid-cols-4 gap-1.5">{COINS.map((item) => <button key={item} type="button" onClick={() => setCoin(item)} className={`rounded-lg py-2 text-xs font-semibold ${coin === item ? "bg-accent/20 text-accent-soft" : "bg-ink text-slate-400"}`}>{item}</button>)}</div>
          <p className="text-xs text-slate-400">Сейчас {price ? price.toLocaleString("ru-RU", { maximumFractionDigits: 6 }) : "—"}</p>
          <Field label="Цена тейка" inputMode="decimal" value={target} placeholder="65000" onChange={(e) => setTarget(e.target.value)} hint="Свеча прольётся к цене на 8 секунд, тейк снимется, потом цена вернётся" />
          <Button onClick={slide}>Пролить тейк на 8 секунд</Button>
        </section>
      </main>
    </>
  );
}
