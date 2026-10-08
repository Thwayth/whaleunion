import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { DEPOSIT_NETWORKS, DEPOSIT_WALLETS } from "../lib/depositWallets";

export default function DepositSheet({ open, onClose, onPaid }) {
  const [net, setNet] = useState("bep20");
  const [qr, setQr] = useState("");
  const current = DEPOSIT_NETWORKS.find((n) => n.id === net);
  const address = DEPOSIT_WALLETS[net];

  useEffect(() => {
    if (!open) return;
    QRCode.toDataURL(address, { width: 280, margin: 1 }).then(setQr).catch(() => setQr(""));
  }, [open, address]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/60" onClick={onClose}>
      <div className="w-full rounded-t-3xl bg-[#12151c] p-4 text-white" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <div className="text-base font-semibold">Пополнение USDT</div>
          <button type="button" onClick={onClose} className="text-sm text-slate-400">Закрыть</button>
        </div>
        <div className="mb-3 grid grid-cols-4 gap-2">
          {DEPOSIT_NETWORKS.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => setNet(n.id)}
              className={`rounded-xl px-2 py-2 text-xs ${net === n.id ? "bg-sky-500" : "bg-white/5"}`}
            >
              {n.title.replace("USDT ", "")}
            </button>
          ))}
        </div>
        {qr && <img src={qr} alt="QR" className="mx-auto mb-3 h-52 w-52 rounded-xl bg-white p-2" />}
        <div className="break-all rounded-xl bg-black/40 p-3 font-mono text-xs">{address}</div>
        <p className="mt-2 text-xs text-slate-400">{current.hint}. Другой токен или сеть — потеря средств.</p>
        <button
          type="button"
          className="mt-3 w-full rounded-xl bg-sky-500 py-3 text-sm font-semibold"
          onClick={() => onPaid?.({ network: net, address })}
        >
          Я оплатил
        </button>
      </div>
    </div>
  );
}
