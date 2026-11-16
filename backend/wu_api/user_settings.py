"""Настройки профиля UI v2 — merge с дефолтами, без лома старых клиентов."""

from __future__ import annotations

import os
import json
from copy import deepcopy
from typing import Any


def parse_settings_raw(raw: Any) -> dict:
    if raw is None:
        return {}
    if isinstance(raw, dict):
        return dict(raw)
    if isinstance(raw, str):
        try:
            parsed = json.loads(raw)
            return dict(parsed) if isinstance(parsed, dict) else {}
        except json.JSONDecodeError:
            return {}
    return {}

DEFAULT_SETTINGS: dict[str, Any] = {
    "theme": "ocean",
    "haptics": True,
    "hideBalanceOnStart": False,
    "notifyTrades": True,
    "homePeriod": "24h",
}

CONSENT_CURRENT_VERSION = int(os.getenv("CONSENT_VERSION", "1") or "1")


def merged_settings(raw: dict | None) -> dict[str, Any]:
    base = deepcopy(DEFAULT_SETTINGS)
    if not raw or not isinstance(raw, dict):
        return base
    for key in DEFAULT_SETTINGS:
        if key in raw:
            base[key] = raw[key]
    if base["theme"] not in ("ocean", "mono"):
        base["theme"] = "ocean"
    if base["homePeriod"] not in ("24h", "7d", "30d", "all"):
        base["homePeriod"] = "24h"
    base["haptics"] = bool(base.get("haptics", True))
    base["hideBalanceOnStart"] = bool(base.get("hideBalanceOnStart", False))
    base["notifyTrades"] = bool(base.get("notifyTrades", True))
    return base


def patch_settings(current: dict[str, Any], patch: dict[str, Any]) -> dict[str, Any]:
    out = merged_settings(current)
    for key, val in patch.items():
        if key not in DEFAULT_SETTINGS:
            continue
        out[key] = val
    return merged_settings(out)