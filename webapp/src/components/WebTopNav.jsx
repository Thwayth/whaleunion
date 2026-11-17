import { Logo } from "./Icons";
import { TABS as TABS_V2 } from "./BottomNav";
import { TABS as TABS_LEGACY } from "./legacy/BottomNav";
import { getTelegramUser } from "../lib/telegram";
import { logoutWeb } from "../lib/auth";

/** Верхняя навигация сайта (как у Bybit) — вместо нижней панели Mini App. */
export default function WebTopNav({ active, onChange, legacy = false }) {
  const TABS = legacy ? TABS_LEGACY : TABS_V2;
  const user = getTelegramUser();
  const name = user?.first_name || user?.username || "Аккаунт";

  return (
    <header className="sticky top-0 z-50 flex h-12 shrink-0 items-center gap-4 border-b border-line/80 bg-[#0B1120]/95 px-4 backdrop-blur-xl">
      <div className="flex min-w-0 items-center gap-2.5">
        <Logo size={28} />
        <span className="hidden text-[13px] font-semibold tracking-[0.14em] text-slate-100 sm:inline">
          WHALE UNION
        </span>
      </div>

      <nav className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
        {TABS.map((t) => {
          const on = t.id === active;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChange(t.id)}
              className={`shrink-0 rounded-md px-3 py-1.5 text-[13px] font-medium transition ${
                on ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
              }`}
              aria-current={on ? "page" : undefined}
            >
              {t.label}
            </button>
          );
        })}
      </nav>

      <div className="flex shrink-0 items-center gap-2">
        <span className="hidden max-w-[9rem] truncate text-xs text-slate-400 md:inline">{name}</span>
        <button
          type="button"
          onClick={logoutWeb}
          className="rounded-md border border-line px-2.5 py-1 text-[11px] font-medium text-slate-400 transition hover:border-slate-500 hover:text-slate-200"
        >
          Выйти
        </button>
      </div>
    </header>
  );
}
