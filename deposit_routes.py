"""
Ручки Mini App для кошелька реальных USDT.

Все маршруты требуют  Authorization: tma <Telegram initData>: пользователь берётся
только из проверенной подписи, а не из тела запроса.

Исключение: POST /api/nowpayments/ipn — сервер-сервер вебхук NOWPayments.
"""
import json
import os
from decimal import Decimal, InvalidOperation

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field

from services import nowpayments, wallet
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


def admin_id(tg: int = Depends(telegram_id)) -> int:
    aid = int(os.getenv("ADMIN_ID", "0") or "0")
    if not aid or tg != aid:
        raise HTTPException(403, "Только админ")
    return tg


def _money(v) -> str:
    return format(Decimal(v).normalize(), "f") if v is not None else None


def _deposit_out(d: dict) -> dict:
    return {
        "id": d["id"], "network": d["network"], "amount": _money(d["amount"]),
        "address": d["address"], "status": d["status"], "tx": d["tx_hash"],
        "expiresAt": d["expires_at"].isoformat(),
    }


class DepositIn(BaseModel):
    network: str = Field(pattern="^(bep20|erc20|trc20)$")
    amount: str = Field(pattern=r"^\d{1,6}(\.\d{1,2})?$")


class WithdrawIn(BaseModel):
    network: str = Field(pattern="^(bep20|erc20|trc20|sol)$")
    amount: str = Field(pattern=r"^\d{1,9}(\.\d{1,6})?$")
    address: str = Field(min_length=20, max_length=64)


@router.post("/api/deposit")
async def open_deposit(body: DepositIn, tg: int = Depends(telegram_id)):
    return _deposit_out(await wallet.create_deposit(tg, body.network, Decimal(body.amount)))


@router.get("/api/deposit/{deposit_id}")
async def deposit_status(deposit_id: int, tg: int = Depends(telegram_id)):
    dep = await wallet.get_deposit(deposit_id, tg)
    if not dep:
        raise HTTPException(404, "Заявка не найдена")
    return _deposit_out(dep)


class ClaimIn(BaseModel):
    network: str = Field(pattern="^(bep20|erc20|trc20|sol|btc)$")
    tx: str = Field(min_length=16, max_length=128)


@router.post("/api/deposit/claim")
async def claim_deposit(body: ClaimIn, tg: int = Depends(telegram_id)):
    tx = body.tx.strip()
    if body.network in wallet.MANUAL_DEPOSIT_NETWORKS:
        # Сети без автопроверки (BTC, Solana): уведомляем админа, он зачисляет вручную
        from handlers.wallet import notify_manual_deposit_claim
        address = (await wallet.configured_addresses()).get(body.network, "")
        await notify_manual_deposit_claim(tg, body.network, tx, address)
        return {"status": "manual", "network": body.network, "tx": tx,
                "message": "Заявка отправлена. Зачислим после подтверждения перевода."}
    from deposit_watch import find_tx
    amount = await find_tx(body.network, tx)
    if amount is None:
        raise HTTPException(404, "Перевод на наш адрес не найден. Проверьте сеть и TXID")
    dep = await wallet.claim_tx(tg, body.network, tx, amount)
    from services.paper_sync import credit_usdt

    await credit_usdt(tg, amount, f"deposit:{dep['id']}")
    return _deposit_out(dep)


@router.get("/api/deposit-address/{network}")
async def deposit_address(network: str, tg: int = Depends(telegram_id)):
    if network not in wallet.NETWORK_TITLES:
        raise HTTPException(404, "Сеть не найдена")
    return await wallet.open_channel(tg, network)


class TreasuryIn(BaseModel):
    bep20: str | None = None
    erc20: str | None = None
    trc20: str | None = None
    sol: str | None = None
    btc: str | None = None
    xmr: str | None = None


class GatewayDepositIn(BaseModel):
    payCurrency: str = Field(min_length=3, max_length=24)
    amount: str = Field(pattern=r"^\d{1,6}(\.\d{1,2})?$")


class XmrPayoutIn(BaseModel):
    address: str = Field(min_length=90, max_length=110)


@router.get("/api/gateway")
async def gateway_info(_tg: int = Depends(telegram_id)):
    st = await nowpayments.status()
    return {**st, "coins": await nowpayments.coins()}


@router.post("/api/gateway")
async def open_gateway_deposit(body: GatewayDepositIn, tg: int = Depends(telegram_id)):
    try:
        amount = Decimal(body.amount)
    except InvalidOperation as e:
        raise HTTPException(400, "Неверная сумма") from e
    return await nowpayments.create_invoice(tg, body.payCurrency, amount)


@router.get("/api/gateway/{deposit_id}")
async def gateway_deposit_status(deposit_id: int, tg: int = Depends(telegram_id)):
    inv = await nowpayments.refresh_invoice(deposit_id, tg)
    if not inv:
        raise HTTPException(404, "Заявка не найдена")
    return inv


