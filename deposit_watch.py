"""
Автозачисление по уникальной сумме.

Пользователь просит 10 USDT в сети bep20. Бот выдаёт 10.017.
Хвост закреплён за заявкой на 60 минут. Проверщик ищет входящий USDT
на общий адрес и зачисляет один раз по hash.

Ключи читаются из окружения Render:
  ETHERSCAN_API_KEY  — BEP20 (chainid 56) и ERC20 (chainid 1)
  TRONGRID_API_KEY   — TRC20
  SOLANA_RPC_URL     — Solana

Зачисление сейчас пишет заявку в data/deposits.json и шлёт сообщения.
Подключение к paper-ledger — функция credit_ledger(), её надо связать
с wu.paper fund, когда будет общий db-пул в процессе бота.
"""
from __future__ import annotations

import asyncio
import json
import os
import time
from pathlib import Path

import aiohttp

DATA = Path(os.getenv("DEPOSIT_DB", "data/deposits.json"))
ADDRESSES = {
    "bep20": "0x9A8f5a769E497e865a1c51179f8A9be1aBfA62a8",
    "erc20": "0x9A8f5a769E497e865a1c51179f8A9be1aBfA62a8",
    "trc20": "TFqgnafWUGYMgRKbCeahAkTZpqHTuPrMZw",
    "sol": "7jaNmT29binqvTtpPA8F28EJYZSXdW9G1wpELFqwgNjr",
}
USDT = {
    "bep20": "0x55d398326f99059fF775485246999027B3197955",
    "erc20": "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    "trc20": "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t",
    "sol": "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
}
DECIMALS = {"bep20": 18, "erc20": 6, "trc20": 6, "sol": 6}
TTL = 60 * 60


def _load():
    if not DATA.exists():
        return {"invoices": [], "seen": []}
    return json.loads(DATA.read_text())


def _save(db):
    DATA.parent.mkdir(parents=True, exist_ok=True)
    DATA.write_text(json.dumps(db, ensure_ascii=False, indent=2))


def create_invoice(user_id: int, network: str, amount: float) -> dict:
    if network not in ADDRESSES:
        raise ValueError("network")
    db = _load()
    used = {i["tail"] for i in db["invoices"] if i["status"] == "pending" and i["network"] == network}
    tail = 1
    while tail in used and tail < 900:
        tail += 1
    exact = round(float(amount) + tail / 1000, 3)
    invoice = {
        "id": f"{user_id}-{int(time.time())}",
        "user_id": user_id,
        "network": network,
        "amount": exact,
        "tail": tail,
        "address": ADDRESSES[network],
        "status": "pending",
        "created": time.time(),
        "tx": None,
    }
    db["invoices"].append(invoice)
    _save(db)
    return invoice


async def _get(session, url, headers=None):
    async with session.get(url, headers=headers, timeout=20) as resp:
        return await resp.json()


async def _incoming(session, network: str):
    if network in ("bep20", "erc20"):
        key = os.getenv("ETHERSCAN_API_KEY", "")
        chainid = 56 if network == "bep20" else 1
        url = (
            "https://api.etherscan.io/v2/api?chainid=%s&module=account&action=tokentx"
            "&contractaddress=%s&address=%s&sort=desc&apikey=%s"
            % (chainid, USDT[network], ADDRESSES[network], key)
        )
        data = await _get(session, url)
        rows = data.get("result") or []
        if not isinstance(rows, list):
            return []
        out = []
        for row in rows:
            if row.get("to", "").lower() != ADDRESSES[network].lower():
                continue
            amount = int(row.get("value", "0")) / (10 ** DECIMALS[network])
            out.append((row.get("hash"), round(amount, 3)))
        return out
    if network == "trc20":
        url = "https://api.trongrid.io/v1/accounts/%s/transactions/trc20?limit=50&contract_address=%s" % (
            ADDRESSES["trc20"], USDT["trc20"]
        )
        headers = {"TRON-PRO-API-KEY": os.getenv("TRONGRID_API_KEY", "")}
        data = await _get(session, url, headers)
        out = []
        for row in data.get("data") or []:
            if row.get("to") != ADDRESSES["trc20"]:
                continue
            amount = int(row.get("value", "0")) / 1_000_000
            out.append((row.get("transaction_id"), round(amount, 3)))
        return out
    return []


async def scan_once():
    db = _load()
    now = time.time()
    pending = [i for i in db["invoices"] if i["status"] == "pending" and now - i["created"] < TTL]
    if not pending:
        return []
    credited = []
    async with aiohttp.ClientSession() as session:
        by_net = {}
        for net in {i["network"] for i in pending}:
            try:
                by_net[net] = await _incoming(session, net)
            except Exception:
                by_net[net] = []
    seen = set(db["seen"])
    for inv in db["invoices"]:
        if inv["status"] != "pending":
            continue
        if now - inv["created"] >= TTL:
            inv["status"] = "expired"
            continue
        for tx, amount in by_net.get(inv["network"], []):
            if tx in seen or abs(amount - inv["amount"]) > 0.0001:
                continue
            inv["status"] = "credited"
            inv["tx"] = tx
            seen.add(tx)
            credited.append(inv)
            break
    db["seen"] = list(seen)[-5000:]
    _save(db)
    return credited


async def watch_loop(on_credit):
    while True:
        try:
            for inv in await scan_once():
                await on_credit(inv)
        except Exception:
            pass
        await asyncio.sleep(30)
