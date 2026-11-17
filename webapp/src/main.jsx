import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { initTelegram, syncTelegramChromeFromTheme } from "./lib/telegram";
import { bootstrapSettingsTheme } from "./context/UserSettingsContext";
import { bootComplete, bootStage } from "./lib/bootProgress";
import "./styles/fonts.css";
import "./index.css";

try {
  bootstrapSettingsTheme();
  initTelegram();
  bootStage("js");
  bootComplete("js");
  requestAnimationFrame(() => syncTelegramChromeFromTheme());
  ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
  window.__wuBootOk = true;
} catch (error) {
  const root = document.getElementById("root");
  if (root) root.textContent = `Не удалось открыть биржу: ${error.message}`;
}
