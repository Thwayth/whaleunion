import { useState } from "react";
import { IconCoins, IconKey, IconLink, IconShield, IconWallet } from "../components/Icons";
import WalletCard from "../components/WalletCard";
import PaperPortfolio from "../paper/PaperPortfolio";
import { Button, Notice, ScreenHeader, Segmented } from "../components/ui";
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

/**
 * Активы на бирже. Показываем ТОЛЬКО то, что реально пришло с биржи.
 * Пока ключ не проверен сервером, данных нет — честно пишем об этом, без демо-списка монет.
 */
function ExchangeAssets({ exchange, openScreen }) {
  return (
    <section className="wu-card p-5 animate-fade-up" style={{ animationDelay: "60ms" }}>
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-400/10 text-amber-300">
          <IconKey size={20} />
        </span>
        <div className="min-w-0">
          <div className="text-[15px] font-semibold text-white">
            {exchange.name}
            {exchange.testnet ? " · testnet" : ""}
          </div>
          <div className="text-[11px] text-slate-500">Ключ {exchange.keyMasked} · ожидает проверки</div>
        </div>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-slate-400">
        Список монет появится здесь после проверки ключа на сервере — мы покажем ровно то, что лежит на вашем
        аккаунте {exchange.name}. Никаких внутренних монет WhaleUnion.
      </p>

      <ul className="mt-4 space-y-2">
        {[1, 2, 3].map((i) => (
          <li key={i} className="flex items-center gap-3 rounded-xl px-1 py-1.5 opacity-60">
            <span className="h-9 w-9 rounded-xl bg-ink" />
            <span className="flex-1 space-y-1.5">
              <span className="block h-2.5 w-20 rounded bg-ink" />
              <span className="block h-2 w-32 rounded bg-ink" />
            </span>
            <span className="h-2.5 w-14 rounded bg-ink" />
          </li>
        ))}
      </ul>

      <Button variant="secondary" className="mt-4 w-full" onClick={() => openScreen("exchange")}>
        Настройки подключения
      </Button>
    </section>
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

export default function AssetsScreen({ openScreen, notify, goTab }) {
  const { exchange, wallet } = useConnections();
  // Paper — отдельный режим и вкладка по умолчанию; реальные источники — рядом
  const [source, setSource] = useState("paper");

  return (
    <>
      <ScreenHeader
        title="Активы"
        subtitle={
          source === "paper"
            ? "Paper Trading · симуляция"
            : source === "exchange"
            ? exchange
              ? `Источник: ${exchange.name}`
              : "Биржа не подключена"
            : wallet
            ? "Источник: мой кошелёк"
            : "Кошелёк не подключён"
        }
      />

      <main className="mt-5 space-y-3">
        <div className="animate-fade-up">
          <Segmented
            size="lg"
            value={source}
            onChange={setSource}
            options={[
              { id: "paper", label: "Paper" },
              { id: "exchange", label: "Биржа" },
              { id: "wallet", label: "Кошелёк" },
            ]}
          />
        </div>

        {source === "paper" && <PaperPortfolio notify={notify} goTab={goTab} />}

        {source === "exchange" &&
          (exchange ? <ExchangeAssets exchange={exchange} openScreen={openScreen} /> : <EmptyState openScreen={openScreen} />)}

        {source === "wallet" &&
          (wallet ? <WalletAssets wallet={wallet} notify={notify} /> : <EmptyState openScreen={openScreen} />)}

        <Notice icon={IconShield} className="animate-fade-up">
          {source === "paper"
            ? "Paper Trading — тренировочная симуляция в вашем браузере. WhaleUnion не принимает депозиты, не хранит средства и не отправляет транзакции."
            : "Без адресов пополнения и без обмена внутри приложения. WhaleUnion не принимает депозиты и не хранит средства. Активы всегда остаются на вашем аккаунте биржи или в вашем кошельке."}
        </Notice>
      </main>
    </>
  );
}
