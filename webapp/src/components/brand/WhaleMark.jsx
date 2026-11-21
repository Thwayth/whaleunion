/** Знак WhaleUnion: кит одной линией в скруглённом квадрате. */
export const WHALE_MARK_PATH =
  "M11.55 12.88C10.08 11.73 8.09 11.55 6.4 12.27C7.42 14.31 9.2 15.73 11.29 15.73C13.51 15.73 15.29 14.31 16.62 11.29L17.64 9.6L15.29 9.78L14.31 8L13.42 10.22";

export default function WhaleMark({ size = 40, className = "", badge = true }) {
  return (
    <div
      className={`logo ${badge ? "" : "bare"} ${className}`.trim()}
      aria-hidden="true"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.28) }}
    >
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path d={WHALE_MARK_PATH} stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
