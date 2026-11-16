"""Хранение проливов в Postgres (видны всем инстансам API)."""
import json
import time

from .prices import SPIKES


async def persist_spike(pool, spike: dict) -> None:
    asset = spike["asset"]
    await pool.execute(
        """
        INSERT INTO wu.price_spikes (asset, payload, until_ms)
        VALUES ($1, $2::jsonb, $3)
        ON CONFLICT (asset) DO UPDATE
        SET payload = EXCLUDED.payload, until_ms = EXCLUDED.until_ms
        """,
        asset,
        json.dumps(spike),
        int(spike["until"]),
    )
    SPIKES[asset] = spike
    await record_spike_wick(pool, spike)


async def record_spike_wick(pool, spike: dict) -> None:
    asset = str(spike["asset"]).upper()
    peak = float(spike["to"])
    started = int(spike.get("startedAt") or spike["until"] - int(spike.get("durationMs") or 700))
    from_px = spike.get("fromPrice")
    from_f = float(from_px) if from_px is not None else None
    await pool.execute(
        """
        INSERT INTO wu.spike_wicks (asset, started_at_ms, peak_price, from_price)
        VALUES ($1, $2, $3, $4)
        """,
        asset,
        started,
        peak,
        from_f,
    )
    await pool.execute(
        "DELETE FROM wu.spike_wicks WHERE started_at_ms < $1",
        int(time.time() * 1000) - 90 * 86400 * 1000,
    )


async def fetch_spike_wicks(pool, lookback_ms: int = 30 * 86400 * 1000, limit: int = 500) -> list[dict]:
    since = int(time.time() * 1000) - lookback_ms
    rows = await pool.fetch(
        """
        SELECT asset, started_at_ms, peak_price, from_price
        FROM wu.spike_wicks
        WHERE started_at_ms >= $1
        ORDER BY started_at_ms DESC
        LIMIT $2
        """,
        since,
        limit,
    )
    out = []
    for r in rows:
        out.append(
            {
                "asset": r["asset"],
                "startedAt": int(r["started_at_ms"]),
                "peak": float(r["peak_price"]),
                "fromPrice": float(r["from_price"]) if r["from_price"] is not None else None,
            }
        )
    return out


async def sync_active_spikes(pool, now_ms: float | None = None) -> dict:
    now = time.time() * 1000 if now_ms is None else now_ms
    rows = await pool.fetch(
        "SELECT asset, payload FROM wu.price_spikes WHERE until_ms > $1",
        int(now),
    )
    live: dict = {}
    for row in rows:
        payload = row["payload"]
        if isinstance(payload, str):
            payload = json.loads(payload)
        asset = row["asset"]
        live[asset] = payload
        SPIKES[asset] = payload
    for key in list(SPIKES.keys()):
        if SPIKES[key]["until"] <= now:
            SPIKES.pop(key, None)
    await pool.execute("DELETE FROM wu.price_spikes WHERE until_ms <= $1", int(now))
    return live
