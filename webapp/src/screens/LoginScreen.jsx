import { useEffect, useRef, useState } from "react";
import { Logo } from "../components/Icons";
import { loginWithTelegram } from "../lib/webAuth";

const BOT_USERNAME = (import.meta.env.VITE_BOT_USERNAME || "WhaleUniobot").replace(/^@/, "");

/**
 * Вход на сайте через официальную кнопку Telegram Login Widget.
 * В Mini App этот экран не показывается — там уже есть initData.
 */
export default function LoginScreen() {
  const hostRef = useRef(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [domainBad, setDomainBad] = useState(false);
  const host = typeof window !== "undefined" ? window.location.hostname : "";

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

    // Telegram рисует «Bot domain invalid» текстом внутри виджета — ловим это.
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
    <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-md flex-col justify-center overflow-hidden px-5 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgba(56,189,248,0.14),transparent_55%),radial-gradient(ellipse_at_90%_20%,rgba(99,102,241,0.12),transparent_45%),linear-gradient(180deg,#0B1120_0%,#0f172a_100%)]"
      />
      <div className="relative space-y-6 animate-fade-up">
        <div className="flex flex-col items-center text-center">
          <Logo size={64} />
          <h1 className="mt-5 text-[22px] font-semibold tracking-[0.14em] text-slate-100">WHALE UNION</h1>
          <p className="mt-2 max-w-[16rem] text-sm leading-relaxed text-slate-400">
            Та же биржа, что в Telegram. Войдите, чтобы открыть свой счёт.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-6 text-center backdrop-blur-sm">
          <p className="mb-4 text-xs font-medium uppercase tracking-[0.16em] text-slate-500">Вход через Telegram</p>
          <div ref={hostRef} className={`flex justify-center ${busy ? "pointer-events-none opacity-50" : ""}`} />
          {busy ? <p className="mt-4 text-sm text-slate-400">Проверяем вход…</p> : null}
          {error ? <p className="mt-4 text-sm text-amber-200/90">{error}</p> : null}
        </div>

        {domainBad ? (
          <div className="rounded-2xl border border-amber-400/30 bg-amber-400/[0.08] px-4 py-4 text-left text-sm text-amber-50/95">
            <p className="font-semibold text-amber-100">Нужно один раз привязать домен в BotFather</p>
            <ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-amber-100/80">
              <li>
                Откройте{" "}
                <a className="underline" href="https://t.me/BotFather" target="_blank" rel="noreferrer">
                  @BotFather
                </a>
              </li>
              <li>Команда <code className="rounded bg-black/30 px-1">/setdomain</code></li>
              <li>Выберите бота <b>@{BOT_USERNAME}</b></li>
              <li>
                Вставьте домен точно так:{" "}
                <code className="rounded bg-black/30 px-1 break-all">{host || "whaleunion-app.onrender.com"}</code>
              </li>
              <li>Без https://, без / и без порта. Затем обновите эту страницу.</li>
            </ol>
          </div>
        ) : (
          <p className="text-center text-[11px] leading-relaxed text-slate-500">
            Баланс и сделки — те же, что в боте @{BOT_USERNAME}.
          </p>
        )}

        <a
          href={`https://t.me/${BOT_USERNAME}`}
          target="_blank"
          rel="noreferrer"
          className="block rounded-xl border border-line bg-white/[0.04] py-3 text-center text-sm font-medium text-slate-200 transition hover:bg-white/[0.07]"
        >
          Открыть биржу в Telegram
        </a>
      </div>
    </div>
  );
}
