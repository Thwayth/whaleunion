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

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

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

    host.innerHTML = "";
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://telegram.org/js/telegram-widget.js?22";
    script.setAttribute("data-telegram-login", BOT_USERNAME);
    script.setAttribute("data-size", "large");
    script.setAttribute("data-radius", "12");
    script.setAttribute("data-request-access", "write");
    script.setAttribute("data-userpic", "false");
    script.setAttribute("data-onauth", "__wuOnTelegramAuth(user)");
    host.appendChild(script);

    return () => {
      delete window.__wuOnTelegramAuth;
      host.innerHTML = "";
    };
  }, []);

  return (
    <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-md flex-col justify-center overflow-hidden px-5 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgba(56,189,248,0.14),transparent_55%),radial-gradient(ellipse_at_90%_20%,rgba(99,102,241,0.12),transparent_45%),linear-gradient(180deg,#0B1120_0%,#0f172a_100%)]"
      />
      <div className="relative space-y-8 animate-fade-up">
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

        <p className="text-center text-[11px] leading-relaxed text-slate-500">
          Баланс, кошелёк и сделки — те же, что в боте @{BOT_USERNAME}.
          Домен сайта должен быть привязан к боту в BotFather (/setdomain).
        </p>
      </div>
    </div>
  );
}
