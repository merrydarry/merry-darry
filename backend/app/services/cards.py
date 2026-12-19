"""에이전트에 넘기는 주인 정보 스냅샷. ORM 세션과 분리된 순수 데이터라 스레드에서 써도 안전하다."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Optional

from ..models import Rudolph, User
from ..profile import normalise_profile


@dataclass(frozen=True)
class Owner:
    user_id: str
    nickname: str
    gender: str
    rudolph_name: str
    tone: str
    profile: dict[str, Any]
    briefing: Optional[dict[str, Any]] = None
    is_demo: bool = False
    extra: dict[str, Any] = field(default_factory=dict)

    @property
    def hobbies(self) -> list[str]:
        return list(self.profile.get("hobbies") or [])

    @property
    def cautions(self) -> list[str]:
        return [str(c) for c in ((self.briefing or {}).get("cautions") or []) if c]


def owner_card(user: User, rudolph: Rudolph) -> Owner:
    return Owner(
        user_id=user.id,
        nickname=user.nickname,
        gender=user.gender,
        rudolph_name=rudolph.name,
        tone=rudolph.tone,
        profile=normalise_profile(user.profile),
        briefing=rudolph.briefing,
        is_demo=user.is_demo,
    )
