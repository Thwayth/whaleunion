"""
WhaleUnion Core API (FastAPI).

Все маршруты /api/* требуют заголовок Authorization:
  tma <Telegram initData>  — Mini App;
  web <токен сессии>       — сайт, после входа через POST /api/auth/telegram.
Подпись проверяется на сервере; Telegram ID берётся только из проверенных данных.
Мутации требуют заголовок  Idempotency-Key  (8–100 символов, рекомендуется UUID).
Деньги в запросах и ответах — строки.
"""
import asyncio
import json
import logging
import os
import re
import time
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Literal

from fastapi import Body, Depends, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .auth import AuthError, issue_session, user_from_authorization, verify_login_widget
from .config import settings
from .core import PaperExecutionProvider, ProviderUnavailable
from .db import CoreError, create_pool
from . import activity as activity_log
from . import mexc
from .balance_snapshots import fetch_balance_history, snapshot_all_paper_accounts, snapshot_stats
from .bot_pool import generate_setups, market_pool_from_payload, paper_equity, paper_usdt_available
from .prices import SPIKES, set_spike
from .spike_store import fetch_spike_wicks, persist_spike, sync_active_spikes
from .triggers import run_during_spike, trigger_loop

log = logging.getLogger("wu_api")

_ONBOARDING_CUR_VERSION = 5
_ONBOARDING_V2_CUR_VERSION = 1

_MONEY = re.compile(r"^\d{1,20}(\.\d{1,18})?$")
_ASSET = re.compile(r"^[A-Z0-9]{2,12}$")
_INSTRUMENT = re.compile(r"^[A-Z0-9]{2,16}-USDT(-PERP)?$")
_KEY = re.compile(r"^[A-Za-z0-9:_\-]{8,100}$")
_BOT_SESSION_ID = re.compile(r"^[A-Za-z0-9:_\-]{8,64}$")


def _json_default(v):
    if isinstance(v, Decimal):
        return format(v, "f")
    if isinstance(v, (datetime, date)):
        return v.isoformat()
    return str(v)


def _as_decimal(v) -> Decimal:
    if v is None:
        return Decimal("0")
    if isinstance(v, Decimal):
        return v
    try:
        return Decimal(str(v))
    except (InvalidOperation, ValueError, TypeError):
        return Decimal("0")


async def _ledger_mutate(account_id: int, coro):
    """remove_funds / add_funds → (result dict|None, state snapshot dict)."""
    raw = await coro
    if isinstance(raw, tuple) and len(raw) == 2:
        result, snapshot = raw
    elif isinstance(raw, dict):
        result, snapshot = raw, await _provider().state(account_id)
    else:
        result, snapshot = None, await _provider().state(account_id)
    if isinstance(result, str):
        try:
            result = json.loads(result, parse_float=Decimal, parse_int=Decimal)
        except json.JSONDecodeError:
            result = None
    if not isinstance(snapshot, dict):
        snapshot = await _provider().state(account_id)
    return result, snapshot


def respond(payload: dict, status: int = 200) -> Response:
    return Response(json.dumps(payload, default=_json_default, ensure_ascii=False), status_code=status, media_type="application/json")


# ---------------------------------------------------------------- модели запросов

def _money(v) -> Decimal:
    # только строки: числа с плавающей точкой несут ошибки округления
    if not isinstance(v, str):
        raise ValueError("сумма передаётся строкой, например \"1000\"")
    s = v.strip()
    if not _MONEY.match(s):
        raise ValueError("сумма должна быть положительным числом в виде строки, например \"1000\" или \"0.05\"")
    d = Decimal(s)
    if d <= 0:
        raise ValueError("сумма должна быть больше нуля")
    return d


class StrictBody(BaseModel):
    # Любое лишнее поле (например "balance") — ошибка 422, а не тихое игнорирование
    model_config = ConfigDict(extra="forbid")


class FundsBody(StrictBody):
    asset: str
    amount: Decimal

    @field_validator("amount", mode="before")
    @classmethod
    def _v_amount(cls, v):
        return _money(v)

    @field_validator("asset")
    @classmethod
    def _v_asset(cls, v):
        if not _ASSET.match(v):
            raise ValueError("неверный актив")
        return v


class SwapBody(StrictBody):
    fromAsset: str
    toAsset: str
    amount: Decimal

    @field_validator("amount", mode="before")
    @classmethod
    def _v_amount(cls, v):
        return _money(v)

    @field_validator("fromAsset", "toAsset")
    @classmethod
    def _v_asset(cls, v):
        if not _ASSET.match(v):
            raise ValueError("неверный актив")
        return v


class SpotBody(StrictBody):
    instrument: str
    side: Literal["buy", "sell"]
    qty: Decimal
    limitPrice: Decimal | None = None

    @field_validator("qty", mode="before")
    @classmethod
    def _v_qty(cls, v):
        return _money(v)

    @field_validator("limitPrice", mode="before")
    @classmethod
    def _v_limit(cls, v):
        return None if v in (None, "") else _money(v)

    @field_validator("instrument")
    @classmethod
    def _v_instrument(cls, v):
        if not _INSTRUMENT.match(v):
            raise ValueError("неверный инструмент")
        return v


class TpslBody(StrictBody):
    tp: Decimal | None = None
    sl: Decimal | None = None

    @field_validator("tp", "sl", mode="before")
    @classmethod
    def _v_optional_price(cls, v):
        return None if v in (None, "") else _money(v)


class CloseBody(StrictBody):
    qty: Decimal | None = None
    pct: Decimal | None = None

    @field_validator("qty", mode="before")
    @classmethod
    def _v_qty(cls, v):
        return None if v in (None, "") else _money(v)

    @field_validator("pct", mode="before")
    @classmethod
    def _v_pct(cls, v):
        if v in (None, ""):
            return None
        d = Decimal(str(v))
        if d <= 0 or d > 100:
            raise ValueError("pct должен быть от 0 до 100")
        return d

    @model_validator(mode="after")
    def _one_size(self):
        if self.qty is not None and self.pct is not None:
            raise ValueError("Укажите qty или pct, не оба")
        return self


class OpenBody(StrictBody):
    instrument: str
    side: Literal["long", "short"]
    leverage: int = Field(ge=1, le=500)
    margin: Decimal
    tp: Decimal | None = None
    sl: Decimal | None = None

    @field_validator("margin", mode="before")
    @classmethod
    def _v_margin(cls, v):
        return _money(v)

    @field_validator("instrument")
    @classmethod
    def _v_instrument(cls, v):
        if not _INSTRUMENT.match(v):
            raise ValueError("неверный инструмент")
        return v


class PerpOrderBody(OpenBody):
    type: Literal["limit", "conditional"] = "limit"
    limitPrice: Decimal | None = None
    triggerPrice: Decimal | None = None

    @field_validator("limitPrice", "triggerPrice", mode="before")
    @classmethod
    def _v_optional_price(cls, v):
        return None if v in (None, "") else _money(v)

    @field_validator("margin", mode="before")
    @classmethod
    def _v_margin(cls, v):
        return _money(v)

    @field_validator("tp", "sl", mode="before")
    @classmethod
    def _v_tpsl(cls, v):
        return None if v in (None, "") else _money(v)

    @model_validator(mode="after")
    def _check_order_prices(self):
        if self.type == "limit" and self.limitPrice is None:
            raise ValueError("limitPrice обязателен для type=limit")
        if self.type == "conditional" and self.triggerPrice is None:
            raise ValueError("triggerPrice обязателен для type=conditional")
        return self


def _signed_decimal(v) -> Decimal:
    if not isinstance(v, str):
        raise ValueError("число передаётся строкой")
    s = v.strip().replace(",", ".")
    if not re.match(r"^-?\d{1,20}(\.\d{1,18})?$", s):
        raise ValueError("неверное число")
    return Decimal(s)


class BotStartBody(StrictBody):
    sessionId: str = Field(min_length=8, max_length=64)
    margin: Decimal

    @field_validator("margin", mode="before")
    @classmethod
    def _v_margin(cls, v):
        return _money(v)

    @field_validator("sessionId")
    @classmethod
    def _v_session(cls, v):
        s = str(v).strip()
        if not _BOT_SESSION_ID.match(s):
            raise ValueError("неверный идентификатор сессии")
        return s


