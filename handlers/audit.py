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
