"""
/audit — сверка Paper-счёта админа с Postgres (только чтение, только для ADMIN_ID).

Балансы считаются ЗАНОВО из ledger_entries (ΣC − ΣD) и сравниваются с кэшем
ledger_accounts.balance. Плюс глобальная проверка wu.verify_ledger().
"""
import logging
from html import escape

from aiogram import F, Router
from aiogram.filters import Command
from aiogram.types import Message

from config import ADMIN_ID

router = Router(name="audit")
router.message.filter(F.from_user.id == ADMIN_ID)
log = logging.getLogger(__name__)


def _n(v) -> str:
    s = format(v.normalize(), "f") if v is not None else "0"
    return s


@router.message(Command("audit"))
async def cmd_audit(message: Message) -> None:
    from wu_api.main import state as core  # пул Core API в этом же процессе

    if not core.pool:
        await message.answer("Core API без базы (DATABASE_URL не задан)")
        return
    tg_id = message.from_user.id
    try:
        async with core.pool.acquire() as c:
            async with c.transaction(readonly=True, isolation="repeatable_read"):
                acc = await c.fetchval(
                    "select a.id from wu.accounts a join wu.users u on u.id = a.user_id "
                    "where u.telegram_id = $1 and a.book = 'paper'", tg_id)
                problems = await c.fetch("select * from wu.verify_ledger()")
                migrations = [r["version"] for r in await c.fetch("select version from public.schema_migrations order by 1")]
                totals = await c.fetchrow(
                    "select (select count(*) from wu.users) users, (select count(*) from wu.accounts) accounts, "
                    "(select count(*) from wu.ledger_transactions) txs, (select count(*) from wu.ledger_entries) entries")
                if acc is None:
                    await message.answer(
                        f"<b>Audit</b>\nPaper-счёта для {tg_id} ещё нет — откройте Mini App.\n"
                        f"Миграции: {', '.join(migrations)}\nverify_ledger: {len(problems)} проблем")
                    return
                rows = await c.fetch(
                    """
                    select la.asset, la.kind, la.balance as cached,
                           coalesce(sum(case e.side when 'C' then e.amount else -e.amount end), 0) as from_entries
                      from wu.ledger_accounts la
                      left join wu.ledger_entries e on e.ledger_account_id = la.id
                     where la.book = 'paper' and la.account_id = $1
                     group by la.id order by la.asset, la.kind
                    """, acc)
                counts = await c.fetchrow(
                    "select (select count(*) from wu.operations where account_id = $1 and op <> 'initial') ops, "
                    "(select count(*) from wu.orders where account_id = $1) orders, "
                    "(select count(*) from wu.fills where account_id = $1) fills, "
                    "(select count(*) from wu.positions where account_id = $1 and status = 'open') open_pos, "
                    "(select count(*) from wu.positions where account_id = $1 and status <> 'open') closed_pos", acc)
                last = await c.fetch(
                    "select op, idempotency_key, result->>'amount' amount, result->>'asset' asset, "
                    "result->>'pnl' pnl, created_at from wu.operations where account_id = $1 and op <> 'initial' "
                    "order by created_at desc limit 6", acc)
                positions = await c.fetch(
                    "select instrument, side, leverage, margin, entry_price, status, realized_pnl, close_reason "
                    "from wu.positions where account_id = $1 order by opened_at desc limit 3", acc)
    except Exception as e:
        log.exception("audit failed")
        await message.answer(f"Audit error: <code>{escape(type(e).__name__)}</code>")
        return

    mismatches = [r for r in rows if r["cached"] != r["from_entries"]]
    lines = [
        "<b>🧾 Paper audit (Postgres)</b>",
        f"account_id: <code>{acc}</code> · book: paper",
        f"Миграции: {', '.join(migrations)}",
        f"verify_ledger(): <b>{len(problems)}</b> проблем · кэш≠проводки: <b>{len(mismatches)}</b>",
        f"Всего в БД: users {totals['users']}, accounts {totals['accounts']}, tx {totals['txs']}, entries {totals['entries']}",
        "",
        "<b>Балансы из проводок</b> (available / locked / margin):",
    ]
    by_asset: dict[str, dict[str, str]] = {}
    for r in rows:
        by_asset.setdefault(r["asset"], {})[r["kind"]] = _n(r["from_entries"])
    for asset, kinds in by_asset.items():
        lines.append(f"• {asset}: {kinds.get('available', '0')} / {kinds.get('locked', '0')} / {kinds.get('margin', '0')}")
    lines += [
        "",
        f"Операции: {counts['ops']} · ордера: {counts['orders']} · fills: {counts['fills']} · "
        f"позиции: {counts['open_pos']} откр. / {counts['closed_pos']} закр.",
        "",
        "<b>Последние операции</b>:",
    ]
    for r in last:
        detail = f"{r['amount'] or ''} {r['asset'] or ''}".strip() or (f"pnl {r['pnl']}" if r["pnl"] else "")
        lines.append(f"• {r['created_at']:%H:%M:%S} {r['op']} {escape(detail)} · key …{escape(r['idempotency_key'][-6:])}")
    if positions:
        lines += ["", "<b>Позиции</b>:"]
        for p in positions:
            lines.append(
                f"• {p['instrument']} {p['side']} {p['leverage']}× маржа {_n(p['margin'])} вход {_n(p['entry_price'])} "
                f"· {p['status']}" + (f" · pnl {_n(p['realized_pnl'])} ({p['close_reason']})" if p["realized_pnl"] is not None else ""))
    await message.answer("\n".join(lines))


