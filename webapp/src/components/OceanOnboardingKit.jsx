import { useCallback, useEffect, useState } from "react";
import { ONBOARDING_SLIDES } from "../onboarding/content/slides.js";
import { completeOnboarding, logOnboardingEvent } from "../lib/onboardingApi.js";
import { haptic } from "../lib/telegram";

const N = 8;
const TAIL =
  "M114 206 C 112 180 110 156 112 134 C 92 124 62 104 34 64 C 62 74 94 86 114 100 L 120 108 L 126 100 C 146 86 178 74 206 64 C 178 104 148 124 128 134 C 130 156 128 180 126 206 Z";

function Bubbles() {
  const spec = [
    [8, 10, 0],
    [22, 6, 2.2],
    [37, 14, 4.1],
    [55, 8, 1.1],
    [68, 12, 3.3],
    [82, 7, 5.2],
    [92, 10, 0.7],
  ];
  return spec.map(([l, s, d]) => (
    <span
      key={`${l}-${d}`}
      className="bub"
      aria-hidden="true"
      style={{ left: `${l}%`, width: `${s}px`, height: `${s}px`, animationDelay: `${d}s` }}
    />
  ));
}

function ObBars({ i }) {
  return (
    <div className="ob-bars" aria-hidden="true">
      {Array.from({ length: N }, (_, k) => {
        const cls = k < i ? "done" : k === i ? "cur" : "";
        return (
          <i key={k} className={cls}>
            {k === i ? <span /> : null}
          </i>
        );
      })}
    </div>
  );
}

function CandleBars({ n = 9, h = 90 }) {
  const hs = [
    [40, 10, 1],
    [55, 14, 1],
    [35, 30, 0],
    [62, 20, 1],
    [48, 36, 0],
    [70, 26, 1],
    [80, 30, 1],
    [52, 52, 0],
    [66, 44, 1],
  ];
  return (
    <div aria-hidden="true" style={{ display: "flex", alignItems: "flex-end", gap: 6, height: h }}>
      {hs.slice(0, n).map(([hh, off, up], k) => (
        <i
          key={k}
          style={{
            display: "block",
            width: 14,
            height: (hh * h) / 130,
            marginBottom: (off * h) / 130,
            borderRadius: 2,
            background: up ? "var(--up)" : "var(--dn)",
            transformOrigin: "bottom",
            animation: "ob-grow 5s ease-in-out infinite",
            animationDelay: `${k * 0.08}s`,
          }}
        />
      ))}
    </div>
  );
}

function StageArt({ step }) {
  switch (step) {
    case 0:
      return (
        <div className="center">
          <div style={{ position: "relative", width: 240, height: 240 }}>
            <svg className="a-float" width="240" height="240" viewBox="0 0 240 240" aria-hidden="true" style={{ position: "absolute", inset: 0 }}>
              <path d={TAIL} pathLength="1" className="draw s-ac f-acs" strokeWidth="3" strokeLinejoin="round" />
              <path
                d="M14 214 Q 44 204 74 214 T 134 214 T 194 214 T 254 214"
                fill="none"
                className="s-ac flow"
                strokeWidth="2"
                opacity=".5"
              />
            </svg>
          </div>
        </div>
      );
    case 1:
      return (
        <div className="ob-mini a-float" style={{ position: "absolute", left: 44, right: 44, top: 96 }}>
          <div className="between">
            <span className="lbl">Общий баланс</span>
            <span className="chip up">▲ 0,35%</span>
          </div>
          <div className="h num" style={{ fontSize: 28, marginTop: 6 }}>
            3 412<span className="mu" style={{ fontSize: 18 }}>,46</span> <span className="mu t12">USDT</span>
          </div>
          <div className="bar" style={{ marginTop: 10, height: 6 }}>
            <i style={{ width: "47%" }} />
          </div>
        </div>
      );
    case 2:
      return (
        <div className="ob-mini" style={{ position: "absolute", left: 22, right: 22, top: 28 }}>
          <div className="between">
            <span className="b">BTC/USDT</span>
            <span className="num xb dn">64 045,6</span>
          </div>
          <div style={{ marginTop: 12, position: "relative" }}>
            <CandleBars />
          </div>
        </div>
      );
    case 3:
      return (
        <>
          <div className="g2" style={{ position: "absolute", left: 24, right: 24, top: 30, gap: 10 }}>
            <span className="btn btn-long">
              <span className="t16">Лонг</span>
            </span>
            <span className="btn btn-short">
              <span className="t16">Шорт</span>
            </span>
          </div>
          <div
            className="ob-mini"
            style={{
              position: "absolute",
              left: 14,
              right: 14,
              bottom: -1,
              borderRadius: "22px 22px 0 0",
              padding: "10px 16px 18px",
              animation: "ob-sheet 6s ease-in-out infinite",
            }}
          >
            <div className="grabber" style={{ margin: "0 auto 10px" }} />
            <div className="between t13" style={{ marginTop: 12 }}>
              <span className="mu">Сумма</span>
              <span className="num b">500 USDT</span>
            </div>
            <span className="btn btn-long btn-block" style={{ minHeight: 44, marginTop: 12 }}>
              Открыть
            </span>
          </div>
        </>
      );
    case 4:
      return (
        <svg width="100%" height="380" viewBox="0 0 358 380" preserveAspectRatio="none" aria-hidden="true" style={{ position: "absolute", inset: 0 }}>
          <line x1="0" x2="358" y1="80" y2="80" className="s-up" strokeDasharray="6 5" strokeWidth="1.5" />
          <line x1="0" x2="358" y1="240" y2="240" className="s-dn" strokeDasharray="6 5" strokeWidth="1.5" />
          <path
            d="M0 190 C 40 170 60 200 90 176 S 140 130 170 150 S 220 210 250 190 S 300 120 358 110"
            pathLength="1"
            fill="none"
            className="draw s-ac"
            strokeWidth="2.5"
          />
        </svg>
      );
    case 5:
      return (
        <div className="ob-mini a-float" style={{ position: "absolute", left: 20, right: 20, top: 40 }}>
          <div className="row gap8" style={{ marginTop: 12 }}>
            <span className="b">BTCUSDT</span>
            <span className="chip dn">SHORT 20×</span>
          </div>
          <div className="h num up" style={{ fontSize: 26, marginTop: 10 }}>
            +5,68
          </div>
        </div>
      );
    case 6:
      return (
        <span className="btn btn-pri shimmer" style={{ position: "absolute", left: 40, right: 40, bottom: 30 }}>
          Авто-выбор сетапа
        </span>
      );
    default:
      return (
        <div className="g2" style={{ position: "absolute", left: 20, right: 20, top: "50%", transform: "translateY(-50%)", gap: 10 }}>
          {["Рефералы", "Поддержка", "Алерты", "Меню ↓"].map((t) => (
            <div key={t} className="ob-mini a-pop" style={{ padding: 14 }}>
              <div className="b">{t}</div>
            </div>
          ))}
        </div>
      );
  }
}

