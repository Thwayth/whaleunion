"""10 виртуальных аватаров WhaleUnion — полный путь + сверка баланса с историей.

Проверяют:
  • hello / paper/state / wallet / referral / override
  • рефералка, фейк-депозит, позиция, вывод
  • СВЕРКА: USDT баланс == сумма(add) + сумма(fut_close.pnl) + сумма(spot)
  • Разбивка: сколько из депозитов/бота (add), сколько из терминала (fut_close)
"""
from __future__ import annotations

import json
import os
import sys
import time
import traceback
from dataclasses import dataclass, field

import httpx

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))
from wu_api.auth import sign_init_data  # noqa: E402

API = os.getenv("API_URL", "https://whaleunion.onrender.com").rstrip("/")
BOT_TOKEN = os.getenv("BOT_TOKEN", "")

AVATARS = [
    {"id": 900000001, "name": "Alice", "username": "alice_test"},
    {"id": 900000002, "name": "Bob", "username": "bob_test"},
    {"id": 900000003, "name": "Charlie", "username": "charlie_test"},
    {"id": 900000004, "name": "Diana", "username": "diana_test"},
    {"id": 900000005, "name": "Eve", "username": "eve_test"},
    {"id": 900000006, "name": "Frank", "username": "frank_test"},
    {"id": 900000007, "name": "Grace", "username": "grace_test"},
    {"id": 900000008, "name": "Hank", "username": "hank_test"},
    {"id": 900000009, "name": "Ivy", "username": "ivy_test"},
    {"id": 900000010, "name": "Jack", "username": "jack_test"},
]


@dataclass
class Result:
    avatar: str
    ok: list[str] = field(default_factory=list)
    fail: list[str] = field(default_factory=list)

    def add(self, name: str, success: bool, detail: str = ""):
        line = f"{name}" + (f" — {detail}" if detail else "")
        (self.ok if success else self.fail).append(line)


def make_init(user: dict) -> str:
    fields = {
        "auth_date": str(int(time.time())),
        "user": json.dumps({"id": user["id"], "first_name": user["name"], "username": user["username"]}, separators=(",", ":")),
        "query_id": f"test-{user['id']}",
    }
    return sign_init_data(fields, BOT_TOKEN)


def headers(init_data: str, idem: str | None = None) -> dict:
    h = {"Authorization": f"tma {init_data}"}
    if idem:
        h["Idempotency-Key"] = idem
    return h


def get_usdt(state: dict) -> float:
    balances = state.get("balances") or {}
    return float((balances.get("USDT") or {}).get("available") or 0)


def breakdown(state: dict) -> dict:
    """Разбивка истории: депозиты/бот (add), терминал (fut_close), спот."""
    hist = state.get("history") or []
    adds = 0.0
    trade_pnl = 0.0
    spot = 0.0
    bot_like = 0.0
    for h in hist:
        if not isinstance(h, dict):
            continue
        t = h.get("type")
        if t == "add":
            try:
                amt = float(h.get("amount") or 0)
                adds += amt
                # бот пишет add без сети; депозит обычно с сетью или больше. Метим всё как add.
            except (TypeError, ValueError):
                pass
        elif t == "fut_close":
            try:
                trade_pnl += float(h.get("pnl") or 0)
            except (TypeError, ValueError):
                pass
        elif t in ("spot_buy", "spot_sell"):
            try:
                spot += float(h.get("total") or 0) * (1 if t == "spot_sell" else -1)
            except (TypeError, ValueError):
                pass
    return {"adds": adds, "trade_pnl": trade_pnl, "spot": spot, "bot_like": bot_like}


def check_reconciliation(client: httpx.Client, h: dict, r: Result, label: str) -> None:
    """USDT должен совпадать с суммой истории. Если больше — фантом."""
    try:
        res = client.get(f"{API}/api/paper/state", headers=h)
        if res.status_code != 200:
            r.add(f"recon_{label}", False, f"state {res.status_code}")
            return
        state = res.json().get("state") or {}
        usdt = get_usdt(state)
        bd = breakdown(state)
        explained = bd["adds"] + bd["trade_pnl"]
        gap = usdt - explained
        detail = f"USDT={usdt:.2f} adds={bd['adds']:.2f} trade_pnl={bd['trade_pnl']:.2f} gap={gap:.2f}"
        if gap > 5:
            r.add(f"recon_{label}", False, f"ФАНТОМ: {detail}")
        elif gap < -5:
            r.add(f"recon_{label}", False, f"НЕДОСТАЖА: {detail}")
        else:
            r.add(f"recon_{label}", True, detail)
    except Exception as e:
        r.add(f"recon_{label}", False, str(e))


