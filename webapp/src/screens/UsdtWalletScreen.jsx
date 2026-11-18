// Кошелёк реальных USDT: баланс, пополнение по точной сумме, вывод, история транзакций.
// Здесь только то, что реально пришло на адрес платформы.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCachedQuery } from "../hooks/useCachedQuery";
import AsyncCrossfade from "../components/motion/AsyncCrossfade";
import QRCode from "qrcode";
import { IconAlert, IconArrowDown, IconArrowUp, IconCheck, IconClock, IconCopy, IconRefresh, IconShield } from "../components/Icons";
import { Button, Field, Notice, Segmented } from "../components/ui";
import { BalanceBig, KitPageHeader, KitScreen, KitSeg } from "../components/kit/layout";
import { Sheet } from "../paper/ui";
import { copyText, haptic, hapticSuccess } from "../lib/telegram";
import {
  NETWORKS,
  cleanAmount,
  newKey,
  shortHash,
  usdt,
  validAddress,
  walletApi,
  when,
} from "../lib/walletApi";
import { usePaper } from "../paper/PaperContext";
import { DEPOSIT_NETWORKS, FALLBACK_DEPOSIT_ADDRESSES, MANUAL_DEPOSIT_NETWORKS } from "../lib/depositWallets";

const PAGE = 20;
const DEFAULT_DEPOSIT_NETWORKS = DEPOSIT_NETWORKS.map((n) => n.id);

const STATUS = {
  deposit: {
    pending: { label: "Ждём оплату", cls: "bg-amber-400/10 text-amber-300" },
    credited: { label: "Зачислено", cls: "bg-up/10 text-up" },
  },
  withdrawal: {
    pending: { label: "В обработке", cls: "bg-amber-400/10 text-amber-300" },
    paid: { label: "Выплачено", cls: "bg-up/10 text-up" },
    rejected: { label: "Отклонено", cls: "bg-down/10 text-down" },
    cancelled: { label: "Отменено", cls: "bg-slate-500/10 text-slate-400" },
  },
};

// ---------------------------------------------------------------- данные

function useWallet() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);

  const fetchOverview = useCallback(async () => {
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 15_000));
    return Promise.race([walletApi.overview(0, PAGE), timeout]);
  }, []);

  const { data, loading, error, refresh, hasCache } = useCachedQuery("wallet:overview", fetchOverview);

  useEffect(() => {
    if (!data) return;
    setItems(data.history?.items || []);
    setTotal(data.history?.total || 0);
  }, [data]);

  const loadMore = useCallback(async () => {
    const more = await walletApi.overview(items.length, PAGE);
    setItems((prev) => [...prev, ...(more.history?.items || [])]);
    setTotal(more.history?.total || 0);
  }, [items.length]);

  const status = error && !data ? "error" : data ? "ready" : "loading";
  const errMsg = error?.message === "timeout" ? "timeout" : error?.message;

  return {
    status,
    data,
    error: errMsg,
    items,
    total,
    reload: refresh,
    loadMore,
    loading: loading && !hasCache,
    ready: Boolean(data),
  };
}

// ---------------------------------------------------------------- мелкие элементы

function CopyRow({ label, value, display, mono = true, notify }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await copyText(value);
        hapticSuccess();
        setDone(true);
        notify?.(`${label} скопирован${label.endsWith("а") ? "а" : ""}`);
        setTimeout(() => setDone(false), 1500);
      }}
      className="flex w-full items-center gap-3 rounded-xl border border-[var(--bd)] px-3.5 py-3 text-left transition active:scale-[0.99]"
      style={{ background: "var(--s1)" }}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] text-slate-500">{label}</span>
        <span className={`block break-all text-[15px] text-white ${mono ? "font-mono" : "font-semibold"}`}>{display ?? value}</span>
      </span>
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${done ? "bg-up/15 text-up" : "bg-[var(--ac-soft)] text-[var(--ac)]"}`}>
        {done ? <IconCheck size={16} /> : <IconCopy size={16} />}
      </span>
    </button>
  );
}

function FormError({ children }) {
  if (!children) return null;
  return (
    <div className="flex gap-2 rounded-xl border border-down/30 bg-down/10 px-3 py-2.5 text-xs text-red-200">
      <IconAlert size={15} className="mt-px shrink-0 text-down" />
      <span>{children}</span>
    </div>
  );
}

function DepositQr({ qr, loading, error }) {
  if (qr) {
    return (
      <img
        src={qr}
        alt="QR адреса"
        className="mx-auto block h-52 w-52 rounded-2xl border border-line bg-white p-2"
      />
    );
  }
  if (loading) {
    return (
      <div
        className="mx-auto h-52 w-52 animate-pulse rounded-2xl border border-[var(--bd)]"
        style={{ background: "var(--s1)" }}
        aria-busy="true"
        aria-label="Загрузка QR"
      />
    );
  }
  if (error) return <p className="text-center text-sm text-red-200/90">{error}</p>;
  return <p className="text-center text-sm text-slate-500">QR недоступен</p>;
}

function useCountdown(until) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
  return { left, text: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` };
}

