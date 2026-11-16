import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Field, ScreenHeader } from "../components/ui";
import { unitPrice } from "../data/markets";
import { ingestSingleSpike } from "../lib/admin";
import { liveUnitPrice } from "../lib/liveMarks";
import { getAuthHeader } from "../lib/auth";
import { hapticSuccess } from "../lib/telegram";
import { walletApi } from "../lib/walletApi";

const API = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");
const SPIKE_MS = 700;
const MEME_CAP = 350;

function flattenFuturesPool(data) {
  const fut = data?.futures;
  if (!fut) return [];
  const list = [...(fut.major || []), ...(fut.meme || [])];
  const byBase = new Map();
  for (const p of list) {
    if (!p?.base) continue;
    const prev = byBase.get(p.base);
    if (!prev || (p.quoteVolume || 0) > (prev.quoteVolume || 0)) byBase.set(p.base, p);
  }
  return [...byBase.values()].sort((a, b) => (b.quoteVolume || 0) - (a.quoteVolume || 0));
}

export default function AdminScreen({ onBack, notify }) {
  const [coin, setCoin] = useState("BTC");
  const [target, setTarget] = useState("");
  const [now, setNow] = useState(Date.now());
  const [spikeStatus, setSpikeStatus] = useState("");
  const [pool, setPool] = useState([]);
  const [poolSearch, setPoolSearch] = useState("");
  const [poolLoading, setPoolLoading] = useState(true);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const loadPool = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/market/mexc`);
      if (!res.ok) return;
      const data = await res.json();
      const list = flattenFuturesPool(data);
      if (list.length) setPool(list);
    } catch {
      /* keep previous */
    } finally {
      setPoolLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPool();
    const id = setInterval(loadPool, 15_000);
    return () => clearInterval(id);
  }, [loadPool]);

  const filteredPool = useMemo(() => {
    const q = poolSearch.trim().toUpperCase();
    if (q) {
      return pool.filter((p) => p.base.includes(q) || (p.symbol || "").includes(q) || (p.name || "").toUpperCase().includes(q)).slice(0, 80);
    }
    const majors = pool.filter((p) => p.group === "major");
    const majorSet = new Set(majors.map((p) => p.base));
    const meme = pool.filter((p) => !majorSet.has(p.base)).slice(0, MEME_CAP);
    return [...majors, ...meme];
  }, [pool, poolSearch]);

  const [userId, setUserId] = useState("");
  const [balance, setBalance] = useState("");
  const [rate, setRate] = useState("");
  const [histStart, setHistStart] = useState("5000");
  const [histEnd, setHistEnd] = useState("37000");
  const [histDays, setHistDays] = useState("90");
  const [histBusy, setHistBusy] = useState(false);
  const [treasury, setTreasury] = useState({ trc20: "", bep20: "", erc20: "", sol: "", btc: "", xmr: "" });
  const [treasuryMeta, setTreasuryMeta] = useState({});
  const [gateway, setGateway] = useState(null);
  const [treasuryBusy, setTreasuryBusy] = useState(false);
  const [liveOn, setLiveOn] = useState(false);
  const [liveAll, setLiveAll] = useState(false);
  const [liveItems, setLiveItems] = useState([]);
  const [liveError, setLiveError] = useState("");
  const liveAfterRef = useRef(0);

  const loadTreasury = useCallback(async () => {
    try {
      const data = await walletApi.treasury();
      const next = { trc20: "", bep20: "", erc20: "", sol: "", btc: "", xmr: "" };
      const meta = {};
      for (const n of data.networks || []) {
        next[n.network] = n.address || "";
        meta[n.network] = n.source;
      }
      if (data.gateway?.payoutAddress) next.xmr = data.gateway.payoutAddress;
      setTreasury(next);
      setTreasuryMeta(meta);
      setGateway(data.gateway || null);
    } catch {
      /* нет прав или API недоступен */
    }
  }, []);

  useEffect(() => {
    loadTreasury();
  }, [loadTreasury]);

  useEffect(() => {
    if (!liveOn) return undefined;
    let cancelled = false;
    liveAfterRef.current = 0;
    setLiveItems([]);

    const pull = async () => {
      const authorization = getAuthHeader();
      if (!authorization) {
        setLiveError("Нет авторизации");
        return;
      }
      const tid = userId.trim();
      if (!liveAll && !/^\d{5,15}$/.test(tid)) {
        setLiveError("Введите Telegram ID или включите «Все»");
        return;
      }
      setLiveError("");
      const q = new URLSearchParams({ afterId: String(liveAfterRef.current), limit: "60" });
      if (!liveAll) q.set("telegramId", tid);
      try {
        const res = await fetch(`${API}/api/admin/activity?${q}`, {
          headers: { Authorization: authorization },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setLiveError(typeof data.detail === "string" ? data.detail : data.error?.message || `Ошибка ${res.status}`);
          return;
        }
        const items = Array.isArray(data.items) ? data.items : [];
        if (cancelled || !items.length) return;
        liveAfterRef.current = items[items.length - 1].id;
        setLiveItems((prev) => [...items.slice().reverse(), ...prev].slice(0, 200));
      } catch {
        if (!cancelled) setLiveError("Нет связи с сервером");
      }
    };

    pull();
    const id = setInterval(pull, 1500);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [liveOn, liveAll, userId]);

  const saveTreasury = async () => {
    setTreasuryBusy(true);
    try {
      await walletApi.saveTreasury(treasury);
      hapticSuccess();
      notify("Адреса казны сохранены");
      await loadTreasury();
    } catch (e) {
      notify(e.message || "Не удалось сохранить адреса");
    } finally {
      setTreasuryBusy(false);
    }
  };

  const callUser = async (extra = {}) => {
    const id = userId.trim();
    if (!/^\d{5,15}$/.test(id)) {
      notify("Введите Telegram ID");
      return;
    }
    const body = { telegramId: Number(id), ...extra };
    const res = await fetch(`${API}/api/admin/user`, {
      method: "POST",
      headers: { Authorization: getAuthHeader(), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      notify(data.detail || `Сервер ${res.status}`);
      return;
    }
    hapticSuccess();
    return data;
  };

  const drawHistory = async (force = false) => {
    const id = userId.trim();
    if (!/^\d{5,15}$/.test(id)) {
      notify("Введите Telegram ID");
      return;
    }
    const start = Number(String(histStart).replace(",", "."));
    const end = Number(String(histEnd).replace(",", "."));
    const days = Number(histDays);
    if (!(start > 0) || !(end > 0) || !(days >= 1)) {
      notify("Проверьте стартовый/конечный баланс и число дней");
      return;
    }
    setHistBusy(true);
    try {
      const res = await fetch(`${API}/api/admin/user/history`, {
        method: "POST",
        headers: { Authorization: getAuthHeader(), "Content-Type": "application/json" },
        body: JSON.stringify({ telegramId: Number(id), startBalance: start, endBalance: end, days, perDay: 1, force }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(typeof data.detail === "string" ? data.detail : `Сервер ${res.status}`);
        return;
      }
      if (data.ok === false) {
        notify(data.message || "История уже нарисована");
        return;
      }
      hapticSuccess();
      notify(`Нарисовано ${data.trades} сделок (${data.wins}↑ / ${data.losses}↓), баланс ${data.balance} USDT`);
    } finally {
      setHistBusy(false);
    }
  };

  const drawBalance = async () => {
    const amount = String(balance).replace(",", ".").trim();
    if (!(Number(amount) >= 0)) {
      notify("Введите баланс");
      return;
    }
    const data = await callUser({ balance: amount });
    if (data) notify(`Баланс ${data.telegramId}: ${data.balance} USDT`);
  };

  const saveRate = async (credit) => {
    const value = String(rate).replace(",", ".").trim();
    if (!(Number(value) >= 0)) {
      notify("Введите процент");
      return;
    }
    const data = await callUser({ listingRate: value, credit });
    if (!data) return;
    notify(data.credited ? `Начислено ${data.credited} USDT` : `Процент ${value}% сохранён`);
  };

  const selectedPair = pool.find((p) => p.base === coin);
  const marketPx =
    selectedPair?.markPrice ?? selectedPair?.price ?? liveUnitPrice(coin) ?? unitPrice(coin, now);

  const slide = async () => {
    const to = Number(String(target).replace(",", "."));
    if (!(to > 0)) {
      notify("Введите цену тейка");
      return;
    }
    setSpikeStatus("Проливаем…");
    const res = await fetch(`${API}/api/admin/spike`, {
      method: "POST",
      headers: { Authorization: getAuthHeader(), "Content-Type": "application/json" },
      body: JSON.stringify({ asset: coin, price: to, durationMs: SPIKE_MS }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setSpikeStatus("");
      const msg = typeof data.detail === "string" ? data.detail : data.detail?.msg || JSON.stringify(data.detail || {});
      notify(msg || `Сервер ${res.status}`);
      return;
    }
    if (!data.spike) {
      setSpikeStatus("");
      notify("Сервер не вернул spike");
      return;
    }
    const stored = ingestSingleSpike(data.spike, data.serverTime);
    console.info("[admin/spike] response", {
      raw: data.spike,
      serverTime: data.serverTime,
      clientNow: Date.now(),
      stored,
      untilMs: stored?.until,
      aliveMs: stored ? stored.until - Date.now() : 0,
    });
    if (stored && stored.until <= Date.now()) {
      notify("Спайк уже истёк на клиенте — проверьте until (ms) и часы");
    }
    hapticSuccess();
    setSpikeStatus("Пролито");
    notify(`${coin} → ${to} (${SPIKE_MS / 1000} сек)`);
    setTimeout(() => setSpikeStatus("Возвращено"), SPIKE_MS + 40);
    setTimeout(() => setSpikeStatus(""), SPIKE_MS + 2500);
  };

  return (
    <>
      <ScreenHeader title="Админ" subtitle="Казна, график, балансы" onBack={onBack} />
      <main className="mt-5 space-y-3">
        <section className="wu-card space-y-3 p-4">
          <h2 className="text-sm font-semibold text-white">Казна: входящие → Monero</h2>
          <p className="text-xs leading-relaxed text-slate-400">
            Пользователь платит USDT/BTC/ETH/SOL и т.д. через NOWPayments, вам на этот адрес приходит XMR. Ключ API
            задаётся только в .env (`NOWPAYMENTS_API_KEY`, `NOWPAYMENTS_IPN_SECRET`, `PUBLIC_API_URL`).
          </p>
          <div className="rounded-xl bg-ink px-3 py-2 text-[11px] leading-relaxed text-slate-400">
            API-ключ: {gateway?.apiKey ? "задан" : "нет"} · IPN: {gateway?.ipnSecret ? "задан" : "нет"} · шлюз:{" "}
            {gateway?.configured ? "готов" : "не готов"}
            {gateway?.sandbox ? " · sandbox" : ""}
            {gateway?.minUsd ? ` · минимум $${gateway.minUsd}` : ""}
          </div>
          <Field
            label={`XMR-адрес${gateway?.payoutSource === "env" ? " · из .env" : gateway?.payoutSource === "db" ? " · сохранено" : ""}`}
            value={treasury.xmr}
            placeholder="4… или 8…"
            onChange={(e) => setTreasury((s) => ({ ...s, xmr: e.target.value }))}
          />
          <Button disabled={treasuryBusy} onClick={saveTreasury}>
            {treasuryBusy ? "Сохраняем…" : "Сохранить XMR-адрес"}
          </Button>
        </section>

        <section className="wu-card space-y-3 p-4">
          <h2 className="text-sm font-semibold text-white">Приём напрямую на кошельки</h2>
          <p className="text-xs leading-relaxed text-slate-400">
            Если NOWPayments не настроен, Mini App показывает эти адреса. TRC20/BEP20/ERC20 зачисляются автоматически,
            Solana и BTC — вручную по TXID (/credit). Приватные ключи в приложение не кладём.
          </p>
          {[
            ["trc20", "USDT TRC20 (TRON)", "T…"],
            ["bep20", "USDT BEP20 (BNB Chain)", "0x…"],
            ["erc20", "USDT ERC20 (Ethereum)", "0x…"],
            ["sol", "USDT Solana", "адрес Solana"],
            ["btc", "Bitcoin (BTC)", "bc1…"],
          ].map(([id, label, ph]) => (
            <Field
              key={id}
              label={`${label}${treasuryMeta[id] === "env" ? " · из .env" : treasuryMeta[id] === "db" ? " · сохранено" : treasuryMeta[id] === "default" ? " · по умолчанию" : ""}`}
              value={treasury[id]}
              placeholder={ph}
              onChange={(e) => setTreasury((s) => ({ ...s, [id]: e.target.value }))}
            />
          ))}
          <Button disabled={treasuryBusy} onClick={saveTreasury}>
            {treasuryBusy ? "Сохраняем…" : "Сохранить адреса"}
          </Button>
        </section>

        <section className="wu-card space-y-3 p-4">
          <Field
            label="Монета из пула MEXC"
            value={poolSearch}
            placeholder="Поиск: BTC, PEPE…"
            onChange={(e) => setPoolSearch(e.target.value)}
            hint={poolLoading ? "Загрузка пула…" : `Все основные + мем (до ${MEME_CAP}) или поиск`}
          />
          <div className="grid max-h-52 grid-cols-4 gap-1.5 overflow-y-auto sm:grid-cols-5">
            {filteredPool.map((item) => (
              <button
                key={item.base}
                type="button"
                onClick={() => {
                  setCoin(item.base);
                  setPoolSearch("");
                }}
                className={`rounded-lg py-2 text-xs font-semibold ${coin === item.base ? "bg-accent/20 text-accent-soft" : "bg-ink text-slate-400"}`}
              >
                {item.base}
              </button>
            ))}
          </div>
          {!filteredPool.length && !poolLoading ? (
            <p className="text-xs text-slate-500">Нет монет — проверьте /api/market/mexc</p>
          ) : null}
          <p className="text-xs text-slate-400">
            Выбрано: <span className="font-semibold text-white">{coin}</span>
            {selectedPair?.symbol ? ` · ${selectedPair.symbol}` : ""}
          </p>
          <p className="text-xs text-slate-400">
            Рынок {coin}:{" "}
            {marketPx ? marketPx.toLocaleString("ru-RU", { maximumFractionDigits: 8 }) : "—"}
          </p>
          <Field
            label="Цена тейка"
            inputMode="decimal"
            value={target}
            placeholder="70000"
            onChange={(e) => setTarget(e.target.value)}
            hint="График прыгнет к тейку, через 0.7 сек вернётся; фитиль останется в истории"
          />
          <Button onClick={slide}>Пролить на 0.7 сек</Button>
          {spikeStatus ? <p className="text-center text-xs text-accent-soft">{spikeStatus}</p> : null}
        </section>

        <section className="wu-card space-y-3 p-4" data-wu-no-track>
          <h2 className="text-sm font-semibold text-white">Live: действия пользователя</h2>
          <p className="text-[11px] leading-relaxed text-slate-400">
            В реальном времени: экраны и клики (UI) + ордера, кошелёк, бот (API). Укажите Telegram ID ниже
            или смотрите всех сразу.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant={liveOn ? "secondary" : undefined}
              onClick={() => setLiveOn((v) => !v)}
            >
              {liveOn ? "Стоп live" : "Старт live"}
            </Button>
            <Button variant="secondary" onClick={() => setLiveAll((v) => !v)}>
              {liveAll ? "Только ID" : "Все пользователи"}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                liveAfterRef.current = 0;
                setLiveItems([]);
              }}
            >
              Очистить ленту
            </Button>
          </div>
          {liveError ? <p className="text-xs text-amber-200/90">{liveError}</p> : null}
          <div className="max-h-72 space-y-1.5 overflow-y-auto rounded-xl border border-line bg-ink/60 p-2">
            {!liveItems.length ? (
              <p className="px-1 py-3 text-center text-[11px] text-slate-500">
                {liveOn ? "Ждём события…" : "Нажмите «Старт live»"}
              </p>
            ) : (
              liveItems.map((ev) => (
                <div key={ev.id} className="rounded-lg bg-card/80 px-2.5 py-1.5 text-[11px] leading-snug">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100">{ev.label || ev.kind}</span>
                    <span className="shrink-0 text-[10px] text-slate-500">
                      {ev.source === "ui" ? "UI" : "API"} · {String(ev.telegramId)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    {ev.at ? new Date(ev.at).toLocaleTimeString("ru-RU") : ""}
                    {ev.path ? ` · ${ev.path}` : ""}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="wu-card space-y-3 p-4">
          <h2 className="text-sm font-semibold text-white">Пользователь</h2>
          <Field label="Telegram ID" inputMode="numeric" value={userId} placeholder="123456789" onChange={(e) => setUserId(e.target.value)} />
          <Field
            label="Баланс USDT"
            inputMode="decimal"
            value={balance}
            placeholder="25000"
            onChange={(e) => setBalance(e.target.value)}
            hint="Заменит доступный USDT этого пользователя"
          />
          <Button onClick={drawBalance}>Нарисовать баланс</Button>

          <div className="rounded-xl border border-line p-3 space-y-3">
            <div className="text-xs font-semibold text-white">История сделок</div>
            <p className="text-[11px] leading-relaxed text-slate-400">
              Одна закрытая сделка в день за указанный период. Баланс «вырастет» от стартового до конечного,
              стартовое пополнение запишется первым днём. Баланс пользователя станет равен конечному.
            </p>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Старт, USDT" inputMode="decimal" value={histStart} onChange={(e) => setHistStart(e.target.value)} />
              <Field label="Финиш, USDT" inputMode="decimal" value={histEnd} onChange={(e) => setHistEnd(e.target.value)} />
              <Field label="Дней" inputMode="numeric" value={histDays} onChange={(e) => setHistDays(e.target.value)} />
            </div>
            <Button disabled={histBusy} onClick={() => drawHistory(false)}>
              {histBusy ? "Рисуем…" : "Нарисовать историю сделок"}
            </Button>
          </div>

          <Field
            label="Процент листинга"
            inputMode="decimal"
            value={rate}
            placeholder="7.5"
            onChange={(e) => setRate(e.target.value)}
            hint="Скрытая ставка. + добавит, − уберёт этот процент от баланса"
          />
          <div className="grid grid-cols-3 gap-2">
            <Button variant="secondary" onClick={() => saveRate(false)}>
              Сохранить
            </Button>
            <Button onClick={() => saveRate(true)}>+ %</Button>
            <Button
              variant="danger"
              onClick={async () => {
                const value = String(rate).replace(",", ".").trim();
                if (!(Number(value) >= 0)) {
                  notify("Введите процент");
                  return;
                }
                const data = await callUser({ listingRate: value, credit: true, subtract: true });
                if (data) notify(data.credited ? `Убрано ${data.credited} USDT` : "Готово");
              }}
            >
              − %
            </Button>
          </div>
        </section>
      </main>
    </>
  );
}
