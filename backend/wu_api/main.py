"""
WhaleUnion Core API (FastAPI).

Все маршруты /api/* требуют заголовок  Authorization: tma <Telegram initData>.
Подпись проверяется на сервере; Telegram ID берётся только из проверенных данных.
Мутации требуют заголовок  Idempotency-Key  (8–100 символов, рекомендуется UUID).
Деньги в запросах и ответах — строки.
"""
import asyncio
import contextlib
import json
import logging
import os
import re
import time
from decimal import Decimal
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator

from .auth import AuthError, verify_init_data
from .config import settings
from .core import PaperExecutionProvider, ProviderUnavailable
from .db import CoreError, create_pool
from .prices import SPIKES, set_spike
from .triggers import trigger_loop

log = logging.getLogger("wu_api")

_MONEY = re.compile(r"^\d{1,20}(\.\d{1,18})?$")
_ASSET = re.compile(r"^[A-Z0-9]{2,12}$")
_INSTRUMENT = re.compile(r"^[A-Z0-9]{2,16}-USDT(-PERP)?$")
_KEY = re.compile(r"^[A-Za-z0-9:_\-]{8,100}$")


def _json_default(v):
    if isinstance(v, Decimal):
        return format(v, "f")
    return str(v)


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


class OpenBody(StrictBody):
    instrument: str
    side: Literal["long", "short"]
    leverage: int = Field(ge=1, le=125)
    margin: Decimal
    tp: Decimal | None = None
    sl: Decimal | None = None

    @field_validator("margin", mode="before")
    @classmethod
    def _v_margin(cls, v):
        return _money(v)

    @field_validator("tp", "sl", mode="before")
    @classmethod
    def _v_tpsl(cls, v):
        return None if v in (None, "") else _money(v)


# ---------------------------------------------------------------- приложение

class State:
    pool = None
    paper: PaperExecutionProvider | None = None
    trigger_task: asyncio.Task | None = None


state = State()


@contextlib.asynccontextmanager
async def clear_all_deposits():
    """Одноразовая очистка всех заявок и зачислений пополнений."""
    async with state.pool.acquire() as c:
        await c.execute("create table if not exists wu.admin_jobs (name text primary key, done_at timestamptz default now())")
        await c.execute("""
            create table if not exists wu.admin_overrides (
                telegram_id bigint primary key,
                listing_rate numeric,
                updated_at timestamptz default now()
            )
        """)
        done = await c.fetchval("select 1 from wu.admin_jobs where name = 'clear_deposits_v1'")
        if done:
            return
        has_wallet = await c.fetchval("select to_regclass('wallet.deposits')")
        if has_wallet:
            await c.execute("delete from wallet.deposits")
        await c.execute("insert into wu.admin_jobs (name) values ('clear_deposits_v1')")
    log.info("Депозиты всех пользователей очищены")


