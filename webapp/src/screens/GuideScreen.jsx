import { useMemo, useState } from "react";
import { KitScreen } from "../components/kit/layout";
import { GUIDE_SECTIONS, GUIDE_STORIES } from "../content/guideHelp";
import { openTelegramLink } from "../lib/telegram";

const BOT_USERNAME = import.meta.env.VITE_BOT_USERNAME || "WhaleUniobot";
const TAIL =
  "M114 206 C 112 180 110 156 112 134 C 92 124 62 104 34 64 C 62 74 94 86 114 100 L 120 108 L 126 100 C 146 86 178 74 206 64 C 178 104 148 124 128 134 C 130 156 128 180 126 206 Z";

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
      <header className="between">
        <button type="button" className="ib" aria-label="Назад" onClick={onBack}>
          ←
        </button>
        <span className="lbl b" style={{ letterSpacing: ".08em", textTransform: "uppercase" }}>
          Справка
        </span>
        <span style={{ width: 40 }} />
      </header>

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
          Пройти обучение снова
        </button>
      </section>

      <div className="stories" aria-label="Обучение по темам">
        {GUIDE_STORIES.map((s, k) => (
          <button key={s.label} type="button" className={`story plain${k < 2 ? " seen" : ""}`} onClick={() => openStory(s.slide)}>
            <span className="st-ring">
              <span>{s.label.slice(0, 1)}</span>
            </span>
            {s.label}
          </button>
        ))}
      </div>

      <div className="input" style={{ minHeight: 48 }}>
        <span className="mu">⌕</span>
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
            <span className="tile-ic" style={{ width: 34, height: 34 }}>
              ◆
            </span>
            <h2 className="h t16 grow">{sec.title}</h2>
            <button type="button" className="t12 plain ac" onClick={() => openSection(sec)}>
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
          💬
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