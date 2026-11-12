// Общие UI-примитивы в стиле главного экрана WhaleUnion.

import { IconBack } from "./Icons";

/** Заголовок экрана с кнопкой «Назад» (дублирует нативную кнопку Telegram). */
export function ScreenHeader({ title, subtitle, onBack, right }) {
  return (
    <header className="flex items-center gap-3 animate-fade-up">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label="Назад"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-card text-slate-500 transition hover:border-accent/40 hover:text-slate-800 active:scale-95"
        >
          <IconBack size={18} />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[19px] font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="truncate text-xs text-slate-500">{subtitle}</p>}
      </div>
      {right}
    </header>
  );
}

/** Сегментированный переключатель. options: [{ id, label, tone? }] */
export function Segmented({ options, value, onChange, size = "md" }) {
  const pad = size === "lg" ? "py-2.5 text-sm" : "py-1.5 text-xs";
  return (
    <div className="grid rounded-xl bg-slate-100 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const active = o.id === value;
        const activeTone =
          o.tone === "up"
            ? "bg-up text-white"
            : o.tone === "down"
            ? "bg-down text-white"
            : "bg-accent text-white shadow";
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => onChange(o.id)}
            className={`rounded-lg font-semibold transition duration-200 ${pad} ${
              active
                ? activeTone
                : o.tone === "down"
                  ? "border border-down/35 text-down/90 hover:bg-down/10"
                  : o.tone === "up"
                    ? "text-up/70 hover:text-up"
                    : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Кнопка. variant: primary | secondary | up | down | ghost */
export function Button({ variant = "primary", className = "", children, disabled, ...rest }) {
  const styles = {
    primary: "bg-accent text-white shadow-glow hover:bg-[#4A8DF8]",
    secondary: "border border-line bg-card text-slate-800 hover:border-accent/40",
    up: "bg-up text-white hover:brightness-110",
    down: "bg-down text-white hover:brightness-110",
    ghost: "text-slate-500 hover:text-slate-800",
  };
  return (
    <button
      type="button"
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-semibold transition duration-200 ease-out active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none disabled:active:scale-100 ${styles[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/** Поле ввода с подписью, суффиксом и подсказкой/ошибкой. */
export function Field({ label, suffix, hint, error, className = "", inputClassName = "", right, ...input }) {
  return (
    <label className={`block ${className}`}>
      {label && <span className="mb-1.5 block text-xs font-medium text-slate-500">{label}</span>}
      <span
        className={`flex items-center gap-2 rounded-xl border bg-white px-3.5 transition focus-within:border-accent/70 focus-within:ring-2 focus-within:ring-accent/20 ${
          error ? "border-down/60" : "border-line"
        }`}
      >
        <input
          className={`h-12 min-w-0 flex-1 bg-transparent text-base text-slate-900 placeholder:text-slate-400 focus:outline-none ${inputClassName}`}
          {...input}
        />
        {suffix && <span className="shrink-0 text-xs font-medium text-slate-500">{suffix}</span>}
        {right}
      </span>
      {(error || hint) && (
        <span className={`mt-1.5 block text-[11px] ${error ? "text-down" : "text-slate-500"}`}>{error || hint}</span>
      )}
    </label>
  );
}

/** Информационная плашка. tone: info | warn | ok */
export function Notice({ tone = "info", icon: Icon, children, className = "" }) {
  const styles = {
    info: "border-accent/25 bg-accent/[0.07] text-slate-700 [&_svg]:text-accent",
    warn: "border-amber-400/40 bg-amber-50 text-amber-800 [&_svg]:text-amber-500",
    ok: "border-up/25 bg-up/[0.07] text-emerald-800 [&_svg]:text-up",
  };
  return (
    <div className={`flex gap-2.5 rounded-2xl border px-3.5 py-3 text-xs leading-relaxed ${styles[tone]} ${className}`}>
      {Icon && <Icon size={16} className="mt-0.5 shrink-0" />}
      <div className="min-w-0">{children}</div>
    </div>
  );
}
