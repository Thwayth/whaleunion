import { KitScreen } from "../components/kit/layout";
import { LISTING_TIERS, listingRate } from "../lib/listingRate";
import { usePaper } from "../paper/PaperContext";

export default function TermsScreen({ onBack }) {
  const paper = usePaper();
  const deposited = Number(paper.holdings?.USDT) || 0;
  const rate = listingRate(deposited);
  const adminRate = paper.state?.listingRate;

  return (
    <KitScreen className="col gap12">
      <header className="between">
        <button type="button" className="ib" onClick={onBack} aria-label="Назад">
          ←
        </button>
        <span className="h t18">Условия начисления</span>
        <span style={{ width: 40 }} />
      </header>

      <section className="card col gap8" style={{ padding: 16 }}>
        <h2 className="h t16">Ваша ставка</h2>
        <p className="lbl" style={{ lineHeight: 1.55 }}>
          {adminRate != null
            ? `Для аккаунта назначена ставка ${String(adminRate).replace(".", ",")}% от скрытых листингов.`
            : `По депозиту сейчас ${String(rate).replace(".", ",")}% в месяц (уровни ниже).`}
        </p>
      </section>

      <section className="card col gap8" style={{ padding: 16 }}>
        <h2 className="h t16">Автоматическое участие</h2>
        <p className="lbl" style={{ lineHeight: 1.55 }}>
          Депозит может работать в программе скрытых листингов, пока вы не торгуете вручную. Начисление идёт по фиксированной ставке уровня.
        </p>
      </section>

      <section className="card flush">
        {LISTING_TIERS.map((tier) => (
          <div key={tier.amount} className="li" style={{ padding: "12px 16px", justifyContent: "space-between" }}>
            <span>{tier.amount}</span>
            {tier.rate ? <span className="b ac">{tier.rate}</span> : <span className="lbl t12">{tier.amount}</span>}
          </div>
        ))}
      </section>
    </KitScreen>
  );
}