import { haptic } from "../lib/telegram";
import { TAB_BAR_TRANSITION_MS } from "../hooks/useTradeTabBar.js";

const NAV = [
  {
    id: "home",
    label: "Главная",
    icon: (
      <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
    ),
  },
  {
    id: "assets",
    label: "Активы",
    icon: (
      <>
        <path d="M12 3 3 8l9 5 9-5z" />
        <path d="m3 13 9 5 9-5" />
      </>
    ),
  },
  {
    id: "trade",
    label: "Торговля",
    icon: (
      <>
        <path d="M7 20V4M3 8l4-4 4 4M17 4v16M13 16l4 4 4-4" />
      </>
    ),
  },
  {
    id: "referral",
    label: "Рефералы",
    icon: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" />
        <path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.8 3 2.6 3.5 5.2" />
      </>
    ),
  },
  {
    id: "usdt",
    label: "Кошелёк",
    icon: (
      <>
        <rect x="3" y="6" width="18" height="14" rx="3" />
        <path d="M3 10h18M16 15h2" />
      </>
    ),
  },
];

function NavIcon({ children }) {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

/** Нижняя навигация UI v2 (классы kit `.nav`). */
export const TABS = NAV.map((t) => ({ id: t.id, label: t.label }));

export default function BottomNav({ active, onChange, hidden = false }) {
  return (
    <nav
      className="nav"
      style={{
        transform: hidden ? "translate(-50%, 100%)" : "translateX(-50%)",
        transition: `transform ${TAB_BAR_TRANSITION_MS}ms ease-out`,
      }}
      aria-hidden={hidden}
      aria-label="Основная навигация"
    >
      {NAV.map((t) => {
        const isActive = t.id === active;
        return (
          <button
            key={t.id}
            type="button"
            className={isActive ? "on" : ""}
            aria-current={isActive ? "page" : undefined}
            onClick={() => {
              if (!isActive) haptic("light");
              onChange(t.id);
            }}
          >
            <span>
              <NavIcon>{t.icon}</NavIcon>
            </span>
            {t.label}
          </button>
        );
      })}
    </nav>
  );
}