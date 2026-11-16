import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { initTelegram, syncTelegramChromeFromTheme } from "./lib/telegram";
import { bootstrapSettingsTheme } from "./context/UserSettingsContext";
import "./index.css";
import "./styles/wu/index.css";

try {
  bootstrapSettingsTheme();
  initTelegram();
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
