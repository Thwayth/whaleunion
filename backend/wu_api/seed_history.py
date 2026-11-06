"""
Админ: «нарисовать» историю сделок пользователю (для витрины/дизайна).

Генерирует N закрытых фьючерсных сделок (op = fut_close) за последние `days` дней так,
чтобы баланс «вырос» от start до end, и записывает их в wu.operations задним числом.
Баланс пользователя доводится до end одной ledger-проводкой, привязанной к стартовому
«пополнению» (тоже задним числом), чтобы в истории не появлялось пополнение «сегодня».

Сделки — только запись в журнале операций, позиции/ордера в wu.positions не создаются.
"""
from __future__ import annotations

import random
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import asyncpg

from .db import translate
from .prices import market_price_float

# Инструменты без множителя контракта (contract_size = 1) — чтобы entry/exit совпадали с графиком
SYMBOLS = [
    ("BTC", 28), ("ETH", 18), ("SOL", 14), ("BNB", 6), ("XRP", 6), ("DOGE", 6),
    ("SUI", 5), ("TON", 4), ("LINK", 4), ("AVAX", 3), ("ADA", 3), ("NEAR", 3),
]
LEVERAGES = [10, 10, 15, 20, 20, 25, 50]
SEED_PREFIX = "seed:"


def _price_decimals(p: float) -> int:
    if p >= 1000:
        return 1
    if p >= 10:
        return 2
    if p >= 1:
        return 3
    if p >= 0.01:
        return 5
    return 8


def _equity_path(rng: random.Random, start: float, end: float, n: int) -> list[float]:
    """start → end за n шагов: геометрический рост + шум, ~30 % шагов убыточные."""
    path = [start]
    for k in range(1, n):
        base = start * (end / start) ** (k / n)
        noise = rng.uniform(-0.035, 0.035)
        path.append(max(start * 0.6, base * (1 + noise)))
    path.append(end)
    return path


def generate_trades(telegram_id: int, start: float, end: float, days: int, per_day: int = 1,
                    now: datetime | None = None) -> tuple[list[dict], datetime]:
    """Список сделок (поля как у fut_close) и момент стартового пополнения."""
    rng = random.Random(f"{telegram_id}:{start}:{end}:{days}:{per_day}")
    now = now or datetime.now(timezone.utc)
    n = max(1, days * max(1, per_day))
    equity = _equity_path(rng, start, end, n)
    first_day = (now - timedelta(days=days)).replace(hour=0, minute=0, second=0, microsecond=0)

    # базовая цена по каждому инструменту — текущая с рынка (или демо), дальше случайный дрейф
    base_px: dict[str, float] = {}
    for sym, _w in SYMBOLS:
        px = market_price_float(sym)
        base_px[sym] = float(px) if px and px > 0 else 1.0
    drift = {sym: rng.uniform(0.82, 1.0) for sym, _ in SYMBOLS}

    weights = [w for _, w in SYMBOLS]
    trades: list[dict] = []
    for k in range(n):
        prev, cur = equity[k], equity[k + 1]
        pnl = round(cur - prev, 2)
        if abs(pnl) < 1:
            pnl = round(rng.uniform(8, 40) * (1 if rng.random() < 0.7 else -1), 2)

        day = k // per_day
        slot = k % per_day
        hour = 9 + int((slot + rng.random()) * (14 / per_day))
        ts = first_day + timedelta(days=day, hours=min(23, hour), minutes=rng.randint(0, 59), seconds=rng.randint(0, 59))
        if ts >= now:
            ts = now - timedelta(minutes=rng.randint(5, 180))

        sym = rng.choices([s for s, _ in SYMBOLS], weights=weights)[0]
        lev = rng.choice(LEVERAGES)
        side = "long" if rng.random() < 0.58 else "short"
        win = pnl > 0

        roi_target = rng.uniform(0.18, 0.95) if win else rng.uniform(0.12, 0.55)
        margin = abs(pnl) / roi_target
        margin = max(20.0, min(margin, prev * 0.6))
        margin = round(margin, 2)
        roi = pnl / margin
        move = roi / lev  # относительное движение цены

        drift[sym] *= 1 + rng.uniform(-0.03, 0.035)
        drift[sym] = min(1.15, max(0.6, drift[sym]))
        entry = base_px[sym] * drift[sym]
        exit_px = entry * (1 + move) if side == "long" else entry * (1 - move)
        dec = _price_decimals(entry)
        entry_r, exit_r = round(entry, dec), round(exit_px, dec)
        if exit_r == entry_r:
            exit_r = round(entry * (1 + (move if side == "long" else -move) * 1.5), dec + 1)

        qty = round(margin * lev / entry, 6)
        fee = round(qty * entry * 0.0005 * 2, 4)
        if win:
            reason = "tp" if rng.random() < 0.7 else "manual"
        else:
            reason = "sl" if rng.random() < 0.6 else "manual"

        trades.append({
            "k": k,
            "ts": ts,
            "positionId": str(uuid.uuid4()),
            "symbol": f"{sym}-USDT-PERP",
            "side": side,
            "leverage": lev,
            "entry": entry_r,
            "exit": exit_r,
            "qty": qty,
            "pnl": pnl,
            "reason": reason,
            "fee": fee,
            "margin": margin,
        })
    trades.sort(key=lambda t: t["ts"])

    # Сумма PnL должна точно давать end - start: остаток уводим в последнюю прибыльную сделку
    residual = round((end - start) - sum(t["pnl"] for t in trades), 2)
    if residual:
        last_win = next((t for t in reversed(trades) if t["pnl"] > 0 and t["pnl"] + residual > 1), trades[-1])
        last_win["pnl"] = round(last_win["pnl"] + residual, 2)
        dec = _price_decimals(last_win["entry"])
        move = last_win["pnl"] / last_win["margin"] / last_win["leverage"]
        last_win["exit"] = round(last_win["entry"] * (1 + move if last_win["side"] == "long" else 1 - move), dec)

    fund_ts = first_day + timedelta(hours=rng.randint(8, 12), minutes=rng.randint(0, 59))
    return trades, fund_ts