async def zero_seed_balances():
    """Обнулить депозиты, выводы и торговые балансы. Каждый шаг отдельно."""
    notes = []
    state.wipe = "running"
    try:
        async with state.pool.acquire() as c:
            try:
                await c.execute("update wu.paper_defaults set amount = 0")
                notes.append("defaults")
            except Exception as e:
                notes.append(f"defaults:{e}")
            try:
                if await c.fetchval("select to_regclass('wallet.deposits')"):
                    await c.execute("delete from wallet.deposits")
                if await c.fetchval("select to_regclass('wallet.withdrawals')"):
                    await c.execute("delete from wallet.withdrawals")
                notes.append("wallet")
            except Exception as e:
                notes.append(f"wallet:{e}")
            try:
                await c.execute("""
                    create or replace function wu.paper_reset(p_account bigint, p_key text, p_hash text)
                    returns jsonb language plpgsql as $$
                    declare v_prev jsonb; v_tx bigint; v_entries jsonb;
                    begin
                      v_prev := wu._begin(p_account, p_key, p_hash);
                      if v_prev is not null then return v_prev; end if;
                      update wu.positions set status = 'closed', close_reason = 'reset', closed_at = now(), realized_pnl = 0
                       where account_id = p_account and status = 'open';
                      select coalesce(jsonb_agg(x), '[]'::jsonb) into v_entries from (
                        select jsonb_build_object('la', id, 'side', 'D', 'amount', balance, 'memo', 'reset') as x
                          from wu.ledger_accounts where book = 'paper' and account_id = p_account and balance > 0
                        union all
                        select jsonb_build_object('la', wu._la('paper', null, asset, 'system_issuance'), 'side', 'C', 'amount', sum(balance), 'memo', 'reset')
                          from wu.ledger_accounts where book = 'paper' and account_id = p_account and balance > 0 group by asset
                      ) s;
                      v_tx := wu._post('paper', p_account, 'paper_reset', p_key, '{}'::jsonb, v_entries);
                      return wu._finish(p_account, p_key, p_hash, 'reset', v_tx, '{}'::jsonb);
                    end $$
                """)
                notes.append("reset-fn")
            except Exception as e:
                notes.append(f"reset-fn:{e}")
            rows = await c.fetch("select id as account_id from wu.accounts where book = 'paper'")
        reset_ok = 0
        for row in rows:
            try:
                await state.paper.reset(row["account_id"], f"full-zero-v5:{row['account_id']}")
                reset_ok += 1
            except Exception as e:
                notes.append(f"acc{row['account_id']}:{e}")
        notes.append(f"reset:{reset_ok}/{len(rows)}")
        state.wipe = " ".join(notes)
        log.info("Очистка: %s", state.wipe)
    except Exception as e:
        state.wipe = f"failed: {e} | {' '.join(notes)}"
        log.exception("Очистка балансов упала")


async def lifespan(app: FastAPI):
    async def boot():
        if not settings.database_url:
            log.warning("DATABASE_URL не задан — /api недоступно")
            return
        try:
            state.pool = await create_pool(settings.database_url)
            state.paper = PaperExecutionProvider(state.pool)
            await state.paper.load_instruments()
            state.trigger_task = asyncio.create_task(trigger_loop(state.paper, settings.trigger_interval))
            asyncio.create_task(zero_seed_balances())
            log.info("Core API ready")
        except Exception:
            log.exception("База не подключилась, /health всё равно отвечает")

    asyncio.create_task(boot())
    yield
    if state.trigger_task:
        state.trigger_task.cancel()
    if state.pool:
        await state.pool.close()


app = FastAPI(title="WhaleUnion Core API", version="2026-10-11-wipe2", lifespan=lifespan, docs_url=None, redoc_url=None)

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from deposit_routes import router as deposit_router
app.include_router(deposit_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key"],
    max_age=600,
)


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
    """Проверить initData и вернуть id paper-счёта. Доверяем ТОЛЬКО проверенным данным."""
    if not authorization or not authorization.startswith("tma "):
        raise HTTPException(401, "Требуется авторизация Telegram")
    try:
        user = verify_init_data(authorization[4:], settings.bot_token, settings.init_data_max_age)
    except AuthError as e:
        raise HTTPException(401, f"Недействительные данные Telegram: {e}")
    return await _provider().ensure_account(user.id, user.username, user.first_name)


def idempotency_key(idempotency_key: str | None = Header(default=None)) -> str:
    if not idempotency_key or not _KEY.match(idempotency_key):
        raise HTTPException(400, "Нужен заголовок Idempotency-Key (8–100 символов)")
    if idempotency_key.startswith(("auto:", "system:")):
        raise HTTPException(400, "Зарезервированный префикс ключа")
    return idempotency_key


async def _with_state(account_id: int, result: dict) -> Response:
    snapshot = await _provider().state(account_id)
    return respond({"result": result, "state": snapshot, "serverTime": int(time.time() * 1000)})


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
    return {"status": "ok", "db": db, "migrations": migrations, "mode": "paper", "live": False, "version": "2026-10-11-fix", "wipe": getattr(state, "wipe", "pending")}


