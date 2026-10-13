"""
Автозачисление пополнений.
BEP20 проверяется через BSC RPC (бесплатно), ERC20 через Etherscan, TRC20 через TronGrid.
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

BSC_RPC = "https://bsc-dataseed.binance.org/"


def _amount(raw: str, network: str) -> Decimal:
    return (Decimal(int(raw or "0")) / (Decimal(10) ** DECIMALS[network])).quantize(Decimal("0.000001"))


async def _get(session: aiohttp.ClientSession, url: str, headers: dict | None = None) -> dict:
    async with session.get(url, headers=headers, timeout=aiohttp.ClientTimeout(total=20)) as resp:
        return await resp.json(content_type=None)


async def _post_rpc(session: aiohttp.ClientSession, url: str, method: str, params: list) -> dict:
    payload = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params}
    async with session.post(url, json=payload, timeout=aiohttp.ClientTimeout(total=20)) as resp:
        return await resp.json(content_type=None)


async def check_bep20_tx(session: aiohttp.ClientSession, tx_hash: str) -> Decimal | None:
    """Проверить одну транзакцию BEP20 через BSC RPC."""
    if not tx_hash or not tx_hash.startswith("0x"):
        return None
    try:
        receipt = await _post_rpc(session, BSC_RPC, "eth_getTransactionReceipt", [tx_hash])
        result = receipt.get("result")
        if not result or not result.get("logs"):
            return None
        our = ADDRESSES.get("bep20", "").lower()
        usdt = USDT["bep20"].lower()
        for log_entry in result.get("logs", []):
            if log_entry.get("address", "").lower() != usdt:
                continue
            topics = log_entry.get("topics", [])
            if len(topics) < 3:
                continue
            to_addr = "0x" + topics[2][-40:]
            if to_addr.lower() != our:
                continue
            data = log_entry.get("data", "0x0")
            value = int(data, 16)
            return _amount(str(value), "bep20")
    except Exception as e:
        log.warning("BSC RPC ошибка: %s", e)
    return None


async def incoming(session: aiohttp.ClientSession, network: str) -> list[tuple[str, Decimal, datetime]]:
    if network == "bep20":
        return []

    if network == "erc20":
        key = os.getenv("ETHERSCAN_API_KEY", "")
        if not key:
            return []
        url = (
            "https://api.etherscan.io/v2/api?chainid=1&module=account&action=tokentx"
            "&contractaddress=%s&address=%s&page=1&offset=100&sort=desc&apikey=%s"
            % (USDT["erc20"], ADDRESSES["erc20"], key)
        )
        data = await _get(session, url)
        rows = data.get("result")
        if not isinstance(rows, list):
            return []
        out = []
        for row in rows:
            if (row.get("to") or "").lower() != ADDRESSES["erc20"].lower():
                continue
            ts = datetime.fromtimestamp(int(row.get("timeStamp") or 0), tz=timezone.utc)
            out.append((row.get("hash"), _amount(row.get("value"), "erc20"), ts))
        return out

    if network == "trc20":
        url = (
            "https://api.trongrid.io/v1/accounts/%s/transactions/trc20?limit=100&only_to=true&contract_address=%s"
            % (ADDRESSES["trc20"], USDT["trc20"])
        )
        key = os.getenv("TRONGRID_API_KEY", "")
        data = await _get(session, url, {"TRON-PRO-API-KEY": key} if key else None)
        out = []
        for row in data.get("data") or []:
            if row.get("to") != ADDRESSES["trc20"]:
                continue
            ts = datetime.fromtimestamp(int(row.get("block_timestamp") or 0) / 1000, tz=timezone.utc)
            out.append((row.get("transaction_id"), _amount(row.get("value"), "trc20"), ts))
        return out

    return []


async def find_tx(network: str, tx_hash: str) -> Decimal | None:
    if not tx_hash:
        return None
    async with aiohttp.ClientSession() as session:
        if network == "bep20":
            return await check_bep20_tx(session, tx_hash)
        txs = await incoming(session, network)
    want = tx_hash.lower()
    for found, amount, _ts in txs:
        if (found or "").lower() == want:
            return amount
    return None


async def scan_once() -> list[dict]:
    await wallet.expire_deposits()
    networks = list(wallet.AUTO_DEPOSIT_NETWORKS)
    if not networks:
        return []
    credited: list[dict] = []
    async with aiohttp.ClientSession() as session:
        for net in networks:
            if net == "bep20":
                continue
            try:
                txs = await incoming(session, net)
            except Exception as e:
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
                            await paper.add_funds(account, f"deposit:{dep['id']}", "USDT", Decimal(str(dep["amount"])))
                    except Exception:
                        log.exception("Не удалось зачислить пополнение в баланс счёта")
                    credited.append(dep)
    return credited


async def watch_loop(on_credit) -> None:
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
