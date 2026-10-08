import { IconLink, IconRefresh, IconStrategy, IconSupport } from "./Icons";

function Action({ icon: Icon, label, hint, onClick, primary, spinning, delay }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex items-center gap-3 rounded-2xl border px-3.5 py-3.5 text-left animate-fade-up transition duration-200 ease-out hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft ${
        primary
          ? "border-accent/60 bg-accent text-white shadow-glow hover:bg-[#4A8DF8]"
          : "border-line/80 bg-card text-slate-100 hover:border-accent/40"
      }`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <span
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors ${
          primary ? "bg-white/15" : "bg-accent/10 text-accent-soft group-hover:bg-accent/20"
        }`}
      >
        <Icon size={18} className={spinning ? "animate-spin" : ""} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        <span className={`block truncate text-[11px] ${primary ? "text-white/70" : "text-slate-500"}`}>
          {hint}
        </span>
      </span>
    </button>
  );
}

/** Кнопки действий 2×2. */
export default function ActionGrid({ onRefresh, refreshing, onStrategies, onConnect, onSupport, connected }) {
  return (
    <section className="grid grid-cols-2 gap-2.5">
      <Action
        icon={IconRefresh}
        label="Обновить"
        hint={refreshing ? "Загрузка…" : "Данные с биржи"}
        onClick={onRefresh}
        spinning={refreshing}
        delay={240}
      />
      <Action icon={IconStrategy} label="Стратегии" hint="Запуск и настройка" onClick={onStrategies} delay={280} />
      <Action
        icon={IconLink}
        label={connected ? "Биржа" : "Подключить биржу"}
        hint={connected ? "Подключена" : "API-ключ без вывода"}
        onClick={onConnect}
        primary={!connected}
        delay={320}
      />
      <Action icon={IconSupport} label="Поддержка" hint="Ответим в чате" onClick={onSupport} delay={360} />
    </section>
  );
}
