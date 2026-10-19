import { useEffect, useMemo, useState } from "react";
import { fmtPrice } from "../data/markets";
import { pct, tone } from "../lib/format";
import { haptic } from "../lib/telegram";
import { isFavorite, loadFavorites, toggleFavorite } from "../lib/pairFavorites";
import { IconCheck } from "./Icons";
import { Segmented } from "./ui";

/** Нижняя шторка выбора пары: поиск + вкладки «Избранное / Основные / Мем». */
export default function PairSheet({ open, onClose, pairs, value, onSelect, kind, exchange }) {
  const current = [...pairs.major, ...pairs.meme].find((p) => p.key === value);
  const [group, setGroup] = useState(current?.group === "meme" ? "meme" : "major");
  const [query, setQuery] = useState("");
  const [favRev, setFavRev] = useState(0);

  const favorites = useMemo(() => loadFavorites(), [favRev, open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const allUnique = useMemo(() => {
    const seen = new Set();
    return [...pairs.major, ...pairs.meme].filter((p) => {
      if (seen.has(p.key)) return false;
      seen.add(p.key);
      return true;
    });
  }, [pairs]);

  const list = useMemo(() => {
    const q = query.trim().toUpperCase();
    if (q) {
      const seen = new Set();
      return allUnique.filter((p) => {
        if (seen.has(p.base)) return false;
        const hit = p.base.includes(q) || p.contractBase.includes(q) || p.name.toUpperCase().includes(q);
        if (hit) seen.add(p.base);
        return hit;
      });
    }
    if (group === "fav") {
      const favSet = new Set(favorites);
      return allUnique.filter((p) => favSet.has(p.key)).sort((a, b) => a.contractBase.localeCompare(b.contractBase));
    }
    const base = pairs[group] || [];
    const favSet = new Set(favorites);
    return [...base].sort((a, b) => {
      const af = favSet.has(a.key) ? 0 : 1;
      const bf = favSet.has(b.key) ? 0 : 1;
      if (af !== bf) return af - bf;
      return a.contractBase.localeCompare(b.contractBase);
    });
  }, [pairs, group, query, allUnique, favorites]);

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
                { id: "fav", label: "★" },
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
            const fav = isFavorite(p.key);
            return (
              <li key={p.key}>
                <div
                  className={`flex w-full items-center gap-2 rounded-xl px-1 py-1 transition ${
                    active ? "bg-accent/10" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <button
                    type="button"
                    aria-label={fav ? "Убрать из избранного" : "В избранное"}
                    className={`shrink-0 px-1 text-base ${fav ? "text-amber-400" : "text-slate-600"}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      haptic("light");
                      toggleFavorite(p.key);
                      setFavRev((v) => v + 1);
                    }}
                  >
                    {fav ? "★" : "☆"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      haptic("light");
                      onSelect(p.key);
                      onClose();
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-2 pr-2 text-left"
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
                </div>
              </li>
            );
          })}
          {!list.length && (
            <li className="py-10 text-center text-sm text-slate-500">
              {group === "fav" ? "Нет избранных — нажмите ☆ у пары" : "Пара не найдена в списке"}
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
