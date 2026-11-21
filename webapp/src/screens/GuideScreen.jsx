import { useMemo, useState } from "react";
import { KitScreen, KitTopBar } from "../components/kit/layout";
import { GUIDE_SECTIONS, GUIDE_STORIES } from "../content/guideHelp";
import { openTelegramLink } from "../lib/telegram";

const BOT_USERNAME = import.meta.env.VITE_BOT_USERNAME || "WhaleUniobot";
const TAIL =
  "M114 206 C 112 180 110 156 112 134 C 92 124 62 104 34 64 C 62 74 94 86 114 100 L 120 108 L 126 100 C 146 86 178 74 206 64 C 178 104 148 124 128 134 C 130 156 128 180 126 206 Z";

const ICONS = {
  home: <path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" />,
  assets: (
    <>
      <path d="m12 3 9 5-9 5-9-5z" />
      <path d="m3 13 9 5 9-5" />
    </>
  ),
  trade: <path d="M7 20V4m0 0L3 8m4-4 4 4M17 4v16m0 0 4-4m-4 4-4-4" />,
  chart: (
    <>
      <path d="M3 17l5-5 4 3 8-8" />
      <path d="M15 7h5v5" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3 9 5-9 5-9-5z" />
      <path d="m3 13 9 5 9-5" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.5" />
    </>
  ),
  history: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5M12 7v5l3 2" />
    </>
  ),
  bot: (
    <>
      <rect x="4" y="8" width="16" height="12" rx="3" />
      <path d="M12 4v4M9 13v1M15 13v1" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.6c2 .8 3.2 2.6 3.5 5.4" />
    </>
  ),
  wallet: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="3" />
      <path d="M3 10h18M16 14.5h2" />
    </>
  ),
  bolt: <path d="M13 2 4 14h7l-1 8 9-12h-7z" />,
  shield: (
    <>
      <path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  star: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  chat: <path d="M4 5h16v11H9l-5 4z" />,
};

const STORY_ICON = ["bolt", "wallet", "chart", "target", "shield", "history", "bot", "star"];

function Ic({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name] || ICONS.star}
    </svg>
  );
}

export default function GuideScreen({ onBack, openGuide, openScreen, goTab }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();

  const sections = useMemo(() => {
    if (!needle) return GUIDE_SECTIONS;
    return GUIDE_SECTIONS.map((sec) => ({
      ...sec,
      items: sec.items.filter(
        (it) => it.toLowerCase().includes(needle) || sec.title.toLowerCase().includes(needle),
      ),
    })).filter((sec) => sec.items.length > 0);
  }, [needle]);

  function openSection(sec) {
    if (sec.screen) openScreen?.(sec.screen);
    else if (sec.tab) goTab?.(sec.tab);
  }

  function openStory(slide) {
    openGuide?.({ slide });
  }

  return (
    <KitScreen className="col gap16">
      <KitTopBar title="Справка" onBack={onBack} />

      <section className="card hl col gap12" style={{ padding: 18, overflow: "hidden", position: "relative" }}>
        <svg width="150" height="150" viewBox="0 0 240 240" aria-hidden="true" style={{ position: "absolute", right: -26, top: -18, opacity: 0.5 }}>
          <path d={TAIL} className="s-ac f-acs" strokeWidth="3" fillOpacity=".6" />
        </svg>
        <h1 className="h t28" style={{ maxWidth: 240, lineHeight: 1.12 }}>
          Как пользоваться WhaleUnion
        </h1>
        <p className="lbl t13" style={{ maxWidth: 250 }}>
          Краткое обучение и полный список возможностей.
        </p>
        <button type="button" className="btn btn-pri btn-block" onClick={() => openGuide?.({ slide: 0 })}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 11a8 8 0 0 0-14.6-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5L20 16M20 20v-4h-4" />
          </svg>
          Пройти обучение снова
        </button>
      </section>

      <div className="stories" aria-label="Обучение по темам">
        {GUIDE_STORIES.map((s, k) => (
          <button key={s.label} type="button" className={`story plain${k < 2 ? " seen" : ""}`} onClick={() => openStory(s.slide)}>
            <span className="st-ring">
              <span>
                <Ic name={STORY_ICON[k]} size={20} />
              </span>
            </span>
            {s.label}
          </button>
        ))}
      </div>

      <div className="input" style={{ minHeight: 48 }}>
        <span className="mu">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
        </span>
        <input
          placeholder="Поиск по справке"
          aria-label="Поиск по справке"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {sections.map((sec) => (
        <section key={sec.id} className="card help-sec" style={{ padding: 14 }}>
          <div className="row gap10">
            <span className="tile-ic" style={{ width: 36, height: 36 }}>
              <Ic name={sec.id} />
            </span>
            <h2 className="h t16 grow">{sec.title}</h2>
            <button type="button" className="link-ac t13" onClick={() => openSection(sec)}>
              Открыть
            </button>
          </div>
          <div className="items">
            {sec.items.map((it) => (
              <button key={it} type="button" className="plain" style={{ border: "1px solid var(--bd)", background: "var(--s2)", color: "var(--tx)", fontWeight: 600, fontSize: 13, borderRadius: 10, padding: "7px 11px" }} onClick={() => openSection(sec)}>
                {it}
              </button>
            ))}
          </div>
        </section>
      ))}

      <section className="card row gap12" style={{ padding: 14 }}>
        <span className="tile-ic" style={{ width: 44, height: 44 }}>
          <Ic name="chat" size={20} />
        </span>
        <div className="grow">
          <div className="b">Не нашли ответ?</div>
          <div className="lbl">Поддержка ответит в боте</div>
        </div>
        <button type="button" className="btn btn-pri sm" onClick={() => openTelegramLink(`https://t.me/${BOT_USERNAME}?start=support`)}>
          Написать
        </button>
      </section>
    </KitScreen>
  );
}