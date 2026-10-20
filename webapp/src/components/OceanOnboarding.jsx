import { useCallback, useEffect, useRef, useState } from "react";
import { Logo } from "./Icons";
import {
  ONBOARDING_DETAILS,
  ONBOARDING_INVENTORY,
  ONBOARDING_SLIDES,
} from "../content/onboardingSlides.js";
import { completeOnboarding, logOnboardingEvent } from "../lib/onboardingApi.js";
import { haptic } from "../lib/telegram";
import { useTelegramBackButton } from "../hooks/useTelegramBackButton.js";

function SlideArt({ id }) {
  const base = "relative flex h-[38vh] max-h-[220px] min-h-[140px] w-full items-center justify-center overflow-hidden rounded-2xl";
  const wave =
    "pointer-events-none absolute inset-0 opacity-40 [background:radial-gradient(ellipse_at_50%_120%,rgba(59,130,246,0.35),transparent_55%)]";
  if (id === "welcome" || id === "demo") {
    return (
      <div className={`${base} bg-[#0c1628]`}>
        <div className={wave} />
        <Logo size={72} />
      </div>
    );
  }
  if (id === "chart" || id === "trade") {
    return (
      <div className={`${base} bg-[#10192B] px-4`}>
        <div className={wave} />
        <div className="flex h-24 w-full items-end gap-1 rounded-xl border border-white/10 bg-black/20 px-3 pb-3">
          {[32, 48, 40, 56, 44, 60, 52].map((h, i) => (
            <span key={i} className={`flex-1 rounded-sm ${i % 2 ? "bg-down/80" : "bg-up/80"}`} style={{ height: h }} />
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className={`${base} bg-[#10192B]`}>
      <div className={wave} />
      <span className="text-4xl opacity-90">{id === "wallet" ? "💳" : id === "risk" ? "🛡️" : id === "positions" ? "📋" : "✨"}</span>
    </div>
  );
}

function DetailView({ detailId, onBack }) {
  const d = ONBOARDING_DETAILS[detailId];
  useTelegramBackButton(true, onBack);
  if (!d) return null;
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-6 pt-2">
      <h2 className="text-xl font-semibold text-white">{d.title}</h2>
      {d.sections.map((s) => (
        <section key={s.heading} className="mt-4">
          <h3 className="text-sm font-semibold text-accent-soft">{s.heading}</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[15px] leading-relaxed text-slate-300">
            {s.bullets.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </section>
      ))}
      {d.faq?.length ? (
        <section className="mt-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-400">Вопросы</h3>
          {d.faq.map((f) => (
            <div key={f.q} className="rounded-xl bg-white/5 px-3 py-2">
              <p className="text-[14px] font-medium text-slate-200">{f.q}</p>
              <p className="mt-1 text-[14px] text-slate-400">{f.a}</p>
            </div>
          ))}
        </section>
      ) : null}
      <button type="button" onClick={onBack} className="mt-6 w-full rounded-2xl border border-line py-3 text-sm font-semibold text-white">
        Назад к карусели
      </button>
    </div>
  );
}

function GuideCatalog({ onOpenCarousel }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-8 pt-2">
      <h2 className="text-xl font-semibold text-white">Как пользоваться WhaleUnion</h2>
      <p className="mt-1 text-[15px] text-slate-400">Краткая карусель и полный список возможностей.</p>
      <button
        type="button"
        onClick={onOpenCarousel}
        className="mt-4 w-full rounded-2xl bg-accent py-3 text-sm font-semibold text-white"
      >
        Пройти карусель снова
      </button>
      {ONBOARDING_INVENTORY.map((block) => (
        <section key={block.section} className="mt-5">
          <h3 className="text-sm font-semibold text-accent-soft">{block.section}</h3>
          <ul className="mt-2 space-y-1 text-[14px] text-slate-300">
            {block.items.map((it) => (
              <li key={it} className="flex gap-2">
                <span className="text-slate-600">·</span>
                <span>{it}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/**
 * @param {{ onDone: () => void, onStartTrade: () => void, mode?: 'carousel'|'guide', preview?: boolean }} props
 */
export default function OceanOnboarding({ onDone, onStartTrade, mode: initialMode = "carousel", preview = false }) {
  const [mode, setMode] = useState(initialMode);
  const [step, setStep] = useState(0);
  const [detailId, setDetailId] = useState(null);
  const touchRef = useRef(null);
  const reduceMotion = useRef(typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

  const slide = ONBOARDING_SLIDES[step];
  const last = step >= ONBOARDING_SLIDES.length - 1;

  useEffect(() => {
    if (mode === "carousel" && !preview) {
      logOnboardingEvent("onboarding_shown");
      logOnboardingEvent("onboarding_step_viewed", { step: 0, slideId: ONBOARDING_SLIDES[0]?.id });
    }
  }, [mode, preview]);

  const finish = useCallback(
    async (skipped) => {
      if (skipped) logOnboardingEvent("onboarding_skipped", { step, slideId: slide?.id });
      else logOnboardingEvent("onboarding_completed", { step, slideId: slide?.id });
      if (!preview) {
        try {
          await completeOnboarding();
        } catch {
          /* offline — всё равно закрываем UI */
        }
      }
      onDone();
    },
    [onDone, preview, step, slide?.id],
  );

  const goNext = () => {
    haptic("light");
    if (last) {
      finish(false);
      onStartTrade();
      return;
    }
    const next = step + 1;
    setStep(next);
    logOnboardingEvent("onboarding_step_viewed", { step: next, slideId: ONBOARDING_SLIDES[next]?.id });
  };

  const openDetail = () => {
    if (!slide?.detailId) return;
    haptic("light");
    logOnboardingEvent("onboarding_more_opened", { topic: slide.detailId, step });
    setDetailId(slide.detailId);
  };

  const onBackFromDetail = useCallback(() => setDetailId(null), []);

  useTelegramBackButton(Boolean(detailId), onBackFromDetail);

  const onTouchStart = (e) => {
    if (detailId || mode !== "carousel") return;
    touchRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e) => {
    if (!touchRef.current || detailId) return;
    const dx = e.changedTouches[0].clientX - touchRef.current.x;
    touchRef.current = null;
    if (Math.abs(dx) < 48) return;
    if (dx < 0 && !last) goNext();
    if (dx > 0 && step > 0) {
      haptic("light");
      setStep(step - 1);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex flex-col bg-[#0B1120] text-slate-100"
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="flex shrink-0 items-center justify-between px-4 py-3">
        <span className="text-[11px] uppercase tracking-[0.18em] text-slate-500">Ваш личный океан</span>
        {mode === "carousel" && !detailId ? (
          <button type="button" className="text-[13px] text-slate-500" onClick={() => finish(true)}>
            Пропустить
          </button>
        ) : (
          <button type="button" className="text-[13px] text-slate-500" onClick={onDone}>
            Закрыть
          </button>
        )}
      </div>

      {detailId ? (
        <DetailView detailId={detailId} onBack={onBackFromDetail} />
      ) : mode === "guide" ? (
        <GuideCatalog
          onOpenCarousel={() => {
            setMode("carousel");
            setStep(0);
          }}
        />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col px-4 pb-4" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <SlideArt id={slide.id} />
          <h1 className="mt-5 text-[21px] font-semibold leading-tight text-white">{slide.title}</h1>
          <p className="mt-3 flex-1 text-[15px] leading-relaxed text-slate-300">{slide.body}</p>
          <button type="button" onClick={openDetail} className="mb-3 self-start text-[14px] font-medium text-accent-soft">
            Подробнее ›
          </button>
          <div className="flex justify-center gap-1.5 py-2">
            {ONBOARDING_SLIDES.map((_, i) => (
              <span key={i} className={`h-1.5 w-1.5 rounded-full ${i === step ? "bg-accent" : "bg-slate-700"}`} />
            ))}
          </div>
          <button
            type="button"
            onClick={goNext}
            className={`w-full rounded-2xl bg-accent py-3.5 text-[15px] font-semibold text-white ${reduceMotion.current ? "" : "transition active:scale-[0.98]"}`}
          >
            {last ? "Начать" : "Далее"}
          </button>
        </div>
      )}
    </div>
  );
}

/** Открыть гид из главной (без сброса флага на сервере). */
export function openGuideFromHome(setter) {
  setter({ open: true, preview: true, mode: "guide" });
}