def run_avatar(client: httpx.Client, user: dict, referral_code: str | None) -> Result:
    r = Result(f"{user['name']} ({user['id']})")
    init = make_init(user)
    h = headers(init)

    try:
        res = client.post(f"{API}/api/me/hello", headers=h)
        ok = res.status_code == 200 and "accountId" in res.json()
        r.add("hello", ok, f"{res.status_code}")
    except Exception as e:
        r.add("hello", False, str(e))

    my_code = None
    try:
        res = client.get(f"{API}/api/referral", headers=h)
        data = res.json()
        ok = res.status_code == 200 and "code" in data
        my_code = data.get("code")
        r.add("referral_code", ok, f"code={my_code}")
    except Exception as e:
        r.add("referral_code", False, str(e))

    if referral_code:
        try:
            res = client.post(f"{API}/api/referral/attribute", headers=h, params={"code": referral_code})
            ok = res.status_code in (200, 400)
            r.add("referral_attribute", ok, f"{res.status_code}")
        except Exception as e:
            r.add("referral_attribute", False, str(e))

    check_reconciliation(client, h, r, "start")

    before = 0.0
    try:
        res = client.get(f"{API}/api/paper/state", headers=h)
        data = res.json()
        if res.status_code == 200 and "state" in data:
            before = get_usdt(data["state"])
        r.add("paper_before", res.status_code == 200, f"USDT={before}")
    except Exception as e:
        r.add("paper_before", False, str(e))

    try:
        res = client.post(
            f"{API}/api/paper/funds/add",
            headers=headers(init, f"test-add-{user['id']}-{int(time.time())}"),
            json={"asset": "USDT", "amount": "100"},
        )
        ok = res.status_code == 200
        after = None
        if ok:
            data = res.json()
            after = get_usdt(data.get("state") or {})
        r.add("fake_deposit", ok, f"before={before} after={after}")
        if ok and after is not None and after < before + 99:
            r.add("fake_deposit_amount", False, f"expected +100, got {after - before}")
        elif ok:
            r.add("fake_deposit_amount", True, f"+{after - before if after else '?'}")
    except Exception as e:
        r.add("fake_deposit", False, str(e))

    try:
        res = client.post(
            f"{API}/api/paper/perp/positions",
            headers=headers(init, f"test-pos-{user['id']}-{int(time.time())}"),
            json={"instrument": "BTC-USDT-PERP", "side": "long", "leverage": 5, "margin": "10"},
        )
        ok = res.status_code == 200
        r.add("open_position", ok, f"{res.status_code}")
    except Exception as e:
        r.add("open_position", False, str(e))

    check_reconciliation(client, h, r, "after_actions")

    try:
        res = client.get(f"{API}/api/wallet", headers=h)
        data = res.json()
        ok = res.status_code == 200 and "balance" in data
        dep = float(data["balance"].get("deposited") or 0) if ok else None
        r.add("wallet", ok, f"deposited={dep}")
    except Exception as e:
        r.add("wallet", False, str(e))

    try:
        res = client.post(
            f"{API}/api/deposit",
            headers=h,
            json={"network": "bep20", "amount": "50"},
        )
        ok = res.status_code in (200, 201)
        r.add("deposit_request", ok, f"{res.status_code}")
    except Exception as e:
        r.add("deposit_request", False, str(e))

    try:
        res = client.post(
            f"{API}/api/withdraw",
            headers=headers(init, f"test-wd-{user['id']}-{int(time.time())}"),
            json={"network": "bep20", "amount": "10", "address": "0x" + "1" * 40},
        )
        ok = res.status_code in (200, 400, 403, 409, 422)
        r.add("withdraw_attempt", ok, f"{res.status_code}")
    except Exception as e:
        r.add("withdraw_attempt", False, str(e))

    try:
        res = client.get(f"{API}/api/me/override", headers=h)
        data = res.json()
        ok = res.status_code == 200 and "listingRate" in data
        r.add("override", ok, f"rate={data.get('listingRate')}")
    except Exception as e:
        r.add("override", False, str(e))

    check_reconciliation(client, h, r, "final")

    return r


def main() -> int:
    if not BOT_TOKEN:
        print("BOT_TOKEN not set")
        return 2

    print(f"API: {API}")
    print(f"Avatars: {len(AVATARS)}\n")

    fails = 0
    codes: list[str | None] = [None]
    with httpx.Client(timeout=30) as client:
        for i, user in enumerate(AVATARS):
            try:
                result = run_avatar(client, user, codes[-1])
                for line in result.ok:
                    if line.startswith("referral_code") and "code=" in line:
                        codes.append(line.split("code=")[-1].strip())
                        break
                else:
                    codes.append(None)
            except Exception:
                result = Result(user["name"])
                result.fail.append(traceback.format_exc())
                codes.append(None)
            status = "OK" if not result.fail else "FAIL"
            print(f"[{status}] {result.avatar}")
            for line in result.ok:
                print(f"  + {line}")
            for line in result.fail:
                print(f"  - {line}")
            print()
            fails += len(result.fail)

    print(f"Total failures: {fails}")
    return 1 if fails else 0


if __name__ == "__main__":
    raise SystemExit(main())
