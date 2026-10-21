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
