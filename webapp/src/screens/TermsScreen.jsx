import { useEffect, useState } from "react";
import { KitScreen, KitTopBar } from "../components/kit/layout";
import { LISTING_STEPS, formatUsd, listingRate, listingStep } from "../lib/listingRate";
import { fetchWhaleListState } from "../lib/whaleListApi";
import { usePaper } from "../paper/PaperContext";
import { haptic } from "../lib/telegram";

const rateStr = (r) => String(r).replace(".", ",");

export default function TermsScreen({ onBack, openScreen }) {
  const paper = usePaper();
  const balance = Number(paper.holdings?.USDT) || 0;
  const [override, setOverride] = useState({ whaleListEnabled: null, listingRate: null });

  useEffect(() => {
    fetchWhaleListState().then(setOverride).catch(() => {});
  }, []);

  const personal = override.listingRate != null;
  const rate = personal ? Number(override.listingRate) : listingRate(balance);
  const step = listingStep(balance);
  const tierIdx = [...LISTING_STEPS].reverse().findIndex((s) => balance >= s.amount);
  const current = tierIdx === -1 ? -1 : LISTING_STEPS.length - 1 - tierIdx;

  return (
    <KitScreen className="col gap14">
      <KitTopBar title="Условия начисления" onBack={onBack} />

      <section className="card hl col gap12" style={{ padding: 20 }}>
        <span className="lbl t14">{personal ? "Персональная ставка" : "Ваш уровень"}</span>
        <div className="row" style={{ alignItems: "baseline", gap: 10 }}>
          <span className="h num ac" style={{ fontSize: 52, lineHeight: 1 }}>
            {rateStr(rate)}%
          </span>
          <span className="lbl t16 b">в месяц</span>
        </div>
        {!personal ? (
          <>
            <div className="bar">
              <i style={{ width: `${Math.min(100, Math.max(0, step.progress * 100))}%` }} />
            </div>
            <div className="between t13 num">
              <span className="lbl">Баланс {formatUsd(balance)}{" "}$</span>
              <span className="b">
                до {rateStr(step.nextRate)}% — ещё {formatUsd(step.left)}
                {" "}$
              </span>
            </div>
            <button
              type="button"
              className="btn btn-pri lg btn-block"
              onClick={() => {
                haptic("light");
                openScreen?.("usdt");
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Пополнить на {formatUsd(step.left)}
              {" "}$
            </button>
          </>
        ) : (
          <p className="lbl t14">Ставку для вашего аккаунта назначил администратор — она действует вместо уровней ниже.</p>
        )}
      </section>

      <section className="card flush divide">
        <div className="tier-row">
          <div className="grow">
            <div className="b t16">Старт</div>
            <div className="lbl t13">до {formatUsd(LISTING_STEPS[0].amount)} $</div>
          </div>
          <span className="h t20">—</span>
        </div>
        {LISTING_STEPS.map((s, i) => (
          <div key={s.amount} className="tier-row">
            <div className="grow">
              <div className="row gap8">
                <span className="b t16">Уровень {i + 1}</span>
                {!personal && i === current ? <span className="chip ac">Вы здесь</span> : null}
              </div>
              <div className="lbl t13">от {formatUsd(s.amount)} $</div>
            </div>
            <span className={`h t20 num${!personal && i === current ? " ac" : ""}`}>{rateStr(s.rate)}% / мес</span>
          </div>
        ))}
        <div className="tier-row">
          <span className="lbl t13">Дальше +1% за каждые 5 000 $ сверх 10 000 $</span>
        </div>
      </section>

      <section className="card col gap12" style={{ padding: 20 }}>
        <h2 className="h t20">Как начисляется</h2>
        <div className="how-row">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          <p>Каждый час на баланс кошелька USDT — по 1/720 месячной ставки.</p>
        </div>
        <div className="how-row">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M19 5 5 19" />
            <circle cx="7" cy="7" r="2.2" />
            <circle cx="17" cy="17" r="2.2" />
          </svg>
          <p>Процент считается от текущего баланса: пополнили — ставка растёт сразу.</p>
        </div>
        <div className="how-row">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5M12 8h.01" />
          </svg>
          <p>
            Начисление работает, пока включён WhaleList в «Активах».
            {override.whaleListEnabled === false ? " Сейчас он выключен." : ""}
          </p>
        </div>
      </section>
    </KitScreen>
  );
}
