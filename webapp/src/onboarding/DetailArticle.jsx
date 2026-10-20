import { useCallback, useState } from "react";
import { ONBOARDING_DETAILS } from "./content/details.js";
import MockScreen from "./MockScreen.jsx";
import SlideHero from "./SlideHero.jsx";
import { useTelegramBackButton } from "../hooks/useTelegramBackButton.js";
import { haptic } from "../lib/telegram";

function FaqItem({ q, a }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-white/5 bg-white/[0.03]">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 px-3 py-3 text-left text-[14px] font-medium text-slate-200"
        onClick={() => {
          haptic("light");
          setOpen((v) => !v);
        }}
        aria-expanded={open}
      >
        <span>{q}</span>
        <span className="shrink-0 text-slate-500">{open ? "−" : "+"}</span>
      </button>
      {open ? <p className="border-t border-white/5 px-3 pb-3 pt-2 text-[14px] leading-relaxed text-slate-400">{a}</p> : null}
    </div>
  );
}

/**
 * @param {{ detailId: string, slideId?: string, onBack: () => void, onAction?: (action: string) => void, reduceMotion?: boolean }} props
 */
export default function DetailArticle({ detailId, slideId, onBack, onAction, reduceMotion }) {
  const d = ONBOARDING_DETAILS[detailId];
  const onBackStable = useCallback(() => onBack(), [onBack]);
  useTelegramBackButton(true, onBackStable);

  if (!d) return null;

  const heroId = slideId || detailId;

  const runCta = () => {
    if (!d.cta?.action) return;
    haptic("medium");
    onAction?.(d.cta.action);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <SlideHero id={heroId} step={detailId} reduceMotion={reduceMotion} />
      <div className="px-4 pb-8 pt-4">
        <h2 className="text-[22px] font-semibold leading-tight text-white">{d.title}</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-slate-300">{d.intro}</p>

        {d.steps?.length ? (
          <section className="mt-6">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-accent-soft">Как пользоваться</h3>
            <ol className="mt-3 space-y-5">
              {d.steps.map((s, i) => (
                <li key={i} className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/20 text-[13px] font-semibold text-accent-soft">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] leading-relaxed text-slate-300">{s.text}</p>
                    {s.mock ? (
                      <div className="mt-3">
                        <MockScreen variant={s.mock} />
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {d.options?.length ? (
          <section className="mt-6">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-accent-soft">Варианты и настройки</h3>
            <ul className="mt-3 space-y-3">
              {d.options.map((o) => (
                <li key={o.name} className="rounded-xl bg-white/[0.04] px-3 py-2.5">
                  <p className="text-[14px] font-semibold text-white">{o.name}</p>
                  <p className="mt-1 text-[14px] leading-relaxed text-slate-400">{o.text}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {d.example ? (
          <section className="mt-6 rounded-2xl border border-accent/20 bg-accent/5 px-4 py-3">
            <h3 className="text-sm font-semibold text-accent-soft">{d.example.title}</h3>
            <ul className="mt-2 space-y-1.5 text-[14px] leading-relaxed text-slate-300">
              {d.example.lines.map((line) => (
                <li key={line} className="flex gap-2">
                  <span className="text-accent-soft">·</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {d.tips?.length ? (
          <section className="mt-6">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400">На что обратить внимание</h3>
            <ul className="mt-3 space-y-2">
              {d.tips.map((t) => (
                <li key={t} className="rounded-xl border border-amber-500/15 bg-amber-500/5 px-3 py-2 text-[14px] leading-relaxed text-slate-300">
                  {t}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {d.faq?.length ? (
          <section className="mt-6 space-y-2">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Вопросы и ответы</h3>
            {d.faq.map((f) => (
              <FaqItem key={f.q} q={f.q} a={f.a} />
            ))}
          </section>
        ) : null}

        <div className="mt-8 flex flex-col gap-2">
          {d.cta ? (
            <button type="button" onClick={runCta} className="w-full rounded-2xl bg-accent py-3.5 text-[15px] font-semibold text-white">
              {d.cta.label}
            </button>
          ) : null}
          <button type="button" onClick={onBackStable} className="w-full rounded-2xl border border-line py-3 text-[15px] font-semibold text-white">
            Понятно
          </button>
        </div>
      </div>
    </div>
  );
}
