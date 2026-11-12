import { useEffect, useState } from "react";
import { Button, ScreenHeader } from "../components/ui";
import { getAuthHeader } from "../lib/auth";
import { hapticSuccess } from "../lib/telegram";

const API = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

export default function ReferralScreen({ notify, onBack }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const authorization = getAuthHeader();
      if (!authorization) throw new Error("auth");
      const res = await fetch(`${API}/api/referral`, {
        headers: { Authorization: authorization },
      });
      const json = await res.json();
      setData(json);
    } catch {
      notify?.("Не удалось загрузить");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const copy = async () => {
    if (!data?.link) return;
    await navigator.clipboard.writeText(data.link);
    hapticSuccess();
    notify?.("Ссылка скопирована");
  };

  if (loading) return <div className="p-4 text-slate-400">Загрузка…</div>;
  if (!data) return null;

  const remaining = Number(data.remaining || 0);
  const cap = Number(data.cap || 500);
  const pct = Math.min(100, ((cap - remaining) / cap) * 100);

  return (
    <>
      <ScreenHeader title="Рефералы" subtitle="20 USDT за квалифицированного друга" onBack={onBack} />
      <main className="mt-5 space-y-3">
        <section className="wu-card space-y-3 p-4">
          <div className="text-sm text-slate-400">Твоя ссылка</div>
          <div className="break-all rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-700">{data.link}</div>
          <Button onClick={copy}>Скопировать ссылку</Button>
        </section>

        <section className="wu-card grid grid-cols-2 gap-3 p-4">
          <div>
            <div className="text-[11px] text-slate-500">Приглашено</div>
            <div className="text-lg font-semibold text-slate-900">{data.invited}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Квалифицировано</div>
            <div className="text-lg font-semibold text-slate-900">{data.qualified}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Начислено</div>
            <div className="text-lg font-semibold text-slate-900">{data.earned} USDT</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Доступно</div>
            <div className="text-lg font-semibold text-slate-900">{data.available} USDT</div>
          </div>
        </section>

        <section className="wu-card p-4">
          <div className="mb-2 flex justify-between text-xs text-slate-400">
            <span>Прогресс до {cap} USDT</span>
            <span>{Math.round(pct)}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Осталось {data.remaining} USDT до лимита.</p>
        </section>

        <section className="wu-card p-4 text-sm leading-relaxed text-slate-600">
          <h2 className="mb-2 text-base font-semibold text-slate-900">Как это работает</h2>
          <ol className="list-decimal space-y-2 pl-4 text-xs text-slate-400">
            <li>Скопируй ссылку и отправь другу.</li>
            <li>Друг открывает бота по ссылке и запускает миниапп.</li>
            <li>Друг пополняет баланс реальным депозитом USDT.</li>
            <li>После подтверждения депозита тебе начисляется 20 USDT.</li>
            <li>Деньги появляются в балансе и доступны к выводу.</li>
          </ol>
          <p className="mt-3 text-xs text-slate-500">
            Максимум 500 USDT за всё время. Один друг — одно вознаграждение. Саморефералы запрещены.
          </p>
        </section>

        {remaining <= 0 && (
          <Button onClick={async () => {
            const authorization = getAuthHeader();
            if (!authorization) return;
            await fetch(`${API}/api/referral/ambassador`, {
              method: "POST",
              headers: { Authorization: authorization },
            });
            notify?.("Заявка на амбассадора отправлена");
          }}>Стать амбассадором</Button>
        )}
      </main>
    </>
  );
}
