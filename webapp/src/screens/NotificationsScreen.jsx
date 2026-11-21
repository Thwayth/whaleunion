import { useMemo, useState } from "react";
import { KitScreen, KitSeg, KitTopBar } from "../components/kit/layout";
import PriceAlertSheet from "../components/terminal/PriceAlertSheet";
import { useNotifications } from "../lib/notifications";
import { loadAlerts } from "../lib/priceAlerts";
import { liveUnitPrice } from "../lib/liveMarks";
import { fmtPrice } from "../data/markets";
import { haptic } from "../lib/telegram";

const TABS = [
  { id: "all", label: "Все" },
  { id: "trades", label: "Сделки" },
  { id: "wallet", label: "Кошелёк" },
  { id: "alerts", label: "Алерты" },
];

const ICONS = {
  check: <path d="m5 12.5 4.5 4.5L19 7" />,
  warn: (
    <>
      <path d="M12 4 2.5 20h19z" />
      <path d="M12 10v4.5M12 17.5h.01" />
    </>
  ),
  in: <path d="M12 5v14m0 0 6-6m-6 6-6-6" />,
  out: <path d="M12 19V5m0 0 6 6m-6-6-6 6" />,
  bot: (
    <>
      <rect x="4" y="8" width="16" height="12" rx="3" />
      <path d="M12 4v4M9 13v1M15 13v1" />
    </>
  ),
  bell: <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5h4" />,
};

function timeLabel(at) {
  const d = new Date(at);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Вчера";
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", "");
}

function NotifCard({ n }) {
  return (
    <div className={`notif card${n.unread ? " unread" : ""}`}>
      <span className={`notif-ic ${n.tone}`}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {ICONS[n.icon] || ICONS.bell}
        </svg>
      </span>
      <div className="grow">
        <div className="between" style={{ alignItems: "baseline", gap: 8 }}>
          <span className="b t15">{n.title}</span>
          <span className="lbl t12 num" style={{ flex: "none" }}>
            {n.live ? "сейчас" : timeLabel(n.at)}
          </span>
        </div>
        <div className="lbl t13" style={{ marginTop: 3 }}>
          {n.body}
        </div>
      </div>
    </div>
  );
}

export default function NotificationsScreen({ onBack, notify }) {
  const { items, unread, markAllRead } = useNotifications();
  const [tab, setTab] = useState("all");
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertsRev, setAlertsRev] = useState(0);

  const alertItems = useMemo(
    () =>
      loadAlerts().map((a) => ({
        id: `a:${a.id}`,
        cat: "alerts",
        icon: "bell",
        tone: "ac",
        title: "Ценовой алерт",
        body: `${a.symbol} ${a.condition === "below" ? "ниже" : "выше"} ${fmtPrice(a.price)} · ждём`,
        at: new Date(a.createdAt).getTime() || 0,
      })),
    // alertsRev — перечитать localStorage после создания алерта
    [alertsRev],
  );

  const list = tab === "alerts" ? alertItems : tab === "all" ? items : items.filter((n) => n.cat === tab);
  const todayStr = new Date().toDateString();
  const today = list.filter((n) => new Date(n.at).toDateString() === todayStr);
  const earlier = list.filter((n) => new Date(n.at).toDateString() !== todayStr);

  return (
    <KitScreen className="col gap12">
      <KitTopBar
        title="Уведомления"
        onBack={onBack}
        right={
          <button
            type="button"
            className="btn btn-sec sm"
            disabled={!unread}
            onClick={() => {
              haptic("light");
              markAllRead();
            }}
          >
            Прочитать все
          </button>
        }
      />
      <KitSeg value={tab} onChange={setTab} options={TABS} />

      {list.length === 0 ? (
        <div className="card dock-empty col gap8" style={{ alignItems: "center", textAlign: "center", padding: "32px 20px" }}>
          <span className="tile-ic neutral">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {ICONS.bell}
            </svg>
          </span>
          <div className="b t15">{tab === "alerts" ? "Алертов пока нет" : "Пока тихо"}</div>
          <div className="lbl">
            {tab === "alerts" ? "Создайте алерт — напомним, когда цена дойдёт до уровня" : "Здесь появятся сделки, пополнения и сессии бота"}
          </div>
        </div>
      ) : (
        <>
          {today.length ? (
            <section className="col gap8">
              <div className="notif-group">Сегодня</div>
              {today.map((n) => (
                <NotifCard key={n.id} n={n} />
              ))}
            </section>
          ) : null}
          {earlier.length ? (
            <section className="col gap8">
              <div className="notif-group">Ранее</div>
              {earlier.map((n) => (
                <NotifCard key={n.id} n={n} />
              ))}
            </section>
          ) : null}
        </>
      )}

      <button
        type="button"
        className="btn btn-sec btn-block"
        onClick={() => {
          haptic("light");
          setAlertOpen(true);
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Создать ценовой алерт
      </button>

      <PriceAlertSheet
        open={alertOpen}
        onClose={() => {
          setAlertOpen(false);
          setAlertsRev((n) => n + 1);
        }}
        symbol="BTCUSDT"
        markPrice={liveUnitPrice("BTC") || 0}
        notify={notify}
      />
    </KitScreen>
  );
}