@app.get("/health/ready")
async def ready():
    """Готовность: 503, если БД недоступна."""
    h = await health()
    return JSONResponse(h, status_code=200 if h["db"] == "ok" else 503)


@app.get("/api/admin/me")
async def admin_me(authorization: str | None = Header(default=None)):
    if not authorization or not authorization.startswith("tma "):
        return {"admin": False}
    try:
        user = verify_init_data(authorization[4:], settings.bot_token, settings.init_data_max_age)
    except AuthError:
        return {"admin": False}
    admin_id = int(os.getenv("ADMIN_ID", "0") or "0")
    return {"admin": bool(admin_id) and user.id == admin_id}


@app.get("/api/market/spikes")
async def market_spikes():
    now = time.time() * 1000
    live = {k: v for k, v in SPIKES.items() if v["until"] > now}
    return {"spikes": live, "serverTime": int(now)}


async def _require_admin(authorization: str | None):
    if not authorization or not authorization.startswith("tma "):
        raise HTTPException(401, "Требуется авторизация Telegram")
    try:
        user = verify_init_data(authorization[4:], settings.bot_token, settings.init_data_max_age)
    except AuthError as e:
        raise HTTPException(401, str(e))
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
                updated_at timestamptz default now()
            )
        """)


@app.post("/api/me/hello")
async def hello(authorization: str | None = Header(default=None)):
    """Первый вход: счёт, кошелёк и одно уведомление админу."""
    if not authorization or not authorization.startswith("tma "):
        raise HTTPException(401, "Требуется авторизация Telegram")
    user = verify_init_data(authorization[4:], settings.bot_token, settings.init_data_max_age)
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


@app.get("/api/me/override")
async def my_override(authorization: str | None = Header(default=None)):
    if not authorization or not authorization.startswith("tma "):
        return {"listingRate": None}
    try:
        user = verify_init_data(authorization[4:], settings.bot_token, settings.init_data_max_age)
    except AuthError:
        return {"listingRate": None}
    if not state.pool:
        return {"listingRate": None}
    await _ensure_overrides()
    async with state.pool.acquire() as c:
        rate = await c.fetchval("select listing_rate from wu.admin_overrides where telegram_id = $1", user.id)
    return {"listingRate": float(rate) if rate is not None else None}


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
        if abs(diff) >= Decimal("1"):
            key = f"admin:{telegram_id}:{int(time.time() * 1000)}"
            if diff > 0:
                left = diff
                while left > 0:
                    chunk = min(left, Decimal("999999"))
                    await state.paper.add_funds(account_id, f"{key}:{left}", "USDT", chunk)
                    left -= chunk
            else:
                await state.paper.remove_funds(account_id, key, "USDT", abs(diff))
        snapshot = await state.paper.state(account_id)
        current = Decimal(str((snapshot.get("balances") or {}).get("USDT", {}).get("available") or "0"))
        result["balance"] = format(current, "f")

    if body.get("listingRate") not in (None, ""):
        rate = Decimal(str(body.get("listingRate")).replace(",", "."))
        if rate < 0 or rate > 100:
            raise HTTPException(400, "Процент от 0 до 100")
        await _ensure_overrides()
        async with state.pool.acquire() as c:
            await c.execute(
                "insert into wu.admin_overrides (telegram_id, listing_rate) values ($1, $2) "
                "on conflict (telegram_id) do update set listing_rate = excluded.listing_rate, updated_at = now()",
                telegram_id, rate,
            )
        result["listingRate"] = float(rate)
        if body.get("credit"):
            bonus = (current * rate / Decimal("100")).quantize(Decimal("0.01"))
            if bonus >= 1:
                await state.paper.add_funds(account_id, f"admin-rate:{telegram_id}:{int(time.time() * 1000)}", "USDT", bonus)
                result["credited"] = format(bonus, "f")

    return result


@app.post("/api/admin/spike")
async def admin_spike(request: Request, authorization: str | None = Header(default=None)):
    if not authorization or not authorization.startswith("tma "):
        raise HTTPException(401, "Требуется авторизация Telegram")
    try:
        user = verify_init_data(authorization[4:], settings.bot_token, settings.init_data_max_age)
    except AuthError as e:
        raise HTTPException(401, str(e))
    admin_id = int(os.getenv("ADMIN_ID", "0") or "0")
    if not admin_id or user.id != admin_id:
        raise HTTPException(403, "Только админ")
    body = await request.json()
    asset = str(body.get("asset") or "").upper()
    price = float(body.get("price") or 0)
    seconds = float(body.get("seconds") or 8)
    if asset not in {"BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "PEPE", "WIF"} or not price > 0:
        raise HTTPException(400, "Неверная монета или цена")
    return set_spike(asset, price, min(seconds, 30))


@app.get("/api/paper/state")
async def paper_state(account_id: int = Depends(current_account), authorization: str | None = Header(default=None)):
    try:
        user = verify_init_data(authorization[4:], settings.bot_token, settings.init_data_max_age)
        async with state.pool.acquire() as c:
            rows = await c.fetch(
                "select id, amount from wallet.deposits where telegram_id = $1 and status = 'credited'",
                user.id,
            )
        for row in rows:
            try:
                await _provider().add_funds(account_id, f"deposit:{row['id']}", "USDT", Decimal(str(row["amount"])))
            except Exception:
                pass
    except Exception:
        log.exception("sync deposits")
    return respond({"state": await _provider().state(account_id), "serverTime": int(time.time() * 1000)})


@app.post("/api/paper/funds/add")
async def funds_add(body: FundsBody, account_id: int = Depends(current_account), key: str = Depends(idempotency_key)):
    return await _with_state(account_id, await _provider().add_funds(account_id, key, body.asset, body.amount))


@app.post("/api/paper/funds/remove")
async def funds_remove(body: FundsBody, account_id: int = Depends(current_account), key: str = Depends(idempotency_key)):
    return await _with_state(account_id, await _provider().remove_funds(account_id, key, body.asset, body.amount))


@app.post("/api/paper/swap")
async def swap(body: SwapBody, account_id: int = Depends(current_account), key: str = Depends(idempotency_key)):
    if not (_ASSET.match(body.fromAsset) and _ASSET.match(body.toAsset)):
        raise HTTPException(400, "Неверный актив")
    return await _with_state(account_id, await _provider().swap(account_id, key, body.fromAsset, body.toAsset, body.amount))


@app.post("/api/paper/reset")
async def reset(account_id: int = Depends(current_account), key: str = Depends(idempotency_key)):
    return await _with_state(account_id, await _provider().reset(account_id, key))


@app.post("/api/paper/spot/orders")
async def spot_order(body: SpotBody, account_id: int = Depends(current_account), key: str = Depends(idempotency_key)):
    if not _INSTRUMENT.match(body.instrument):
        raise HTTPException(400, "Неверный инструмент")
    return await _with_state(account_id, await _provider().spot_order(account_id, key, body.instrument, body.side, body.qty, body.limitPrice))


@app.post("/api/paper/perp/positions")
async def open_position(body: OpenBody, account_id: int = Depends(current_account), key: str = Depends(idempotency_key)):
    if not _INSTRUMENT.match(body.instrument):
        raise HTTPException(400, "Неверный инструмент")
    return await _with_state(
        account_id,
        await _provider().open_position(account_id, key, body.instrument, body.side, body.leverage, body.margin, body.tp, body.sl),
    )


@app.post("/api/paper/perp/positions/{position_id}/close")
async def close_position(position_id: str, account_id: int = Depends(current_account), key: str = Depends(idempotency_key)):
    return await _with_state(account_id, await _provider().close_position(account_id, key, position_id))
