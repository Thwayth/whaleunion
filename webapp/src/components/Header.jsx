import { isTelegram, logoutWeb } from "../lib/auth";
import { Logo } from "./Icons";

/** Шапка: логотип слева, название, подзаголовок, аватар. */
export default function Header({ user, exchange }) {
  const initial = (user?.first_name || "W").charAt(0).toUpperCase();

  return (
    <header className="flex items-center justify-between animate-fade-up">
      <div className="flex items-center gap-2.5">
        <Logo size={40} />
        <div className="leading-none">
          <div className="text-[15px] font-semibold tracking-[0.12em] text-slate-200">WHALE UNION</div>
          <div className="mt-0.5 text-[9px] font-medium tracking-[0.18em] text-slate-500">INSTITUTIONAL EXCHANGE</div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {!isTelegram ? (
          <button
            type="button"
            onClick={logoutWeb}
            className="rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-medium text-slate-400 transition hover:border-slate-500 hover:text-slate-200"
          >
            Выйти
          </button>
        ) : null}
        {user?.photo_url ? (
          <img
            src={user.photo_url}
            alt=""
            className="h-9 w-9 rounded-full border border-line object-cover"
          />
        ) : (
          <div className="grid h-9 w-9 place-items-center rounded-full border border-line bg-card text-sm font-semibold text-accent-soft">
            {initial}
          </div>
        )}
      </div>
    </header>
  );
}
