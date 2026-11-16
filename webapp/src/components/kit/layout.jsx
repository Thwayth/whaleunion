/** Разметка и мелкие блоки UI kit v2 (классы из app.css). */

export function LogoMark({ size = 40 }) {
  return (
    <div className="logo" aria-hidden="true" style={{ width: size, height: size, borderRadius: 12 }}>
      <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 13c2.5 4.5 7 6.5 11 5.5 3-.8 5-3.3 5.5-6" />
        <path d="M19.5 12.5 22 8.5l-4 .8-1.5-3.8-1.6 4" />
        <path d="M3 13c3-1 6-.8 9 .8" />
      </svg>
    </div>
  );
}

export function KitScreen({ children, noNav = false, className = "", style }) {
  return (
    <div className={`screen -mx-4 ${noNav ? "no-nav" : ""} ${className}`.trim()} style={style}>
      {children}
    </div>
  );
}

/** Полноэкранный оверлей со своим скроллом (профиль, бот, справка, …). */
export function OverlayScreen({ children, className = "" }) {
  return (
    <div
      className={`fixed inset-0 z-[55] flex flex-col bg-[var(--bg)] text-[var(--tx)] ${className}`.trim()}
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        data-app-scroll="overlay"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 16px)", WebkitOverflowScrolling: "touch" }}
      >
        {children}
      </div>
    </div>
  );
}

const backSvg = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m15 6-6 6 6 6" />
  </svg>
);

export function KitTopBar({ title, onBack, right = null }) {
  return (
    <header className="topbar">
      {onBack ? (
        <button type="button" className="ib" aria-label="Назад" onClick={onBack}>
          {backSvg}
        </button>
      ) : null}
      <h1 className="title">{title}</h1>
      {right}
    </header>
  );
}

export function KitPageHeader({ title, subtitle, right = null }) {
  return (
    <header className="between">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle ? <div className="lbl">{subtitle}</div> : null}
      </div>
      {right}
    </header>
  );
}

/** Сегмент-контрол kit `.seg` */
export function KitSeg({ value, onChange, options, sm }) {
  return (
    <div className={sm ? "seg sm" : "seg"} role="tablist">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={value === o.id}
          className={value === o.id ? "on" : ""}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function splitMoney(v) {
  const s = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v) || 0);
  const [whole, cents] = s.split(",");
  return { whole, cents: cents ?? "00" };
}

export function BalanceBig({ value, unit = "USDT", size = 38 }) {
  const { whole, cents } = splitMoney(value);
  return (
    <div className="h num row" style={{ alignItems: "baseline", gap: 6 }}>
      <span style={{ fontSize: size, letterSpacing: "-.03em" }}>{whole}</span>
      <span className="mu" style={{ fontSize: Math.round(size * 0.63) }}>
        ,{cents}
      </span>
      <span className="mu t13" style={{ marginLeft: 4 }}>
        {unit}
      </span>
    </div>
  );
}