@router.post("/api/nowpayments/ipn")
async def nowpayments_ipn(request: Request):
    raw = await request.body()
    try:
        payload = json.loads(raw.decode("utf-8") or "{}")
    except json.JSONDecodeError as e:
        raise HTTPException(400, "Неверный JSON") from e
    if not isinstance(payload, dict):
        raise HTTPException(400, "Неверный JSON")
    sig = request.headers.get("x-nowpayments-sig", "")
    if not nowpayments.verify_ipn(payload, sig):
        raise HTTPException(400, "Неверная подпись IPN")
    await nowpayments.apply_nowpayments(payload)
    return {"ok": True}


@router.get("/api/admin/deposit-wallets")
async def get_deposit_wallets(_admin: int = Depends(admin_id)):
    data = await wallet.treasury_status()
    data["gateway"] = await nowpayments.status()
    return data


@router.put("/api/admin/deposit-wallets")
async def put_deposit_wallets(body: TreasuryIn, admin: int = Depends(admin_id)):
    saved = []
    for net in ("bep20", "erc20", "trc20", "sol", "btc"):
        value = getattr(body, net)
        if value is None or not str(value).strip():
            continue
        saved.append(await wallet.set_treasury(net, str(value).strip(), admin))
    if body.xmr is not None and str(body.xmr).strip():
        await nowpayments.set_payout_address(str(body.xmr).strip(), admin)
        saved.append("xmr")
    data = await wallet.treasury_status()
    data["gateway"] = await nowpayments.status()
    data["saved"] = len(saved)
    return data


@router.put("/api/admin/xmr-payout")
async def put_xmr_payout(body: XmrPayoutIn, admin: int = Depends(admin_id)):
    return await nowpayments.set_payout_address(body.address, admin)


@router.get("/api/wallet")
async def wallet_overview(offset: int = 0, limit: int = 20, tg: int = Depends(telegram_id)):
    limit = max(1, min(limit, 50))
    b = await wallet.balance(tg)
    h = await wallet.history(tg, limit, max(0, offset))
    items = [
        {**it, "id": int(it["id"]), "amount": _money(it["amount"]), "fee": _money(it["fee"])}
        for it in h["items"]
    ]
    return {
        "balance": {k: _money(v) for k, v in b.items()},
        "withdraw": {"min": _money(wallet.RULES.min_amount),
                     "fees": {n: _money(f) for n, f in wallet.RULES.fees.items()}},
        "history": {"total": int(h["total"]), "items": items},
        "networks": {
            "deposit": list(wallet.DEPOSIT_NETWORKS),
            "auto": list(wallet.AUTO_DEPOSIT_NETWORKS),
            "manual": list(wallet.MANUAL_DEPOSIT_NETWORKS),
            "withdraw": list(wallet.WITHDRAW_NETWORKS),
        },
    }


@router.post("/api/withdraw")
async def withdraw(body: WithdrawIn, tg: int = Depends(telegram_id),
                   idempotency_key: str | None = Header(default=None)):
    if not idempotency_key or not (8 <= len(idempotency_key) <= 100):
        raise HTTPException(400, "Нужен заголовок Idempotency-Key (8–100 символов)")
    from services.paper_sync import credit_usdt, debit_usdt

    amount = Decimal(body.amount)
    w = await wallet.request_withdrawal(tg, f"api:{tg}:{idempotency_key}", body.network,
                                        amount, body.address)
    if not await debit_usdt(tg, amount, f"withdraw:hold:{w['id']}"):
        try:
            await wallet.cancel_withdrawal(w["id"], tg)
        except Exception:
            pass
        raise HTTPException(402, "Недостаточно USDT на счёте для вывода")
    # Уведомление админу отправляет бот (см. handlers/wallet.py → notify_new_withdrawal)
    from handlers.wallet import notify_new_withdrawal
    await notify_new_withdrawal(w)
    return {"id": w["id"], "status": w["status"], "amount": _money(w["amount"]), "fee": _money(w["fee"])}


@router.post("/api/withdraw/{withdrawal_id}/cancel")
async def withdraw_cancel(withdrawal_id: int, tg: int = Depends(telegram_id)):
    w = await wallet.cancel_withdrawal(withdrawal_id, tg)
    from services.paper_sync import credit_usdt

    await credit_usdt(tg, Decimal(str(w["amount"])), f"withdraw:release:{w['id']}")
    from handlers.wallet import notify_withdrawal_cancelled
    await notify_withdrawal_cancelled(w)
    return {"id": w["id"], "status": w["status"]}


@router.post("/api/deposit/{deposit_id}/cancel")
async def deposit_cancel(deposit_id: int, tg: int = Depends(telegram_id)):
    d = await wallet.cancel_deposit(deposit_id, tg)
    return _deposit_out(d)
