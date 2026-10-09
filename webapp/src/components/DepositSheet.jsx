import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { DEPOSIT_NETWORKS, DEPOSIT_WALLETS } from "../lib/depositWallets";

const API = import.meta.env.VITE_API_URL || "";

export default function DepositSheet({ open, onClose, userId }) {
  const [net, setNet] = useState("bep20");
  const [amount, setAmount] = useState("10");
  const [invoice, setInvoice] = useState(null);
  const [qr, setQr] = useState("");
  const [status, setStatus] = useState("");
  const address = invoice?.address || DEPOSIT_WALLETS[net];

  useEffect(() => {
    if (!open) return;
    QRCode.toDataURL(address, { width: 280, margin: 1 }).then(setQr).catch(() => setQr(""));
  }, [open, address]);

  useEffect(() => {
    if (!invoice || invoice.status === "credited") return undefined;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`${API}/api/deposit/${invoice.id}`);
        const data = await res.json();
        setStatus(data.status);
        if (data.status === "credited") setInvoice({ ...invoice, ...data });
      } catch {
        /* ещё ждём сеть */
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [invoice]);

  if (!open) return null;

  async function create() {
    setStatus("создаю заявку");
    const res = await fetch(`${API}/api/deposit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ network: net, amount: Number(amount), userId: userId || 0 }),
    });
    const data = await res.json();
    setInvoice(data);
    setStatus("переведи ровно указанную сумму");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/60" onClick={onClose}>
      <div className="w-full rounded-t-3xl bg-[#12151c] p-4 text-white" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <div className="text-base font-semibold">Пополнение USDT</div>
          <button type="button" onClick={onClose} className="text-sm text-slate-400">Закрыть</button>
        </div>
        <div className="mb-3 grid grid-cols-4 gap-2">
          {DEPOSIT_NETWORKS.map((n) => (
            <button key={n.id} type="button" onClick={() => { setNet(n.id); setInvoice(null); }} className={`rounded-xl px-2 py-2 text-xs ${net === n.id ? "bg-sky-500" : "bg-white/5"}`}>
              {n.title.replace("USDT ", "")}
            </button>
          ))}
        </div>
        <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className="mb-3 w-full rounded-xl bg-black/40 p-3" placeholder="Сумма USDT" />
        <button type="button" onClick={create} className="mb-3 w-full rounded-xl bg-sky-500 py-3 text-sm font-semibold">Получить сумму и QR</button>
        {qr && <img src={qr} alt="QR" className="mx-auto mb-3 h-52 w-52 rounded-xl bg-white p-2" />}
        <div className="break-all rounded-xl bg-black/40 p-3 font-mono text-xs">{address}</div>
        {invoice && <div className="mt-3 text-sm">Переведи ровно <b>{invoice.amount} USDT</b>. Статус: {status || invoice.status}</div>}
        <p className="mt-2 text-xs text-slate-400">Писать боту не нужно. Экран сам обновится, когда перевод найдётся.</p>
      </div>
    </div>
  );
}
