"""10 виртуальных аватаров WhaleUnion — полный путь + инварианты баланса.

Проверяют:
  • hello / paper/state / wallet / referral / override
  • рефералка (получение кода + привязка)
  • фейк-депозит через paper/funds/add
  • открытие маленькой позиции
  • создание заявки на депозит
  • попытка вывода (400/403/409 — норма без реального баланса)
  • ИНВАРИАНТ: баланс не растёт без соответствующей записи в history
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


def get_history_pnl(state: dict) -> float:
    """Сумма PnL из истории сделок (только fut_close / spot)."""
    hist = state.get("history") or []
    total = 0.0
    for h in hist:
        if isinstance(h, dict) and "pnl" in h:
            try:
                total += float(h["pnl"] or 0)
            except (TypeError, ValueError):
                pass
    return total


def check_balance_invariant(client: httpx.Client, h: dict, r: Result, label: str, known_adds: float) -> None:
    """Баланс не должен расти больше, чем сумма явных депозитов + PnL из history."""
    try:
        res = client.get(f"{API}/api/paper/state", headers=h)
        if res.status_code != 200:
            r.add(f"invariant_{label}", False, f"state {res.status_code}")
            return
        state = res.json().get("state") or {}
        usdt = get_usdt(state)
        hist_pnl = get_history_pnl(state)
        # ожидаем: старт 0 + known_adds + hist_pnl (PnL может быть отрицательным)
        # допуск 1 USDT на округления
        expected_max = known_adds + max(0, hist_pnl) + 1
        if usdt > expected_max + 5:
            r.add(
                f"invariant_{label}",
                False,
                f"USDT={usdt:.2f} > expected_max={expected_max:.2f} (adds={known_adds}, hist_pnl={hist_pnl:.2f}) — фантомное начисление",
            )
        else:
            r.add(f"invariant_{label}", True, f"USDT={usdt:.2f} within expected")
    except Exception as e:
        r.add(f"invariant_{label}", False, str(e))


def run_avatar(client: httpx.Client, user: dict, referral_code: str | None) -> Result:
    r = Result(f"{user['name']} ({user['id']})")
    init = make_init(user)
    h = headers(init)
    known_adds = 0.0

    # hello
    try:
        res = client.post(f"{API}/api/me/hello", headers=h)
        ok = res.status_code == 200 and "accountId" in res.json()
        r.add("hello", ok, f"{res.status_code}")
    except Exception as e:
        r.add("hello", False, str(e))

    # referral code
    my_code = None
    try:
        res = client.get(f"{API}/api/referral", headers=h)
        data = res.json()
        ok = res.status_code == 200 and "code" in data
        my_code = data.get("code")
        r.add("referral_code", ok, f"code={my_code}")
    except Exception as e:
        r.add("referral_code", False, str(e))

    # attribute previous avatar's code (if any)
    if referral_code:
        try:
            res = client.post(f"{API}/api/referral/attribute", headers=h, params={"code": referral_code})
            ok = res.status_code in (200, 400)
            r.add("referral_attribute", ok, f"{res.status_code}")
        except Exception as e:
            r.add("referral_attribute", False, str(e))

    # инвариант до депозита
    check_balance_invariant(client, h, r, "before", known_adds)

    # fake deposit via paper/funds/add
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
            known_adds += 100
        r.add("fake_deposit", ok, f"before={before} after={after}")
        if ok and after is not None and after < before + 99:
            r.add("fake_deposit_amount", False, f"expected +100, got {after - before}")
        elif ok:
            r.add("fake_deposit_amount", True, f"+{after - before if after else '?'}")
    except Exception as e:
        r.add("fake_deposit", False, str(e))

    # open small position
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

    # инвариант после депозита и позиции — баланс не должен взлететь сам по себе
    check_balance_invariant(client, h, r, "after_trade", known_adds)

    # wallet
    try:
        res = client.get(f"{API}/api/wallet", headers=h)
        data = res.json()
        ok = res.status_code == 200 and "balance" in data
        dep = float(data["balance"].get("deposited") or 0) if ok else None
        r.add("wallet", ok, f"deposited={dep}")
    except Exception as e:
        r.add("wallet", False, str(e))

    # deposit request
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

    # withdraw attempt (400/403/409 expected without real balance)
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

    # override
    try:
        res = client.get(f"{API}/api/me/override", headers=h)
        data = res.json()
        ok = res.status_code == 200 and "listingRate" in data
        r.add("override", ok, f"rate={data.get('listingRate')}")
    except Exception as e:
        r.add("override", False, str(e))

    # финальный инвариант
    check_balance_invariant(client, h, r, "final", known_adds)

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
