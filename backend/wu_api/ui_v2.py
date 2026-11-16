"""Флаг UI v2: off | admins | all + опциональный список UI_V2_USERS."""

from __future__ import annotations

import os


def ui_v2_mode() -> str:
    raw = (os.getenv("UI_V2", "admins") or "admins").strip().lower()
    if raw in ("off", "admins", "all"):
        return raw
    return "admins"


def ui_v2_allowlist() -> set[int]:
    raw = (os.getenv("UI_V2_USERS") or "").strip()
    if not raw:
        return set()
    out: set[int] = set()
    for part in raw.split(","):
        part = part.strip()
        if part.isdigit():
            out.add(int(part))
    return out


def is_admin_telegram_id(telegram_id: int) -> bool:
    admin_id = int(os.getenv("ADMIN_ID", "0") or "0")
    return bool(admin_id) and telegram_id == admin_id


def user_has_ui_v2(telegram_id: int, *, is_admin: bool | None = None) -> bool:
    mode = ui_v2_mode()
    if mode == "off":
        return False
    if mode == "all":
        return True
    if telegram_id in ui_v2_allowlist():
        return True
    if is_admin is None:
        is_admin = is_admin_telegram_id(telegram_id)
    if mode == "admins" and is_admin:
        return True
    return False