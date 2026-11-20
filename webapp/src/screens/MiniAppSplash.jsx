import { APP_THEME } from "../lib/theme";

export default function MiniAppSplash({ label = "WhaleUnion…" }) {
  return (
    <div
      className="app"
      data-theme={APP_THEME}
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        padding: 20,
        color: "var(--tx)",
        background: "var(--bg)",
        fontSize: 15,
        fontWeight: 600,
      }}
    >
      {label}
    </div>
  );
}