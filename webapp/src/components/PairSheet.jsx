import { useEffect, useMemo, useState } from "react";
import { fmtPrice } from "../data/markets";
import { pct, tone } from "../lib/format";
import { haptic } from "../lib/telegram";
import { IconCheck } from "./Icons";
import { Segmented } from "./ui";

/** Нижняя шторка выбора пары: поиск + вкладки «Основные / Мем». */
export default function PairSheet({ open, onClose, pairs, value, onSelect, kind, exchange }) {
  const current = [...pairs.major, ...pairs.meme].find((p) => p.key === value);
  const [group, setGroup] = useState(current?.group === "meme" ? "meme" : "major");
  const [query, setQuery] = useState("");

  // Блокируем прокрутку страницы под шторкой
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const list = useMemo(() => {
    const q = query.trim().toUpperCase();
    if (q) {
      // Поиск по обеим группам, без дублей (DOGE есть в обеих)
      const seen = new Set();
      return [...pairs.major, ...pairs.meme].filter((p) => {
        if (seen.has(p.base)) return false;
        const hit = p.base.includes(q) || p.contractBase.includes(q) || p.name.toUpperCase().includes(q);
        if (hit) seen.add(p.base);
        return hit;
      });
    }
    return pairs[group];
  }, [pairs, group, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50">
      <button type="button" aria-label="Закрыть" onClick={onClose} className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" />

      <div className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[82vh] max-w-md flex-col rounded-t-3xl border-t border-line bg-[#0F172A] pb-[env(safe-area-inset-bottom)] animate-fade-up">
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-slate-700" />

        <div className="space-y-3 px-4 pb-3 pt-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-semibold text-white">{kind === "futures" ? "Фьючерсы" : "Спот"} · пары к USDT</h2>
            <button type="button" onClick={onClose} className="text-sm font-medium text-slate-400 hover:text-white">
              Готово
            </button>
          </div>

          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск: BTC, PEPE…"
            autoCapitalize="characters"
            className="h-11 w-full rounded-xl border border-line bg-ink px-3.5 text-sm text-white placeholder:text-slate-600 focus:border-accent/70 focus:outline-none focus:ring-2 focus:ring-accent/20"
          />

          {!query && (
            <Segmented
              value={group}
              onChange={setGroup}
              options={[
                { id: "major", label: "Основные" },
                { id: "meme", label: "Мем" },
              ]}
            />
          )}

          {(group === "meme" || query) && (
            <p className="text-[11px] leading-relaxed text-slate-500">
              {exchange
                ? `Мем-пары показываем, только если они есть на ${exchange.name}. Список сверим с инструментами биржи после проверки ключа.`
                : "Мем-пары будут показаны, только если они есть на выбранной бирже — сверим после подключения ключа."}
              {kind === "futures" && " SHIB, PEPE, BONK и FLOKI на фьючерсах торгуются контрактом на 1000 монет."}
            </p>
          )}
        </div>

        <ul className="flex-1 overflow-y-auto px-2 pb-3">
          {list.map((p) => {
            const active = p.key === value;
            return (
              <li key={p.key}>
                <button
                  type="button"
                  onClick={() => {
                    haptic("light");
                    onSelect(p.key);
                    onClose();
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${
                    active ? "bg-accent/10" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-ink text-[10px] font-bold text-slate-300">
                    {p.base.slice(0, 4)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-white">
                      {p.contractBase}
                      <span className="text-slate-500">/USDT</span>
                    </span>
                    <span className="block truncate text-[11px] text-slate-500">{p.name}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-medium text-slate-200">{fmtPrice(p.price)}</span>
                    <span className={`block text-[11px] font-medium ${tone(p.change)}`}>{pct(p.change)}</span>
                  </span>
                  {active && <IconCheck size={16} className="shrink-0 text-accent-soft" />}
                </button>
              </li>
            );
          })}
          {!list.length && <li className="py-10 text-center text-sm text-slate-500">Пара не найдена в списке</li>}
        </ul>
      </div>
    </div>
  );
}
