"""
Работа с базой данных (SQLite через aiosqlite).

Таблицы:
  users            — пользователи и их баланс (пока демо-данные)
  support_messages — связь «сообщение у админа» -> «пользователь»,
                     чтобы ответ админа (reply) доходил нужному человеку
"""
from dataclasses import dataclass
from typing import Optional

import aiosqlite

from config import config


@dataclass
class Balance:
    total: float = 0.0          # Общий баланс (wallet balance + нереализованный PNL)
    available: float = 0.0      # Доступно для открытия позиций
    in_position: float = 0.0    # Маржа, задействованная в позициях
    realized_pnl: float = 0.0   # Реализованный PNL
    unrealized_pnl: float = 0.0 # Нереализованный PNL
    bot_running: bool = False   # Запущен ли WhaleUnion у пользователя


_CREATE_SQL = """
CREATE TABLE IF NOT EXISTS users (
    user_id         INTEGER PRIMARY KEY,
    username        TEXT,
    full_name       TEXT,
    total           REAL    NOT NULL DEFAULT 0,
    available       REAL    NOT NULL DEFAULT 0,
    in_position     REAL    NOT NULL DEFAULT 0,
    realized_pnl    REAL    NOT NULL DEFAULT 0,
    unrealized_pnl  REAL    NOT NULL DEFAULT 0,
    bot_running     INTEGER NOT NULL DEFAULT 0,
    created_at      TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS support_messages (
    admin_message_id INTEGER PRIMARY KEY,
    user_id          INTEGER NOT NULL,
    created_at       TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP
);
"""


class Database:
    def __init__(self, path: str):
        self.path = path
        self._conn: Optional[aiosqlite.Connection] = None

    async def connect(self) -> None:
        """Открываем соединение и создаём таблицы, если их нет."""
        self._conn = await aiosqlite.connect(self.path)
        self._conn.row_factory = aiosqlite.Row
        await self._conn.executescript(_CREATE_SQL)
        await self._conn.commit()

    async def close(self) -> None:
        if self._conn:
            await self._conn.close()
            self._conn = None

    @property
    def conn(self) -> aiosqlite.Connection:
        if self._conn is None:
            raise RuntimeError("База данных не подключена: вызовите db.connect()")
        return self._conn

    # ---------- Пользователи ----------

    async def ensure_user(self, user_id: int, username: Optional[str], full_name: str) -> None:
        """
        Регистрирует пользователя при первом /start (с демо-балансом),
        а при повторных — просто обновляет username и имя.
        """
        start = config.demo_start_balance
        await self.conn.execute(
            """
            INSERT INTO users (user_id, username, full_name, total, available)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
                username  = excluded.username,
                full_name = excluded.full_name
            """,
            (user_id, username, full_name, start, start),
        )
        await self.conn.commit()

    async def get_balance(self, user_id: int) -> Balance:
        async with self.conn.execute(
            "SELECT total, available, in_position, realized_pnl, unrealized_pnl, bot_running "
            "FROM users WHERE user_id = ?",
            (user_id,),
        ) as cur:
            row = await cur.fetchone()
        if row is None:
            return Balance()
        return Balance(
            total=row["total"],
            available=row["available"],
            in_position=row["in_position"],
            realized_pnl=row["realized_pnl"],
            unrealized_pnl=row["unrealized_pnl"],
            bot_running=bool(row["bot_running"]),
        )

    async def save_balance(self, user_id: int, b: Balance) -> None:
        await self.conn.execute(
            """
            UPDATE users SET total = ?, available = ?, in_position = ?,
                             realized_pnl = ?, unrealized_pnl = ?
            WHERE user_id = ?
            """,
            (b.total, b.available, b.in_position, b.realized_pnl, b.unrealized_pnl, user_id),
        )
        await self.conn.commit()

    async def set_bot_running(self, user_id: int, running: bool) -> None:
        await self.conn.execute(
            "UPDATE users SET bot_running = ? WHERE user_id = ?", (int(running), user_id)
        )
        await self.conn.commit()

    # ---------- Поддержка ----------

    async def link_support_message(self, admin_message_id: int, user_id: int) -> None:
        """Запоминаем, какому пользователю принадлежит сообщение в чате админа."""
        await self.conn.execute(
            "INSERT OR REPLACE INTO support_messages (admin_message_id, user_id) VALUES (?, ?)",
            (admin_message_id, user_id),
        )
        await self.conn.commit()

    async def get_user_by_admin_message(self, admin_message_id: int) -> Optional[int]:
        async with self.conn.execute(
            "SELECT user_id FROM support_messages WHERE admin_message_id = ?",
            (admin_message_id,),
        ) as cur:
            row = await cur.fetchone()
        return row["user_id"] if row else None


# Единый экземпляр базы на всё приложение
db = Database(config.db_path)
