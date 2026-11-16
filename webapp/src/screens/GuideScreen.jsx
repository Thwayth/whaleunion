import { KitScreen } from "../components/kit/layout";
import { openTelegramLink } from "../lib/telegram";

const BOT_USERNAME = import.meta.env.VITE_BOT_USERNAME || "WhaleUniobot";

export default function GuideScreen({ onBack, openGuide, openScreen, goTab }) {
  return (
    <KitScreen className="col gap16">
      <header className="between">
        <button type="button" className="ib" aria-label="Назад" onClick={onBack}><span>←</span></button>
        <span className="h t18">Гид и поддержка</span>
        <span style={{ width: 40 }} />
      </header>
      <section className="card hl col gap12">
        <div className="b t16">Поддержка 24/7</div>
        <p className="lbl">Ответим в Telegram</p>
        <button type="button" className="btn btn-pri btn-block" onClick={() => openTelegramLink(`https://t.me/${BOT_USERNAME}?start=support`)}>
          Написать в поддержку
        </button>
      </section>
      <button type="button" className="btn btn-sec btn-block" onClick={() => { onBack?.(); openGuide?.(); }}>
        Пройти обучение снова
      </button>
      <motionLinks goTab={goTab} openScreen={openScreen} />
    </KitScreen>
  );
}

function motionLinks({ goTab, openScreen }) {
  const links = [
    ["usdt", "Кошелёк"],
    ["trade", "Торговля"],
    ["referral", "Рефералы"],
  ];
  return (
    <div className="g2">
      {links.map(([id, t]) => (
        <button key={id} type="button" className="card col gap8 plain" style={{ padding: 14, textAlign: "left" }} onClick={() => (id === "usdt" ? goTab?.("usdt") : goTab?.(id))}>
          <span className="b">{t}</span>
        </button>
      ))}
    </div>
  );
}