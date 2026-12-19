"""에이전트에 넘기는 주인 정보 스냅샷. ORM 세션과 분리된 순수 데이터라 스레드에서 써도 안전하다."""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from typing import Any, Optional

from ..models import Rudolph, User
from ..profile import normalise_profile

# 브리핑 형식 버전. 2부터는 주인이 입력한 내용에 근거가 있는 항목만 담고, 어떤 프로필을 보고 썼는지(basis)를 함께 적는다.
BRIEFING_VERSION = 2


def profile_basis(nickname: str, gender: str, profile: dict[str, Any]) -> str:
    """브리핑이 어떤 프로필을 보고 쓰였는지 나타내는 지문. 프로필이 바뀌면 값이 달라진다."""
    raw = json.dumps([nickname, gender, normalise_profile(profile)], ensure_ascii=False, sort_keys=True)
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:16]


def briefing_is_current(briefing: Optional[dict[str, Any]], nickname: str, gender: str, profile: dict[str, Any]) -> bool:
    """지금 프로필을 보고, 근거 대조를 거쳐 쓰인 브리핑인가."""
    return bool(
        briefing
        and briefing.get("v") == BRIEFING_VERSION
        and briefing.get("basis") == profile_basis(nickname, gender, profile)
    )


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
    def trusted_briefing(self) -> Optional[dict[str, Any]]:
        """미팅에서 사실로 말해도 되는 브리핑만 돌려준다.

        예전 형식이거나 그 뒤 프로필이 바뀐 브리핑에는 지금의 주인 정보에 없는 내용이 남아 있을 수 있어 쓰지 않는다.
        데모 주민의 브리핑은 손으로 써 둔 설정이라 그대로 믿는다.
        """
        if not self.briefing:
            return None
        if self.is_demo or briefing_is_current(self.briefing, self.nickname, self.gender, self.profile):
            return self.briefing
        return None

    @property
    def cautions(self) -> list[str]:
        return [str(c) for c in ((self.trusted_briefing or {}).get("cautions") or []) if c]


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