# ---------------------------------------------------------------- /selftest

@router.message(Command("selftest"))
async def cmd_selftest(message: Message) -> None:
    """
    Сквозная проверка API по HTTP от имени админа (его paper-счёт):
    повтор того же запроса с тем же Idempotency-Key, тот же ключ с другим телом,
    параллельные дубли, лишнее поле "balance", поддельный initData, несуществующий маршрут.
    Итог по счёту нулевой: в конце добавленные 2 USDT убираются одной операцией.
    """
    import asyncio
    import json as _json
    import os
    import time
    import uuid
    from decimal import Decimal

    import aiohttp

    from config import config as bot_config
    from wu_api.auth import sign_init_data

    base = f"http://127.0.0.1:{os.getenv('PORT', '8080')}"
    user = message.from_user
    fields = {
        "auth_date": str(int(time.time())),
        "query_id": "selftest",
        "user": _json.dumps({"id": user.id, "first_name": user.first_name or "", "username": user.username or ""}, separators=(",", ":")),
    }
    good = "tma " + sign_init_data(fields, bot_config.bot_token)
    forged_fields = dict(fields, user=fields["user"].replace(str(user.id), str(user.id + 1)))
    forged = "tma " + sign_init_data(forged_fields, "000:wrong-token")

    results: list[tuple[str, bool, str]] = []

    def check(name: str, ok: bool, detail: str = "") -> None:
        results.append((name, ok, detail))

    async with aiohttp.ClientSession() as http:
        async def call(method, path, *, auth=good, key=None, body=None):
            headers = {"Content-Type": "application/json"}
            if auth:
                headers["Authorization"] = auth
            if key:
                headers["Idempotency-Key"] = key
            async with http.request(method, base + path, headers=headers, data=None if body is None else _json.dumps(body)) as r:
                try:
                    data = await r.json(content_type=None)
                except Exception:
                    data = {}
                return r.status, data

        def usdt(state) -> Decimal:
            return Decimal(state["state"]["balances"]["USDT"]["available"])

        def ops(state) -> int:
            return len(state["state"]["history"])

        st, s0 = await call("GET", "/api/paper/state")
        check("GET state с подписанным initData", st == 200, f"HTTP {st}")
        if st != 200:
            await message.answer(f"selftest: state недоступен (HTTP {st})")
            return
        u0, n0 = usdt(s0), ops(s0)

        k1 = str(uuid.uuid4())
        st1, r1 = await call("POST", "/api/paper/funds/add", key=k1, body={"asset": "USDT", "amount": "1"})
        st2, r2 = await call("POST", "/api/paper/funds/add", key=k1, body={"asset": "USDT", "amount": "1"})
        check("1-й запрос add 1 USDT", st1 == 200, f"HTTP {st1}")
        check("повтор того же запроса → тот же результат", st2 == 200 and r2.get("result", {}).get("replayed") is True
              and r2["result"].get("id") == r1.get("result", {}).get("id"), f"HTTP {st2}, replayed={r2.get('result', {}).get('replayed')}")
        _, s1 = await call("GET", "/api/paper/state")
        check("баланс вырос ровно на 1 USDT", usdt(s1) - u0 == 1, f"Δ={usdt(s1) - u0}")
        check("в истории ровно +1 операция", ops(s1) - n0 == 1, f"Δ={ops(s1) - n0}")

        st3, r3 = await call("POST", "/api/paper/funds/add", key=k1, body={"asset": "USDT", "amount": "2"})
        check("тот же ключ, другое тело → 409", st3 == 409, f"HTTP {st3}: {r3.get('error', {}).get('message', '')}")

        k2 = str(uuid.uuid4())
        par = await asyncio.gather(*[call("POST", "/api/paper/funds/add", key=k2, body={"asset": "USDT", "amount": "1"}) for _ in range(5)])
        _, s2 = await call("GET", "/api/paper/state")
        check("5 параллельных дублей → одно зачисление", usdt(s2) - usdt(s1) == 1 and ops(s2) - ops(s1) == 1,
              f"Δ={usdt(s2) - usdt(s1)}, коды {sorted(p[0] for p in par)}")

        st4, _ = await call("POST", "/api/paper/funds/add", key=str(uuid.uuid4()), body={"asset": "USDT", "amount": "1", "balance": "999999"})
        st5, _ = await call("POST", "/api/paper/funds/add", key=str(uuid.uuid4()), body={"asset": "USDT", "amount": 1000000.5})
        st6, _ = await call("POST", "/api/paper/balance", key=str(uuid.uuid4()), body={"USDT": "999999"})
        st7, _ = await call("POST", "/api/paper/funds/add", body={"asset": "USDT", "amount": "1"})
        st8, _ = await call("GET", "/api/paper/state", auth=forged)
        st9, _ = await call("GET", "/api/paper/state", auth=None)
        _, s3 = await call("GET", "/api/paper/state")
        check("лишнее поле \"balance\" → 422", st4 == 422, f"HTTP {st4}")
        check("число вместо строки → 422", st5 == 422, f"HTTP {st5}")
        check("маршрута «установить баланс» нет", st6 in (404, 405), f"HTTP {st6}")
        check("мутация без Idempotency-Key → 400", st7 == 400, f"HTTP {st7}")
        check("чужой/поддельный initData → 401", st8 == 401, f"HTTP {st8}")
        check("без initData → 401", st9 == 401, f"HTTP {st9}")
        check("после отклонённых запросов баланс не изменился", usdt(s3) == usdt(s2), f"Δ={usdt(s3) - usdt(s2)}")

        st10, _ = await call("POST", "/api/paper/funds/remove", key=str(uuid.uuid4()), body={"asset": "USDT", "amount": "2"})
        _, s4 = await call("GET", "/api/paper/state")
        check("откат: −2 USDT, итог по счёту нулевой", st10 == 200 and usdt(s4) == u0, f"Δ итого={usdt(s4) - u0}")

    from wu_api.main import state as core
    async with core.pool.acquire() as c:
        problems = await c.fetchval("select count(*) from wu.verify_ledger()")
    check("verify_ledger() после теста", problems == 0, f"{problems} проблем")

    passed = sum(1 for _, ok, _ in results if ok)
    lines = [f"<b>🧪 selftest: {passed}/{len(results)}</b>"]
    for name, ok, detail in results:
        lines.append(f"{'✅' if ok else '❌'} {escape(name)}" + (f" — <i>{escape(detail)}</i>" if detail else ""))
    await message.answer("\n".join(lines))
