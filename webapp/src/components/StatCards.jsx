import { useEffect, useState } from "react";
import { duration } from "../lib/format";
import { IconActivity, IconClock, IconLayers } from "./Icons";

/** Таймер сессии: сколько открыто приложение. */
function useSessionTimer() {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => setSec(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  return sec;
}

function Stat({ icon: Icon, label, value, delay }) {
  return (
    <div
      className="wu-card wu-press px-3 py-3.5 animate-fade-up"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="grid h-8 w-8 place-items-center rounded-lg bg-accent/10 text-accent-soft">
        <Icon size={17} />
      </div>
      <div className="mt-3 text-lg font-semibold leading-none text-white">{value}</div>
      <div className="mt-1.5 text-[11px] leading-tight text-slate-400">{label}</div>
    </div>
  );
}

/** Три мини-карточки: открытые позиции / сделки сегодня / время сессии. */
export default function StatCards({ openPositions, tradesToday }) {
  const session = useSessionTimer();
  return (
    <section className="grid grid-cols-3 gap-2.5">
      <Stat icon={IconLayers} label="Открытые позиции" value={openPositions} delay={120} />
      <Stat icon={IconActivity} label="Сделок сегодня" value={tradesToday} delay={160} />
      <Stat icon={IconClock} label="Время сессии" value={duration(session)} delay={200} />
    </section>
  );
}
