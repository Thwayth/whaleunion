import { Logo } from "./Icons";
import { TABS } from "./BottomNav";
import { getTelegramUser } from "../lib/telegram";
import { logoutWeb } from "../lib/auth";

/** Верхняя навигация сайта — вместо нижней панели Mini App. */
export default function WebTopNav({ active, onChange }) {
  const user = getTelegramUser();
  const name = user?.first_name || user?.username || "Аккаунт";

  return (
    <header className="sticky top-0 z-50 flex h-12 shrink-0 items-center gap-4 border-b border-line/80 bg-white/95 px-4 backdrop-blur-xl">
      <div className="flex min-w-0 items-center gap-2.5">
        <Logo size={28} />
        <span className="hidden text-[13px] font-semibold tracking-[0.14em] text-slate-800 sm:inline">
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
                on ? "bg-accent/10 text-accent" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              }`}
              aria-current={on ? "page" : undefined}
            >
              {t.label}
            </button>
          );
        })}
      </nav>

      <div className="flex shrink-0 items-center gap-2">
        <span className="hidden max-w-[9rem] truncate text-xs text-slate-500 md:inline">{name}</span>
        <button
          type="button"
          onClick={logoutWeb}
          className="rounded-md border border-line px-2.5 py-1 text-[11px] font-medium text-slate-500 transition hover:border-slate-400 hover:text-slate-800"
        >
          Выйти
        </button>
      </div>
    </header>
  );
}
