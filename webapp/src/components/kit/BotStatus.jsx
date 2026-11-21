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
              style={{ whiteSpace: "nowrap", padding: "0 12px" }}
              disabled={loading || statusKey === "waiting"}
              onClick={onAutoStart || onOpenBot}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
              </svg>
              Авто-выбор сетапа
            </button>
            <button type="button" className="btn btn-sec plain" style={{ fontWeight: 700, padding: "0 16px" }} onClick={onOpenBot}>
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
    const label = running && left > 0 ? `В работе · ${formatDuration(left)}` : chip.replace("● ", "");
    return (
      <div className="row" style={{ gap: 12 }}>
        <span className="tile-ic" style={{ width: 48, height: 48 }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="4" y="8" width="16" height="12" rx="3" />
            <path d="M12 4v4M9 13v1M15 13v1M9 17h6" />
          </svg>
        </span>
        <div className="grow">
          <p className="lbl t13">Статус</p>
          <p className="b t16">{label.charAt(0).toUpperCase() + label.slice(1).toLowerCase()}</p>
        </div>
        {balance != null ? (
          <div className="r">
            <p className="lbl t13">Доступно</p>
            <p className="h t18 num ac">
              {Number(balance).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT
            </p>
          </div>
        ) : null}
      </div>
    );
  }

  return null;
}