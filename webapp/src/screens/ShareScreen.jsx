import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { KitScreen } from "../components/kit/layout";
import { fetchReferralLink } from "../lib/referralShare";
import { shareTradeInTelegram } from "../lib/shareTrade";
import { haptic, hapticSuccess } from "../lib/telegram";

const KEY = "wu-share-trade";

export function stashShareTrade(trade) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(trade));
  } catch {
    /* ignore */
  }
}

function loadShareTrade() {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function ShareScreen({ onBack, notify }) {
  const [trade] = useState(() => loadShareTrade());
  const [qr, setQr] = useState("");
  const [showAmount, setShowAmount] = useState(true);
  const [ref, setRef] = useState("");

  useEffect(() => {
    fetchReferralLink().then((url) => {
      setRef(url || "");
      if (url) QRCode.toDataURL(url, { width: 200, margin: 1 }).then(setQr).catch(() => {});
    });
  }, []);

  if (!trade) {
    return (
      <KitScreen>
        <p className="lbl">Нет данных сделки</p>
        <button type="button" className="btn btn-sec" onClick={onBack}>Назад</button>
      </KitScreen>
    );
  }

  const pnl = Number(trade.pnl ?? 0);
  const pct = trade.pnlPct != null ? `${Number(trade.pnlPct).toFixed(2)}%` : "";

  function sendChat() {
    Promise.resolve(shareTradeInTelegram(trade, ref))
      .then(() => hapticSuccess())
      .catch(() => notify?.("Не удалось открыть Telegram"));
  }

  return (
    <KitScreen className="col gap16">
      <header className="between">
        <button type="button" className="ib" onClick={onBack}>←</button>
        <span className="h t18">Поделиться</span>
        <span style={{ width: 40 }} />
      </header>
      <section className="card hl col gap12" style={{ padding: 18 }}>
        <div className="between">
          <span className="h t16">{trade.symbol || trade.pair}</span>
          <span className={pnl >= 0 ? "up" : "dn"}>{pnl >= 0 ? "+" : ""}{pnl.toFixed(2)} USDT</span>
        </div>
        {showAmount && pct && <div className="lbl num">{pct}</div>}
        {qr && <img src={qr} alt="QR" className="mx-auto h-40 w-40 rounded-xl bg-white p-2" />}
      </section>
      <label className="consent">
        <input type="checkbox" checked={showAmount} onChange={(e) => setShowAmount(e.target.checked)} />
        <span className="box">✓</span>
        <span>Показывать сумму USDT</span>
      </label>
      <button type="button" className="btn btn-pri btn-block" onClick={sendChat}>Отправить в чат</button>
    </KitScreen>
  );
}