import { Logo } from "./Icons";

/** Шапка: логотип, название, статус биржи и аватар пользователя Telegram. */
export default function Header({ user, exchange }) {
  const initial = (user?.first_name || "W").charAt(0).toUpperCase();

  return (
    <header className="flex items-center justify-between animate-fade-up">
      <div className="flex items-center gap-3">
        <Logo size={38} />
        <div className="leading-tight">
          <div className="text-[17px] font-semibold tracking-tight text-white">WhaleUnion</div>
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                exchange ? "bg-up animate-pulse-dot" : "bg-amber-400"
              }`}
            />
            {exchange ? exchange.name : "Демо · биржа не подключена"}
          </div>
        </div>
      </div>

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
    </header>
  );
}
