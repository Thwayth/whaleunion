import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { DEPOSIT_NETWORKS, FALLBACK_DEPOSIT_ADDRESSES } from "../lib/depositWallets";
import { walletApi } from "../lib/walletApi";

function copyText(value) {
  const tg = window.Telegram?.WebApp;
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(value).catch(() => fallback(value, tg));
  }
  return fallback(value, tg);
}

function fallback(value, tg) {
  const input = document.createElement("textarea");
  input.value = value;
  input.setAttribute("readonly", "");
  input.style.position = "fixed";
  input.style.left = "-9999px";
  document.body.appendChild(input);
  input.select();
  try {
    document.execCommand("copy");
    tg?.HapticFeedback?.notificationOccurred("success");
  } catch {
    tg?.showAlert?.(value);
  }
  document.body.removeChild(input);
  return Promise.resolve();
}

export default function DepositSheet({ open, onClose, onPaid }) {
  const [net, setNet] = useState(DEPOSIT_NETWORKS[0].id);
  const [qr, setQr] = useState("");
  const [showQr, setShowQr] = useState(false);
  const [tx, setTx] = useState("");
  const [note, setNote] = useState("");
  const [address, setAddress] = useState("");
  const current = DEPOSIT_NETWORKS.find((n) => n.id === net);

  useEffect(() => {
    if (!open) return;
    setAddress("");
    setQr("");
    const show = (addr) => {
      setAddress(addr);
      if (addr) QRCode.toDataURL(addr, { width: 280, margin: 1 }).then(setQr).catch(() => setQr(""));
    };
    walletApi
      .depositAddress(net)
      .then((data) => show(data?.address || ""))
      .catch((e) => {
        const fallback = FALLBACK_DEPOSIT_ADDRESSES[net];
        if (fallback) return show(fallback);
        setAddress("");
        setNote(e.message || "Адрес ещё не настроен");
      });
  }, [open, net]);

  if (!open) return null;

  async function copyAddress() {
    await copyText(address);
    setNote("Адрес скопирован");
    window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred("success");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/70" onClick={onClose}>
      <div className="max-h-[92vh] w-full overflow-auto rounded-t-3xl bg-[#10141c] px-4 pb-6 pt-4 text-white" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <div className="text-lg font-semibold">Пополнение</div>
            <div className="text-xs text-slate-400">USDT, выбери сеть и скопируй адрес</div>
          </div>
          <button type="button" onClick={onClose} className="rounded-full bg-white/5 px-3 py-1 text-sm text-slate-300">Закрыть</button>
        </div>

        <div className="mb-4 grid grid-cols-5 gap-2">
          {DEPOSIT_NETWORKS.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => { setNet(n.id); setNote(""); setShowQr(false); }}
              className={`rounded-2xl px-2 py-2.5 text-xs font-medium ${net === n.id ? "bg-sky-500 text-white" : "bg-white/5 text-slate-300"}`}
            >
              {n.id === "sol" ? "SOL" : n.id.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
          <div className="text-[11px] uppercase tracking-wide text-slate-500">{current.chain}</div>
          <div className="mt-2 break-all font-mono text-sm leading-5 text-slate-100">{address}</div>
          <button type="button" onClick={copyAddress} className="mt-3 w-full rounded-xl bg-sky-500 py-3 text-sm font-semibold">
            Скопировать адрес
          </button>
          {note && <div className="mt-2 text-center text-xs text-emerald-300">{note}</div>}
        </div>

        <button type="button" onClick={() => setShowQr((v) => !v)} className="mt-3 w-full rounded-xl bg-white/5 py-2.5 text-sm text-slate-300">
          {showQr ? "Скрыть QR" : "Показать QR"}
        </button>
        {showQr && qr && <img src={qr} alt="QR" className="mx-auto mt-3 h-52 w-52 rounded-2xl bg-white p-2" />}

        <p className="mt-3 text-xs leading-5 text-amber-200/80">{current.hint}</p>

        <div className="mt-4 rounded-2xl border border-white/10 p-3">
          <div className="text-sm font-medium">Не зачислилось?</div>
          <div className="mt-1 text-xs text-slate-400">Вставь хеш транзакции из кошелька. Сумму писать не нужно.</div>
          <input
            value={tx}
            onChange={(e) => setTx(e.target.value.trim())}
            placeholder="Хеш транзакции"
            className="mt-3 w-full rounded-xl border border-white/10 bg-black/30 p-3 text-sm outline-none"
          />
          <button
            type="button"
            disabled={tx.length < 8}
            onClick={() => onPaid?.({ network: net, address, tx })}
            className="mt-3 w-full rounded-xl bg-white py-3 text-sm font-semibold text-black disabled:opacity-40"
          >
            Отправить хеш на проверку
          </button>
        </div>
      </div>
    </div>
  );
}