// ---------------------------------------------------------------- пополнение

function DepositInvoice({ invoice, onUpdate, onClose, notify }) {
  const [qr, setQr] = useState("");
  const [showQr, setShowQr] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState(null);
  const { left, text } = useCountdown(invoice.expiresAt);
  const net = NETWORKS[invoice.network];

  useEffect(() => {
    QRCode.toDataURL(invoice.address, { width: 280, margin: 1 }).then(setQr).catch(() => setQr(""));
  }, [invoice.address]);

  // Автопроверка статуса каждые 10 секунд, пока заявка открыта
  const check = useCallback(
    async (manual = false) => {
      if (manual) setChecking(true);
      try {
        const fresh = await walletApi.depositStatus(invoice.id);
        if (fresh.status !== invoice.status) onUpdate(fresh);
        if (manual && fresh.status === "pending") notify("Перевод пока не найден — проверка идёт автоматически");
      } catch (e) {
        if (manual) setError(e.message);
      } finally {
        if (manual) setChecking(false);
      }
    },
    [invoice.id, invoice.status, onUpdate, notify]
  );
  useEffect(() => {
    if (invoice.status !== "pending") return undefined;
    const t = setInterval(() => check(false), 10000);
    return () => clearInterval(t);
  }, [invoice.status, check]);

  if (invoice.status === "credited") {
    return (
      <div className="py-4 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-up/15 text-up animate-pop">
          <IconCheck size={30} />
        </div>
        <div className="mt-4 text-lg font-semibold text-white">Пополнение зачислено</div>
        <div className="mt-1 text-sm text-slate-400">
          +{usdt(invoice.amount)} USDT · {net.short}
        </div>
        {invoice.tx && <div className="mt-1 font-mono text-[11px] text-slate-500">tx {shortHash(invoice.tx, 10)}</div>}
        <Button className="mt-5 w-full" onClick={onClose}>
          Готово
        </Button>
      </div>
    );
  }

  if (invoice.status !== "pending") {
    return (
      <div className="space-y-3 py-2">
        <Notice tone="warn" icon={IconClock}>
          {invoice.status === "expired"
            ? "Время заявки вышло. Если вы уже перевели точную сумму — она зачислится автоматически в течение суток. Иначе создайте новую заявку."
            : "Заявка отменена."}
        </Notice>
        <Button variant="secondary" className="w-full" onClick={onClose}>
          Закрыть
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="rounded-2xl border border-[var(--ac-line)] bg-[var(--ac-soft)] p-4 text-center">
        <div className="text-xs text-slate-400">Переведите ровно</div>
        <div className="mt-1 text-[28px] font-semibold tracking-tight text-white">
          {usdt(invoice.amount)} <span className="text-base text-slate-400">USDT</span>
        </div>
        <div className="mt-1 text-xs text-slate-400">
          {net.title} · {net.chain}
        </div>
      </div>

      <CopyRow label="Сумма" value={String(Number(invoice.amount))} display={`${usdt(invoice.amount)} USDT`} mono={false} notify={notify} />
      <CopyRow label="Адрес" value={invoice.address} notify={notify} />

      <button type="button" onClick={() => setShowQr((v) => !v)} className="w-full rounded-xl bg-white/5 py-2.5 text-sm text-slate-300">
        {showQr ? "Скрыть QR" : "Показать QR адреса"}
      </button>
      {showQr && qr && <img src={qr} alt="QR адреса" className="mx-auto h-48 w-48 rounded-2xl bg-white p-2" />}

      <Notice tone="warn" icon={IconAlert}>
        Копейки в конце суммы — ваш код: по ним перевод зачисляется автоматически. Переводите одной транзакцией и только в
        сети {net.chain}, иначе средства не зачислятся сами.
      </Notice>

      <div className="flex items-center justify-between rounded-xl border border-line px-3.5 py-3 text-sm">
        <span className="flex items-center gap-2 text-slate-400">
          <span className="h-2 w-2 rounded-full bg-amber-300 animate-pulse-dot" /> Ждём перевод
        </span>
        <span className="font-mono text-slate-200">{left > 0 ? text : "время вышло"}</span>
      </div>

      <FormError>{error}</FormError>

      <div className="grid grid-cols-2 gap-2.5">
        <Button variant="secondary" disabled={checking} onClick={() => check(true)}>
          <IconRefresh size={16} className={checking ? "animate-spin" : ""} /> Проверить
        </Button>
        <Button
          variant="ghost"
          onClick={async () => {
            try {
              onUpdate(await walletApi.cancelDeposit(invoice.id));
            } catch (e) {
              setError(e.message);
            }
          }}
        >
          Отменить заявку
        </Button>
      </div>
    </>
  );
}

const GATEWAY_STATUS = {
  waiting: "Ждём перевод",
  confirming: "Подтверждается в сети",
  confirmed: "Получено, меняем на XMR",
  sending: "Отправляем XMR",
  finished: "Зачислено",
  failed: "Не прошло",
  expired: "Истекло",
  refunded: "Возврат",
  partially_paid: "Недоплата — дошлите сумму",
};

function GatewayDeposit({ open, onClose, notify, resumeId }) {
  const [coins, setCoins] = useState([]);
  const [minUsd, setMinUsd] = useState("25");
  const [payCurrency, setPayCurrency] = useState("usdttrc20");
  const [amount, setAmount] = useState("25");
  const [invoice, setInvoice] = useState(null);
  const [qr, setQr] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setInvoice(null);
    setQr("");
    setAmount("25");
    walletApi
      .gatewayInfo()
      .then((data) => {
        const list = data.coins || [];
        setCoins(list);
        setMinUsd(data.minUsd || "25");
        if (list[0]?.id) setPayCurrency(list[0].id);
      })
      .catch((e) => setError(e.message));
    if (resumeId) {
      walletApi.gatewayStatus(resumeId).then(setInvoice).catch((e) => setError(e.message));
    }
  }, [open, resumeId]);

  useEffect(() => {
    if (!invoice?.address) {
      setQr("");
      return;
    }
    QRCode.toDataURL(invoice.address, { width: 320, margin: 1, color: { dark: "#111111", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(""));
  }, [invoice?.address]);

  useEffect(() => {
    if (!open || !invoice?.id || invoice.depositStatus === "credited" || ["failed", "expired", "refunded"].includes(invoice.status)) {
      return undefined;
    }
    const tick = async () => {
      try {
        const next = await walletApi.gatewayStatus(invoice.id);
        setInvoice(next);
        if (next.depositStatus === "credited") {
          hapticSuccess();
          notify(`Зачислено ${usdt(next.amount)} USDT`);
          onClose();
        }
      } catch {
        /* сеть — следующая попытка */
      }
    };
    const id = setInterval(tick, 5000);
    return () => clearInterval(id);
  }, [open, invoice?.id, invoice?.status, invoice?.depositStatus, notify, onClose]);

  async function create() {
    const parsed = cleanAmount(amount, 2);
    if (!parsed) {
      setError("Укажите сумму в USDT");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const inv = await walletApi.createGatewayDeposit(payCurrency, parsed);
      setInvoice(inv);
      hapticSuccess();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const current = coins.find((c) => c.id === payCurrency);

  if (invoice?.address) {
    return (
      <Sheet open={open} onClose={onClose} title="Пополнение">
        <p className="text-center text-sm text-slate-400">
          {GATEWAY_STATUS[invoice.status] || invoice.status}
        </p>
        <DepositQr qr={qr} loading={!qr && !!invoice.address} error={null} />
        <div>
          <div className="mb-1.5 text-xs text-slate-500">
            Отправьте ровно {invoice.payAmount || "указанную сумму"} {current?.title || invoice.payCurrency} ({current?.network || ""})
          </div>
          <div className="break-all rounded-2xl border border-[var(--bd)] bg-[var(--s2)] px-3 py-3 font-mono text-[13px] text-[var(--tx)]">
            {invoice.address}
          </div>
        </div>
        {invoice.extraId ? (
          <div>
            <div className="mb-1.5 text-xs text-slate-500">Memo / extra ID — обязательно</div>
            <div className="break-all rounded-2xl border border-amber-400/30 bg-[var(--s2)] px-3 py-3 font-mono text-[13px] text-amber-200">
              {invoice.extraId}
            </div>
          </div>
        ) : null}
        <button
          type="button"
          className="btn btn-pri btn-block"
          onClick={() => invoice.address && copyText(invoice.address).then(() => notify("Адрес скопирован"))}
        >
          Скопировать адрес
        </button>
        <p className="text-center text-[12px] leading-relaxed text-slate-500">
          На спот зачислим {usdt(invoice.amount)} USDT. Вам на казну уйдёт XMR после обмена. Не отправляйте с биржи, если она режет memo.
        </p>
        <FormError>{error}</FormError>
      </Sheet>
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title="Пополнение">
      <p className="text-[12px] leading-relaxed text-slate-500">
        Платите любой монетой из списка. На ваш счёт зачислятся USDT, на казну биржи — Monero. Минимум {usdt(minUsd)} USDT.
      </p>
      <div className="grid grid-cols-3 gap-2">
        {coins.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setPayCurrency(c.id)}
            className={`rounded-2xl border py-2.5 text-sm ${payCurrency === c.id ? "border-slate-200 bg-slate-100 text-ink" : "border-line text-slate-300"}`}
          >
            {c.title}
            <span className="mt-0.5 block text-[10px] opacity-70">{c.network}</span>
          </button>
        ))}
      </div>
      <Field label="Сумма, USDT" placeholder={minUsd} value={amount} onChange={(e) => setAmount(e.target.value)} />
      <FormError>{error}</FormError>
      <Button className="w-full" disabled={busy || !coins.length} onClick={create}>
        {busy ? "Создаём счёт…" : "Показать адрес"}
      </Button>
    </Sheet>
  );
}

function DirectUsdtDeposit({ open, onClose, networks, manualNetworks, notify }) {
  const [net, setNet] = useState(networks[0] || "trc20");
  const [info, setInfo] = useState(null);
  const [qr, setQr] = useState("");
  const [addrLoading, setAddrLoading] = useState(false);
  const [tx, setTx] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const fetchGen = useRef(0);
  const manual = (manualNetworks || MANUAL_DEPOSIT_NETWORKS).includes(net);
  const meta = DEPOSIT_NETWORKS.find((n) => n.id === net);
  const netOptions = useMemo(
    () => networks.map((id) => ({ id, label: NETWORKS[id]?.short || id.toUpperCase() })),
    [networks]
  );

  const selectNet = useCallback((id) => {
    setNet(id);
    setError(null);
    setInfo(null);
    setQr("");
    setAddrLoading(true);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const gen = ++fetchGen.current;
    setError(null);
    setInfo(null);
    setQr("");
    setAddrLoading(true);
    const forNet = net;
    const applyAddress = (data) => {
      if (gen !== fetchGen.current) return;
      const row = data?.network && data.network !== forNet ? null : data;
      if (!row?.address) {
        setAddrLoading(false);
        return;
      }
      setInfo({ ...row, network: forNet });
      setAddrLoading(false);
      QRCode.toDataURL(row.address, { width: 320, margin: 1, color: { dark: "#111111", light: "#ffffff" } })
        .then((url) => {
          if (gen === fetchGen.current) setQr(url);
        })
        .catch(() => {
          if (gen === fetchGen.current) setQr("");
        });
    };
    walletApi
      .depositAddress(forNet)
      .then((data) => applyAddress(data))
      .catch((e) => {
        const fallback = FALLBACK_DEPOSIT_ADDRESSES[forNet];
        if (fallback) applyAddress({ network: forNet, address: fallback, fallback: true });
        else if (gen === fetchGen.current) {
          setError(e.message);
          setAddrLoading(false);
        }
      });
    return undefined;
  }, [open, net]);

  async function claim() {
    if (tx.trim().length < 16) return setError("Вставьте TXID перевода");
    setBusy(true);
    setError(null);
    try {
      const dep = await walletApi.claimTx(net, tx.trim());
      hapticSuccess();
      if (dep.status === "manual") notify(dep.message || "Заявка отправлена, зачислим после подтверждения");
      else notify(`Зачислено ${usdt(dep.amount)} USDT`);
      setTx("");
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Пополнение">
      <KitSeg value={net} onChange={selectNet} options={netOptions} sm />
      <DepositQr qr={qr} loading={addrLoading} error={!addrLoading && !qr ? error : null} />
      <div>
        <div className="mb-1.5 text-xs text-slate-500">
          Адрес для пополнения · {meta?.chain || NETWORKS[net]?.chain || net}
        </div>
        <div
          className="break-all rounded-2xl border border-[var(--bd)] px-3 py-3 font-mono text-[13px] text-[var(--tx)]"
          style={{ background: "var(--s1)" }}
        >
          {addrLoading ? "Загрузка…" : info?.address || "—"}
        </div>
      </div>
      <button type="button" className="btn btn-pri btn-block" onClick={() => info?.address && copyText(info.address).then(() => notify("Адрес скопирован"))}>
        Скопировать адрес
      </button>
      <p className="text-center text-[12px] leading-relaxed text-slate-500">
        {manual
          ? `Отправьте ${NETWORKS[net]?.asset || net} на этот адрес и пришлите TXID ниже. Сумма зачислится в USDT по курсу после подтверждения сети.`
          : `Отправьте любую сумму USDT в сети ${NETWORKS[net]?.short}. Заявку создавать не нужно.`}
      </p>
      {meta?.hint && <p className="text-center text-[11px] leading-relaxed text-amber-200/80">{meta.hint}</p>}
      <Field label="Уже перевели? TXID" placeholder="Вставьте hash транзакции" value={tx} onChange={(e) => setTx(e.target.value.trim())} />
      <FormError>{error}</FormError>
      <Button variant="secondary" className="w-full" disabled={busy} onClick={claim}>
        {busy ? (manual ? "Отправляем…" : "Проверяем перевод…") : manual ? "Сообщить о переводе" : "Зачислить по TXID"}
      </Button>
    </Sheet>
  );
}

function DepositSheet({ open, onClose, networks, manualNetworks, notify, resumeId }) {
  const [mode, setMode] = useState("loading");

  useEffect(() => {
    if (!open) return;
    setMode("loading");
    walletApi
      .gatewayInfo()
      .then((data) => setMode(data.configured ? "gateway" : "direct"))
      .catch(() => setMode("direct"));
  }, [open]);

  if (!open) return null;
  if (mode === "gateway") return <GatewayDeposit open onClose={onClose} notify={notify} resumeId={resumeId} />;
  if (mode === "direct") return <DirectUsdtDeposit open onClose={onClose} networks={networks} manualNetworks={manualNetworks} notify={notify} />;
  return (
    <Sheet open onClose={onClose} title="Пополнение">
      <p className="text-center text-sm text-slate-500">Загружаем способ пополнения…</p>
    </Sheet>
  );
}

// ---------------------------------------------------------------- вывод

function WithdrawSheet({ open, onClose, info, onDone, notify }) {
  const networks = info?.networks?.withdraw ?? ["trc20", "bep20", "erc20", "sol"];
  const available = Number(info?.balance?.available ?? 0);
  const min = Number(info?.withdraw?.min ?? 0);
  const [net, setNet] = useState(networks[0]);
  const [amount, setAmount] = useState("");
  const [address, setAddress] = useState("");
  const [step, setStep] = useState("form");
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const key = useRef(null);

  useEffect(() => {
    if (open) {
      setStep("form");
      setAmount("");
      setAddress("");
      setError(null);
      setResult(null);
      key.current = null;
    }
  }, [open]);

  const fee = Number(info?.withdraw?.fees?.[net] ?? 0);
  const parsed = cleanAmount(amount, 6);
  const value = parsed ? Number(parsed) : 0;
  const addrOk = validAddress(net, address);

  const problem = useMemo(() => {
    if (!parsed) return null;
    if (value < min) return `Минимальная сумма вывода — ${usdt(min)} USDT`;
    if (value > available) return `Недостаточно средств: доступно ${usdt(info?.balance?.available)} USDT`;
    if (value <= fee) return `Сумма должна быть больше комиссии сети (${usdt(fee)} USDT)`;
    return null;
  }, [parsed, value, min, available, fee, info]);

  const addrProblem = address && !addrOk ? `Это не похоже на адрес сети ${NETWORKS[net].short}` : null;
  const canContinue = parsed && !problem && addrOk;

  async function submit() {
    setStep("sending");
    setError(null);
    key.current = key.current || newKey(); // один ключ на заявку: повтор не создаст вторую
    try {
      const w = await walletApi.withdraw(net, parsed, address.trim(), key.current);
      hapticSuccess();
      setResult(w);
      setStep("done");
      onDone?.();
    } catch (e) {
      setError(e.message);
      setStep("confirm");
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Вывод USDT" locked={step === "sending"}>
      {step === "done" ? (
        <div className="py-4 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-up/15 text-up animate-pop">
            <IconCheck size={30} />
          </div>
          <div className="mt-4 text-lg font-semibold text-white">Заявка #{result?.id} создана</div>
          <p className="mx-auto mt-2 max-w-[290px] text-sm leading-relaxed text-slate-400">
            {usdt(result?.amount)} USDT зарезервированы. Мы пришлём уведомление в боте, когда перевод будет отправлен. Пока
            заявка в обработке, её можно отменить в истории.
          </p>
          <Button className="mt-5 w-full" onClick={onClose}>
            Готово
          </Button>
        </div>
      ) : step === "confirm" || step === "sending" ? (
        <>
          <div className="space-y-2.5 rounded-2xl border border-line bg-ink p-4 text-sm">
            <Row label="Сеть" value={`${NETWORKS[net].title} · ${NETWORKS[net].chain}`} />
            <Row label="Адрес" value={<span className="break-all font-mono text-[13px]">{address.trim()}</span>} />
            <Row label="Спишется" value={`${usdt(parsed)} USDT`} />
            <Row label="Комиссия сети" value={`${usdt(fee)} USDT`} />
            <div className="border-t border-line pt-2.5">
              <Row label="Вы получите" value={<b className="text-white">{usdt((value - fee).toFixed(6))} USDT</b>} />
            </div>
          </div>
          <Notice tone="warn" icon={IconAlert}>
            Проверьте адрес и сеть: перевод в блокчейне нельзя отменить.
          </Notice>
          <FormError>{error}</FormError>
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" disabled={step === "sending"} onClick={() => setStep("form")}>
              Назад
            </Button>
            <Button disabled={step === "sending"} onClick={submit}>
              {step === "sending" ? "Отправляем…" : "Подтвердить"}
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="card tight between" style={{ padding: "12px 14px" }}>
            <span className="lbl">Доступно</span>
            <span className="h num t16">{usdt(info?.balance?.available)} USDT</span>
          </div>
          <div>
            <div className="lbl b" style={{ marginBottom: 8 }}>
              Сеть получателя
            </div>
            <KitSeg
              value={net}
              onChange={(v) => {
                setNet(v);
                key.current = null;
              }}
              options={networks.map((n) => ({ id: n, label: NETWORKS[n]?.short || n }))}
            />
          </div>
          <Field
            label="Сумма к списанию"
            inputMode="decimal"
            placeholder={min ? `от ${usdt(min)}` : "0.00"}
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value.replace(/[^\d.,]/g, ""));
              key.current = null;
            }}
            error={problem}
            hint={fee ? `Комиссия сети ${usdt(fee)} USDT удерживается из суммы` : "Без комиссии платформы"}
            right={
              <button
                type="button"
                onClick={() => setAmount(String(info?.balance?.available ?? ""))}
                className="shrink-0 rounded-lg bg-[var(--ac-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--ac)]"
              >
                Макс
              </button>
            }
          />
          <Field
            label={`Адрес ${NETWORKS[net].short}`}
            placeholder={net === "trc20" ? "T…" : net === "sol" ? "Адрес Solana" : "0x…"}
            value={address}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            inputClassName="font-mono text-[13px]"
            onChange={(e) => {
              setAddress(e.target.value.trim());
              key.current = null;
            }}
            error={addrProblem}
          />
          <button type="button" className="btn btn-pri btn-block" disabled={!canContinue} onClick={() => setStep("confirm")}>
            Продолжить
          </button>
          {available < min && (
            <p className="text-center text-[11px] text-slate-500">Минимальная сумма вывода — {usdt(min)} USDT.</p>
          )}
        </>
      )}
    </Sheet>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-slate-500">{label}</span>
      <span className="min-w-0 text-right text-slate-200">{value}</span>
    </div>
  );
}

