import { formatDuration } from "../../lib/simSession";

export default function BotStatus({
  statusKey,
  meta,
  running,
  left = 0,
  balance,
  onOpenBot,
  onDeposit,
  onAutoStart,
  variant = "home",
  loading = false,
}) {
  const chip = meta?.chip || "● ОСТАНОВЛЕН";
  const chipClass = meta?.chipClass || "line";

  if (loading) {
    if (variant === "chip") {
      return <span className="sk inline-block h-6 w-[7.5rem] rounded-full" aria-busy="true" aria-label="Статус бота" />;
    }
    if (variant === "actions") {
      return (
        <div className="col gap8">
          <span className="sk block h-12 w-full rounded-2xl" aria-busy="true" />
          <span className="sk block h-11 w-28 rounded-xl" aria-busy="true" />
        </div>
      );
    }
    if (variant === "bar") {
      return (
        <div className="between" style={{ gap: 12 }}>
          <div className="col gap6 grow">
            <span className="sk h-3 w-12 rounded" />
            <span className="sk h-4 w-24 rounded" />
          </div>
          <div className="col gap6">
            <span className="sk h-3 w-14 rounded" />
            <span className="sk h-4 w-20 rounded" />
          </div>
        </div>
      );
    }
  }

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
          <>
            <button type="button" className="btn btn-pri grow" disabled title="Дождитесь завершения сессии">
              Авто-выбор недоступен
            </button>
            <button type="button" className="btn btn-sec plain" style={{ fontWeight: 700 }} onClick={onOpenBot}>
              Сетапы
            </button>
          </>
        ) : null}
        {statusKey === "stopped" ? (
          <>
            <button
              type="button"
              className="btn btn-pri grow"
              disabled={loading || statusKey === "waiting"}
              onClick={onAutoStart || onOpenBot}
            >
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

  return null;
}