/**
 * UI v2 onboarding — 8 slides, CSS/SVG only (эталон WhaleUnion-UI).
 */
export default function OceanOnboardingKit({
  onDone,
  onStartTrade,
  preview = false,
  initialStep = 0,
  mode = "carousel",
}) {
  const [step, setStep] = useState(initialStep);
  const slide = ONBOARDING_SLIDES[step];
  const last = step >= N - 1;

  useEffect(() => {
    if (!preview && mode === "carousel") {
      logOnboardingEvent("onboarding_shown");
      logOnboardingEvent("onboarding_step_viewed", { step: initialStep, slideId: ONBOARDING_SLIDES[initialStep]?.id });
    }
  }, [initialStep, mode, preview]);

  const finish = useCallback(
    async (skipped) => {
      if (skipped) logOnboardingEvent("onboarding_skipped", { step, slideId: slide?.id });
      else logOnboardingEvent("onboarding_completed", { step, slideId: slide?.id });
      if (!preview) {
        try {
          await completeOnboarding({ variant: "v2" });
        } catch {
          /* offline */
        }
      }
      onDone();
    },
    [onDone, preview, slide?.id, step],
  );

  const goNext = () => {
    haptic("light");
    if (last) {
      finish(false);
      onStartTrade?.();
      return;
    }
    const next = step + 1;
    setStep(next);
    logOnboardingEvent("onboarding_step_viewed", { step: next, slideId: ONBOARDING_SLIDES[next]?.id });
  };

  if (mode === "guide") {
    return (
      <div
        className="fixed inset-0 z-[95] overflow-y-auto bg-[var(--bg)] px-4 pb-8 pt-[env(safe-area-inset-top)] text-[var(--tx)]"
      >
        <div className="between" style={{ marginBottom: 12 }}>
          <span className="lbl b" style={{ letterSpacing: ".08em", textTransform: "uppercase" }}>
            Справка
          </span>
          <button type="button" className="ob-skip" onClick={onDone}>
            Закрыть
          </button>
        </div>
        <p className="lbl">Выберите слайд в разделе «Гид» или нажмите «Далее» в карусели.</p>
        <button type="button" className="btn btn-pri btn-block" style={{ marginTop: 16 }} onClick={() => setStep(0)}>
          Открыть обучение
        </button>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[95] bg-[var(--bg)] text-[var(--tx)]"
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="onb">
        <ObBars i={step} />
        <div className="ob-top">
          <span className="ob-kicker">Ваш личный океан</span>
          <button type="button" className="ob-skip" onClick={() => finish(true)}>
            Пропустить
          </button>
        </div>
        <div className="ob-slide active" style={{ flexDirection: "column", gap: 14 }}>
          <div className="ob-stage">
            {Bubbles()}
            <StageArt step={step} />
            {step === 0 ? (
              <div style={{ position: "absolute", left: 0, right: 0, bottom: 18, display: "flex", justifyContent: "center" }}>
                <span className="chip ac" style={{ fontSize: 12, padding: "6px 12px" }}>
                  Ваш кошелёк · Ваш кит · Ваши правила
                </span>
              </div>
            ) : null}
          </div>
          <div>
            <div className="ob-num num">
              {String(step + 1).padStart(2, "0")} / {String(N).padStart(2, "0")}
            </div>
            <h1 className="ob-title">{slide.title}</h1>
            <p className="ob-text">{slide.body}</p>
          </div>
        </div>
        <div className="ob-foot">
          <button type="button" className="btn btn-pri lg btn-block" onClick={goNext}>
            {last ? "Начать" : "Далее"}
          </button>
        </div>
      </div>
    </div>
  );
}