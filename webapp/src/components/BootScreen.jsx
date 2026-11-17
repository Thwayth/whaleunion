import { readLocalTheme } from "../lib/themeStorage";

/** Всегда видимый экран загрузки / ошибки (никогда не null). */
export function BootSplash({ label = "Загрузка WhaleUnion…" }) {
  const theme = readLocalTheme() || "ocean";
  return (
    <div
      className="app"
      data-theme={theme}
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        padding: "20px",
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

export function BootError({ onRetry, detail }) {
  const theme = readLocalTheme() || "ocean";
  return (
    <div
      className="app"
      data-theme={theme}
      style={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        gap: 16,
        justifyContent: "center",
        padding: "24px",
        color: "var(--tx)",
        background: "var(--bg)",
      }}
    >
      <p style={{ fontWeight: 800, fontSize: 16 }}>Не удалось загрузить · Повторить</p>
      {detail ? (
        <p style={{ fontSize: 12, color: "var(--mu)", wordBreak: "break-word" }}>{detail}</p>
      ) : null}
      <button
        type="button"
        className="btn btn-pri btn-block"
        style={{ minHeight: 48 }}
        onClick={() => (onRetry ? onRetry() : window.location.reload())}
      >
        Повторить
      </button>
    </div>
  );
}