import { useMemo } from "react";
import { KitScreen, KitTopBar } from "../components/kit/layout";
import { KitToggle } from "../components/kit/Toggle";
import { useUserSettings } from "../context/UserSettingsContext";
import { usePaper } from "../paper/PaperContext";
import { closedTradesFromHistory, realizedFromHistory } from "../lib/tradeHistory";
import { signed } from "../lib/format";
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
  const history = paper.history;
  const closed = useMemo(() => closedTradesFromHistory(history, 10_000), [history]);
  const realized = useMemo(() => realizedFromHistory(history), [history]);
  const wins = closed.filter((t) => Number(t.pnl) > 0).length;
  const winRate = closed.length ? Math.round((wins / closed.length) * 100) : null;
  const deposited = Number(paper.holdings?.USDT) || 0;
  const monthRate = listingRate(deposited);

  const displayName = [user?.first_name, user?.last_name].filter(Boolean).join(" ") || "Трейдер";
  const username = user?.username ? `@${user.username}` : "";
  const idFmt = user?.id ? String(user.id).replace(/\B(?=(\d{3})+(?!\d))/g, " ") : "";

  async function toggle(key, value) {
    haptic("light");
    try {
      await save({ [key]: value });
      if (key === "hideBalanceOnStart") setHideBalance(value);
    } catch {
      notify?.("Не удалось сохранить");
    }
  }

  const ICON = {
    vib: <path d="M8 4h8v16H8zM4 8v8M20 8v8" />,
    eye: (
      <>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    book: (
      <>
        <path d="M12 6c-2-1.5-5-2-8-1.5v14c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-14c-3-.5-6 0-8 1.5Z" />
        <path d="M12 6v14" />
      </>
    ),
    chat: <path d="M4 5h16v11H9l-5 4z" />,
    shield: (
      <>
        <path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="11" width="14" height="9" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </>
    ),
  };
  const Ic = ({ name }) => (
    <span className="set-ic">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {ICON[name]}
      </svg>
    </span>
  );
  const Chev = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mu" aria-hidden="true">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
  const NavRow = ({ icon, label, onClick }) => (
    <button
      type="button"
      className="set-row"
      onClick={() => {
        haptic("light");
        onClick();
      }}
    >
      <Ic name={icon} />
      <span className="grow b">{label}</span>
      <Chev />
    </button>
  );

  return (
    <KitScreen className="col gap16">
      <KitTopBar title="Профиль" onBack={onBack} />

      <section className="card hl row" style={{ minWidth: 0 }}>
        {user?.photo_url ? (
          <img src={user.photo_url} alt="" className="avatar" style={{ width: 64, height: 64, borderRadius: "50%", objectFit: "cover", flex: "none" }} />
        ) : (
          <span className="avatar" style={{ width: 64, height: 64, fontSize: 20, flex: "none" }}>{initials(user)}</span>
        )}
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="h t20 ellipsis">{displayName}</div>
          <div className="lbl ellipsis">{username}{username && idFmt ? " · " : ""}{idFmt ? `ID ${idFmt}` : ""}</div>
        </div>
        <span className="chip ac" style={{ flex: "none", maxWidth: "38%" }}>
          Ставка {String(monthRate).replace(".", ",")}%
        </span>
      </section>

      <div className="g3">
        <div className="card tight">
          <div className="lbl">Сделок</div>
          <div className="h t20 num" style={{ marginTop: 4 }}>{closed.length}</div>
        </div>
        <div className="card tight">
          <div className="lbl">Винрейт</div>
          <div className="h t20 num" style={{ marginTop: 4 }}>{winRate != null ? `${winRate}%` : "—"}</div>
        </div>
        <div className="card tight">
          <div className="lbl">PnL</div>
          <div className={`h t20 num ${realized > 0 ? "up" : realized < 0 ? "dn" : ""}`} style={{ marginTop: 4 }}>
            {signed(realized)}
          </div>
        </div>
      </div>

      <section className="col gap8">
        <div className="set-title">Настройки</div>
        <div className="card flush divide">
          <div className="set-row">
            <Ic name="vib" />
            <span className="grow b">Вибрация при нажатии</span>
            <KitToggle checked={settings.haptics} onChange={(v) => toggle("haptics", v)} label="Вибрация" />
          </div>
          <div className="set-row">
            <Ic name="eye" />
            <span className="grow b">Скрывать баланс при входе</span>
            <KitToggle checked={settings.hideBalanceOnStart ?? hideBalance} onChange={(v) => toggle("hideBalanceOnStart", v)} label="Скрывать баланс" />
          </div>
        </div>
      </section>

      <section className="col gap8">
        <div className="set-title">Помощь</div>
        <div className="card flush divide">
          <NavRow icon="book" label="Гид и вопросы" onClick={() => openScreen("guide")} />
          <NavRow icon="chat" label="Поддержка" onClick={() => openTelegramLink(`https://t.me/${BOT_USERNAME}?start=support`)} />
          <NavRow icon="shield" label="Условия начисления" onClick={() => openScreen("terms")} />
          <NavRow icon="lock" label="Документы и конфиденциальность" onClick={() => openScreen("legal")} />
        </div>
      </section>

      <div className="lbl" style={{ textAlign: "center" }}>WhaleUnion · версия 2.0</div>
    </KitScreen>
  );
}
