import { useEffect, useRef, useState } from "react";
import { LogoMark } from "../components/kit/layout";
import { loginWithTelegram } from "../lib/webAuth";
import { APP_THEME } from "../lib/theme";
import { dismissBootWhenPainted } from "../lib/bootProgress";
import "../styles/wu/index.css";

const BOT_USERNAME = (import.meta.env.VITE_BOT_USERNAME || "WhaleUniobot").replace(/^@/, "");

export default function LoginScreen() {
  const hostRef = useRef(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [domainBad, setDomainBad] = useState(false);
  const host = typeof window !== "undefined" ? window.location.hostname : "";

  // основное приложение не монтируется до входа — заставку убираем отсюда
  useEffect(() => {
    dismissBootWhenPainted(600);
  }, []);

  useEffect(() => {
    const box = hostRef.current;
    if (!box) return;

    window.__wuOnTelegramAuth = async (user) => {
      setError(null);
      setBusy(true);
      try {
        await loginWithTelegram(user);
      } catch (e) {
        setError(e?.message || "Не удалось войти");
        setBusy(false);
      }
    };

    box.innerHTML = "";
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://telegram.org/js/telegram-widget.js?22";
    script.setAttribute("data-telegram-login", BOT_USERNAME);
    script.setAttribute("data-size", "large");
    script.setAttribute("data-radius", "12");
    script.setAttribute("data-request-access", "write");
    script.setAttribute("data-userpic", "false");
    script.setAttribute("data-onauth", "__wuOnTelegramAuth(user)");
    box.appendChild(script);

    const timer = window.setInterval(() => {
      const text = (box.textContent || "").toLowerCase();
      if (text.includes("bot domain invalid") || text.includes("domain invalid")) {
        setDomainBad(true);
        window.clearInterval(timer);
      }
    }, 400);
    const stop = window.setTimeout(() => window.clearInterval(timer), 8000);

    return () => {
      delete window.__wuOnTelegramAuth;
      box.innerHTML = "";
      window.clearInterval(timer);
      window.clearTimeout(stop);
    };
  }, []);

  return (
    <div className="app" data-theme={APP_THEME} style={{ minHeight: "100dvh" }}>
      <div className="screen no-nav" style={{ minHeight: "100dvh", justifyContent: "center", margin: 0, maxWidth: "28rem", marginInline: "auto" }}>
        <div className="col" style={{ alignItems: "center", gap: 20, textAlign: "center" }}>
          <LogoMark size={72} />
          <div>
            <div className="h t28">WhaleUnion</div>
            <p className="lbl t13" style={{ marginTop: 8, lineHeight: 1.5, maxWidth: 280 }}>
              Та же биржа, что в Telegram. Войдите, чтобы открыть свой счёт.
            </p>
          </div>
          <section className="card col gap12" style={{ width: "100%", padding: "20px 18px" }}>
            <p className="lbl t11" style={{ letterSpacing: ".14em", textTransform: "uppercase" }}>
              Вход через Telegram
            </p>
            <div ref={hostRef} className={busy ? "pointer-events-none opacity-50" : ""} style={{ display: "flex", justifyContent: "center" }} />
            {error ? <p className="lbl dn t13">{error}</p> : null}
            {domainBad ? (
              <p className="lbl t12">
                Домен <b>{host}</b> не привязан к боту в BotFather. Откройте мини-приложение из @{BOT_USERNAME}.
              </p>
            ) : null}
          </section>
          <p className="lbl t12">
            Баланс и сделки — те же, что в боте @{BOT_USERNAME}.
          </p>
        </div>
      </div>
    </div>
  );
}