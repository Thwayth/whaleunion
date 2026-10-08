import { useState } from "react";
import { IconCoins, IconLink, IconShield, IconWallet } from "../components/Icons";
import WalletCard from "../components/WalletCard";
import { Button, DemoBadge, Notice, ScreenHeader, Segmented } from "../components/ui";
import { DEMO_EXCHANGE_ASSETS } from "../data/markets";
import { money } from "../lib/format";
import { useConnections } from "../state/connection";

/** Пустое состояние: ничего не подключено. */
function EmptyState({ openScreen }) {
  return (
    <section className="wu-card px-5 py-8 text-center animate-fade-up" style={{ animationDelay: "60ms" }}>
      <div className="relative mx-auto grid h-16 w-16 place-items-center">
        <span className="absolute inset-0 rounded-2xl bg-accent/20 blur-xl" />
        <span className="relative grid h-16 w-16 place-items-center rounded-2xl border border-accent/30 bg-ink text-accent-soft">
          <IconCoins size={28} />
        </span>
      </div>
      <h2 className="mt-5 text-[17px] font-semibold text-white">Пока ничего не подключено</h2>
      <p className="mx-auto mt-2 max-w-[280px] text-sm leading-relaxed text-slate-400">
        Подключите аккаунт биржи или свой кошелёк — здесь появятся монеты и их баланс.
      </p>

      <div className="mt-6 grid gap-2.5">
        <Button onClick={() => openScreen("exchange")}>
          <IconLink size={18} /> Подключить биржу
        </Button>
        <Button variant="secondary" onClick={() => openScreen("wallet")}>
          <IconWallet size={18} /> Подключить кошелёк
        </Button>
      </div>
    </section>
  );
}

/** Активы на бирже (пока демо-данные — ключ ещё не проверяется сервером). */
function ExchangeAssets({ exchange }) {
  const total = DEMO_EXCHANGE_ASSETS.reduce((s, a) => s + a.usd, 0);

  return (
    <>
      <section className="wu-card p-4 animate-fade-up" style={{ animationDelay: "60ms" }}>
        <div className="flex items-center justify-between">
          <span className="text-sm text-slate-400">
            {exchange.name}
            {exchange.testnet ? " · testnet" : ""}
          </span>
          <DemoBadge />
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="text-[30px] font-bold leading-none tracking-tight text-white">{money(total)}</span>
          <span className="text-sm font-medium text-accent-soft">USDT</span>
        </div>
        <div className="mt-1 text-[11px] text-slate-500">Ключ {exchange.keyMasked}</div>
      </section>

      <section className="wu-card p-2 animate-fade-up" style={{ animationDelay: "120ms" }}>
        <ul className="divide-y divide-line/60">
          {DEMO_EXCHANGE_ASSETS.map((a, i) => {
            const share = (a.usd / total) * 100;
            return (
              <li
                key={a.symbol}
                className="flex items-center gap-3 rounded-xl px-2.5 py-3 transition-colors hover:bg-white/[0.03] animate-fade-up"
                style={{ animationDelay: `${160 + i * 40}ms` }}
              >
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-ink text-[11px] font-bold text-slate-300">
                  {a.symbol.slice(0, 4)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{a.symbol}</span>
                    <span className="text-sm font-semibold text-white">{money(a.usd)} $</span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>{a.name}</span>
                    <span>{a.amount.toLocaleString("ru-RU", { maximumFractionDigits: 6 })} {a.symbol}</span>
                  </div>
                  {/* доля в портфеле */}
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-ink">
                    <div className="h-full rounded-full bg-accent/70" style={{ width: `${share}%` }} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

/** Активы в кошельке: нативная монета (реальный баланс через публичный RPC). */
function WalletAssets({ wallet, notify }) {
  return (
    <>
      <WalletCard wallet={wallet} notify={notify} />
      <Notice icon={IconCoins} className="animate-fade-up">
        Показываем баланс нативной монеты сети. USDT и другие токены появятся на следующем этапе.
      </Notice>
    </>
  );
}

export default function AssetsScreen({ openScreen, notify }) {
  const { exchange, wallet } = useConnections();
  const both = exchange && wallet;
  const [source, setSource] = useState(exchange ? "exchange" : "wallet");
  const active = both ? source : exchange ? "exchange" : wallet ? "wallet" : null;

  return (
    <>
      <ScreenHeader
        title="Активы"
        subtitle={
          active === "exchange" ? "Источник: биржа" : active === "wallet" ? "Источник: мой кошелёк" : "Биржа или свой кошелёк"
        }
      />

      <main className="mt-5 space-y-3">
        {both && (
          <div className="animate-fade-up">
            <Segmented
              size="lg"
              value={source}
              onChange={setSource}
              options={[
                { id: "exchange", label: "Биржа" },
                { id: "wallet", label: "Кошелёк" },
              ]}
            />
          </div>
        )}

        {!active && <EmptyState openScreen={openScreen} />}
        {active === "exchange" && <ExchangeAssets exchange={exchange} />}
        {active === "wallet" && <WalletAssets wallet={wallet} notify={notify} />}

        {/* Подключить недостающий источник */}
        {active && (!exchange || !wallet) && (
          <Button
            variant="secondary"
            className="w-full animate-fade-up"
            onClick={() => openScreen(exchange ? "wallet" : "exchange")}
          >
            {exchange ? <IconWallet size={18} /> : <IconLink size={18} />}
            {exchange ? "Подключить кошелёк" : "Подключить биржу"}
          </Button>
        )}

        <Notice icon={IconShield} className="animate-fade-up">
          WhaleUnion не принимает депозиты и не хранит средства. Активы всегда остаются на вашем
          аккаунте биржи или в вашем кошельке.
        </Notice>
      </main>
    </>
  );
}
