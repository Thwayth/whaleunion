"""Referral API for Mini App."""
from fastapi import APIRouter, Depends, Header, HTTPException

from services import referral
from wu_api.auth import AuthError, verify_init_data
from wu_api.config import settings

router = APIRouter()


def telegram_id(authorization: str | None = Header(default=None)) -> int:
    if not authorization or not authorization.startswith("tma "):
        raise HTTPException(401, "Требуется авторизация Telegram")
    try:
        return verify_init_data(authorization[4:], settings.bot_token, settings.init_data_max_age).id
    except AuthError as e:
        raise HTTPException(401, f"Недействительные данные Telegram: {e}")


@router.get("/api/referral")
async def referral_stats(tg: int = Depends(telegram_id)):
    return await referral.stats(tg)


@router.post("/api/referral/attribute")
async def attribute(code: str, tg: int = Depends(telegram_id)):
    row = await referral.attribute(tg, code)
    if not row:
        raise HTTPException(400, "Неверный код или уже привязан")
    return {"ok": True, "referrer_id": row["referrer_id"]}


@router.post("/api/referral/check")
async def check(tg: int = Depends(telegram_id)):
    rw = await referral.check_qualification(tg)
    return {"qualified": bool(rw), "reward": str(rw["amount"]) if rw else None}


@router.post("/api/referral/ambassador")
async def ambassador(tg: int = Depends(telegram_id)):
    async with (await referral.pool()).acquire() as c:
        await c.execute(
            "insert into referral.ambassador_apps (telegram_id) values ($1) "
            "on conflict do nothing",
            tg,
        )
    return {"ok": True, "status": "applied"}
