import { useEffect, useState } from "react";

const KEYS = {
  home: "wu-tip-home",
  assets: "wu-tip-assets",
  trade: "wu-tip-futures",
  referral: "wu-tip-referrals",
  usdt: "wu-tip-wallet",
};

export function ScreenTip({ id, title, body, onDismiss }) {
  const key = KEYS[id];
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!key || localStorage.getItem(key) === "1") return;
    setOpen(true);
  }, [key]);

  if (!open) return null;

  function close() {
    if (key) localStorage.setItem(key, "1");
    setOpen(false);
    onDismiss?.();
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end bg-black/55" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-t-3xl border-t border-line bg-[var(--s1)] p-5 pb-[calc(env(safe-area-inset-bottom)+20px)]">
        <h2 className="h t18">{title}</h2>
        <p className="lbl mt2">{body}</p>
        <button type="button" className="btn btn-pri btn-block mt4" onClick={close}>Понятно</button>
      </div>
    </div>
  );
}

export const TIP_COPY = {
  home: { title: "Главная", body: "Баланс, бот и последние сделки — здесь. Период графика влияет на PnL за интервал." },
  assets: { title: "Активы", body: "Спот-портфель и быстрые действия по монетам." },
  trade: { title: "Фьючерсы", body: "Лонг/шорт внизу. Тап по цене в стакане подставит её в лимит." },
  referral: { title: "Рефералы", body: "Делитесь ссылкой — начисления после квалификации друга." },
  usdt: { title: "Кошелёк", body: "Пополнение и вывод реального USDT." },
};