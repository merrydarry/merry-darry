from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


class SignupIn(BaseModel):
    email: str = Field(max_length=255)
    nickname: str = Field(max_length=40)


class LoginIn(BaseModel):
    email: str = Field(max_length=255)


class TokenIn(BaseModel):
    token: str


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


class ChatIn(BaseModel):
    content: str = Field(max_length=2000)
