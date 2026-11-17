import { WHALE_TAIL_PATH, WHALE_TAIL_VIEWBOX } from "../../lib/whaleBrand";

/** Полигональный хвост кита — как в onboarding / splash. */
export default function WhaleTailMark({ size = 40, className = "", fill = "var(--ac)" }) {
  return (
    <div
      className={`logo ${className}`.trim()}
      aria-hidden="true"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), display: "grid", placeItems: "center" }}
    >
      <svg
        width={size * 0.88}
        height={size * 0.88}
        viewBox={WHALE_TAIL_VIEWBOX}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path d={WHALE_TAIL_PATH} fill={fill} />
      </svg>
    </div>
  );
}