import { useEffect, useRef, useState } from "react";
import { formatUsd } from "../../lib/numberFormat";

const easeOut = (t) => 1 - (1 - t) ** 3;

/** Count-up для баланса и PnL (только opacity/transform в обёртке). */
export default function AnimatedNumber({
  value,
  duration = 400,
  format = formatUsd,
  className = "",
  style,
  as: Tag = "span",
}) {
  const target = Number(value);
  const safe = Number.isFinite(target) ? target : 0;
  const fromRef = useRef(safe);
  const [shown, setShown] = useState(safe);

  useEffect(() => {
    const from = fromRef.current;
    const to = safe;
    if (from === to) {
      setShown(to);
      return undefined;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      setShown(from + (to - from) * easeOut(p));
      if (p < 1) raf = requestAnimationFrame(step);
      else fromRef.current = to;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [safe, duration]);

  return (
    <Tag className={`num ${className}`.trim()} style={{ fontVariantNumeric: "tabular-nums", ...style }}>
      {format(shown)}
    </Tag>
  );
}