class BotFinishBody(StrictBody):
    sessionId: str = Field(min_length=8, max_length=64)
    margin: Decimal
    pnl: Decimal | None = None
    symbol: str = ""
    side: str = ""
    leverage: int = 0
    trades: int = Field(default=0, ge=0, le=1000)

    @field_validator("margin", mode="before")
    @classmethod
    def _v_margin(cls, v):
        return _money(v)

    @field_validator("pnl", mode="before")
    @classmethod
    def _v_pnl(cls, v):
        if v is None or v == "":
            return None
        return _signed_decimal(v)

    @field_validator("sessionId")
    @classmethod
    def _v_session(cls, v):
        s = str(v).strip()
        if not _BOT_SESSION_ID.match(s):
            raise ValueError("неверный идентификатор сессии")
        return s


# ---------------------------------------------------------------- приложение

class State:
    pool = None
    paper: PaperExecutionProvider | None = None
    trigger_task: asyncio.Task | None = None


state = State()
_bot_sessions_ready = False
_bot_sessions_lock = asyncio.Lock()


async def lifespan(app: FastAPI):
    async def boot():
        if not settings.database_url:
            log.warning("DATABASE_URL не задан — /api недоступно")
            return
        try:
            state.pool = await create_pool(settings.database_url)
            state.paper = PaperExecutionProvider(state.pool)
            try:
                await activity_log.ensure_table(state.pool)
            except Exception:
                log.exception("activity table ensure failed")
            await _ensure_bot_sessions()
            await state.paper.load_instruments()
            state.trigger_task = asyncio.create_task(trigger_loop(state.paper, settings.trigger_interval))
            mexc.bind_db(state.pool, state.paper)
            asyncio.create_task(mexc.mexc_loop(state.pool, state.paper))
            try:
                await mexc.refresh()
                await mexc.sync_instruments_to_db(state.pool, await mexc.get_markets())
                await state.paper.load_instruments()
            except Exception:
                log.exception("MEXC initial sync failed")
            log.info("Core API ready")
        except Exception:
            log.exception("База не подключилась, /health всё равно отвечает")

    asyncio.create_task(boot())
    yield
    if state.trigger_task:
        state.trigger_task.cancel()
    if state.pool:
        await state.pool.close()


