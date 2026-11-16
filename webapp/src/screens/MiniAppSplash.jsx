import { readLocalTheme } from "../lib/themeStorage";

export default function MiniAppSplash({ label = "WhaleUnion…" }) {
  const theme = readLocalTheme() || "ocean";
  return (
    <div
      className="app"
      data-theme={theme}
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