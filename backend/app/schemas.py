from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


class GoogleIn(BaseModel):
    # 구글 로그인 버튼이 돌려준 ID 토큰 (JWT)
    credential: str = Field(min_length=1, max_length=8192)


class RudolphPatch(BaseModel):
    name: Optional[str] = None
    style: Optional[dict[str, Any]] = None
    tone: Optional[str] = None


class MePatch(BaseModel):
    nickname: Optional[str] = None
    gender: Optional[str] = None
    seeking: Optional[str] = None
    contact: Optional[str] = None
    profile: Optional[dict[str, Any]] = None
    rudolph: Optional[RudolphPatch] = None


class DecisionIn(BaseModel):
    decision: Literal["accepted", "declined"]
    # 수락할 때 상대에게 공개할 연락처 (이미 저장된 연락처가 있으면 생략 가능, 보내면 그 값으로 갱신)
    contact: Optional[str] = Field(default=None, max_length=200)


class ChatIn(BaseModel):
    content: str = Field(max_length=2000)


class CardIn(BaseModel):
    """자기소개서 한 장 (PUT에서는 보내지 않은 항목을 그대로 둠)"""

    title: Optional[str] = Field(default=None, max_length=60)
    intro: Optional[str] = Field(default=None, max_length=4000)
    hobbies: Optional[list[str]] = None
    values: Optional[list[str]] = None


class CardPick(BaseModel):
    """소개팅 출근 · 모임 참여 때 들려 보낼 자기소개서 (없으면 기본 소개서)"""

    card_id: Optional[str] = Field(default=None, max_length=36)


class ScoutIn(CardPick):
    """소개팅 출근 (instant: 시연 모드, 미팅을 바로 마치고 매칭 메일 발송)"""

    instant: bool = False
