"""지어내기 차단 점검: 루돌프가 주인이 입력하지 않은 내용을 말하거나 저장하지 않는지 확인

- 브리핑 저장·갱신 흐름과 대본 모드 미팅 전체를 점검
- 서버 없이 앱을 직접 호출 (TestClient), 메일·Claude 호출 없음
- 실행: python tests/check_grounding.py
"""
from __future__ import annotations

import io
import json

from harness import Checker, SessionLocal, TestClient, app
from sqlalchemy import select

from backend.app.models import Rudolph, User
from backend.app.services import agent
from backend.app.services.cards import owner_card

t = Checker("ground")

# 1x1 PNG (사진 등록 필수 조건 충족용)
PNG = bytes.fromhex(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489"
    "0000000d49444154789c6360f8cfc0f01f0005050201a5f6455f0000000049454e44ae426082"
)
# 예전 대본·브리핑에 들어 있던 지어낸 문구
INVENTED = ["산책", "30분", "유연하게", "자유로우", "편안함", "조용히 지내", "이모티콘", "알람",
            "두 번째 인상", "리액션", "낯가림", "다정한", "3~5만원", "19:00"]


def dump(value: object) -> str:
    return json.dumps(value, ensure_ascii=False)


with TestClient(app) as c:
    t.cleanup()
    h = t.signup(c, "a", "근거")
    c.put("/api/me", headers=h, json={"gender": "male", "seeking": "female", "contact": "카카오톡 ground_a"})
    c.put("/api/me", headers=h, json={"profile": {"job": "대학생"}})  # 일부러 거의 비워 둔 프로필
    c.post("/api/me/photo", headers=h, files={"file": ("a.png", io.BytesIO(PNG), "image/png")})
    uid = c.get("/api/me", headers=h).json()["id"]

    t.section("1) 거의 빈 프로필로 채용 확정")
    b = c.post("/api/me/briefing", headers=h).json()["rudolph"]["briefing"]
    t.check("브리핑 생성, stale=False", b is not None and b["stale"] is False, dump(b))
    t.check("주의사항을 지어내지 않음 (빈 목록)", b["cautions"] == [], b["cautions"])
    t.check("소개할 점은 입력한 항목(직업)뿐", b["selling_points"] == ["직업은 대학생입니다"], b["selling_points"])
    found = [w for w in INVENTED if w in dump(b)]
    t.check("브리핑 전체에 지어낸 문구 없음", not found, found)

    t.section("2) 프로필이 바뀌면 브리핑은 낡은 것으로 표시")
    me = c.put(
        "/api/me", headers=h, json={"profile": {"job": "대학생", "hobbies": ["보드게임"], "dealbreakers": "흡연"}}
    ).json()
    t.check("프로필 수정 직후 stale=True", me["rudolph"]["briefing"]["stale"] is True)
    village = c.get("/api/village", headers=h).json()
    residents = village if isinstance(village, list) else village.get("residents", [])
    mine = next((x for x in residents if x.get("user_id") == uid), None)
    t.check(
        "낡은 브리핑의 한 줄 소개는 마을에 내보내지 않음",
        mine is not None and mine["one_liner"] == "대학생, 보드게임 좋아함",
        mine and mine["one_liner"],
    )
    b = c.post("/api/me/briefing", headers=h).json()["rudolph"]["briefing"]
    t.check("다시 받으면 stale=False, 새 내용 반영", b["stale"] is False and "보드게임" in dump(b))
    t.check("주의사항은 직접 적은 딜브레이커만", len(b["cautions"]) == 1 and "흡연" in b["cautions"][0], b["cautions"])

    t.section("3) 예전 형식 브리핑(지어낸 내용 포함)이 남아 있는 계정")
    with SessionLocal() as db:
        rudolph = db.execute(select(Rudolph).where(Rudolph.user_id == uid)).scalar_one()
        rudolph.briefing = {
            "one_liner": "대학생, 알고 보면 다정한 분",
            "selling_points": ["약속 시간은 잘 지키십니다"],
            "cautions": ["보드게임 이야기가 시작되면 30분은 각오하셔야 합니다"],
            "pitch": "…",
        }
        db.commit()
    t.check("예전 형식은 stale=True", c.get("/api/me", headers=h).json()["rudolph"]["briefing"]["stale"] is True)
    with SessionLocal() as db:
        user = db.get(User, uid)
        rudolph = db.execute(select(Rudolph).where(Rudolph.user_id == uid)).scalar_one()
        card = owner_card(user, rudolph)
        prompt = "\n\n".join(agent.secretary_system(card))
    t.check(
        "미팅 지시문에 예전 브리핑의 지어낸 내용이 들어가지 않음",
        not any(w in prompt for w in ("30분", "다정한", "약속 시간")),
    )
    t.check(
        "미팅 지시문에 '아직 받지 못한 항목' 포함",
        "아직 받지 못한 항목: " in prompt and "가능한 일정" in prompt.split("아직 받지 못한 항목: ")[1].split("\n")[0],
    )
    t.check("대본 미팅도 예전 주의사항을 쓰지 않음", card.cautions == [])

    t.section("4) 자료를 올리거나 지우면 브리핑은 낡은 것으로 표시")
    c.post("/api/me/briefing", headers=h)
    note = io.BytesIO("주말에는 보드게임 카페에서 정모를 엽니다.".encode())
    r = c.post("/api/me/documents", headers=h, files={"file": ("note.txt", note, "text/plain")})
    t.check("자료 업로드 후 stale=True", r.status_code == 200 and r.json()["rudolph"]["briefing"]["stale"] is True, r.text[:120])
    me = c.post("/api/me/briefing", headers=h).json()
    t.check("다시 받으면 stale=False", me["rudolph"]["briefing"]["stale"] is False)
    r = c.delete(f"/api/me/documents/{me['documents'][0]['id']}", headers=h)
    t.check("자료 삭제 후 stale=True", r.json()["rudolph"]["briefing"]["stale"] is True)
    c.post("/api/me/briefing", headers=h)

    t.section("5) 대본 모드 미팅 전체 (정보가 적은 주인)")
    r = c.post("/api/scout", headers=h)
    assert r.status_code == 200, r.text
    meeting_id = r.json()["meeting"]["id"]
    for _ in range(14):
        c.post(f"/api/meetings/{meeting_id}/step", headers=h)
        m = c.get(f"/api/meetings/{meeting_id}", headers=h).json()
        if m["status"] in ("matched", "passed", "error"):
            break
    t.check("미팅이 끝까지 진행됨", m["status"] in ("matched", "passed"), m["status"])
    mine_lines = [x["content"] for x in m["messages"] if x.get("speaker_id") == uid or x.get("is_me") or x.get("mine")]
    spoken = " ".join(mine_lines) or " ".join(x["content"] for x in m["messages"])
    found = [w for w in ("산책", "30분", "유연하게", "자유로우", "편안함을", "조용히 지내") if w in spoken]
    t.check("내 비서의 대사에 지어낸 취미·성향·일정 없음", not found, found)
    t.check("미팅 대사에 예산 이야기 없음", "예산" not in " ".join(x["content"] for x in m["messages"]))
    t.check("모르는 항목은 '받아 두지 못했다'고 응답", "받아 두지 못" in spoken, spoken[:200])
    if m["status"] == "matched":
        # 일정을 적지 않았으므로, 약속안의 날짜는 상대가 적은 것이고 그 사실이 비고에 있어야 함
        note_text = (m.get("plan") or {}).get("note", "")
        t.check(
            "약속안은 내가 적지 않은 일정을 내 조건처럼 쓰지 않음 (한 분만 적었다고 명시)",
            "한 분만 일정" in note_text or "날짜는 비워" in note_text,
            dump(m.get("plan"))[:300],
        )
        t.check("약속안에 예산 항목 없음", "budget" not in (m.get("plan") or {}) and "예산" not in dump(m.get("plan")))

    t.section("6) 없앤 항목(예산)은 받지도 돌려주지도 않음")
    me = c.put("/api/me", headers=h, json={"profile": {"job": "대학생", "budget": "3~5만원"}}).json()
    t.check("프로필 응답에 budget 없음", "budget" not in me["profile"], list(me["profile"]))
    with SessionLocal() as db:
        t.check("저장된 프로필에도 budget 없음", "budget" not in (db.get(User, uid).profile or {}))

t.finish()
