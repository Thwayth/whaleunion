import { Logo } from "./Icons";

/** Шапка: логотип слева, название, подзаголовок, аватар. На сайте выход — в WebTopNav. */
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
