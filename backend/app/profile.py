"""프로필/루돌프 기본값과 정규화."""
from __future__ import annotations

from typing import Any, Optional

FURS = ("caramel", "cocoa", "cream", "snow", "slate", "rose")
NOSES = ("red", "gold", "mint", "pink", "sky", "violet")
HATS = ("none", "santa", "beanie", "headset", "crown")
SCARVES = ("none", "tie", "red", "green", "stripe", "bow")
ACCS = ("none", "glasses", "shades", "blush", "earmuffs")
TONES = ("formal", "witty", "tsundere", "hype")
GENDERS = ("male", "female", "other")
SEEKINGS = ("male", "female", "any")

STYLE_OPTIONS = {"fur": FURS, "nose": NOSES, "hat": HATS, "scarf": SCARVES, "acc": ACCS}
DEFAULT_STYLE = {"fur": "caramel", "nose": "red", "hat": "none", "scarf": "tie", "acc": "none"}

_STR_FIELDS = ("job", "mbti", "region", "intro", "ideal_type", "dealbreakers", "christmas_wish", "budget", "talk_style")
_LIST_FIELDS = ("hobbies", "values", "availability")


def default_profile() -> dict[str, Any]:
    profile: dict[str, Any] = {key: "" for key in _STR_FIELDS}
    profile.update({key: [] for key in _LIST_FIELDS})
    profile["age"] = None
    return profile


def _clean_list(value: Any) -> list[str]:
    if isinstance(value, str):
        value = [part for part in value.replace("\n", ",").split(",")]
    if not isinstance(value, (list, tuple)):
        return []
    out: list[str] = []
    for item in value:
        text = str(item).strip()
        if text and text not in out:
            out.append(text[:60])
    return out[:20]


def _clean_age(value: Any) -> Optional[int]:
    try:
        age = int(value)
    except (TypeError, ValueError):
        return None
    return age if 14 <= age <= 99 else None


def normalise_profile(raw: Optional[dict[str, Any]]) -> dict[str, Any]:
    """저장된 값이 무엇이든 프론트가 기대하는 Profile 모양으로 맞춘다."""
    profile = default_profile()
    raw = raw or {}
    for key in _STR_FIELDS:
        if raw.get(key) is not None:
            profile[key] = str(raw[key]).strip()[:2000]
    for key in _LIST_FIELDS:
        profile[key] = _clean_list(raw.get(key))
    profile["age"] = _clean_age(raw.get("age"))
    return profile


def merge_profile(current: Optional[dict[str, Any]], patch: dict[str, Any]) -> dict[str, Any]:
    merged = normalise_profile(current)
    for key, value in patch.items():
        if key in merged or key == "age":
            merged[key] = value
    return normalise_profile(merged)


def normalise_style(raw: Optional[dict[str, Any]]) -> dict[str, str]:
    style = dict(DEFAULT_STYLE)
    for key, options in STYLE_OPTIONS.items():
        value = (raw or {}).get(key)
        if value in options:
            style[key] = value
    return style
