"""내 정보 수정의 단일 경로 — PUT /me와 '루돌프와 대화'의 수정 승인(HITL)이 같은 함수 사용"""
from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..models import Rudolph, User
from ..profile import GENDERS, SEEKINGS, STYLE_OPTIONS, TONES, merge_profile, normalise_profile, normalise_style
from ..schemas import MePatch
from . import intro_cards, memory


def apply_patch(db: Session, user: User, rudolph: Rudolph, body: MePatch) -> bool:
    """검증 → 반영 → (필요하면) 프로필 기억·매칭 벡터 재계산

    - commit은 호출부 담당
    - 값이 올바르지 않으면 422 HTTPException
    - 반환값: 기억/벡터를 다시 만들었는지 여부
    """
    memory_dirty = False
    renamed = False

    if body.nickname is not None:
        nickname = body.nickname.strip()
        if not 1 <= len(nickname) <= 20:
            raise HTTPException(status_code=422, detail="닉네임은 1~20자로 입력해 주세요.")
        if nickname != user.nickname:
            if rudolph.name == f"{user.nickname} 비서":
                rudolph.name = f"{nickname} 비서"
            user.nickname = nickname
            memory_dirty = renamed = True
    if body.gender is not None:
        if body.gender not in GENDERS:
            raise HTTPException(status_code=422, detail="성별 값이 올바르지 않습니다.")
        user.gender = body.gender
    if body.seeking is not None:
        if body.seeking not in SEEKINGS:
            raise HTTPException(status_code=422, detail="만나고 싶은 성별 값이 올바르지 않습니다.")
        user.seeking = body.seeking
    if body.contact is not None:
        user.contact = body.contact.strip()[:200]

    if body.profile is not None:
        before = normalise_profile(user.profile)
        after = merge_profile(user.profile, body.profile)
        if after != before:
            user.profile = after
            memory_dirty = True

    if body.rudolph is not None:
        patch = body.rudolph
        if patch.name is not None:
            name = patch.name.strip()
            if not 1 <= len(name) <= 20:
                raise HTTPException(status_code=422, detail="루돌프 이름은 1~20자로 입력해 주세요.")
            rudolph.name = name
        if patch.tone is not None:
            if patch.tone not in TONES:
                raise HTTPException(status_code=422, detail="루돌프 말투 값이 올바르지 않습니다.")
            rudolph.tone = patch.tone
        if patch.style is not None:
            for key, value in patch.style.items():
                if key in STYLE_OPTIONS and value not in STYLE_OPTIONS[key]:
                    raise HTTPException(status_code=422, detail=f"루돌프 꾸미기 값이 올바르지 않습니다: {key}")
            rudolph.style = normalise_style({**normalise_style(rudolph.style), **patch.style})

    if memory_dirty:
        memory.rebuild_profile_memory(db, user)
        if user.onboarded:
            # 프로필이 바뀌면 매칭 벡터도 함께 갱신 (브리핑은 사용자가 다시 요청할 때 갱신)
            memory.compute_vectors(user, rudolph)
        # 기본 소개서는 프로필의 소개 항목과 같은 내용으로 유지
        intro_cards.sync_from_profile(db, user, renamed=renamed)
    return memory_dirty