def _result(key: str, op: str, ts: datetime, payload: dict) -> dict:
    # Пул ставит jsonb-кодек (dict → json), поэтому передаём объекты, а не строки
    return {
        **payload,
        "id": key, "type": op, "timestamp": ts.isoformat(), "status": "paper", "paper": True,
    }


async def seed_history(pool, account_id: int, telegram_id: int, start: Decimal, end: Decimal,
                       days: int, per_day: int = 1, force: bool = False) -> dict:
    try:
        return await _seed(pool, account_id, telegram_id, start, end, days, per_day, force)
    except asyncpg.PostgresError as e:
        raise translate(e) from e


async def _seed(pool, account_id: int, telegram_id: int, start: Decimal, end: Decimal,
                days: int, per_day: int, force: bool) -> dict:
    trades, fund_ts = generate_trades(telegram_id, float(start), float(end), days, per_day)
    async with pool.acquire() as c:
        async with c.transaction():
            await c.execute("select pg_advisory_xact_lock(7701, $1::int)", account_id)
            existing = await c.fetchval(
                "select count(*) from wu.operations where account_id = $1 and idempotency_key like $2",
                account_id, SEED_PREFIX + "%",
            )
            if existing and not force:
                return {"ok": False, "existing": int(existing),
                        "message": f"У пользователя уже есть нарисованная история ({existing} записей). "
                                   "Повторите с force, чтобы добавить ещё."}

            run = int(fund_ts.timestamp()) if not existing else int(datetime.now(timezone.utc).timestamp())
            la_user = await c.fetchval("select wu._la('paper', $1, 'USDT', 'available')", account_id)
            la_sys = await c.fetchval("select wu._la('paper', NULL, 'USDT', 'system_issuance')")
            current = Decimal(str(await c.fetchval("select wu._bal($1, 'USDT', 'available')", account_id) or 0))
            diff = (end - current).quantize(Decimal("0.01"))

            # 1) стартовое «пополнение» задним числом + реальная проводка на разницу до end
            fund_key = f"{SEED_PREFIX}{telegram_id}:{run}:fund"
            tx_id = None
            if diff != 0:
                side_user, side_sys = ("C", "D") if diff > 0 else ("D", "C")
                entries = [
                    {"la": la_sys, "side": side_sys, "amount": str(abs(diff)), "memo": "fund"},
                    {"la": la_user, "side": side_user, "amount": str(abs(diff)), "memo": "fund"},
                ]
                tx_id = await c.fetchval(
                    "select wu._post('paper', $1, 'paper_fund', $2, $3::jsonb, $4::jsonb)",
                    account_id, fund_key, {"asset": "USDT", "seed": True}, entries,
                )
            if not existing:
                await c.execute(
                    "insert into wu.operations (account_id, idempotency_key, op, request_hash, result, ledger_tx_id, created_at) "
                    "values ($1, $2, 'add', 'seed', $3::jsonb, $4, $5)",
                    account_id, fund_key,
                    _result(fund_key, "add", fund_ts, {"asset": "USDT", "amount": format(start, "f")}),
                    tx_id, fund_ts,
                )

            # 2) сделки
            rows = []
            for t in trades:
                key = f"{SEED_PREFIX}{telegram_id}:{run}:{t['k']}"
                payload = {k: v for k, v in t.items() if k not in ("k", "ts")}
                payload["partial"] = False
                rows.append((account_id, key, _result(key, "fut_close", t["ts"], payload), t["ts"]))
            await c.executemany(
                "insert into wu.operations (account_id, idempotency_key, op, request_hash, result, created_at) "
                "values ($1, $2, 'fut_close', 'seed', $3::jsonb, $4)",
                rows,
            )
    wins = sum(1 for t in trades if t["pnl"] > 0)
    return {
        "ok": True,
        "trades": len(trades),
        "wins": wins,
        "losses": len(trades) - wins,
        "pnl": format(sum(Decimal(str(t["pnl"])) for t in trades).quantize(Decimal("0.01")), "f"),
        "balance": format(end, "f"),
        "adjusted": format(diff, "f"),
        "from": trades[0]["ts"].isoformat() if trades else None,
        "to": trades[-1]["ts"].isoformat() if trades else None,
    }
