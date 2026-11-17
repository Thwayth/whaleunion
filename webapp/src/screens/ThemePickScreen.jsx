import { useState } from "react";
import { LogoMark } from "../components/kit/layout";
import { hapticSuccess } from "../lib/telegram";
import { setThemeChosen } from "../lib/themeStorage";
import { useUserSettings } from "../context/UserSettingsContext";

const THEMES = [
  { id: "ocean", label: "Синяя", accent: "#2F7CF6", bg: "#060A12", panel: "#0E1624" },
  { id: "mono", label: "Чёрная", accent: "#E8EDF5", bg: "#000000", panel: "#111113" },
];

function ThemePreview({ theme }) {
  return (
    <div
      className="pv"
      style={{ background: theme.bg, border: `1px solid ${theme.accent}33` }}
      aria-hidden
    >
      <i style={{ height: 10, width: "62%", background: theme.panel, borderRadius: 6 }} />
      <i style={{ height: 28, width: "100%", background: theme.panel, borderRadius: 10 }} />
      <i style={{ height: 8, width: "40%", background: theme.accent, opacity: 0.85, borderRadius: 4 }} />
    </div>
  );
}

export default function ThemePickScreen({ onDone }) {
  const { settings, save } = useUserSettings();
  const [picked, setPicked] = useState(settings.theme === "mono" ? "mono" : "ocean");
  const [transitioning, setTransitioning] = useState(false);

  async function continueFlow() {
    hapticSuccess();
    setTransitioning(true);
    try {
      await save({ theme: picked });
    } catch {
      /* локально уже сохранено */
    }
    setThemeChosen();
    window.setTimeout(() => onDone?.(), 260);
  }

  return (
    <div
      className="fixed inset-0 z-[94] flex flex-col bg-[var(--bg)] text-[var(--tx)]"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
        transition: "background-color 250ms ease, color 250ms ease",
      }}
      data-theme={picked}
    >
      <div className="screen col gap16 no-nav" style={{ minHeight: "100dvh", justifyContent: "center" }}>
        <motionHeader />
        <h1 className="h t22" style={{ textAlign: "center" }}>
          Выберите оформление
        </h1>
        <div className="theme-pick" role="radiogroup" aria-label="Тема оформления">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={picked === t.id}
              className={picked === t.id ? "on" : ""}
              onClick={() => {
                setPicked(t.id);
                document.documentElement.setAttribute("data-theme", t.id);
                const app = document.querySelector(".app");
                if (app) app.setAttribute("data-theme", t.id);
              }}
            >
              <ThemePreview theme={t} />
              <span className="name">
                {t.label}
                <span className="radio" aria-hidden />
              </span>
            </button>
          ))}
        </div>
        <p className="lbl t13" style={{ textAlign: "center" }}>
          Можно поменять в Профиле → Оформление
        </p>
        <button
          type="button"
          className="btn btn-pri btn-block lg"
          disabled={transitioning}
          onClick={continueFlow}
        >
          Продолжить
        </button>
      </div>
    </div>
  );
}

function motionHeader() {
  return (
    <div className="col" style={{ alignItems: "center", gap: 8 }}>
      <LogoMark size={56} />
    </div>
  );
}