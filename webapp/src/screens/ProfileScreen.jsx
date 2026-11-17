import { useMemo } from "react";
import { KitScreen } from "../components/kit/layout";
import { KitToggle } from "../components/kit/Toggle";
import { useUserSettings } from "../context/UserSettingsContext";
import { usePaper } from "../paper/PaperContext";
import { closedTradesFromHistory } from "../lib/tradeHistory";
import { listingRate } from "../lib/listingRate";
import { haptic, openTelegramLink } from "../lib/telegram";

const BOT_USERNAME = import.meta.env.VITE_BOT_USERNAME || "WhaleUniobot";

function initials(user) {
  const a = user?.first_name?.[0] || "";
  const b = user?.last_name?.[0] || "";
  return (a + b).toUpperCase() || "?";
}

export default function ProfileScreen({ onBack, notify, openScreen }) {
  const { user, settings, save, hideBalance, setHideBalance } = useUserSettings();
  const paper = usePaper();
  const history = paper.state?.history || [];
  const closed = useMemo(() => closedTradesFromHistory(history), [history]);
  const wins = closed.filter((t) => Number(t.pnl) > 0).length;
  const winRate = closed.length ? Math.round((wins / closed.length) * 100) : null;
  const deposited = Number(paper.holdings?.USDT) || 0;
  const monthRate = listingRate(deposited);

  const displayName = [user?.first_name, user?.last_name].filter(Boolean).join(" ") || "Трейдер";
  const username = user?.username ? `@${user.username}` : "";
  const idFmt = user?.id ? String(user.id).replace(/\B(?=(\d{3})+(?!\d))/g, " ") : "";

  async function setTheme(theme) {
    haptic("light");
    try {
      await save({ theme });
    } catch {
      notify?.("Не удалось сохранить тему");
    }
  }

  async function toggle(key, value) {
    haptic("light");
    try {
      await save({ [key]: value });
      if (key === "hideBalanceOnStart") setHideBalance(value);
    } catch {
      notify?.("Не удалось сохранить");
    }
  }

  return (
    <KitScreen className="col gap16">
      <header className="between">
        <button type="button" className="ib" aria-label="Назад" onClick={onBack}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <span className="h t18">Профиль</span>
        <span style={{ width: 40 }} />
      </header>

      <section className="card hl row" style={{ minWidth: 0 }}>
        {user?.photo_url ? (
          <img src={user.photo_url} alt="" className="avatar" style={{ width: 56, height: 56, borderRadius: "50%", objectFit: "cover", flex: "none" }} />
        ) : (
          <span className="avatar" style={{ width: 56, height: 56, fontSize: 18, flex: "none" }}>{initials(user)}</span>
        )}
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="h t18 ellipsis">{displayName}</div>
          <div className="lbl ellipsis">{username}{username && idFmt ? " · " : ""}{idFmt ? `ID ${idFmt}` : ""}</div>
        </div>
        <span className="chip ac" style={{ flex: "none", maxWidth: "38%" }}>
          Ставка {String(monthRate).replace(".", ",")}%
        </span>
      </section>

      <div className="g3">
        {closed.length > 0 && (
          <>
            <div className="card tight"><div className="lbl">Сделок</div><div className="h t18 num" style={{ marginTop: 4 }}>{closed.length}</div></div>
            {winRate != null && (
              <div className="card tight"><div className="lbl">Винрейт</div><div className="h t18 num" style={{ marginTop: 4 }}>{winRate}%</div></div>
            )}
          </>
        )}
      </div>

      <section className="col gap8">
        <div className="lbl b" style={{ letterSpacing: ".06em", textTransform: "uppercase" }}>Оформление</div>
        <div className="theme-pick" role="radiogroup" aria-label="Тема">
          {[
            { id: "ocean", name: "Синяя", bg: "#060A12", s1: "#0E1522", ac: "#4C8DFF", tx: "#EEF3FA" },
            { id: "mono", name: "Чёрная", bg: "#000", s1: "#141416", ac: "#FFF", tx: "#FFF" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={settings.theme === t.id}
              className={settings.theme === t.id ? "on" : ""}
              data-theme-option={t.id}
              onClick={() => setTheme(t.id)}
            >
              <span className="pv" style={{ background: t.bg, border: `1px solid ${t.s1}` }}>
                <i style={{ width: "60%", height: 8, background: t.tx, opacity: 0.85 }} />
                <i style={{ height: 30, background: t.s1 }} />
                <i style={{ width: "70%", height: 18, marginTop: "auto", background: t.ac, borderRadius: t.id === "mono" ? 99 : 6 }} />
              </span>
              <span className="name">{t.name}<span className="radio" /></span>
            </button>
          ))}
        </div>
      </section>

      <section className="col gap8">
        <div className="lbl b" style={{ letterSpacing: ".06em", textTransform: "uppercase" }}>Настройки</div>
        <div className="card flush divide">
          <div className="li" style={{ padding: "12px 0" }}>
            <span className="grow b">Вибрация при нажатии</span>
            <KitToggle checked={settings.haptics} onChange={(v) => toggle("haptics", v)} label="Вибрация" />
          </div>
          <div className="li" style={{ padding: "12px 0" }}>
            <span className="grow b">Скрывать баланс при входе</span>
            <KitToggle checked={settings.hideBalanceOnStart ?? hideBalance} onChange={(v) => toggle("hideBalanceOnStart", v)} label="Скрывать баланс" />
          </div>
        </div>
      </section>

      <section className="col gap8">
        <div className="lbl b" style={{ letterSpacing: ".06em", textTransform: "uppercase" }}>Помощь</div>
        <div className="card flush divide">
          <button type="button" className="navrow plain" onClick={() => openScreen("guide")}>Гид и вопросы</button>
          <button type="button" className="navrow plain" onClick={() => openTelegramLink(`https://t.me/${BOT_USERNAME}?start=support`)}>Поддержка</button>
          <button type="button" className="navrow plain" onClick={() => openScreen("terms")}>Условия начисления</button>
          <button type="button" className="navrow plain" onClick={() => openScreen("legal")}>Документы</button>
        </div>
      </section>

      <div className="lbl" style={{ textAlign: "center" }}>WhaleUnion · версия 2.0</div>
    </KitScreen>
  );
}