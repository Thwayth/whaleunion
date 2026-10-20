import { useCallback, useEffect, useRef, useState } from "react";
import DetailArticle from "../onboarding/DetailArticle.jsx";
import SlideHero from "../onboarding/SlideHero.jsx";
import {
  ONBOARDING_INVENTORY,
  ONBOARDING_SLIDES,
} from "../onboarding/content/index.js";
import { completeOnboarding, logOnboardingEvent } from "../lib/onboardingApi.js";
import { haptic } from "../lib/telegram";
import { useTelegramBackButton } from "../hooks/useTelegramBackButton.js";

function GuideCatalog({ onOpenCarousel }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-8 pt-2">
      <h2 className="text-xl font-semibold text-white">Как пользоваться WhaleUnion</h2>
      <p className="mt-1 text-[15px] text-slate-400">Краткое обучение и полный список возможностей.</p>
      <button
        type="button"
        onClick={onOpenCarousel}
        className="mt-4 w-full rounded-2xl bg-accent py-3 text-sm font-semibold text-white"
      >
        Пройти обучение снова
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
 * @param {{
 *   onDone: () => void,
 *   onStartTrade: () => void,
 *   onStartDemo?: () => void,
 *   onOpenWallet?: () => void,
 *   onGoHome?: () => void,
 *   mode?: 'carousel'|'guide',
 *   preview?: boolean
 * }} props
 */
export default function OceanOnboarding({
  onDone,
  onStartTrade,
  onStartDemo,
  onOpenWallet,
  onGoHome,
  mode: initialMode = "carousel",
  preview = false,
}) {
  const [mode, setMode] = useState(initialMode);
  const [step, setStep] = useState(0);
  const [detailId, setDetailId] = useState(null);
  const touchRef = useRef(null);
  const reduceMotion = useRef(
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
  );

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
          /* offline */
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

  const handleDetailAction = useCallback(
    (action) => {
      setDetailId(null);
      if (action === "trade") onStartTrade();
      else if (action === "demo") (onStartDemo || onStartTrade)();
      else if (action === "wallet") (onOpenWallet || onDone)();
      else if (action === "home") (onGoHome || onDone)();
    },
    [onDone, onGoHome, onOpenWallet, onStartDemo, onStartTrade],
  );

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

  const headerLabel =
    mode === "carousel" && !detailId ? (
      <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500">Ваш личный океан</span>
    ) : detailId ? (
      "Подробнее"
    ) : (
      "Справка"
    );

  return (
    <div
      className="fixed inset-0 z-[95] flex flex-col text-slate-100"
      style={{
        backgroundColor: "#0a0e17",
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      <div className="flex shrink-0 items-center justify-between px-4 py-3">
        <span className="text-[13px] font-medium tracking-wide text-slate-400">{headerLabel}</span>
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
        <DetailArticle
          detailId={detailId}
          slideId={slide?.id}
          onBack={onBackFromDetail}
          onAction={handleDetailAction}
          reduceMotion={reduceMotion.current}
        />
      ) : mode === "guide" ? (
        <GuideCatalog
          onOpenCarousel={() => {
            setMode("carousel");
            setStep(0);
          }}
        />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-5" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <SlideHero id={slide.id} step={step} reduceMotion={reduceMotion.current} />
          <div className="flex min-h-0 flex-1 flex-col px-4 pt-4">
            <h1 className="text-[20px] font-semibold leading-snug text-white">{slide.title}</h1>
            <p className="mt-3 flex-1 text-[15px] leading-relaxed text-slate-300/95">{slide.body}</p>
            <div className="flex justify-center gap-2 py-4">
              {ONBOARDING_SLIDES.map((_, i) => (
                <span
                  key={i}
                  className={`h-2 w-2 rounded-full transition-colors ${i === step ? "bg-accent shadow-[0_0_8px_rgba(59,130,246,0.6)]" : "bg-slate-600/80"}`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={goNext}
              className={`w-full rounded-2xl bg-accent py-3.5 text-[15px] font-semibold text-white shadow-lg shadow-accent/20 ${reduceMotion.current ? "" : "transition active:scale-[0.98]"}`}
            >
              {last ? "Начать" : "Далее"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Открыть гид из главной (без сброса флага на сервере). */
export function openGuideFromHome(setter) {
  setter({ open: true, preview: true, mode: "guide" });
}