app = FastAPI(title="WhaleUnion Core API", version="2026-10-12-routes-restored", lifespan=lifespan, docs_url=None, redoc_url=None)

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from deposit_routes import router as deposit_router
from referral_routes import router as referral_router
app.include_router(deposit_router)
app.include_router(referral_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["GET", "POST", "PUT", "PATCH", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key"],
    max_age=600,
)


@app.middleware("http")
async def _activity_middleware(request: Request, call_next):
    """Пишет успешные API-действия пользователя в журнал (кроме самого /api/activity)."""
    response = await call_next(request)
    try:
        if not state.pool or response.status_code >= 400:
            return response
        method = request.method.upper()
        path = request.url.path
        if not activity_log.should_log_request(method, path):
            return response
        auth = request.headers.get("authorization")
        if not auth:
            return response
        try:
            user = user_from_authorization(auth)
        except AuthError:
            return response
        asyncio.create_task(
            activity_log.insert_event(
                state.pool,
                telegram_id=user.id,
                source="api",
                kind=f"api.{method.lower()}",
                label=activity_log.api_label(method, path),
                path=path,
                payload={"method": method},
            )
        )
    except Exception:
        log.exception("activity middleware failed")
    return response


@app.exception_handler(RequestValidationError)
async def _validation(_: Request, e: RequestValidationError):
    parts = []
    for err in e.errors():
        loc = ".".join(str(x) for x in err.get("loc", []) if x not in ("body",))
        msg = err.get("msg", "Неверные данные")
        parts.append(f"{loc}: {msg}" if loc else msg)
    message = parts[0] if len(parts) == 1 else "; ".join(parts)
    log.warning("validation: %s", message)
    return respond({"error": {"code": "WU400", "message": message}}, 422)


@app.exception_handler(CoreError)
async def _core_error(_: Request, e: CoreError):
    return respond({"error": {"code": e.code, "message": e.message}}, e.http_status)


@app.exception_handler(ProviderUnavailable)
async def _unavailable(_: Request, e: ProviderUnavailable):
    return respond({"error": {"code": "UNAVAILABLE", "message": str(e)}}, 503)


@app.exception_handler(Exception)
async def _internal(_: Request, e: Exception):
    log.exception("internal error")
    return respond({"error": {"code": "INTERNAL", "message": "Внутренняя ошибка сервера"}}, 500)


# ---------------------------------------------------------------- зависимости

def _provider() -> PaperExecutionProvider:
    if not state.paper:
        raise HTTPException(503, "Сервис временно недоступен")
    return state.paper


async def current_account(authorization: str | None = Header(default=None)) -> int:
    """Проверить подпись (Mini App или сайт) и вернуть id счёта. Доверяем ТОЛЬКО проверенным данным."""
    user = await _telegram_user(authorization)
    return await _provider().ensure_account(user.id, user.username, user.first_name)


def idempotency_key(idempotency_key: str | None = Header(default=None)) -> str:
    if not idempotency_key or not _KEY.match(idempotency_key):
        raise HTTPException(400, "Нужен заголовок Idempotency-Key (8–100 символов)")
    if idempotency_key.startswith(("auto:", "system:", "bot:", "deposit:", "admin-set:", "referral:")):
        raise HTTPException(400, "Зарезервированный префикс ключа")
    return idempotency_key


def _admin_telegram_id() -> int:
    return int(os.getenv("ADMIN_ID", "0") or "0")


async def _telegram_user(authorization: str | None):
    """Пользователь из заголовка: `tma <initData>` (Mini App) или `web <токен>` (сайт). Иначе 401."""
    if not authorization:
        raise HTTPException(401, "Требуется авторизация Telegram")
    try:
        return user_from_authorization(authorization)
    except AuthError as e:
        raise HTTPException(401, f"Недействительные данные Telegram: {e}") from e


import secrets as _secrets


def _bot_server_pnl(margin: Decimal) -> Decimal:
    """PnL считается ТОЛЬКО на сервере — клиент не передаёт результат."""
    rand = int.from_bytes(_secrets.token_bytes(4), "big") / 0xFFFFFFFF
    pnl_pct = Decimal(str(round((rand - 0.52) * 0.3, 6)))
    return (margin * pnl_pct).quantize(Decimal("0.01"))


def _bot_pnl_cap(margin: Decimal, pnl: Decimal) -> Decimal:
    cap = (margin * Decimal("0.15")).quantize(Decimal("0.01"))
    floor = (-margin * Decimal("0.3")).quantize(Decimal("0.01"))
    capped = max(floor, min(pnl, cap))
    return capped.quantize(Decimal("0.01"))


async def _with_state(account_id: int, result: dict | tuple) -> Response:
    if isinstance(result, tuple):
        payload, snapshot = result
    else:
        payload = result
        snapshot = await _provider().state(account_id)
    return respond({"result": payload, "state": snapshot, "serverTime": int(time.time() * 1000)})


# ---------------------------------------------------------------- маршруты

@app.get("/health")
async def health():
    """Живость процесса (для Render). Всегда 200, состояние БД — в теле."""
    db = "disabled"
    migrations: list[str] = []
    if state.pool:
        try:
            async with state.pool.acquire() as c:
                await c.fetchval("select 1")
                migrations = [r["version"] for r in await c.fetch("select version from public.schema_migrations order by version")]
            db = "ok"
        except Exception as e:
            db = f"error: {type(e).__name__}"
    git_commit = (os.getenv("RENDER_GIT_COMMIT") or os.getenv("GIT_COMMIT") or "").strip() or None
    return {
        "status": "ok",
        "db": db,
        "migrations": migrations,
        "mode": "real",
        "live": True,
        "version": "2026-10-12-routes-restored",
        "gitCommit": git_commit,
    }


@app.post("/api/internal/balance-snapshots")
async def cron_balance_snapshots(request: Request):
    _cron_secret_ok(request)
    if not state.pool or not state.paper:
        raise HTTPException(503, "Сервис временно недоступен")

    async def _state_for(account_id: int):
        return await state.paper.state(account_id)

    return await snapshot_all_paper_accounts(state.pool, _state_for)


def _cron_secret_ok(request: Request) -> None:
    secret = (os.getenv("CRON_SECRET") or "").strip()
    if not secret:
        raise HTTPException(404)
    if request.headers.get("X-Cron-Secret") != secret:
        raise HTTPException(401, "Неверный ключ")


@app.get("/api/internal/balance-snapshots/stats")
async def cron_balance_snapshot_stats(request: Request):
    _cron_secret_ok(request)
    if not state.pool:
        raise HTTPException(503, "Сервис временно недоступен")
    return await snapshot_stats(state.pool)


@app.get("/api/me/balance-history")
async def me_balance_history(
    period: str = "7d",
    account_id: int = Depends(current_account),
):
    if not state.pool:
        return {"points": [], "source": "snapshots", "change": None}
    p = (period or "7d").strip().lower()
    if p not in ("24h", "7d", "30d", "all"):
        p = "7d"
    equity_now = None
    if state.paper:
        try:
            snap = await state.paper.state(account_id)
            equity_now = paper_equity(snap)
        except Exception:
            log.exception("balance_history_equity account=%s", account_id)
    return await fetch_balance_history(state.pool, account_id, p, equity_now=equity_now)


@app.get("/health/ready")
async def ready():
    """Готовность: 503, если БД недоступна."""
    h = await health()
    return JSONResponse(h, status_code=200 if h["db"] == "ok" else 503)


@app.get("/api/admin/me")
async def admin_me(authorization: str | None = Header(default=None)):
    try:
        user = user_from_authorization(authorization)
    except AuthError:
        return {"admin": False}
    admin_id = int(os.getenv("ADMIN_ID", "0") or "0")
    return {"admin": bool(admin_id) and user.id == admin_id}


@app.get("/api/me/ui-v2")
async def me_ui_v2(authorization: str | None = Header(default=None)):
    from wu_api.ui_v2 import is_admin_telegram_id, ui_v2_mode, user_has_ui_v2

    mode = ui_v2_mode()
    try:
        user = user_from_authorization(authorization)
    except AuthError:
        return {"enabled": False, "mode": mode}
    is_admin = is_admin_telegram_id(user.id)
    return {"enabled": user_has_ui_v2(user.id, is_admin=is_admin), "mode": mode}


class UserSettingsPatch(StrictBody):
    theme: Literal["ocean", "mono"] | None = None
    haptics: bool | None = None
    hideBalanceOnStart: bool | None = None
    notifyTrades: bool | None = None
    homePeriod: Literal["24h", "7d", "30d", "all"] | None = None


class ConsentBody(StrictBody):
    version: int = Field(ge=1, le=100)


@app.get("/api/me/settings")
async def me_settings_get(authorization: str | None = Header(default=None)):
    from wu_api.user_settings import CONSENT_CURRENT_VERSION, merged_settings, parse_settings_raw

    user = await _telegram_user(authorization)
    await _provider().ensure_account(user.id, user.username, user.first_name)
    if not state.pool:
        return {"settings": merged_settings({}), "consentVersion": CONSENT_CURRENT_VERSION, "consentAccepted": None}
    async with state.pool.acquire() as c:
        row = await c.fetchrow(
            "select user_settings, consent_version, consent_accepted_at from wu.users where telegram_id = $1",
            user.id,
        )
    raw = parse_settings_raw(row["user_settings"]) if row else {}
    consent_ver = int(row["consent_version"] or 0) if row else 0
    accepted = row["consent_accepted_at"].isoformat() if row and row["consent_accepted_at"] else None
    return {
        "settings": merged_settings(raw),
        "consentVersion": CONSENT_CURRENT_VERSION,
        "consentAcceptedVersion": consent_ver,
        "consentAcceptedAt": accepted,
        "consentOk": consent_ver >= CONSENT_CURRENT_VERSION,
    }


@app.patch("/api/me/settings")
async def me_settings_patch(body: UserSettingsPatch, authorization: str | None = Header(default=None)):
    import json

    from wu_api.user_settings import merged_settings, patch_settings, parse_settings_raw

    user = await _telegram_user(authorization)
    await _provider().ensure_account(user.id, user.username, user.first_name)
    if not state.pool:
        raise HTTPException(503, "Сервис временно недоступен")
    patch = body.model_dump(exclude_unset=True)
    if not patch:
        raise HTTPException(400, "Пустой запрос")
    async with state.pool.acquire() as c:
        row = await c.fetchrow("select user_settings from wu.users where telegram_id = $1", user.id)
        raw = parse_settings_raw(row["user_settings"]) if row else {}
        next_settings = patch_settings(raw, patch)
        await c.execute(
            "update wu.users set user_settings = $2::jsonb where telegram_id = $1",
            user.id,
            json.dumps(next_settings),
        )
    return {"settings": merged_settings(next_settings)}


@app.post("/api/consent")
async def post_consent(body: ConsentBody, authorization: str | None = Header(default=None)):
    from wu_api.user_settings import CONSENT_CURRENT_VERSION

    user = await _telegram_user(authorization)
    if not state.pool:
        raise HTTPException(503, "Сервис временно недоступен")
    ver = body.version
    if ver < CONSENT_CURRENT_VERSION:
        raise HTTPException(400, "Устаревшая версия согласия")
    async with state.pool.acquire() as c:
        await c.execute(
            "update wu.users set consent_version = greatest(consent_version, $2), "
            "consent_accepted_at = coalesce(consent_accepted_at, now()) where telegram_id = $1",
            user.id,
            ver,
        )
    return {"ok": True, "version": ver}


@app.get("/api/market/spikes")
async def market_spikes():
    now = time.time() * 1000
    if state.pool:
        try:
            live = await sync_active_spikes(state.pool, now)
        except Exception:
            log.exception("market_spikes sync failed")
            live = {k: v for k, v in SPIKES.items() if v["until"] > now}
    else:
        live = {k: v for k, v in SPIKES.items() if v["until"] > now}
    wicks: list = []
    if state.pool:
        try:
            wicks = await fetch_spike_wicks(state.pool)
        except Exception:
            log.exception("market_spikes wicks fetch failed")
    return {"spikes": live, "wicks": wicks, "serverTime": int(now)}


@app.get("/api/market/mexc")
async def market_mexc(refresh: bool = False):
    """Пул пар и котировки MEXC (спот + фьючерсы USDT)."""
    try:
        return await mexc.get_markets(force=refresh)
    except Exception as e:
        log.warning("market_mexc: %s", e)
        raise HTTPException(503, "MEXC временно недоступен") from e


@app.get("/api/market/mexc/depth")
async def market_mexc_depth(kind: Literal["spot", "futures"] = "futures", base: str = "BTC", contractBase: str | None = None, limit: int = 12):
    cb = (contractBase or base).upper()
    b = base.upper()
    if not re.match(r"^[A-Z0-9]{2,16}$", b) or not re.match(r"^[A-Z0-9]{2,20}$", cb):
        raise HTTPException(400, "Неверный символ")
    try:
        return await mexc.get_depth(kind, b, cb, limit=limit)
    except Exception as e:
        log.warning("market_mexc_depth: %s", e)
        raise HTTPException(503, "Стакан временно недоступен") from e


@app.get("/api/market/mexc/trades")
async def market_mexc_trades(kind: Literal["spot", "futures"] = "futures", base: str = "BTC", contractBase: str | None = None, limit: int = 20):
    cb = (contractBase or base).upper()
    b = base.upper()
    if not re.match(r"^[A-Z0-9]{2,16}$", b) or not re.match(r"^[A-Z0-9]{2,20}$", cb):
        raise HTTPException(400, "Неверный символ")
    try:
        return await mexc.get_trades(kind, b, cb, limit=limit)
    except Exception as e:
        log.warning("market_mexc_trades: %s", e)
        raise HTTPException(503, "Лента сделок временно недоступна") from e


@app.get("/api/market/mexc/kline")
async def market_mexc_kline(
    kind: Literal["spot", "futures"] = "futures",
    base: str = "BTC",
    contractBase: str | None = None,
    interval: str = "15m",
    limit: int = 120,
    mult: float = 1.0,
    endTime: int | None = None,
    startTime: int | None = None,
):
    cb = (contractBase or base).upper()
    b = base.upper()
    if not re.match(r"^[A-Z0-9]{2,16}$", b) or not re.match(r"^[A-Z0-9]{2,20}$", cb):
        raise HTTPException(400, "Неверный символ")
    if interval not in (
        "1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "6h", "12h", "1d", "1w",
    ):
        raise HTTPException(400, "Неверный интервал")
    if endTime is not None and endTime < 1:
        raise HTTPException(400, "endTime должен быть unix-ms")
    if startTime is not None and startTime < 1:
        raise HTTPException(400, "startTime должен быть unix-ms")
    try:
        return await mexc.get_klines(
            kind, b, cb, interval, limit=limit, mult=mult, end_ms=endTime, start_ms=startTime
        )
    except Exception as e:
        log.warning("market_mexc_kline: %s", e)
        raise HTTPException(503, "Свечи временно недоступны") from e


async def _require_admin(authorization: str | None):
    user = await _telegram_user(authorization)
    admin_id = int(os.getenv("ADMIN_ID", "0") or "0")
    if not admin_id or user.id != admin_id:
        raise HTTPException(403, "Только админ")
    return user


async def _ensure_overrides():
    async with state.pool.acquire() as c:
        await c.execute("""
            create table if not exists wu.admin_overrides (
                telegram_id bigint primary key,
                listing_rate numeric,
                whale_list_enabled boolean not null default false,
                last_listing_accrual_at timestamptz,
                updated_at timestamptz default now()
            )
        """)
        await c.execute(
            "alter table wu.admin_overrides add column if not exists whale_list_enabled boolean not null default false"
        )
        await c.execute(
            "alter table wu.admin_overrides add column if not exists last_listing_accrual_at timestamptz"
        )


def _bot_ledger_key(prefix: str, session_id: str) -> str:
    return f"{prefix}-{session_id}"[:100]


async def _bot_refund_and_close(account_id: int, telegram_id: int, session_id: str, margin: Decimal, refund_prefix: str) -> None:
    """Вернуть маржу и закрыть одну active-сессию (идемпотентно по ключу refund)."""
    refund_key = _bot_ledger_key(refund_prefix, session_id)
    try:
        await _ledger_mutate(
            account_id,
            _provider().add_funds(account_id, refund_key, "USDT", margin),
        )
    except Exception as e:
        log.warning("bot refund failed session_id=%s: %s", session_id, e)
    try:
        async with state.pool.acquire() as c:
            await c.execute(
                "update wu.bot_sessions set status = 'closed', closed_at = coalesce(closed_at, now()), pnl = 0 "
                "where session_id = $1 and telegram_id = $2 and status = 'active'",
                session_id,
                telegram_id,
            )
    except Exception as e:
        log.warning("bot close row failed session_id=%s: %s", session_id, e)


async def _bot_insert_session(session_id: str, telegram_id: int, margin: Decimal) -> None:
    async with state.pool.acquire() as c:
        await c.execute(
            "insert into wu.bot_sessions (session_id, telegram_id, margin, pnl, trades, status) "
            "values ($1, $2, $3, 0, 0, 'active')",
            session_id,
            telegram_id,
            margin,
        )


async def _ensure_bot_sessions():
    global _bot_sessions_ready
    if _bot_sessions_ready or not state.pool:
        return
    async with _bot_sessions_lock:
        if _bot_sessions_ready:
            return
        try:
            async with state.pool.acquire() as c:
                await c.execute("""
                    create table if not exists wu.bot_sessions (
                        session_id text primary key,
                        telegram_id bigint not null,
                        symbol text,
                        side text,
                        leverage int,
                        margin numeric not null,
                        pnl numeric not null default 0,
                        trades int not null default 0,
                        status text not null default 'active',
                        closed_at timestamptz
                    )
                """)
                await c.execute(
                    "alter table wu.bot_sessions add column if not exists status text not null default 'active'"
                )
                await c.execute(
                    "alter table wu.bot_sessions add column if not exists closed_at timestamptz"
                )
                await c.execute(
                    "alter table wu.bot_sessions alter column closed_at drop not null"
                )
                await c.execute(
                    "create index if not exists bot_sessions_user_idx on wu.bot_sessions (telegram_id, closed_at desc)"
                )
                dupes = await c.fetch(
                    "select bs.telegram_id, bs.session_id, bs.margin, a.id as account_id "
                    "from wu.bot_sessions bs "
                    "join wu.users u on u.telegram_id = bs.telegram_id "
                    "join wu.accounts a on a.user_id = u.id and a.book = 'paper' "
                    "where bs.status = 'active' "
                    "order by bs.telegram_id, bs.session_id"
                )
            stale: list[tuple[int, int, str, Decimal]] = []
            seen_users: set[int] = set()
            for row in dupes:
                tid = int(row["telegram_id"])
                if tid in seen_users:
                    stale.append(
                        (int(row["account_id"]), tid, row["session_id"], _as_decimal(row["margin"])),
                    )
                else:
                    seen_users.add(tid)
            for acct, tid, sid, margin in stale:
                await _bot_refund_and_close(acct, tid, sid, margin, "bdedupe")
            async with state.pool.acquire() as c:
                try:
                    await c.execute(
                        "create unique index if not exists bot_sessions_one_active_idx "
                        "on wu.bot_sessions (telegram_id) where status = 'active'"
                    )
                except Exception:
                    log.exception("bot_sessions_one_active_idx create failed — duplicates may remain until dedupe")
        except Exception:
            log.exception("bot_sessions schema ensure failed (will retry)")
            return
        _bot_sessions_ready = True
        log.info("bot_sessions schema ready")


@app.post("/api/auth/telegram")
async def auth_telegram(body: dict = Body(...)):
    """Вход на сайте: данные кнопки «Войти через Telegram» → токен сессии (Authorization: web <token>)."""
    try:
        user = verify_login_widget(body, settings.bot_token)
        token, exp = issue_session(user, settings.bot_token, settings.web_session_secret, settings.web_session_ttl)
    except AuthError as e:
        log.warning("web login rejected: %s", e)
        raise HTTPException(401, f"Не удалось войти через Telegram: {e}") from e
    log.info("web login user=%s", user.id)
    if state.pool:
        asyncio.create_task(
            activity_log.insert_event(
                state.pool,
                telegram_id=user.id,
                source="api",
                kind="auth.web_login",
                label="Вход на сайте через Telegram",
                path="/api/auth/telegram",
                payload={"username": user.username},
            )
        )
    return {
        "token": token,
        "expiresAt": exp * 1000,
        "user": {"id": user.id, "username": user.username, "first_name": user.first_name},
    }


@app.post("/api/activity")
async def post_activity(body: dict = Body(...), authorization: str | None = Header(default=None)):
    """Пакет UI-событий с клиента (вкладки, клики, экраны)."""
    user = await _telegram_user(authorization)
    if not state.pool:
        raise HTTPException(503, "База недоступна")
    events = body.get("events") if isinstance(body, dict) else None
    if not isinstance(events, list):
        raise HTTPException(400, "Нужен массив events")
    n = await activity_log.insert_many(state.pool, user.id, events)
    return {"ok": True, "accepted": n}


@app.get("/api/admin/activity")
async def admin_activity(
    authorization: str | None = Header(default=None),
    telegramId: int | None = None,
    afterId: int = 0,
    limit: int = 80,
):
    """Live-лента действий: все или по одному Telegram ID."""
    await _require_admin(authorization)
    if not state.pool:
        raise HTTPException(503, "База недоступна")
    items = await activity_log.fetch_events(
        state.pool, telegram_id=telegramId, after_id=afterId, limit=limit
    )
    return {"items": items, "serverTime": int(time.time() * 1000)}


@app.post("/api/me/hello")
async def hello(authorization: str | None = Header(default=None)):
    """Первый вход: счёт, кошелёк и одно уведомление админу."""
    user = await _telegram_user(authorization)
    account_id = await _provider().ensure_account(user.id, user.username, user.first_name)
    first = False
    async with state.pool.acquire() as c:
        await c.execute("create table if not exists wu.first_seen (telegram_id bigint primary key, seen_at timestamptz default now())")
        inserted = await c.fetchval(
            "insert into wu.first_seen (telegram_id) values ($1) on conflict do nothing returning telegram_id",
            user.id,
        )
        first = bool(inserted)
    if first and settings.bot_token:
        admin_id = int(os.getenv("ADMIN_ID", "0") or "0")
        if admin_id:
            name = " ".join(p for p in [user.first_name, f"@{user.username}" if user.username else ""] if p)
            text = f"Новый пользователь\n{name}\nid: {user.id}\nсчёт: {account_id}"
            try:
                async with __import__("aiohttp").ClientSession() as session:
                    await session.post(
                        f"https://api.telegram.org/bot{settings.bot_token}/sendMessage",
                        json={"chat_id": admin_id, "text": text},
                        timeout=8,
                    )
            except Exception:
                log.exception("Не удалось уведомить админа о новом пользователе")
    return {"first": first, "accountId": account_id}


@app.get("/api/me")
async def get_me(authorization: str | None = Header(default=None)):
    """Профиль mini app: флаг онбординга на сервере."""
    user = await _telegram_user(authorization)
    await _provider().ensure_account(user.id, user.username, user.first_name)
    from wu_api.user_settings import CONSENT_CURRENT_VERSION, merged_settings

    if not state.pool:
        return {
            "onboardingCompleted": False,
            "onboardingVersion": 0,
            "onboardingCurrentVersion": _ONBOARDING_CUR_VERSION,
            "onboardingV2Version": 0,
            "onboardingV2CurrentVersion": _ONBOARDING_V2_CUR_VERSION,
            "onboardingV2Completed": False,
            "consentVersion": CONSENT_CURRENT_VERSION,
            "consentOk": False,
            "settings": merged_settings(None),
        }
    async with state.pool.acquire() as c:
        row = await c.fetchrow(
            "select onboarding_completed_at, onboarding_version, consent_version, consent_accepted_at, user_settings "
            "from wu.users where telegram_id = $1",
            user.id,
        )
    completed = bool(row and row["onboarding_completed_at"])
    ver = int(row["onboarding_version"] or 0) if row else 0
    consent_ver = int(row["consent_version"] or 0) if row else 0
    from wu_api.user_settings import parse_settings_raw

    raw = parse_settings_raw(row["user_settings"]) if row else {}
    v2_ver = int(raw.get("onboardingV2Version") or 0)
    return {
        "onboardingCompleted": completed,
        "onboardingVersion": ver,
        "onboardingCurrentVersion": _ONBOARDING_CUR_VERSION,
        "onboardingV2Version": v2_ver,
        "onboardingV2CurrentVersion": _ONBOARDING_V2_CUR_VERSION,
        "onboardingV2Completed": v2_ver >= _ONBOARDING_V2_CUR_VERSION,
        "consentVersion": CONSENT_CURRENT_VERSION,
        "consentAcceptedVersion": consent_ver,
        "consentOk": consent_ver >= CONSENT_CURRENT_VERSION,
        "settings": merged_settings(raw),
    }


class OnboardingEventBody(StrictBody):
    event: str = Field(min_length=1, max_length=64)
    step: int | None = None
    slideId: str | None = Field(default=None, max_length=64)
    topic: str | None = Field(default=None, max_length=64)


class OnboardingCompleteBody(StrictBody):
    variant: str | None = Field(default=None, max_length=8)


@app.post("/api/me/onboarding/complete")
async def onboarding_complete(
    body: OnboardingCompleteBody | None = None,
    authorization: str | None = Header(default=None),
):
    user = await _telegram_user(authorization)
    if not state.pool:
        raise HTTPException(503, "Сервис временно недоступен")
    await _provider().ensure_account(user.id, user.username, user.first_name)
    variant = (body.variant if body else None) or ""
    async with state.pool.acquire() as c:
        if variant == "v2":
            from wu_api.user_settings import parse_settings_raw

            row = await c.fetchrow("select user_settings from wu.users where telegram_id = $1", user.id)
            raw = parse_settings_raw(row["user_settings"]) if row else {}
            raw["onboardingV2Version"] = max(int(raw.get("onboardingV2Version") or 0), _ONBOARDING_V2_CUR_VERSION)
            await c.execute(
                "update wu.users set user_settings = $2::jsonb where telegram_id = $1",
                user.id,
                json.dumps(raw),
            )
            log.info("onboarding_v2_completed user=%s", user.id)
        else:
            await c.execute(
                "update wu.users set onboarding_completed_at = coalesce(onboarding_completed_at, now()), "
                "onboarding_version = greatest(onboarding_version, $2) where telegram_id = $1",
                user.id,
                _ONBOARDING_CUR_VERSION,
            )
            log.info("onboarding_completed user=%s", user.id)
    return {"ok": True}


@app.post("/api/me/onboarding/event")
async def onboarding_event(body: OnboardingEventBody, authorization: str | None = Header(default=None)):
    user = await _telegram_user(authorization)
    log.info(
        "onboarding_event user=%s event=%s step=%s slide=%s topic=%s",
        user.id,
        body.event,
        body.step,
        body.slideId,
        body.topic,
    )
    return {"ok": True}


@app.get("/api/me/override")
async def my_override(authorization: str | None = Header(default=None)):
    empty = {"listingRate": None, "whaleListEnabled": False}
    try:
        user = user_from_authorization(authorization)
    except AuthError:
        return empty
    if not state.pool:
        return empty
    await _ensure_overrides()
    async with state.pool.acquire() as c:
        row = await c.fetchrow(
            "select listing_rate, whale_list_enabled from wu.admin_overrides where telegram_id = $1",
            user.id,
        )
    rate = row["listing_rate"] if row else None
    enabled = bool(row["whale_list_enabled"]) if row else False
    return {
        "listingRate": float(rate) if rate is not None else None,
        "whaleListEnabled": enabled,
    }


class WhaleListBody(StrictBody):
    enabled: bool


@app.post("/api/me/whale-list")
async def set_whale_list(body: WhaleListBody, authorization: str | None = Header(default=None)):
    user = await _telegram_user(authorization)
    if not state.pool:
        raise HTTPException(503, "Сервис временно недоступен")
    await _ensure_overrides()
    async with state.pool.acquire() as c:
        await c.execute(
            "insert into wu.admin_overrides (telegram_id, whale_list_enabled, updated_at) "
            "values ($1, $2, now()) "
            "on conflict (telegram_id) do update set whale_list_enabled = excluded.whale_list_enabled, updated_at = now()",
            user.id,
            body.enabled,
        )
    return {"whaleListEnabled": body.enabled}


@app.post("/api/admin/user")
async def admin_user(request: Request, authorization: str | None = Header(default=None)):
    await _require_admin(authorization)
    if not state.paper:
        raise HTTPException(503, "Сервис временно недоступен")
    body = await request.json()
    try:
        telegram_id = int(body.get("telegramId") or 0)
    except (TypeError, ValueError):
        raise HTTPException(400, "Неверный ID")
    if telegram_id <= 0:
        raise HTTPException(400, "Введите Telegram ID")

    account_id = await state.paper.ensure_account(telegram_id, None, None)
    snapshot = await state.paper.state(account_id)
    balances = snapshot.get("balances") or {}
    current = Decimal(str((balances.get("USDT") or {}).get("available") or "0"))
    result = {"telegramId": telegram_id, "balance": format(current, "f")}

    if body.get("balance") not in (None, ""):
        target = Decimal(str(body.get("balance")).replace(",", ".").replace(" ", ""))
        if target < 0:
            raise HTTPException(400, "Баланс не может быть отрицательным")
        diff = (target - current).quantize(Decimal("0.01"))
        if abs(diff) >= Decimal("0.01"):
            key = f"admin-set:{telegram_id}:{int(time.time())}"
            if diff > 0:
                await state.paper.add_funds(account_id, key, "USDT", diff)
            else:
                await state.paper.remove_funds(account_id, key, "USDT", -diff)
            result["balance"] = format(target, "f")
            result["adjusted"] = format(diff, "f")

    await _ensure_overrides()
    if "listingRate" in body:
        raw_rate = body.get("listingRate")
        async with state.pool.acquire() as c:
            if raw_rate in (None, ""):
                await c.execute("delete from wu.admin_overrides where telegram_id = $1", telegram_id)
                result["listingRate"] = None
            else:
                rate = Decimal(str(raw_rate).replace(",", "."))
                if rate < 0 or rate > 100:
                    raise HTTPException(400, "Процент от 0 до 100")
                await c.execute(
                    "insert into wu.admin_overrides (telegram_id, listing_rate, updated_at) values ($1, $2, now()) "
                    "on conflict (telegram_id) do update set listing_rate = excluded.listing_rate, updated_at = now()",
                    telegram_id,
                    rate,
                )
                result["listingRate"] = float(rate)

    if body.get("credit"):
        rate_val = body.get("listingRate")
        async with state.pool.acquire() as c:
            if rate_val in (None, ""):
                rate_val = await c.fetchval(
                    "select listing_rate from wu.admin_overrides where telegram_id = $1", telegram_id
                )
            if rate_val is None:
                raise HTTPException(400, "Сначала задайте процент листинга")
            rate = Decimal(str(rate_val).replace(",", "."))
        snapshot = await state.paper.state(account_id)
        balances = snapshot.get("balances") or {}
        bal = Decimal(str((balances.get("USDT") or {}).get("available") or "0"))
        amount = (bal * rate / Decimal("100")).quantize(Decimal("0.01"))
        if amount <= 0:
            raise HTTPException(400, "Сумма начисления слишком мала")
        key = f"admin-listing:{telegram_id}:{int(time.time())}"
        if body.get("subtract"):
            await state.paper.remove_funds(account_id, key, "USDT", amount)
        else:
            await state.paper.add_funds(account_id, key, "USDT", amount)
        result["credited"] = format(-amount if body.get("subtract") else amount, "f")

    return result


@app.post("/api/admin/user/history")
async def admin_user_history(request: Request, authorization: str | None = Header(default=None)):
    """Нарисовать пользователю историю сделок за N дней: баланс start → end. Только админ."""
    await _require_admin(authorization)
    if not state.paper or not state.pool:
        raise HTTPException(503, "Сервис временно недоступен")
    body = await request.json()
    try:
        telegram_id = int(body.get("telegramId") or 0)
        start = Decimal(str(body.get("startBalance", "5000")).replace(",", ".").replace(" ", ""))
        end = Decimal(str(body.get("endBalance", "0")).replace(",", ".").replace(" ", ""))
        days = int(body.get("days") or 90)
        per_day = int(body.get("perDay") or 1)
    except (TypeError, ValueError, InvalidOperation):
        raise HTTPException(400, "Неверные параметры")
    if telegram_id <= 0:
        raise HTTPException(400, "Введите Telegram ID")
    if start <= 0 or end <= 0:
        raise HTTPException(400, "Стартовый и конечный баланс должны быть > 0")
    if not (1 <= days <= 365) or not (1 <= per_day <= 5):
        raise HTTPException(400, "Дней: 1–365, сделок в день: 1–5")
    if days * per_day > 95:
        raise HTTPException(400, "В истории показывается не больше 100 записей — уменьшите дни или сделки в день")

    from .seed_history import seed_history

    account_id = await state.paper.ensure_account(telegram_id, None, None)
    try:
        result = await seed_history(state.pool, account_id, telegram_id, start, end, days, per_day,
                                    force=bool(body.get("force")))
    except CoreError as e:
        raise HTTPException(400, e.message)
    return {"telegramId": telegram_id, **result}


@app.post("/api/admin/spike")
async def admin_spike(request: Request, authorization: str | None = Header(default=None)):
    """Пролив цены на терминале (временный spike). Только админ."""
    await _require_admin(authorization)
    body = await request.json()
    asset = str(body.get("asset") or "").upper().strip()
    if not asset or not _ASSET.match(asset):
        raise HTTPException(400, "Неверный актив")
    try:
        price = float(body.get("price") or 0)
    except (TypeError, ValueError):
        raise HTTPException(400, "Неверная цена")
    if price <= 0:
        raise HTTPException(400, "Цена должна быть > 0")
    duration_ms = 700
    if body.get("durationMs") is not None:
        try:
            duration_ms = int(body.get("durationMs"))
        except (TypeError, ValueError):
            raise HTTPException(400, "Неверная длительность")
    elif body.get("seconds") is not None:
        try:
            duration_ms = int(float(body.get("seconds")) * 1000)
        except (TypeError, ValueError):
            raise HTTPException(400, "Неверная длительность")
    from .prices import market_price_float

    now_ms = int(time.time() * 1000)
    from_px = market_price_float(asset, now_ms)
    spike = set_spike(asset, price, duration_ms=duration_ms, from_price=from_px)
    if state.pool:
        try:
            await persist_spike(state.pool, spike)
        except Exception:
            log.exception("admin_spike persist failed")
            raise HTTPException(503, "Не удалось сохранить пролив") from None
    if state.paper:
        asyncio.create_task(run_during_spike(state.paper, duration_ms))
    return {"ok": True, "spike": spike, "serverTime": int(time.time() * 1000)}


# ---------------------------------------------------------------- торговые маршруты (фронт их ждёт)

@app.get("/api/paper/state")
async def paper_state(account_id: int = Depends(current_account)):
    return await _with_state(account_id, {})


@app.post("/api/paper/funds/add")
async def paper_add_funds(
    body: FundsBody,
    account_id: int = Depends(current_account),
    key: str = Depends(idempotency_key),
    authorization: str | None = Header(default=None),
):
    user = await _telegram_user(authorization)
    if user.id != _admin_telegram_id():
        raise HTTPException(403, "Пополнение счёта — через кошелёк USDT или админку")
    result = await _provider().add_funds(account_id, key, body.asset, body.amount)
    return await _with_state(account_id, result)


@app.post("/api/paper/funds/remove")
async def paper_remove_funds(
    body: FundsBody,
    account_id: int = Depends(current_account),
    key: str = Depends(idempotency_key),
    authorization: str | None = Header(default=None),
):
    user = await _telegram_user(authorization)
    if user.id != _admin_telegram_id():
        raise HTTPException(403, "Снятие средств доступно только через торговлю и бота")
    result = await _provider().remove_funds(account_id, key, body.asset, body.amount)
    return await _with_state(account_id, result)


@app.post("/api/bot/session/abort")
async def bot_session_abort(
    account_id: int = Depends(current_account),
    authorization: str | None = Header(default=None),
):
    """Закрыть зависшую активную сессию бота и вернуть зарезервированную маржу."""
    user = await _telegram_user(authorization)
    if not state.pool:
        return respond({"error": {"code": "UNAVAILABLE", "message": "Сервис временно недоступен"}}, 503)
    await _ensure_bot_sessions()

    lock_id = abs(hash(f"bot_session:{user.id}")) % (2**31)
    async with state.pool.acquire() as c:
        await c.execute("SELECT pg_advisory_lock($1)", lock_id)
        try:
            row = await c.fetchrow(
                "select session_id, margin from wu.bot_sessions where telegram_id = $1 and status = 'active' limit 1",
                user.id,
            )
            if not row:
                snapshot = await _provider().state(account_id)
                return await _with_state(account_id, ({"aborted": False}, snapshot))
            sid = row["session_id"]
            margin = Decimal(str(row["margin"]))
            await _bot_refund_and_close(account_id, user.id, sid, margin, "babort")
        finally:
            await c.execute("SELECT pg_advisory_unlock($1)", lock_id)
    snapshot = await _provider().state(account_id)
    payload = {"aborted": True, "sessionId": sid, "returned": format(margin, "f")}
    return await _with_state(account_id, (payload, snapshot))


async def _bot_session_row(telegram_id: int, session_id: str):
    async with state.pool.acquire() as c:
        return await c.fetchrow(
            "select status, margin from wu.bot_sessions where session_id = $1 and telegram_id = $2",
            session_id,
            telegram_id,
        )


async def _bot_active_for_user(telegram_id: int):
    async with state.pool.acquire() as c:
        return await c.fetchrow(
            "select session_id, margin from wu.bot_sessions where telegram_id = $1 and status = 'active' limit 1",
            telegram_id,
        )


@app.post("/api/bot/session/start")
async def bot_session_start(
    body: BotStartBody,
    account_id: int = Depends(current_account),
    authorization: str | None = Header(default=None),
):
    user = await _telegram_user(authorization)
    if not state.pool:
        return respond({"error": {"code": "UNAVAILABLE", "message": "Сервис временно недоступен"}}, 503)

    ledger_key = _bot_ledger_key("bstart", body.sessionId)
    log.info("bot session start telegram_id=%s session_id=%s margin=%s", user.id, body.sessionId, body.margin)

    try:
        await _ensure_bot_sessions()

        row = await _bot_session_row(user.id, body.sessionId)
        if row and row["status"] == "closed":
            return respond({"error": {"code": "closed", "message": "Сессия уже завершена — выберите другой сетап"}}, 409)
        if row and row["status"] == "active":
            snapshot = await _provider().state(account_id)
            return await _with_state(
                account_id,
                (
                    {
                        "sessionId": body.sessionId,
                        "idempotent": True,
                        "margin": format(_as_decimal(row["margin"]), "f"),
                    },
                    snapshot,
                ),
            )

        active = await _bot_active_for_user(user.id)
        if active and active["session_id"] != body.sessionId:
            old_sid = active["session_id"]
            old_margin = _as_decimal(active["margin"])
            log.info(
                "bot start auto-close stale active telegram_id=%s old=%s new=%s",
                user.id,
                old_sid,
                body.sessionId,
            )
            await _bot_refund_and_close(account_id, user.id, old_sid, old_margin, "breplace")

        snapshot = await _provider().state(account_id)
        available = paper_usdt_available(snapshot)
        if Decimal(str(available)) + Decimal("0.001") < body.margin:
            return respond(
                {
                    "error": {
                        "code": "WU402",
                        "message": f"Недостаточно USDT: нужно {format(body.margin, 'f')}, доступно {format(Decimal(str(available)), 'f')}",
                    },
                    "state": snapshot,
                    "serverTime": int(time.time() * 1000),
                },
                409,
            )

        ledger_result: dict | None = None
        ledger_snapshot = snapshot
        try:
            ledger_result, ledger_snapshot = await _ledger_mutate(
                account_id,
                _provider().remove_funds(account_id, ledger_key, "USDT", body.margin),
            )
        except CoreError as e:
            if e.code != "WU409":
                raise
            log.warning(
                "bot start defund idempotency conflict session_id=%s telegram_id=%s — recovering",
                body.sessionId,
                user.id,
            )
            row = await _bot_session_row(user.id, body.sessionId)
            if row and row["status"] == "active":
                ledger_snapshot = await _provider().state(account_id)
                return await _with_state(
                    account_id,
                    (
                        {
                            "sessionId": body.sessionId,
                            "idempotent": True,
                            "margin": format(_as_decimal(row["margin"]), "f"),
                        },
                        ledger_snapshot,
                    ),
                )
            ledger_snapshot = await _provider().state(account_id)

        try:
            await _bot_insert_session(body.sessionId, user.id, body.margin)
        except Exception as exc:
            log.exception("bot start insert failed session_id=%s", body.sessionId)
            if "bot_sessions_one_active_idx" in str(exc) or "unique" in str(exc).lower():
                payload = {"sessionId": body.sessionId, "idempotent": True, "margin": format(body.margin, "f")}
                if isinstance(ledger_result, dict):
                    payload.update(ledger_result)
                return await _with_state(account_id, (payload, ledger_snapshot))
            try:
                await _ledger_mutate(
                    account_id,
                    _provider().add_funds(account_id, _bot_ledger_key("brefund", body.sessionId), "USDT", body.margin),
                )
            except Exception:
                log.exception("bot start refund after insert fail")
            return respond(
                {
                    "error": {
                        "code": "INTERNAL",
                        "message": "Маржа зарезервирована, но сессию не удалось создать. Напишите в поддержку.",
                    }
                },
                500,
            )

        payload = {"sessionId": body.sessionId, "started": True}
        if isinstance(ledger_result, dict):
            payload.update(ledger_result)
        log.info("bot session started telegram_id=%s session_id=%s", user.id, body.sessionId)
        return await _with_state(account_id, (payload, ledger_snapshot))
    except CoreError as e:
        log.warning("bot start core error telegram_id=%s session_id=%s: %s", user.id, body.sessionId, e.message)
        snapshot = await _provider().state(account_id)
        return respond(
            {"error": {"code": e.code, "message": e.message}, "state": snapshot, "serverTime": int(time.time() * 1000)},
            e.http_status,
        )
    except Exception:
        log.exception("bot start failed telegram_id=%s session_id=%s", user.id, body.sessionId)
        return respond({"error": {"code": "INTERNAL", "message": "Не удалось запустить сессию бота"}}, 500)


@app.post("/api/bot/session/finish")
async def bot_session_finish(
    body: BotFinishBody,
    account_id: int = Depends(current_account),
    authorization: str | None = Header(default=None),
):
    user = await _telegram_user(authorization)
    await _ensure_bot_sessions()

    lock_id = abs(hash(f"bot_session:{user.id}")) % (2**31)
    async with state.pool.acquire() as c:
        await c.execute("SELECT pg_advisory_lock($1)", lock_id)
        try:
            row = await c.fetchrow(
                "select status, margin, pnl from wu.bot_sessions where session_id = $1 and telegram_id = $2",
                body.sessionId,
                user.id,
            )
            if row and row["status"] == "closed":
                snapshot = await _provider().state(account_id)
                pnl = Decimal(str(row["pnl"] or 0))
                margin = Decimal(str(row["margin"] or 0))
                return await _with_state(
                    account_id,
                    (
                        {
                            "sessionId": body.sessionId,
                            "idempotent": True,
                            "pnl": format(pnl, "f"),
                            "returned": format((margin + pnl).quantize(Decimal("0.01")), "f"),
                        },
                        snapshot,
                    ),
                )
            if not row or row["status"] != "active":
                raise HTTPException(409, "Сначала запустите сетап — маржа не была зарезервирована")
            if Decimal(str(row["margin"])) != body.margin.quantize(Decimal("0.01")):
                raise HTTPException(400, "Маржа сессии не совпадает")

            server_pnl = _bot_server_pnl(body.margin)
            capped = _bot_pnl_cap(body.margin, server_pnl)
            returned = (body.margin + capped).quantize(Decimal("0.01"))
            release_key = _bot_ledger_key("bfinish", body.sessionId)
            result: dict = {"sessionId": body.sessionId, "pnl": format(capped, "f"), "returned": format(returned, "f")}
            snapshot = await _provider().state(account_id)
            if returned > 0:
                fund_result, snapshot = await _provider().add_funds(account_id, release_key, "USDT", returned)
                if isinstance(fund_result, dict):
                    result.update(fund_result)
            await c.fetchrow(
                "update wu.bot_sessions set symbol = $3, side = $4, leverage = $5, pnl = $6, trades = $7, "
                "status = 'closed', closed_at = coalesce(closed_at, now()) "
                "where session_id = $1 and telegram_id = $2 and status = 'active' "
                "returning session_id",
                body.sessionId,
                user.id,
                body.symbol or None,
                body.side or None,
                int(body.leverage or 0),
                capped,
                int(body.trades or 0),
            )
        finally:
            await c.execute("SELECT pg_advisory_unlock($1)", lock_id)
    return await _with_state(account_id, (result, snapshot))


@app.get("/api/bot/setups")
async def bot_setups(
    account_id: int = Depends(current_account),
    authorization: str | None = Header(default=None),
):
    user = await _telegram_user(authorization)
    try:
        snapshot = await _provider().state(account_id)
        usdt = paper_usdt_available(snapshot)
        try:
            payload = await mexc.get_markets()
        except Exception as e:
            log.warning("bot_setups market: %s", e)
            payload = mexc.get_cached_payload()
        pool = market_pool_from_payload(payload)
        day_key = time.strftime("%Y%m%d", time.gmtime())
        seed = int(user.id) ^ int(day_key)
        setups = generate_setups(usdt, pool, seed=seed)
        return {"setups": setups, "serverTime": int(time.time() * 1000)}
    except Exception as e:
        log.exception("bot_setups failed telegram_id=%s", user.id)
        return {"setups": [], "serverTime": int(time.time() * 1000), "degraded": True}


@app.get("/api/bot/session/active")
async def bot_active_session(authorization: str | None = Header(default=None)):
    user = await _telegram_user(authorization)
    if not state.pool:
        return {"active": None}
    await _ensure_bot_sessions()
    async with state.pool.acquire() as c:
        row = await c.fetchrow(
            "select session_id, margin, symbol, side, leverage, trades from wu.bot_sessions "
            "where telegram_id = $1 and status = 'active' limit 1",
            user.id,
        )
    if not row:
        return {"active": None}
    return {
        "active": {
            "sessionId": row["session_id"],
            "margin": format(row["margin"], "f"),
            "symbol": row["symbol"],
            "side": row["side"],
            "leverage": row["leverage"],
            "trades": row["trades"],
        }
    }


@app.get("/api/bot/history")
async def bot_history(authorization: str | None = Header(default=None), limit: int = 50):
    user = await _telegram_user(authorization)
    if not state.pool:
        return {"items": []}
    await _ensure_bot_sessions()
    limit = max(1, min(limit, 100))
    async with state.pool.acquire() as c:
        rows = await c.fetch(
            "select session_id, symbol, side, leverage, margin, pnl, trades, closed_at "
            "from wu.bot_sessions where telegram_id = $1 and status = 'closed' and closed_at is not null "
            "order by closed_at desc limit $2",
            user.id,
            limit,
        )
    items = [
        {
            "id": r["session_id"],
            "symbol": r["symbol"],
            "side": r["side"],
            "leverage": r["leverage"],
            "margin": format(r["margin"], "f"),
            "pnl": format(r["pnl"], "f"),
            "trades": r["trades"],
            "closedAt": int(r["closed_at"].timestamp() * 1000),
        }
        for r in rows
    ]
    return {"items": items}


@app.post("/api/paper/swap")
async def paper_swap(
    body: SwapBody,
    account_id: int = Depends(current_account),
    key: str = Depends(idempotency_key),
):
    result = await _provider().swap(account_id, key, body.fromAsset, body.toAsset, body.amount)
    return await _with_state(account_id, result)


@app.post("/api/paper/reset")
async def paper_reset(
    account_id: int = Depends(current_account),
    key: str = Depends(idempotency_key),
):
    result = await _provider().reset(account_id, key)
    return await _with_state(account_id, result)


@app.post("/api/paper/spot/orders")
async def paper_spot_order(
    body: SpotBody,
    account_id: int = Depends(current_account),
    key: str = Depends(idempotency_key),
):
    result = await _provider().spot_order(account_id, key, body.instrument, body.side, body.qty, body.limitPrice)
    return await _with_state(account_id, result)


@app.post("/api/paper/perp/positions")
async def paper_open_position(
    body: OpenBody,
    account_id: int = Depends(current_account),
    key: str = Depends(idempotency_key),
):
    if state.pool:
        await mexc.ensure_perp_instrument(state.pool, body.instrument)
        if state.paper:
            await state.paper.load_instruments()
    cap = mexc.max_leverage_for_instrument(body.instrument)
    inst = state.paper._instrument(body.instrument, "perp") if state.paper else None
    db_cap = int(inst["max_leverage"]) if inst else None
    effective_cap = min(500, cap if cap is not None else (db_cap if db_cap is not None else 500))
    if body.leverage > effective_cap:
        raise HTTPException(400, f"Плечо выше max ({effective_cap}×)")
    from wu_api import leverage_brackets as lev_brackets

    mark = mexc.futures_mark_price(body.instrument.split("-")[0])
    lev_brackets.assert_leverage_for_margin(body.leverage, body.margin, mark)
    result = await _provider().open_position(
        account_id, key, body.instrument, body.side, body.leverage, body.margin, body.tp, body.sl
    )
    return await _with_state(account_id, result)


@app.post("/api/paper/perp/orders")
async def paper_perp_limit_order(
    body: PerpOrderBody,
    account_id: int = Depends(current_account),
    key: str = Depends(idempotency_key),
):
    if state.pool:
        await mexc.ensure_perp_instrument(state.pool, body.instrument)
        if state.paper:
            await state.paper.load_instruments()
    cap = mexc.max_leverage_for_instrument(body.instrument)
    inst = state.paper._instrument(body.instrument, "perp") if state.paper else None
    db_cap = int(inst["max_leverage"]) if inst else None
    effective_cap = min(500, cap if cap is not None else (db_cap if db_cap is not None else 500))
    if body.leverage > effective_cap:
        raise HTTPException(400, f"Плечо выше max ({effective_cap}×)")
    from wu_api import leverage_brackets as lev_brackets

    mark = mexc.futures_mark_price(body.instrument.split("-")[0])
    lev_brackets.assert_leverage_for_margin(body.leverage, body.margin, mark)
    if body.type == "limit" and body.limitPrice is not None and mark and mark > 0:
        lp = float(body.limitPrice)
        lo, hi = mark * 0.9, mark * 1.1
        if lp < lo or lp > hi:
            raise HTTPException(
                400,
                f"Цена должна быть в пределах {lo:.1f} – {hi:.1f}",
            )
    if body.type == "conditional" and body.triggerPrice is not None and mark and mark > 0:
        tp = float(body.triggerPrice)
        lo, hi = mark * 0.9, mark * 1.1
        if tp < lo or tp > hi:
            raise HTTPException(
                400,
                f"Trigger должен быть в пределах {lo:.1f} – {hi:.1f}",
            )
    if body.type == "conditional":
        result = await _provider().place_perp_conditional(
            account_id,
            key,
            body.instrument,
            body.side,
            body.leverage,
            body.margin,
            body.triggerPrice,
            body.tp,
            body.sl,
        )
    else:
        result = await _provider().place_perp_limit(
            account_id,
            key,
            body.instrument,
            body.side,
            body.leverage,
            body.margin,
            body.limitPrice,
            body.tp,
            body.sl,
        )
    return await _with_state(account_id, result)


@app.post("/api/paper/perp/orders/{order_id}/cancel")
async def paper_perp_limit_cancel(
    order_id: str,
    account_id: int = Depends(current_account),
    key: str = Depends(idempotency_key),
):
    result = await _provider().cancel_perp_limit(account_id, key, order_id)
    return await _with_state(account_id, result)


@app.post("/api/paper/perp/positions/{position_id}/close")
async def paper_close_position(
    position_id: str,
    body: CloseBody = CloseBody(),
    account_id: int = Depends(current_account),
    key: str = Depends(idempotency_key),
):
    result = await _provider().close_position(
        account_id, key, position_id, close_qty=body.qty, close_pct=body.pct,
    )
    return await _with_state(account_id, result)


@app.patch("/api/paper/perp/positions/{position_id}/tpsl")
async def paper_update_tpsl(
    position_id: str,
    body: TpslBody,
    account_id: int = Depends(current_account),
    key: str = Depends(idempotency_key),
):
    result = await _provider().update_position_tpsl(account_id, key, position_id, body.tp, body.sl)
    return await _with_state(account_id, result)


# ---------------------------------------------------------------- статика webapp
_WEBAPP_DIST = Path(__file__).resolve().parents[2] / "webapp" / "dist"
if _WEBAPP_DIST.is_dir():
    from fastapi.staticfiles import StaticFiles
    from starlette.responses import FileResponse

    _NO_CACHE = {"Cache-Control": "no-cache, no-store, must-revalidate", "Pragma": "no-cache"}
    _ASSET_CACHE = {"Cache-Control": "public, max-age=31536000, immutable"}

    @app.get("/app/{rest:path}")
    async def webapp_spa(rest: str):
        fpath = _WEBAPP_DIST / rest
        if fpath.is_file() and ".." not in rest:
            headers = _ASSET_CACHE if rest.startswith("assets/") or "/assets/" in rest else _NO_CACHE
            return FileResponse(fpath, headers=headers)
        return FileResponse(_WEBAPP_DIST / "index.html", headers=_NO_CACHE)

    app.mount("/assets", StaticFiles(directory=str(_WEBAPP_DIST / "assets")), name="webapp-assets")
