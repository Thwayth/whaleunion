import { haptic } from "../../lib/telegram";
import { TAB_BAR_TRANSITION_MS } from "../../hooks/useTradeTabBar.js";
import { IconCoins, IconHome, IconTrade, IconUsers, IconWallet } from "../Icons";

export const TABS = [
  { id: "home", label: "Главная", icon: IconHome },
  { id: "assets", label: "Активы", icon: IconCoins },
  { id: "trade", label: "Торговля", icon: IconTrade },
  { id: "referral", label: "Рефералы", icon: IconUsers },
  { id: "usdt", label: "Кошелёк", icon: IconWallet },
];

/** Нижняя навигация: тёмный фон, активный пункт — синий с индикатором. */
export default function BottomNav({ active, onChange, hidden = false }) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line/80 bg-[#0B1120]/90 backdrop-blur-xl"
      style={{
        transform: hidden ? "translateY(100%)" : "translateY(0)",
        transition: `transform ${TAB_BAR_TRANSITION_MS}ms ease-out`,
      }}
      aria-hidden={hidden}
    >
      <div className="relative mx-auto grid max-w-md grid-cols-5 px-1 pb-[env(safe-area-inset-bottom)]">
        {TABS.map((t) => {
          const isActive = t.id === active;
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                if (!isActive) haptic("light");
                onChange(t.id);
              }}
              className={`relative flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition-colors duration-200 ${
                isActive ? "text-accent-soft" : "text-slate-500 hover:text-slate-300"
              }`}
              aria-current={isActive ? "page" : undefined}
            >
              {isActive && <span className="absolute top-0 h-0.5 w-10 rounded-full bg-accent" />}
              <span
                className={`grid h-8 w-12 place-items-center rounded-xl transition-all duration-200 ${
                  isActive ? "bg-accent/15" : ""
                }`}
              >
                <Icon size={21} />
              </span>
              {t.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
