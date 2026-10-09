"""Ручки Mini App: создать заявку и спросить статус. Без сообщений боту."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from deposit_watch import ADDRESSES, _load, create_invoice

router = APIRouter()


class DepositIn(BaseModel):
    network: str = Field(pattern="^(bep20|erc20|trc20|sol)$")
    amount: float = Field(gt=0, le=100000)
    userId: int


@router.post("/api/deposit")
async def open_deposit(body: DepositIn):
    invoice = create_invoice(body.userId, body.network, body.amount)
    return {
        "id": invoice["id"],
        "network": invoice["network"],
        "amount": invoice["amount"],
        "address": invoice["address"],
        "status": invoice["status"],
    }


@router.get("/api/deposit/{invoice_id}")
async def deposit_status(invoice_id: str):
    db = _load()
    for inv in db["invoices"]:
        if inv["id"] == invoice_id:
            return {"id": inv["id"], "status": inv["status"], "amount": inv["amount"], "tx": inv["tx"]}
    raise HTTPException(404, "заявка не найдена")


@router.get("/api/deposit-address/{network}")
async def deposit_address(network: str):
    if network not in ADDRESSES:
        raise HTTPException(404, "сеть не найдена")
    return {"network": network, "address": ADDRESSES[network]}
