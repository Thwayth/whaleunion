/** Разметка и мелкие блоки UI kit v2 (классы из app.css). */

import { useLayoutEffect, useRef, useState } from "react";
import AnimatedNumber from "../motion/AnimatedNumber";
import WhaleMark from "../brand/WhaleMark";

export function LogoMark({ size = 40 }) {
  return <WhaleMark size={size} />;
}

export function KitScreen({ children, noNav = false, className = "", style }) {
  return (
    <div className={`screen -mx-4 ${noNav ? "no-nav" : ""} ${className}`.trim()} style={style}>
      {children}
    </div>
  );
}

/** Полноэкранный оверлей со своим скроллом (профиль, бот, справка, …). */
export function OverlayScreen({ children, className = "", exiting = false }) {
  return (
    <div
      className={`overlay-screen fixed inset-0 z-[55] flex flex-col bg-[var(--bg)] text-[var(--tx)] ${
        exiting ? "overlay-screen--exit" : "overlay-screen--enter"
      } ${className}`.trim()}
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        data-app-scroll="overlay"
        style={{
          paddingBottom: "calc(env(safe-area-inset-bottom) + 16px)",
          WebkitOverflowScrolling: "touch",
          overflowX: "hidden",
          maxWidth: "100%",
        }}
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

/** Сегмент-контрол kit `.seg` с переезжающей подложкой */
export function KitSeg({ value, onChange, options, sm }) {
  const wrapRef = useRef(null);
  const [pill, setPill] = useState({ x: 0, w: 0 });

  useLayoutEffect(() => {
    const root = wrapRef.current;
    if (!root) return undefined;
    const measure = () => {
      const idx = Math.max(0, options.findIndex((o) => o.id === value));
      const btn = root.querySelectorAll("button")[idx];
      if (btn) setPill({ x: btn.offsetLeft, w: btn.offsetWidth });
    };
    measure();
    // кнопки меняют ширину после загрузки шрифтов и входных анимаций — перемеряем
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    root.querySelectorAll("button").forEach((b) => ro?.observe(b));
    return () => ro?.disconnect();
  }, [value, options]);

  return (
    <div className={sm ? "seg seg-movable sm" : "seg seg-movable"} role="tablist" ref={wrapRef}>
      <span className="seg-pill" style={{ width: pill.w, transform: `translateX(${pill.x}px)` }} aria-hidden />
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          data-haptic="select"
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

export function BalanceBig({ value, unit = "USDT", size = 38, animate = true }) {
  if (animate) {
    return (
      <div className="h num row" style={{ alignItems: "baseline", gap: 6 }}>
        <AnimatedNumber value={value} className="h" style={{ fontSize: size, letterSpacing: "-.03em" }} />
        <span className="mu t13" style={{ marginLeft: 4 }}>
          {unit}
        </span>
      </div>
    );
  }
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