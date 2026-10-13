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

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const [userId, setUserId] = useState("");
  const [balance, setBalance] = useState("");
  const [rate, setRate] = useState("");

  const callUser = async (extra = {}) => {
    const id = userId.trim();
    if (!/^\d{5,15}$/.test(id)) {
      notify("Введите Telegram ID");
      return;
    }
    const body = { telegramId: Number(id), ...extra };
    const res = await fetch(`${API}/api/admin/user`, {
      method: "POST",
      headers: { Authorization: `tma ${getInitData()}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      notify(data.detail || `Сервер ${res.status}`);
      return;
    }
    hapticSuccess();
    return data;
  };

  const drawBalance = async () => {
    const amount = String(balance).replace(",", ".").trim();
    if (!(Number(amount) >= 0)) {
      notify("Введите баланс");
      return;
    }
    const data = await callUser({ balance: amount });
    if (data) notify(`Баланс ${data.telegramId}: ${data.balance} USDT`);
  };

  const saveRate = async (credit) => {
    const value = String(rate).replace(",", ".").trim();
    if (!(Number(value) >= 0)) {
      notify("Введите процент");
      return;
    }
    const data = await callUser({ listingRate: value, credit });
    if (!data) return;
    notify(data.credited ? `Начислено ${data.credited} USDT` : `Процент ${value}% сохранён`);
  };

  const price = unitPrice(coin, now);

  const slide = async () => {
    const to = Number(String(target).replace(",", "."));
    if (!(to > 0)) {
      notify("Введите цену тейка");
      return;
    }
    const res = await fetch(`${API}/api/admin/spike`, {
      method: "POST",
      headers: { Authorization: `tma ${getInitData()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ asset: coin, price: to, seconds: 20 }),
    });
    if (!res.ok) {
      notify(`Сервер ${res.status}`);
      return;
    }
    hapticSuccess();
    notify(`${coin} пролит к ${to} на 20 секунд`);
  };

  return (
    <>
      <ScreenHeader title="Админ" subtitle="График, балансы и проценты" onBack={onBack} />
      <main className="mt-5 space-y-3">
        <section className="wu-card space-y-3 p-4">
          <div className="grid grid-cols-4 gap-1.5">
            {COINS.map((item) => (
              <button key={item} type="button" onClick={() => setCoin(item)} className={`rounded-lg py-2 text-xs font-semibold ${coin === item ? "bg-accent/20 text-accent-soft" : "bg-ink text-slate-400"}`}>{item}</button>
            ))}
          </div>
          <p className="text-xs text-slate-400">Сейчас {price ? price.toLocaleString("ru-RU", { maximumFractionDigits: 6 }) : "—"}</p>
          <Field label="Цена тейка" inputMode="decimal" value={target} placeholder="70000" onChange={(e) => setTarget(e.target.value)} hint="Цена и последняя свеча уедут к тейку на 20 секунд, потом вернутся" />
          <Button onClick={slide}>Пролить тейк на 20 секунд</Button>
        </section>

        <section className="wu-card space-y-3 p-4">
          <h2 className="text-sm font-semibold text-white">Пользователь</h2>
          <Field label="Telegram ID" inputMode="numeric" value={userId} placeholder="123456789" onChange={(e) => setUserId(e.target.value)} />
          <Field label="Баланс USDT" inputMode="decimal" value={balance} placeholder="25000" onChange={(e) => setBalance(e.target.value)} hint="Заменит доступный USDT этого пользователя" />
          <Button onClick={drawBalance}>Нарисовать баланс</Button>
          <Field label="Процент листинга" inputMode="decimal" value={rate} placeholder="7.5" onChange={(e) => setRate(e.target.value)} hint="Скрытая ставка. + добавит, − уберёт этот процент от баланса" />
          <div className="grid grid-cols-3 gap-2">
            <Button variant="secondary" onClick={() => saveRate(false)}>Сохранить</Button>
            <Button onClick={() => saveRate(true)}>+ %</Button>
            <Button variant="danger" onClick={async () => {
              const value = String(rate).replace(",", ".").trim();
              if (!(Number(value) >= 0)) { notify("Введите процент"); return; }
              const data = await callUser({ listingRate: value, credit: true, subtract: true });
              if (data) notify(data.credited ? `Убрано ${data.credited} USDT` : "Готово");
            }}>− %</Button>
          </div>
        </section>
      </main>
    </>
  );
}
