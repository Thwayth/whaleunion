import { formatDuration } from "../../lib/simSession";

/**
 * Единый блок статуса бота (главная + экран бота).
 * variant: "chip" — только бейдж; "bar" — полоска как в kit; "home" — бейдж + кнопки.
 */
export default function BotStatus({
  statusKey,
  meta,
  running,
  left = 0,
  balance,
  onOpenBot,
  onDeposit,
  onAutoStart,
  compact = false,
  variant = "home",
}) {
  const chip = meta?.chip || "● ОСТАНОВЛЕН";
  const chipClass = meta?.chipClass || "line";

  if (variant === "chip") {
    return (
      <span className={`chip ${chipClass}`}>
        {running && left > 0 ? `${chip} · ${formatDuration(left)}` : chip}
      </span>
    );
  }

  if (variant === "actions") {
    return (
      <div className="row gap8">
        {statusKey === "running" ? (
          <button type="button" className="btn btn-sec grow plain" onClick={onOpenBot}>
            Остановить / сетап
          </button>
        ) : null}
        {statusKey === "waiting" ? (
          <button type="button" className="btn btn-pri grow" onClick={onOpenBot}>
            Открыть бота
          </button>
        ) : null}
        {statusKey === "stopped" ? (
          <>
            <button type="button" className="btn btn-pri grow" onClick={onAutoStart || onOpenBot}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
              </svg>
              Авто-выбор сетапа
            </button>
            <button type="button" className="btn btn-sec plain" style={{ fontWeight: 700 }} onClick={onOpenBot}>
              Сетапы
            </button>
          </>
        ) : null}
        {statusKey === "no_funds" ? (
          <button type="button" className="btn btn-pri grow" onClick={onDeposit}>
            Пополнить
          </button>
        ) : null}
        {statusKey === "error" ? (
          <button type="button" className="btn btn-sec grow plain" onClick={onOpenBot}>
            Подробнее
          </button>
        ) : null}
      </div>
    );
  }

  if (variant === "bar") {
    return (
      <div className="between" style={{ gap: 12 }}>
        <div>
          <p className="lbl t11" style={{ marginBottom: 4 }}>
            Статус
          </p>
          <p className="b t14">
            {running && left > 0 ? `В работе · ${formatDuration(left)}` : chip.replace("● ", "")}
          </p>
        </div>
        {balance != null ? (
          <div className="r">
            <p className="lbl t11" style={{ marginBottom: 4 }}>
              Доступно
            </p>
            <p className="b t14 num ac">{Number(balance).toFixed(2)} USDT</p>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <>
      <div className="row">
        <span className={`chip ${chipClass}`} style={{ marginLeft: "auto" }}>
          {running && left > 0 ? `${chip} · ${formatDuration(left)}` : chip}
        </span>
      </div>
      {!compact ? (
        <div className="row gap8" style={{ marginTop: 10 }}>
          {statusKey === "running" ? (
            <button type="button" className="btn btn-sec grow plain" onClick={onOpenBot}>
              Остановить / сетап
            </button>
          ) : null}
          {statusKey === "waiting" ? (
            <button type="button" className="btn btn-pri grow" onClick={onOpenBot}>
              Открыть бота
            </button>
          ) : null}
          {statusKey === "stopped" ? (
            <>
              <button type="button" className="btn btn-pri grow" onClick={onAutoStart || onOpenBot}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
                </svg>
                Авто-выбор сетапа
              </button>
              <button type="button" className="btn btn-sec plain" style={{ fontWeight: 700 }} onClick={onOpenBot}>
                Сетапы
              </button>
            </>
          ) : null}
          {statusKey === "no_funds" ? (
            <button type="button" className="btn btn-pri grow" onClick={onDeposit}>
              Пополнить
            </button>
          ) : null}
          {statusKey === "error" ? (
            <button type="button" className="btn btn-sec grow plain" onClick={onOpenBot}>
              Подробнее
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}