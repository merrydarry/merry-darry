"""모임 채팅방 권한 점검: 참가자(호스트 포함)만 읽고 쓰고, 참여 취소·모임 취소 뒤 처리 확인

- 서버 없이 앱을 직접 호출 (TestClient), 메일·Claude 호출 없음
- 실행: python tests/check_event_chat.py
"""
from __future__ import annotations

import io

from harness import Checker, TestClient, app

t = Checker("evchat")

# 1x1 PNG (사진 등록 필수 조건 충족용)
PNG = bytes.fromhex(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489"
    "0000000d49444154789c6360f8cfc0f01f0005050201a5f6455f0000000049454e44ae426082"
)
EVENT = {
    "title": "점검용 보드게임 번개", "description": "보드게임 좋아하는 분들끼리 가볍게 모여요.",
    "category": "게임", "tags": ["보드게임"], "date": "2099-12-24", "time": "19:00", "place": "서울 어딘가", "capacity": 4,
}


def onboard(c: TestClient, key: str, nickname: str) -> dict[str, str]:
    h = t.signup(c, key, nickname)
    c.put("/api/me", headers=h, json={"gender": "female", "seeking": "any", "profile": {"job": "개발자", "hobbies": ["보드게임"]}})
    c.post("/api/me/photo", headers=h, files={"file": ("a.png", io.BytesIO(PNG), "image/png")})
    c.post("/api/me/briefing", headers=h)
    return h


with TestClient(app) as c:
    t.cleanup()
    host, guest, outsider = onboard(c, "host", "호스트"), onboard(c, "guest", "참가자"), onboard(c, "out", "구경꾼")
    r = c.post("/api/events", headers=host, json=EVENT)
    assert r.status_code == 200, r.text
    eid = r.json()["event"]["id"]

    def chat(h: dict):
        return c.get(f"/api/events/{eid}/chat", headers=h)

    def say(h: dict, content: str = "안녕하세요"):
        return c.post(f"/api/events/{eid}/chat", headers=h, json={"content": content})

    t.section("1) 참여 전")
    t.check("참가하지 않은 사람은 읽기 403", chat(outsider).status_code == 403)
    t.check("참가하지 않은 사람은 쓰기 403", say(outsider).status_code == 403)
    t.check("호스트는 만들자마자 채팅방 사용 가능", say(host, "토요일에 뵙겠습니다").status_code == 200)

    t.section("2) 참여 뒤")
    c.post(f"/api/events/{eid}/join", headers=guest)
    r = chat(guest)
    t.check("참가자는 호스트의 공지를 읽음", r.status_code == 200 and r.json()["messages"][0]["content"] == "토요일에 뵙겠습니다", r.text)
    t.check("호스트 메시지에 호스트 표시", r.json()["messages"][0]["is_host"] is True)
    t.check("참가자도 쓰기 가능", say(guest, "저도 갈게요").status_code == 200)
    t.check("빈 메시지는 422", say(guest, "   ").status_code == 422)
    t.check("여러 줄 메시지는 줄바꿈 유지", say(guest, "첫 줄\n둘째 줄").json()["messages"][-1]["content"] == "첫 줄\n둘째 줄")

    t.section("3) 참여 취소 뒤")
    c.delete(f"/api/events/{eid}/join", headers=guest)
    t.check("참여를 취소하면 읽기 403", chat(guest).status_code == 403)
    t.check("참여를 취소하면 쓰기 403", say(guest).status_code == 403)

    t.section("4) 모임 취소 뒤")
    c.post(f"/api/events/{eid}/join", headers=guest)
    c.delete(f"/api/events/{eid}", headers=host)
    r = chat(guest)
    t.check("취소된 모임은 참가자가 지난 대화를 읽기만", r.status_code == 200 and r.json()["read_only"] is True, r.text)
    t.check("취소된 모임에는 쓰기 409", say(host).status_code == 409 and say(guest).status_code == 409)
    t.check("취소된 모임도 참가하지 않은 사람은 403", chat(outsider).status_code == 403)

t.finish()
