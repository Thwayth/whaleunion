export default function BalanceSparkChart({ points, height = 64, className = "", periodKey = "" }) {
  const w = 340;
  const h = height;
  const pad = 4;
  const list = Array.isArray(points) ? points.filter((p) => Number.isFinite(p.balance)) : [];
  if (list.length < 2) {
    return (
      <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={className} aria-hidden="true">
        <path d={`M2 ${h - 8} L ${w - 2} ${h - 8}`} fill="none" stroke="var(--bd)" strokeWidth="2" strokeDasharray="4 4" />
      </svg>
    );
  }
  const ys = list.map((p) => p.balance);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const span = maxY - minY || 1;
  const xs = list.map((p) => p.t);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const xSpan = maxX - minX || 1;
  const coords = list.map((p, i) => {
    const x = pad + ((p.t - minX) / xSpan) * (w - pad * 2);
    const y = pad + (1 - (p.balance - minY) / span) * (h - pad * 2);
    return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  const stroke = list[list.length - 1].balance >= list[0].balance ? "var(--up)" : "var(--dn)";
  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={className} aria-hidden="true">
      <path
        key={periodKey || coords.join("|")}
        className="balance-spark-path"
        pathLength="1"
        d={coords.join(" ")}
        fill="none"
        stroke={stroke}
        strokeWidth="2.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}