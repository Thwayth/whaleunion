import { LogoMark } from "./kit/layout";

/** Загрузочный экран kit (#splash). */
export default function Splash({ progress = 62 }) {
  return (
    <div className="fixed inset-0 z-[100]" style={{ background: "var(--bg)", color: "var(--tx)" }}>
      <div
        className="screen no-nav"
        style={{
          minHeight: "100dvh",
          justifyContent: "space-between",
          paddingTop: 24,
          margin: 0,
          maxWidth: "28rem",
          marginLeft: "auto",
          marginRight: "auto",
        }}
      >
        <div className="row">
          <div className="sk" style={{ width: 40, height: 40, borderRadius: 12 }} />
          <div className="grow col gap6">
            <div className="sk" style={{ width: 120, height: 14 }} />
            <div className="sk" style={{ width: 80, height: 10 }} />
          </div>
          <div className="sk" style={{ width: 44, height: 44, borderRadius: "50%" }} />
        </div>

        <div className="col" style={{ alignItems: "center", gap: 18, textAlign: "center" }}>
          <LogoMark size={96} />
          <div>
            <div className="h" style={{ fontSize: 30 }}>
              WhaleUnion
            </div>
            <div className="lbl t13" style={{ marginTop: 6, letterSpacing: ".14em", textTransform: "uppercase" }}>
              Institutional exchange
            </div>
          </div>
          <div className="bar" style={{ width: 160, height: 4 }}>
            <i style={{ width: `${Math.min(100, progress)}%` }} />
          </div>
          <div className="lbl">Подключаемся к рынку…</div>
        </div>

        <div className="col gap10">
          <div className="sk" style={{ height: 180, borderRadius: 20 }} />
          <div className="g2">
            <div className="sk" style={{ height: 76, borderRadius: 20 }} />
            <div className="sk" style={{ height: 76, borderRadius: 20 }} />
          </div>
          <div className="lbl" style={{ textAlign: "center", marginTop: 8 }}>
            Единый депозит · Терминал · Торговый бот
          </div>
        </div>
      </div>
    </div>
  );
}