"""에이전트에 넘기는 주인 정보 스냅샷 (ORM 세션과 분리된 순수 데이터라 스레드에서도 안전)"""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from typing import Any, Optional

from ..models import IntroCard, Rudolph, User
from ..profile import normalise_profile

# - 브리핑 형식 버전
# - 2부터: 주인이 입력한 내용에 근거가 있는 항목만 포함, 근거 프로필 지문(basis)을 함께 기록
BRIEFING_VERSION = 2


def profile_basis(nickname: str, gender: str, profile: dict[str, Any]) -> str:
    """브리핑이 어떤 프로필을 보고 쓰였는지 나타내는 지문 (프로필이 바뀌면 값도 변경)"""
    raw = json.dumps([nickname, gender, normalise_profile(profile)], ensure_ascii=False, sort_keys=True)
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:16]


def briefing_is_current(briefing: Optional[dict[str, Any]], nickname: str, gender: str, profile: dict[str, Any]) -> bool:
    """현재 프로필을 보고 근거 대조를 거쳐 쓰인 브리핑인지 여부"""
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
        """미팅에서 사실로 말해도 되는 브리핑만 반환

        - 예전 형식이거나 그 뒤 프로필이 바뀐 브리핑: 현재 주인 정보에 없는 내용이 남아 있을 수 있어 사용 안 함
        - 데모 주민의 브리핑: 손으로 써 둔 설정이라 그대로 신뢰
        """
        if not self.briefing:
            return None
        if self.is_demo or briefing_is_current(self.briefing, self.nickname, self.gender, self.profile):
            return self.briefing
        return None

    @property
    def cautions(self) -> list[str]:
        return [str(c) for c in ((self.trusted_briefing or {}).get("cautions") or []) if c]


def owner_card(user: User, rudolph: Rudolph, card: Optional[IntroCard] = None) -> Owner:
    """card: 이번 자리에 들고 온 자기소개서

    - 기본 소개서가 아니면 소개 문구·취미·가치관을 그 소개서의 것으로 교체
    - 브리핑은 기본 소개서를 보고 쓴 것이라 다른 소개서에는 사용 안 함
    """
    profile = normalise_profile(user.profile)
    briefing = rudolph.briefing
    extra: dict[str, Any] = {}
    if card is not None:
        extra = {"card_id": card.id, "card_title": card.title}
        if not card.is_default:
            profile["intro"] = (card.intro or "").strip()
            profile["hobbies"] = [str(x) for x in (card.hobbies or [])]
            profile["values"] = [str(x) for x in (card.values or [])]
            briefing = None
    return Owner(
        user_id=user.id,
        nickname=user.nickname,
        gender=user.gender,
        rudolph_name=rudolph.name,
        tone=rudolph.tone,
        profile=profile,
        briefing=briefing,
        is_demo=user.is_demo,
        extra=extra,
    )