// ---------------------------------------------------------------- история

function HistoryItem({ it, onCancel, onOpenInvoice, busy }) {
  const isDep = it.kind === "deposit";
  const st = STATUS[it.kind]?.[it.status] ?? { label: it.status, cls: "bg-slate-500/10 text-slate-400" };
  const net = NETWORKS[it.network]?.short ?? it.network;
  const clickable = isDep && it.status === "pending";
  const Body = clickable ? "button" : "div";
  return (
    <li className="border-b border-line/60 last:border-0">
      <Body
        {...(clickable ? { type: "button", onClick: () => onOpenInvoice(it) } : {})}
        className="flex w-full items-start gap-3 py-3 text-left"
      >
        <span
          className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
            isDep ? "bg-up/10 text-up" : "bg-[var(--ac-soft)] text-[var(--ac)]"
          }`}
        >
          {isDep ? <IconArrowDown size={17} /> : <IconArrowUp size={17} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-white">
              {isDep ? "Пополнение" : `Вывод #${it.id}`}
            </span>
            <span className={`shrink-0 text-sm font-semibold ${isDep ? "text-up" : "text-slate-100"}`}>
              {isDep ? "+" : "−"}
              {usdt(it.amount)}
            </span>
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span className="truncate">
              {when(it.ts)} · {net}
              {it.source === "manual" ? " · вручную" : it.source === "gateway" ? " → XMR" : ""}
            </span>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${st.cls}`}>{st.label}</span>
          </span>
          {!isDep && (
            <span className="mt-1 block truncate text-[11px] text-slate-500">
              на <span className="font-mono">{shortHash(it.address)}</span>
              {Number(it.fee) > 0 ? ` · комиссия ${usdt(it.fee)}` : ""}
            </span>
          )}
          {it.tx_hash && <span className="mt-0.5 block font-mono text-[11px] text-slate-600">tx {shortHash(it.tx_hash, 8)}</span>}
          {it.reason && <span className="mt-0.5 block text-[11px] text-red-300/80">Причина: {it.reason}</span>}
          {clickable && <span className="mt-1 block text-[11px]" style={{ color: "var(--ac)" }}>Открыть реквизиты →</span>}
        </span>
      </Body>
      {!isDep && it.status === "pending" && (
        <div className="-mt-1 pb-3 pl-12">
          <button
            type="button"
            disabled={busy}
            onClick={() => onCancel(it)}
            className="rounded-lg border border-line px-3 py-1.5 text-xs text-slate-300 transition hover:border-down/50 hover:text-red-200 disabled:opacity-50"
          >
            Отменить вывод
          </button>
        </div>
      )}
    </li>
  );
}

// ---------------------------------------------------------------- экран

export default function UsdtWalletScreen({ notify }) {
  const w = useWallet();
  const paper = usePaper();
  const [depOpen, setDepOpen] = useState(false);
  const [depResumeId, setDepResumeId] = useState(null);
  const [wdOpen, setWdOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const [moreBusy, setMoreBusy] = useState(false);

  const b = w.data?.balance;
  const accountUsdt = Number(paper.holdings?.USDT ?? 0);
  const withdrawAvailable = Number(b?.available ?? accountUsdt ?? 0);
  const items = w.items.filter((it) => filter === "all" || it.kind === filter);

  async function cancelWithdrawal(it) {
    const ask = window.Telegram?.WebApp?.showConfirm;
    const ok = await new Promise((resolve) =>
      ask ? ask(`Отменить вывод #${it.id} на ${usdt(it.amount)} USDT?`, resolve) : resolve(window.confirm("Отменить вывод?"))
    );
    if (!ok) return;
    setBusy(true);
    try {
      await walletApi.cancelWithdrawal(it.id);
      hapticSuccess();
      notify(`Вывод #${it.id} отменён, средства вернулись`);
      await w.reload();
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <KitScreen>
        <KitPageHeader
          title="Кошелёк USDT"
          subtitle="Tether USD · единый депозит"
          right={
            <button
              type="button"
              aria-label="Обновить"
              className="ib"
              onClick={() => {
                haptic("light");
                w.reload();
              }}
            >
              <IconRefresh size={20} />
            </button>
          }
        />

        {w.status === "loading" && <div className="sk" style={{ height: 180, borderRadius: 20 }} />}

        {w.status === "error" && (
          <div className="card col gap10" style={{ padding: 16, textAlign: "center" }}>
            <p className="lbl">{w.error === "timeout" ? "Не удалось загрузить · Повторить" : w.error}</p>
            <button type="button" onClick={w.reload} className="btn btn-sec btn-block">
              Повторить
            </button>
          </div>
        )}

        {w.status === "ready" && (
          <>
            <section className="card hl col gap12" style={{ padding: 18 }}>
              <div className="row gap10">
                <div className="coin" style={{ width: 40, height: 40, background: "#26A17B", color: "#fff" }}>
                  ₮
                </div>
                <div className="grow">
                  <div className="b">Tether USD</div>
                  <div className="lbl">Единый депозит для спота, фьючерсов и бота</div>
                </div>
              </div>
              <BalanceBig value={accountUsdt} size={36} />
              <div className="g3 num" style={{ gap: 8 }}>
                <div>
                  <div className="lbl t11">Доступно</div>
                  <div className="b t13 num">{usdt(withdrawAvailable)}</div>
                </div>
                <div>
                  <div className="lbl t11">Пополнено</div>
                  <div className="b t13 num">{usdt(b.deposited)}</div>
                </div>
                <div>
                  <div className="lbl t11">В выводе</div>
                  <div className="b t13 num">{usdt(b.pending_out)}</div>
                </div>
              </div>
              {Number(b.pending_out) > 0 && (
                <div className="lbl row gap8">
                  <IconClock size={14} /> В обработке: {usdt(b.pending_out)} USDT
                </div>
              )}
              <div className="g2" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-pri"
                  onClick={() => {
                    haptic("light");
                    setDepResumeId(null);
                    setDepOpen(true);
                  }}
                >
                  <IconArrowDown size={18} /> Пополнить
                </button>
                <button
                  type="button"
                  className="btn btn-sec"
                  onClick={() => {
                    haptic("light");
                    if (withdrawAvailable < Number(w.data.withdraw.min)) {
                      notify(`Минимальная сумма вывода — ${usdt(w.data.withdraw.min)} USDT`);
                      return;
                    }
                    setWdOpen(true);
                  }}
                >
                  <IconArrowUp size={18} /> Вывести
                </button>
              </div>
            </section>

            <section className="col gap10">
              <div className="sec-title">
                <h2>Транзакции</h2>
                <span className="lbl">{w.total} всего</span>
              </div>
              <KitSeg
                value={filter}
                onChange={setFilter}
                sm
                options={[
                  { id: "all", label: "Все" },
                  { id: "deposit", label: "Пополнения" },
                  { id: "withdrawal", label: "Выводы" },
                ]}
              />
              {items.length === 0 ? (
                <p className="lbl" style={{ textAlign: "center", padding: 32 }}>
                  {w.total === 0 ? "Операций пока нет. Пополните кошелёк — они появятся здесь." : "В этой категории пока пусто."}
                </p>
              ) : (
                <div className="card flush divide">
                  {items.map((it) => (
                    <HistoryItem
                      key={`${it.kind}-${it.id}`}
                      it={it}
                      busy={busy}
                      onCancel={cancelWithdrawal}
                      onOpenInvoice={async (dep) => {
                        setDepResumeId(dep.id);
                        setDepOpen(true);
                      }}
                    />
                  ))}
                </div>
              )}
              {w.items.length < w.total && (
                <button
                  type="button"
                  className="btn btn-ghost plain"
                  disabled={moreBusy}
                  onClick={async () => {
                    setMoreBusy(true);
                    try {
                      await w.loadMore();
                    } catch (e) {
                      notify(e.message);
                    } finally {
                      setMoreBusy(false);
                    }
                  }}
                >
                  {moreBusy ? "Загрузка…" : "Показать ещё"}
                </button>
              )}
            </section>

            <div className="card tight t13 mu" style={{ lineHeight: 1.5 }}>
              Здесь USDT, которые вы перевели на платформу. Вывод отправляется автоматически.
            </div>
          </>
        )}
      </KitScreen>

      <DepositSheet
        open={depOpen}
        onClose={() => {
          setDepOpen(false);
          setDepResumeId(null);
          w.reload();
        }}
        networks={w.data?.networks?.deposit ?? DEFAULT_DEPOSIT_NETWORKS}
        manualNetworks={w.data?.networks?.manual ?? MANUAL_DEPOSIT_NETWORKS}
        notify={notify}
        resumeId={depResumeId}
      />
      <WithdrawSheet open={wdOpen} onClose={() => setWdOpen(false)} info={w.data && { ...w.data, balance: { ...w.data.balance, available: withdrawAvailable } }} onDone={w.reload} notify={notify} />
    </>
  );
}
