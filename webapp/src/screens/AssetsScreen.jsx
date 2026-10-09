import { useState } from "react";
import { IconCoins, IconKey, IconLink, IconShield, IconWallet } from "../components/Icons";
import WalletCard from "../components/WalletCard";
import PaperPortfolio from "../paper/PaperPortfolio";
import { Button, Notice, ScreenHeader, Segmented } from "../components/ui";
import { isAdmin } from "../lib/admin";
import { getTelegramUser } from "../lib/telegram";
import { useConnections } from "../state/connection";

function EmptyState({ openScreen }) {
  return (
    <section className="wu-card px-5 py-8 text-center">
      <h2 className="text-[17px] font-semibold text-white">Пока ничего не подключено</h2>
      <p className="mx-auto mt-2 max-w-[280px] text-sm leading-relaxed text-slate-400">Подключите аккаунт биржи или свой кошелёк.</p>
      <div className="mt-6 grid gap-2.5">
        <Button onClick={() => openScreen("exchange")}><IconLink size={18} /> Подключить биржу</Button>
        <Button variant="secondary" onClick={() => openScreen("wallet")}><IconWallet size={18} /> Подключить кошелёк</Button>
      </div>
    </section>
  );
}

function ExchangeAssets({ exchange, openScreen }) {
  return (
    <section className="wu-card p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-400/10 text-amber-300"><IconKey size={20} /></span>
        <div className="min-w-0">
          <div className="text-[15px] font-semibold text-white">{exchange.name}{exchange.testnet ? " · testnet" : ""}</div>
          <div className="text-[11px] text-slate-500">Ключ {exchange.keyMasked}</div>
        </div>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-slate-400">Список монет появится после проверки ключа.</p>
      <Button variant="secondary" className="mt-4 w-full" onClick={() => openScreen("exchange")}>Настройки подключения</Button>
    </section>
  );
}

function WalletAssets({ wallet, notify }) {
  return (
    <>
      <WalletCard wallet={wallet} notify={notify} />
      <Notice icon={IconCoins}>Баланс нативной монеты сети.</Notice>
    </>
  );
}

export default function AssetsScreen({ openScreen, notify, goTab }) {
  const { exchange, wallet } = useConnections();
  const user = getTelegramUser();
  const [source, setSource] = useState("paper");
  return (
    <>
      <ScreenHeader title="Активы" subtitle="Счёт" />
      <main className="mt-5 space-y-3">
        <Segmented size="lg" value={source} onChange={setSource} options={[{ id: "paper", label: "Счёт" }, { id: "exchange", label: "Биржа" }, { id: "wallet", label: "Кошелёк" }]} />
        {source === "paper" && <PaperPortfolio notify={notify} goTab={goTab} />}
        {isAdmin(user) && (
          <button type="button" onClick={() => openScreen("admin")} className="wu-card w-full px-3.5 py-3 text-left text-sm font-semibold text-slate-100">Админ</button>
        )}
        {source === "exchange" && (exchange ? <ExchangeAssets exchange={exchange} openScreen={openScreen} /> : <EmptyState openScreen={openScreen} />)}
        {source === "wallet" && (wallet ? <WalletAssets wallet={wallet} notify={notify} /> : <EmptyState openScreen={openScreen} />)}
        <Notice icon={IconShield}>Активы счёта, биржи и кошелька.</Notice>
      </main>
    </>
  );
}
