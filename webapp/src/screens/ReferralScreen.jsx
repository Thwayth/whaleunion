import { useCallback, useEffect, useState } from "react";
import { KitPageHeader, KitScreen } from "../components/kit/layout";
import { getAuthHeader } from "../lib/auth";
import { copyText, hapticSuccess, openTelegramLink } from "../lib/telegram";

const API = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");
const BOT_USERNAME = (import.meta.env.VITE_BOT_USERNAME || "WhaleUniobot").replace(/^@/, "");

export default function ReferralScreen({ notify, onBack }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const authorization = getAuthHeader();
      if (!authorization) throw new Error("auth");
      const res = await fetch(`${API}/api/referral`, {
        headers: { Authorization: authorization },
        signal: controller.signal,
      });
      const json = await res.json();
      if (!res.ok) throw new Error("bad");
      setData(json);
    } catch {
      setFailed(true);
      setData(null);
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const copy = async () => {
    if (!data?.link) return;
    await copyText(data.link);
    hapticSuccess();
    notify?.("Ссылка скопирована");
  };

  const invite = () => {
    if (!data?.link) return;
    const tg = window.Telegram?.WebApp;
    if (tg?.shareMessage) {
      tg.shareMessage(data.link);
    } else if (tg?.openTelegramLink) {
      openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(data.link)}`);
    } else {
      copy();
    }
  };

  if (loading) {
    return (
      <KitScreen>
        <div className="col gap10" style={{ padding: 8 }}>
          <div className="sk" style={{ height: 120, borderRadius: 20 }} />
          <div className="sk" style={{ height: 80, borderRadius: 16 }} />
          <div className="sk" style={{ height: 160, borderRadius: 16 }} />
        </div>
      </KitScreen>
    );
  }
  if (failed || !data) {
    return (
      <KitScreen>
        {onBack ? (
          <button type="button" className="ib bare" aria-label="Назад" onClick={onBack} style={{ marginBottom: 8 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="m15 6-6 6 6 6" />
            </svg>
          </button>
        ) : null}
        <div className="card col gap10" style={{ padding: 20, textAlign: "center" }}>
          <div className="lbl">Не удалось загрузить · Повторить</div>
          <button type="button" className="btn btn-sec plain" onClick={load}>
            Повторить
          </button>
        </div>
      </KitScreen>
    );
  }

  const remaining = Number(data.remaining || 0);
  const cap = Number(data.cap || 500);
  const pct = Math.min(100, ((cap - remaining) / cap) * 100);

  const steps = [
    "Скопируй ссылку и отправь другу.",
    "Друг открывает бота по ссылке и запускает мини-апп.",
    "Друг пополняет баланс реальным депозитом USDT.",
    "Ты получаешь 20 USDT, когда друг становится квалифицированным.",
  ];

  return (
    <KitScreen>
      {onBack ? (
        <button type="button" className="ib bare" aria-label="Назад" onClick={onBack} style={{ marginBottom: 8 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m15 6-6 6 6 6" />
          </svg>
        </button>
      ) : null}
      <KitPageHeader title="Рефералы" subtitle="20 USDT за каждого квалифицированного друга" />

      <section className="card hl col gap12">
        <div className="lbl t13">Твоя ссылка</div>
        <div className="inset b t13 num" style={{ wordBreak: "break-all" }}>
          {data.link}
        </div>
        <div className="g2" style={{ gap: 8 }}>
          <button type="button" className="btn btn-pri" onClick={invite}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z" />
            </svg>
            Пригласить
          </button>
          <button type="button" className="btn btn-sec" onClick={copy}>
            Копировать
          </button>
        </div>
      </section>

      <div className="g2">
        {[
          ["Приглашено", data.invited],
          ["Квалифицировано", data.qualified],
          ["Начислено", `${data.earned} USDT`],
          ["Доступно", `${data.available} USDT`, "ac"],
        ].map(([l, v, k]) => (
          <div key={l} className="card tight">
            <div className="lbl">{l}</div>
            <div className={`h t22 num ${k || ""}`} style={{ marginTop: 4 }}>
              {v}
            </div>
          </div>
        ))}
      </div>

      <div className="card col gap10">
        <div className="between">
          <span className="b">Прогресс до {cap} USDT</span>
          <span className="num b mu">{Math.round(pct)}%</span>
        </div>
        <div className="bar">
          <i style={{ width: `${pct}%` }} />
        </div>
        <div className="lbl">Осталось {remaining} USDT до лимита.</div>
      </div>

      <section className="card col gap12">
        <h2 className="h t18">Как это работает</h2>
        {steps.map((st, n) => (
          <div key={st} className="row gap10" style={{ alignItems: "flex-start" }}>
            <span
              className="num xb t12 ac"
              style={{
                width: 22,
                height: 22,
                flex: "none",
                borderRadius: 7,
                background: "var(--ac-soft)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {n + 1}
            </span>
            <span className="t13" style={{ lineHeight: 1.5 }}>
              {st}
            </span>
          </div>
        ))}
        <p className="lbl t12">
          Максимум {cap} USDT за всё время. Один друг — одно вознаграждение. Саморефералы запрещены.
        </p>
      </section>

      {remaining <= 0 ? (
        <button
          type="button"
          className="btn btn-pri btn-block"
          onClick={async () => {
            const authorization = getAuthHeader();
            if (!authorization) return;
            await fetch(`${API}/api/referral/ambassador`, {
              method: "POST",
              headers: { Authorization: authorization },
            });
            notify?.("Заявка на амбассадора отправлена");
          }}
        >
          Стать амбассадором
        </button>
      ) : null}
    </KitScreen>
  );
}