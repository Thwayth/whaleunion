"""
Автозачисление пополнений по уникальной сумме.

Пользователь просит 10 USDT в сети TRC20 — бот выдаёт 10.017. Хвост закреплён за
заявкой на 60 минут (и ещё сутки ловим позднюю оплату). Проверщик раз в 30 секунд
смотрит входящие USDT на общий адрес и зачисляет заявку один раз по hash транзакции.
Состояние — в Postgres (схема wallet), поэтому деплой и перезапуск ничего не теряют.

Ключи читаются из окружения Render:
  ETHERSCAN_API_KEY  — BEP20 (chainid 56) и ERC20 (chainid 1), Etherscan API v2
  TRONGRID_API_KEY   — TRC20 (необязательно, без него ниже лимиты)
Solana пока проверяется вручную: админ зачисляет командой /credit.
"""
from __future__ import annotations

import asyncio
import logging
import os
from datetime import datetime, timezone
from decimal import Decimal

import aiohttp

from services import wallet
from services.wallet import ADDRESSES

log = logging.getLogger("deposit_watch")
_seen: set[str] = set()

USDT = {
    "bep20": "0x55d398326f99059fF775485246999027B3197955",
    "erc20": "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    "trc20": "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t",
    "sol": "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
}
DECIMALS = {"bep20": 18, "erc20": 6, "trc20": 6, "sol": 6}
INTERVAL = 30


def _amount(raw: str, network: str) -> Decimal:
    # точно, без float: 10017000 / 10^6 = 10.017
    return (Decimal(int(raw or "0")) / (Decimal(10) ** DECIMALS[network])).quantize(Decimal("0.000001"))


async def _get(session: aiohttp.ClientSession, url: str, headers: dict | None = None) -> dict:
    async with session.get(url, headers=headers, timeout=aiohttp.ClientTimeout(total=20)) as resp:
        return await resp.json(content_type=None)


async def incoming(session: aiohttp.ClientSession, network: str) -> list[tuple[str, Decimal, datetime]]:
    """Последние входящие USDT на адрес платформы: [(tx_hash, сумма, время)]."""
    if network in ("bep20", "erc20"):
        key = os.getenv("ETHERSCAN_API_KEY", "")
        if not key:
            log.warning("ETHERSCAN_API_KEY не задан — %s не проверяется", network)
            return []
        chainid = 56 if network == "bep20" else 1
        url = (
            "https://api.etherscan.io/v2/api?chainid=%s&module=account&action=tokentx"
            "&contractaddress=%s&address=%s&page=1&offset=100&sort=desc&apikey=%s"
            % (chainid, USDT[network], ADDRESSES[network], key)
        )
        data = await _get(session, url)
        rows = data.get("result")
        if not isinstance(rows, list):
            if data.get("message") not in ("No transactions found",):
                log.warning("Etherscan %s: %s", network, str(rows or data)[:200])
            return []
        out = []
        for row in rows:
            if (row.get("to") or "").lower() != ADDRESSES[network].lower():
                continue
            ts = datetime.fromtimestamp(int(row.get("timeStamp") or 0), tz=timezone.utc)
            out.append((row.get("hash"), _amount(row.get("value"), network), ts))
        return out

    if network == "trc20":
        url = (
            "https://api.trongrid.io/v1/accounts/%s/transactions/trc20?limit=100&only_to=true&contract_address=%s"
            % (ADDRESSES["trc20"], USDT["trc20"])
        )
        key = os.getenv("TRONGRID_API_KEY", "")
        data = await _get(session, url, {"TRON-PRO-API-KEY": key} if key else None)
        if not data.get("success", True):
            log.warning("TronGrid: %s", str(data)[:200])
        out = []
        for row in data.get("data") or []:
            if row.get("to") != ADDRESSES["trc20"]:
                continue
            ts = datetime.fromtimestamp(int(row.get("block_timestamp") or 0) / 1000, tz=timezone.utc)
            out.append((row.get("transaction_id"), _amount(row.get("value"), "trc20"), ts))
        return out

    return []  # sol — ручная проверка


async def find_tx(network: str, tx_hash: str) -> Decimal | None:
    """Найти входящий USDT на наш адрес по hash. None, если перевода нет."""
    if not tx_hash:
        return None
    async with aiohttp.ClientSession() as session:
        txs = await incoming(session, network)
    want = tx_hash.lower()
    for found, amount, _ts in txs:
        if (found or "").lower() == want:
            return amount
    return None


async def scan_once() -> list[dict]:
    """Один проход: истечь старые заявки, зачислить найденные переводы."""
    await wallet.expire_deposits()
    networks = list(wallet.AUTO_DEPOSIT_NETWORKS)
    if not networks:
        return []
    credited: list[dict] = []
    async with aiohttp.ClientSession() as session:
        for net in networks:
            try:
                txs = await incoming(session, net)
            except Exception as e:  # сеть/API недоступны — попробуем в следующий раз
                log.warning("Не удалось получить переводы %s: %s", net, e)
                continue
            for tx_hash, amount, ts in txs:
                key = f"{net}:{tx_hash}"
                if key in _seen:
                    continue
                _seen.add(key)
                dep = await wallet.credit_any(net, tx_hash, amount, ts)
                if not dep:
                    dep = await wallet.match_deposit(net, tx_hash, amount, ts)
                if dep:
                    log.info("Зачислено пополнение #%s: %s USDT %s tx=%s", dep["id"], dep["amount"], net, tx_hash)
                    try:
                        from wu_api.core import PaperExecutionProvider
                        from wu_api.db import create_pool
                        from wu_api.config import settings
                        if not getattr(scan_once, "_paper", None) and settings.database_url:
                            pool = await create_pool(settings.database_url)
                            scan_once._paper = PaperExecutionProvider(pool)
                        paper = getattr(scan_once, "_paper", None)
                        if paper and dep.get("telegram_id"):
                            account = await paper.ensure_account(int(dep["telegram_id"]), None, None)
                            await paper.add_funds(
                                account,
                                f"deposit:{dep['id']}",
                                "USDT",
                                Decimal(str(dep["amount"])),
                            )
                    except Exception:
                        log.exception("Не удалось зачислить пополнение в баланс счёта")
                    credited.append(dep)
    return credited


async def watch_loop(on_credit) -> None:
    """Бесконечный цикл проверки; on_credit(deposit) — уведомить пользователя и админа."""
    log.info("Проверка пополнений запущена (каждые %s с)", INTERVAL)
    while True:
        try:
            for dep in await scan_once():
                try:
                    await on_credit(dep)
                except Exception:
                    log.exception("Не удалось отправить уведомление о пополнении #%s", dep.get("id"))
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("Ошибка проверки пополнений")
        await asyncio.sleep(INTERVAL)
