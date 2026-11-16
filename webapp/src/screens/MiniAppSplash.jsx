import { readLocalTheme } from "../lib/themeStorage";

export default function MiniAppSplash({ label = "WhaleUnion…" }) {
  const theme = readLocalTheme() || "ocean";
  return (
    <div className="app grid min-h-screen place-items-center px-5 text-sm text-[var(--mu)]" data-theme={theme}>
      {label}
    </div>
  );
}