import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { KitScreen, KitSeg, KitTopBar, LogoMark } from "../components/kit/layout";
import { AssetIcon } from "../paper/ui";
import { signed, tradeTime, pct } from "../lib/format";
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

function priceStr(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("ru-RU", { maximumFractionDigits: n < 1 ? 4 : 2 });
}

export default function ShareScreen({ onBack, notify }) {
  const [trade] = useState(() => loadShareTrade());
  const [qr, setQr] = useState("");
  const [amountMode, setAmountMode] = useState("both");
  const [ref, setRef] = useState("");

  useEffect(() => {
    fetchReferralLink().then((url) => {
      setRef(url || "");
      if (url) QRCode.toDataURL(url, { width: 168, margin: 1, color: { dark: "#0f172a", light: "#ffffff" } }).then(setQr).catch(() => {});
    });
  }, []);

  const meta = useMemo(() => {
    if (!trade) return null;
    const symbol = String(trade.symbol || trade.asset || "—").replace(/USDT$/i, "");
    const long = String(trade.side || "").toUpperCase() === "LONG";
    const pnl = Number(trade.pnl) || 0;
    const margin = Number(trade.margin) || 0;
    const roe =
      trade.pnlPct != null ? Number(trade.pnlPct) : trade.roe != null ? Number(trade.roe) : margin > 0 ? (pnl / margin) * 100 : null;
    const when = trade.closedAt || trade.closeTime || trade.ts || trade.time;
    return { symbol, pair: `${symbol}USDT`, long, pnl, roe, when };
  }, [trade]);

  if (!trade || !meta) {
    return (
      <KitScreen>
        <p className="lbl">Нет данных сделки</p>
        <button type="button" className="btn btn-sec" onClick={onBack}>
          Назад
        </button>
      </KitScreen>
    );
  }

  const pnlClass = meta.pnl >= 0 ? "up" : "dn";
  const roeStr = meta.roe != null && Number.isFinite(meta.roe) ? pct(meta.roe) : null;
  const kind = trade.kind || trade.market || "Фьючерсы";

  function sendChat() {
    haptic("light");
    const payload = {
      ...trade,
      _shareMode: amountMode,
    };
    Promise.resolve(shareTradeInTelegram(payload, ref))
      .then(() => hapticSuccess())
      .catch(() => notify?.("Не удалось открыть Telegram"));
  }

  const refHost = ref ? ref.replace(/^https?:\/\//, "").split("?")[0] : "t.me/WhaleUniobot";

  return (
    <KitScreen className="col gap16" noNav>
      <KitTopBar title="Поделиться сделкой" onBack={onBack} />
      <section className="card hl col" style={{ padding: 16, gap: 14, borderColor: "var(--ac-line)" }}>
        <div className="between">
          <div className="row gap8" style={{ alignItems: "center" }}>
            <LogoMark size={32} />
            <span className="b t14">WhaleUnion</span>
          </div>
          <span className="lbl num t12">{whenLabel(meta.when)}</span>
        </div>
        <div className="row gap10" style={{ alignItems: "center" }}>
          <span className="coin" style={{ width: 44, height: 44 }}>
            <AssetIcon symbol={meta.symbol} size={44} />
          </span>
          <div className="grow">
            <div className="h t18">{meta.pair}</div>
            <div className="row gap6" style={{ marginTop: 6, flexWrap: "wrap" }}>
              <span className={`chip ${meta.long ? "up" : "dn"}`}>
                {meta.long ? "LONG" : "SHORT"} {trade.leverage != null ? `${trade.leverage}×` : ""}
              </span>
              <span className="chip mu">{kind}</span>
            </div>
          </div>
        </div>
        <div className="col gap4">
          <span className="lbl t12">ROE</span>
          {roeStr ? (
            <div className={`h num ${pnlClass}`} style={{ fontSize: 52, lineHeight: 1.05, letterSpacing: "-0.02em" }}>
              {roeStr}
            </div>
          ) : (
            <div className={`h num ${pnlClass}`} style={{ fontSize: 52, lineHeight: 1.05 }}>
              {signed(meta.pnl)}
            </div>
          )}
          {amountMode !== "pct" && (
            <div className={`xb num ${pnlClass}`} style={{ fontSize: 15 }}>
              {signed(meta.pnl)} USDT
            </div>
          )}
        </div>
        <div className="g2" style={{ gap: 12 }}>
          <div className="col gap4">
            <span className="lbl t12">Цена входа</span>
            <span className="b num">{priceStr(trade.entry)}</span>
          </div>
          <div className="col gap4">
            <span className="lbl t12">Цена выхода</span>
            <span className="b num">{priceStr(trade.exit)}</span>
          </div>
        </div>
        <div className="row gap12" style={{ padding: 12, borderRadius: 16, background: "var(--s2)", alignItems: "center" }}>
          {qr ? <img src={qr} alt="" className="shrink-0 rounded-lg" style={{ width: 72, height: 72 }} /> : <span className="lbl" style={{ width: 72, height: 72 }} />}
          <div className="col gap4 grow">
            <span className="lbl t12">Торгуй в Telegram</span>
            <span className="b t13 break-all">{refHost}</span>
            <span className="chip ac t12" style={{ alignSelf: "flex-start" }}>
              +20 USDT по моей ссылке
            </span>
          </div>
        </div>
      </section>
      <KitSeg
        value={amountMode}
        onChange={setAmountMode}
        options={[
          { id: "both", label: "Показывать сумму" },
          { id: "pct", label: "Только %" },
        ]}
      />
      <button type="button" className="btn btn-pri btn-block lg" onClick={sendChat}>
        <span className="row gap8 center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z" />
          </svg>
          Отправить в чат
        </span>
      </button>
    </KitScreen>
  );
}

function whenLabel(when) {
  if (!when) return tradeTime(new Date());
  return tradeTime(when);
}