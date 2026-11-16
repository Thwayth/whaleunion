import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { initTelegram } from "./lib/telegram";
import "./index.css";
import "./styles/wu/index.css";

try {
  initTelegram();
  ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
} catch (error) {
  const root = document.getElementById("root");
  if (root) root.textContent = `Не удалось открыть биржу: ${error.message}`;
}
