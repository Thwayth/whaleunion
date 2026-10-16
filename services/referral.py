"""Referral service: codes, attribution, qualification, rewards."""
from __future__ import annotations

import hashlib
import os
import secrets
from decimal import Decimal

from services.wallet import pool


def _cfg(key: str, default: str) -> str:
    return os.getenv(f"REFERRAL_{key.upper()}", default)


async def get_config() -> dict:
    async with (await pool()).acquire() as c:
        rows = await c.fetch("select key, value from referral.config")
    return {r["key"]: r["value"] for r in rows}


async def ensure_code(tg_id: int) -> str:
    async with (await pool()).acquire() as c:
        row = await c.fetchrow("select code from referral.codes where telegram_id = $1", tg_id)
        if row:
            return row["code"]
        code = secrets.token_urlsafe(8).replace("-", "").replace("_", "")[:8].upper()
        await c.execute(
            "insert into referral.codes (telegram_id, code) values ($1, $2) on conflict do nothing",
            tg_id, code,
        )
        row = await c.fetchrow("select code from referral.codes where telegram_id = $1", tg_id)
        return row["code"]


async def attribute(referee_id: int, code: str, source: str | None = None) -> dict | None:
    """Bind referee to referrer. Returns attribution or None if already bound / invalid."""
    if not code:
        return None
    async with (await pool()).acquire() as c:
        ref = await c.fetchrow("select telegram_id from referral.codes where code = $1", code.upper())
        if not ref or int(ref["telegram_id"]) == referee_id:
            return None
        existing = await c.fetchrow("select * from referral.attributions where referee_id = $1", referee_id)
        if existing:
            return dict(existing)
        row = await c.fetchrow(
            "insert into referral.attributions (referee_id, referrer_id, code, source) "
            "values ($1, $2, $3, $4) returning *",
            referee_id, int(ref["telegram_id"]), code.upper(), source,
        )
        return dict(row)


async def check_qualification(referee_id: int) -> dict | None:
    """If referee has first real deposit >= min and program enabled, qualify and credit."""
    cfg = await get_config()
    if cfg.get("enabled", "false").lower() != "true":
        return None
    min_dep = Decimal(cfg.get("min_deposit_usdt", "10"))
    reward = Decimal(cfg.get("reward_usdt", "20"))
    cap = Decimal(cfg.get("lifetime_cap_usdt", "500"))

    async with (await pool()).acquire() as c:
        attr = await c.fetchrow(
            "select * from referral.attributions where referee_id = $1 and status not in ('qualified','rejected')",
            referee_id,
        )
        if not attr:
            return None
        dep = await c.fetchval(
            "select coalesce(sum(amount), 0) from wallet.deposits where telegram_id = $1 and status = 'credited'",
            referee_id,
        )
        if Decimal(dep or 0) < min_dep:
            return None
        # anti-fraud: same person
        if int(attr["referrer_id"]) == referee_id:
            await c.execute(
                "update referral.attributions set status = 'rejected', rejected_reason = 'self' where id = $1",
                attr["id"],
            )
            return None
        credited = await c.fetchval("select referral.lifetime_credited($1)", int(attr["referrer_id"]))
        if Decimal(credited or 0) + reward > cap:
            return None
        # credit
        key = hashlib.sha256(f"ref:{attr['id']}".encode()).hexdigest()
        await c.execute(
            "update referral.attributions set status = 'qualified', qualified_at = now(), first_deposit_at = now() where id = $1",
            attr["id"],
        )
        rw = await c.fetchrow(
            "insert into referral.rewards (attribution_id, referrer_id, amount, status, idempotency_key, credited_at) "
            "values ($1, $2, $3, 'credited', $4, now()) returning *",
            attr["id"], int(attr["referrer_id"]), reward, key,
        )
        await c.execute(
            "insert into referral.ledger (telegram_id, kind, amount, reward_id, idempotency_key) "
            "values ($1, 'reward_credit', $2, $3, $4)",
            int(attr["referrer_id"]), reward, rw["id"], key,
        )
        rw_row = dict(rw)
    from services.paper_sync import credit_usdt

    await credit_usdt(int(attr["referrer_id"]), reward, f"referral:{rw_row['id']}")
    return rw_row


async def stats(tg_id: int) -> dict:
    async with (await pool()).acquire() as c:
        code = await ensure_code(tg_id)
        total = await c.fetchval("select count(*) from referral.attributions where referrer_id = $1", tg_id)
        qualified = await c.fetchval(
            "select count(*) from referral.attributions where referrer_id = $1 and status = 'qualified'", tg_id
        )
        pending = await c.fetchval(
            "select count(*) from referral.attributions where referrer_id = $1 and status not in ('qualified','rejected')", tg_id
        )
        earned = await c.fetchval("select referral.lifetime_credited($1)", tg_id)
        available = await c.fetchval("select referral.available_balance($1)", tg_id)
        cfg = await get_config()
        cap = Decimal(cfg.get("lifetime_cap_usdt", "500"))
        return {
            "code": code,
            "link": f"https://t.me/WhaleUniobot?start=ref_{code}",
            "invited": int(total or 0),
            "qualified": int(qualified or 0),
            "pending": int(pending or 0),
            "earned": str(earned or 0),
            "available": str(available or 0),
            "cap": str(cap),
            "remaining": str(max(Decimal(0), cap - Decimal(earned or 0))),
        }
