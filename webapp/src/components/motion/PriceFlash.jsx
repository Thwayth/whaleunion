import { useEffect, useRef, useState } from "react";

/** Краткая подсветка фона при изменении цены (только opacity). */
export default function PriceFlash({ value, children, className = "" }) {
  const prev = useRef(value);
  const [flash, setFlash] = useState(null);

  useEffect(() => {
    const a = Number(prev.current);
    const b = Number(value);
    if (!Number.isFinite(b) || b === a) return;
    setFlash(b > a ? "up" : "dn");
    prev.current = value;
    const t = setTimeout(() => setFlash(null), 300);
    return () => clearTimeout(t);
  }, [value]);

  return (
    <span
      className={`price-flash num ${flash ? `price-flash--${flash}` : ""} ${className}`.trim()}
    >
      {children}
    </span>
  );
}