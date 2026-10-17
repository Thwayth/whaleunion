import { FEED_STATUS_LABEL } from "../../hooks/useMexcKlines";

const TONE = {
  loading: "text-slate-500",
  connected: "text-up",
  stale: "text-amber-400",
  disconnected: "text-down",
};

export default function FeedStatusBadge({ status }) {
  const s = status || "loading";
  return (
    <span className={`text-[10px] font-semibold uppercase tracking-wide ${TONE[s] || TONE.loading}`}>
      {FEED_STATUS_LABEL[s] || s}
    </span>
  );
}
