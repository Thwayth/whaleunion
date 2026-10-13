"""10 виртуальных аватаров WhaleUnion.

Каждый аватар — фейковый Telegram-пользователь с подписанным initData.
Они ходят в живой API и проверяют:
  • /health
  • /api/me/hello
  • /api/paper/state
  • /api/wallet
  • /api/referral
  • /api/me/override
  • согласованность балансов (paper USDT всегда читается)

Запуск:
  BOT_TOKEN=... API_URL=https://whaleunion.onrender.com python testers/avatars.py
"""
from __future__ import annotations

import json
import os
import sys
import time
import traceback
from dataclasses import dataclass, field
from urllib.parse import urlencode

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


def headers(init_data: str) -> dict:
    return {"Authorization": f"tma {init_data}"}


def run_avatar(client: httpx.Client, user: dict) -> Result:
    r = Result(f"{user['name']} ({user['id']})")
    init = make_init(user)
    h = headers(init)

    # health (public)
    try:
        res = client.get(f"{API}/health")
        r.add("health", res.status_code == 200, f"{res.status_code}")
    except Exception as e:
        r.add("health", False, str(e))

    # hello
    try:
        res = client.post(f"{API}/api/me/hello", headers=h)
        ok = res.status_code == 200 and "accountId" in res.json()
        r.add("hello", ok, f"{res.status_code}")
    except Exception as e:
        r.add("hello", False, str(e))

    # paper state
    paper_usdt = None
    try:
        res = client.get(f"{API}/api/paper/state", headers=h)
        data = res.json()
        ok = res.status_code == 200 and "state" in data
        if ok:
            balances = data["state"].get("balances") or {}
            paper_usdt = float((balances.get("USDT") or {}).get("available") or 0)
        r.add("paper/state", ok, f"USDT={paper_usdt}")
    except Exception as e:
        r.add("paper/state", False, str(e))

    # wallet
    wallet_dep = None
    try:
        res = client.get(f"{API}/api/wallet", headers=h)
        data = res.json()
        ok = res.status_code == 200 and "balance" in data
        if ok:
            wallet_dep = float(data["balance"].get("deposited") or 0)
        r.add("wallet", ok, f"deposited={wallet_dep}")
    except Exception as e:
        r.add("wallet", False, str(e))

    # referral
    try:
        res = client.get(f"{API}/api/referral", headers=h)
        data = res.json()
        ok = res.status_code == 200 and "code" in data
        r.add("referral", ok, f"code={data.get('code')}")
    except Exception as e:
        r.add("referral", False, str(e))

    # override (listing rate)
    try:
        res = client.get(f"{API}/api/me/override", headers=h)
        data = res.json()
        ok = res.status_code == 200 and "listingRate" in data
        r.add("override", ok, f"rate={data.get('listingRate')}")
    except Exception as e:
        r.add("override", False, str(e))

    # consistency: if both numbers exist they should be readable
    if paper_usdt is not None and wallet_dep is not None:
        r.add("balance_readable", True, f"paper={paper_usdt} wallet={wallet_dep}")
    else:
        r.add("balance_readable", False, "missing one of the balances")

    return r


def main() -> int:
    if not BOT_TOKEN:
        print("BOT_TOKEN not set")
        return 2

    print(f"API: {API}")
    print(f"Avatars: {len(AVATARS)}\n")

    fails = 0
    with httpx.Client(timeout=20) as client:
        for user in AVATARS:
            try:
                result = run_avatar(client, user)
            except Exception:
                result = Result(user["name"])
                result.fail.append(traceback.format_exc())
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
