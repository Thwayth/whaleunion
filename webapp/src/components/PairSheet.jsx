import { useEffect, useMemo, useState } from "react";
import { fmtPrice } from "../data/markets";
import { formatCompact, pct, tone } from "../lib/format";
import { haptic } from "../lib/telegram";
import { isFavorite, loadFavorites, toggleFavorite } from "../lib/pairFavorites";
import { IconCheck } from "./Icons";
import { Segmented } from "./ui";
import BottomSheet from "./ui/BottomSheet";
import { allMarketPairs, findPairByKey, normalizeMarketPool } from "../lib/marketPool.js";
import { AssetIcon } from "../paper/ui";

/** Нижняя шторка выбора пары: поиск + вкладки «Избранное / Основные / Мем». */
export default function PairSheet({ open, onClose, pairs, value, onSelect, kind, exchange, kitUi = false }) {
  const pool = useMemo(() => normalizeMarketPool(pairs), [pairs]);
  const current = findPairByKey(pool, value);
  const [group, setGroup] = useState(current?.group === "meme" ? "meme" : "major");
  const [query, setQuery] = useState("");
  const [favRev, setFavRev] = useState(0);

  const favorites = useMemo(() => loadFavorites(), [favRev, open]);

  const allUnique = useMemo(() => allMarketPairs(pool), [pool]);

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
    let base = pool[group] || [];
    if (group === "meme" && base.length > 400) base = base.slice(0, 400);
    const favSet = new Set(favorites);
    return [...base].sort((a, b) => {
      const af = favSet.has(a.key) ? 0 : 1;
      const bf = favSet.has(b.key) ? 0 : 1;
      if (af !== bf) return af - bf;
      if (kitUi) return (Number(b.quoteVolume) || 0) - (Number(a.quoteVolume) || 0);
      return a.contractBase.localeCompare(b.contractBase);
    });
  }, [pool, group, query, allUnique, favorites, kitUi]);

  const title = `${kind === "futures" ? "Фьючерсы" : "Спот"} · USDT`;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={kitUi ? undefined : title}
      header={
        kitUi ? (
          <div className="between w-full">
            <span className="h t22">{title}</span>
            <button type="button" className="ib" aria-label="Закрыть" onClick={onClose}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        ) : undefined
      }
      showClose={!kitUi}
      zIndex={120}
      maxHeight="82vh"
      kitUi={kitUi}
    >
        <div className="space-y-3 pb-1">
          <div className={kitUi ? "input" : ""} style={kitUi ? { minHeight: 52 } : undefined}>
            {kitUi ? (
              <span className="mu">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
              </span>
            ) : null}
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск: BTC, PEPE…"
              autoCapitalize="characters"
              className={
                kitUi
                  ? ""
                  : "h-11 w-full rounded-xl border border-line bg-ink px-3.5 text-sm text-white placeholder:text-slate-600 focus:border-[var(--ac-line)] focus:outline-none focus:ring-2 focus:ring-[var(--ac-soft)]"
              }
            />
          </div>

          {!query &&
            (kitUi ? (
              <div className="seg" role="tablist">
                {[
                  { id: "fav", label: "★" },
                  { id: "major", label: "Основные" },
                  { id: "meme", label: "Мем" },
                ].map((opt) => (
                  <button key={opt.id} type="button" role="tab" className={group === opt.id ? "on" : ""} onClick={() => setGroup(opt.id)}>
                    {opt.label}
                  </button>
                ))}
              </div>
            ) : (
              <Segmented
                value={group}
                onChange={setGroup}
                options={[
                  { id: "fav", label: "★" },
                  { id: "major", label: "Основные" },
                  { id: "meme", label: "Мем" },
                ]}
              />
            ))}

          {kitUi ? (
            <div className="between lbl t12 b" style={{ padding: "0 4px" }}>
              <span>Пара · объём</span>
              <span>Цена · 24ч</span>
            </div>
          ) : null}

          {!kitUi && (group === "meme" || query) && (
            <p className="text-[11px] leading-relaxed text-slate-500">
              {exchange
                ? `Мем-пары показываем, только если они есть на ${exchange.name}. Список сверим с инструментами биржи после проверки ключа.`
                : "Мем-пары будут показаны, только если они есть на выбранной бирже — сверим после подключения ключа."}
              {kind === "futures" && " SHIB, PEPE, BONK и FLOKI на фьючерсах торгуются контрактом на 1000 монет."}
            </p>
          )}
        </div>

        <ul className={kitUi ? "pair-list" : "max-h-[50vh] overflow-y-auto px-0 pb-2"}>
          {list.map((p) => {
            const active = p.key === value;
            const fav = isFavorite(p.key);
            return (
              <li key={p.key}>
                <div
                  className={`flex w-full items-center gap-2 rounded-xl px-1 py-1 transition ${
                    active ? "bg-[var(--ac-soft)]" : "hover:bg-white/[0.03]"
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
                      onSelect(p.key);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-2 pr-2 text-left"
                  >
                    <AssetIcon symbol={p.base} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-white">
                        {p.contractBase}
                        <span className="text-slate-500">/USDT</span>
                      </span>
                      <span className="block truncate text-[11px] text-slate-500">
                        {kitUi
                          ? `${kind === "futures" ? `до ${p.maxLeverage || 50}× · ` : ""}${p.quoteVolume != null ? formatCompact(p.quoteVolume) : "—"}`
                          : p.name}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-medium text-slate-200">{fmtPrice(p.price)}</span>
                      {kitUi ? (
                        <span className={`chip ${Number(p.change) >= 0 ? "up" : "dn"}`} style={{ marginTop: 3 }}>
                          {pct(p.change)}
                        </span>
                      ) : (
                        <span className={`block text-[11px] font-medium ${tone(p.change)}`}>{pct(p.change)}</span>
                      )}
                    </span>
                    {active && <IconCheck size={16} className="shrink-0" style={{ color: "var(--ac)" }} />}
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
    </BottomSheet>
  );
}
