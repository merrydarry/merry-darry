"""자기소개서·사진 공개 시점·대화방 나가기·소개서별 자료·시연 모드 점검

- 자기소개서 여러 장: 온보딩으로 첫 장 생성, 추가·수정·삭제, 프로필과의 동기화
- 골라 보내기: 소개팅은 고른 소개서로만 대화, 모임은 참가자끼리만 고른 소개서 공개, 루돌프의 추천
- 사진: 소개팅은 둘 다 수락한 뒤, 모임은 참여한 뒤에만 공개
- 대화방 나가기: 성사된 매칭을 종료하면 연락처·사진·대화가 다시 잠김
- 소개서마다 올리는 자료: 그 소개서를 들고 간 자리에서만 검색, 브리핑은 공통 자료만 사용
- 시연 모드: 출근 요청 한 번으로 데모 주민과의 미팅을 마치고 매칭 메일 기록
- 서버 없이 앱을 직접 호출 (TestClient), 메일·Claude 호출 없음
- 실행: python tests/check_intro_cards.py
"""
from __future__ import annotations

import io
import json
from datetime import datetime, timedelta, timezone

from harness import Checker, SessionLocal, TestClient, app
from sqlalchemy import select, text

from backend.app.models import Document, IntroCard, Match, Meeting, MemoryChunk, Notification, Outbox, User, utcnow
from backend.app.services import assistant, matching, memory, mock, notify
from backend.app.services.cards import owner_card
from backend.app.serializers import get_rudolph

t = Checker("cards")

# 1x1 PNG 두 장 (서로 다른 사진인지 구분할 수 있도록 끝에 여분 바이트)
PNG = bytes.fromhex(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489"
    "0000000d49444154789c6360f8cfc0f01f0005050201a5f6455f0000000049454e44ae426082"
)
PNG2 = PNG + b"\x00"


def dump(value: object) -> str:
    return json.dumps(value, ensure_ascii=False)


def onboard(c: TestClient, key: str, nickname: str, profile: dict) -> tuple[dict, str]:
    """가입 → 프로필 → 사진 → 채용 확정까지 (인증 헤더, user_id)"""
    h = t.signup(c, key, nickname)
    c.put("/api/me", headers=h, json={"gender": "male", "seeking": "any", "contact": f"카카오톡 cards_{key}"})
    c.put("/api/me", headers=h, json={"profile": profile})
    c.post("/api/me/photo", headers=h, files={"file": (f"{key}.png", io.BytesIO(PNG), "image/png")})
    r = c.post("/api/me/briefing", headers=h)
    assert r.status_code == 200, r.text
    return h, r.json()["id"]


def cards_of(c: TestClient, h: dict) -> list[dict]:
    return c.get("/api/me", headers=h).json()["cards"]


def make_match(a_id: str, b_id: str, a_card_id: str | None = None) -> str:
    """미팅을 거치지 않고 성사 직후 상태의 매칭 생성 (a가 고른 소개서 지정 가능)"""
    with SessionLocal() as db:
        a, b = db.get(User, a_id), db.get(User, b_id)
        card = db.get(IntroCard, a_card_id) if a_card_id else None
        meeting = matching.create_meeting(db, a, b, 80.0, card=card)
        meeting.status, meeting.score, meeting.finished_at = "matched", 80, utcnow()
        match = Match(meeting_id=meeting.id, a_user_id=a.id, b_user_id=b.id)
        db.add(match)
        db.flush()
        notify.match_created(db, match)
        db.commit()
        return match.id


def decide(c: TestClient, h: dict, match_id: str, decision: str = "accepted") -> dict:
    return c.post(f"/api/matches/{match_id}/decision", headers=h, json={"decision": decision}).json()


def notes(user_id: str, kind: str, match_id: str) -> int:
    with SessionLocal() as db:
        rows = db.execute(select(Notification).where(Notification.user_id == user_id, Notification.kind == kind)).scalars()
        return sum(1 for n in rows if (n.data or {}).get("match_id") == match_id)


def ask(c: TestClient, h: dict, content: str) -> dict:
    """내 루돌프에게 한마디 → 마지막 답 메시지"""
    r = c.post("/api/assistant", headers=h, json={"content": content})
    assert r.status_code == 200, r.text
    return r.json()["messages"][-1]


with TestClient(app) as c:
    t.cleanup()

    t.section("0) DB")
    with SessionLocal() as db:
        tables = {r[0] for r in db.execute(text("SELECT table_name FROM information_schema.tables WHERE table_schema='public'"))}
        cols = {
            (r[0], r[1])
            for r in db.execute(text("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='public'"))
        }
        orphans = db.execute(
            text(
                "SELECT count(*) FROM users u WHERE u.onboarded AND NOT EXISTS "
                "(SELECT 1 FROM intro_cards c WHERE c.user_id = u.id AND c.is_default)"
            )
        ).scalar_one()
    t.check("intro_cards · card_photos 테이블 존재", {"intro_cards", "card_photos"} <= tables)
    wanted = {
        ("meetings", "a_card_id"), ("meetings", "a_card_title"), ("meetings", "b_card_id"), ("meetings", "b_card_title"),
        ("matches", "ended_by"), ("matches", "ended_at"), ("event_participants", "card_id"), ("memory_chunks", "card_id"),
        ("documents", "card_id"),
    }
    t.check("기존 테이블에 새 컬럼 추가됨", wanted <= cols, wanted - cols)
    t.check("채용을 마친 기존 주민 모두에게 기본 소개서가 있음", orphans == 0, orphans)

    t.section("1) 온보딩 답변으로 첫 자기소개서")
    profile_a = {
        "job": "백엔드 개발자", "age": 29, "region": "서울 성수", "intro": "주말마다 재즈바를 찾아다닙니다.",
        "hobbies": ["재즈 LP 수집", "요리"], "values": ["솔직함"], "ideal_type": "말이 잘 통하는 사람",
        "availability": ["12/24 저녁", "12/28 낮"],
    }
    h_before = t.signup(c, "pre", "채용전")
    t.check("채용 전에는 소개서가 없음", cards_of(c, h_before) == [])
    r = c.post("/api/me/cards", headers=h_before, json={"title": "러닝용", "intro": "달립니다"})
    t.check("채용 전에는 소개서 추가 불가 (400)", r.status_code == 400, f"{r.status_code} {r.text[:80]}")

    ha, a_id = onboard(c, "a", "카드A", profile_a)
    cards = cards_of(c, ha)
    first = cards[0] if cards else {}
    t.check(
        "채용 확정 시 기본 소개서 한 장 생성, 내용은 온보딩 답변 그대로",
        len(cards) == 1 and first["is_default"] and first["intro"] == profile_a["intro"]
        and first["hobbies"] == profile_a["hobbies"] and first["values"] == profile_a["values"],
        dump(cards)[:300],
    )
    t.check("기본 소개서의 사진은 프로필 사진", bool(first.get("photo_url")) and first["photo_url"] == c.get("/api/me", headers=ha).json()["photo_url"])

    t.section("2) 자기소개서 추가 · 수정 · 삭제")
    r = c.post(
        "/api/me/cards", headers=ha,
        json={"title": "러닝 모임용", "intro": "한강에서 10km를 뜁니다.", "hobbies": ["러닝", "등산"], "values": ["꾸준함"]},
    )
    t.check("소개서 추가", r.status_code == 200 and len(r.json()["cards"]) == 2, f"{r.status_code} {r.text[:120]}")
    run_card = next(x for x in r.json()["cards"] if not x["is_default"])
    t.check("새 소개서는 사진을 따로 올리기 전까지 기본 사진 사용", run_card["photo_url"] == first["photo_url"] and run_card["own_photo"] is False)
    me = c.get("/api/me", headers=ha).json()
    t.check(
        "이름·나이·직업은 소개서와 무관하게 그대로 (모든 소개서가 공유)",
        me["profile"]["job"] == profile_a["job"] and me["profile"]["age"] == 29 and me["profile"]["hobbies"] == profile_a["hobbies"],
    )
    r = c.post("/api/me/cards", headers=ha, json={"title": "러닝 모임용", "intro": "중복"})
    t.check("같은 이름의 소개서는 409", r.status_code == 409, r.status_code)
    r = c.post("/api/me/cards", headers=ha, json={"title": "빈 소개서"})
    t.check("내용 없는 소개서는 422", r.status_code == 422, r.status_code)
    r = c.post(f"/api/me/cards/{run_card['id']}/photo", headers=ha, files={"file": ("run.png", io.BytesIO(PNG2), "image/png")})
    run_card = next(x for x in r.json()["cards"] if not x["is_default"])
    t.check(
        "소개서마다 사진을 따로 둘 수 있음",
        run_card["own_photo"] is True and run_card["photo_url"] != first["photo_url"]
        and c.get(run_card["photo_url"]).content == PNG2,
    )
    r = c.put(f"/api/me/cards/{run_card['id']}", headers=ha, json={"intro": "한강에서 매주 10km를 뜁니다."})
    t.check(
        "소개서 수정 (보내지 않은 항목은 그대로)",
        r.status_code == 200 and next(x for x in r.json()["cards"] if not x["is_default"])["hobbies"] == ["러닝", "등산"],
    )
    r = c.put(f"/api/me/cards/{first['id']}", headers=ha, json={"intro": "주말마다 재즈바와 LP 가게를 찾아다닙니다."})
    t.check(
        "기본 소개서를 고치면 프로필의 자기소개도 함께 바뀜",
        r.json()["profile"]["intro"] == "주말마다 재즈바와 LP 가게를 찾아다닙니다.", r.json()["profile"]["intro"],
    )
    r = c.put("/api/me", headers=ha, json={"profile": {"hobbies": ["재즈 LP 수집", "요리", "전시"]}})
    t.check("프로필의 취미를 고치면 기본 소개서도 함께 바뀜", r.json()["cards"][0]["hobbies"] == ["재즈 LP 수집", "요리", "전시"])
    c.post("/api/me/briefing", headers=ha)
    t.check("기본 소개서는 지울 수 없음 (400)", c.delete(f"/api/me/cards/{first['id']}", headers=ha).status_code == 400)
    hb, b_id = onboard(c, "b", "카드B", {"job": "디자이너", "region": "서울 망원", "hobbies": ["전시"], "intro": "전시를 봅니다."})
    t.check(
        "남의 소개서는 수정·삭제·선택 불가 (404)",
        c.put(f"/api/me/cards/{run_card['id']}", headers=hb, json={"intro": "x"}).status_code == 404
        and c.delete(f"/api/me/cards/{run_card['id']}", headers=hb).status_code == 404
        and c.post("/api/scout", headers=hb, json={"card_id": run_card["id"]}).status_code == 404,
    )

    t.section("3) 소개팅: 고른 소개서로만 대화")
    with SessionLocal() as db:
        user = db.get(User, a_id)
        rudolph = get_rudolph(db, user)
        card = db.get(IntroCard, run_card["id"])
        with_run = owner_card(user, rudolph, card)
        with_default = owner_card(user, rudolph, db.get(IntroCard, first["id"]))
        found = matching.memory.retrieve(db, a_id, "주말에는 무엇을 하시나요 취미 자기소개", k=12, card_id=run_card["id"])
        default_only = matching.memory.retrieve(db, a_id, "주말에는 무엇을 하시나요 취미 자기소개", k=12)
        shared_has_intro = db.execute(
            select(MemoryChunk.id).where(MemoryChunk.user_id == a_id, MemoryChunk.card_id.is_(None), MemoryChunk.content.like("[자기소개]%"))
        ).first()
    t.check(
        "러닝 소개서를 들면 소개 문구·취미·가치관이 그 소개서의 것",
        with_run.profile["hobbies"] == ["러닝", "등산"] and "10km" in with_run.profile["intro"] and with_run.profile["values"] == ["꾸준함"],
        dump(with_run.profile)[:200],
    )
    t.check("직업·지역·일정 같은 기본 정보는 그대로", with_run.profile["job"] == profile_a["job"] and with_run.profile["availability"] == profile_a["availability"])
    t.check("기본 소개서를 보고 쓴 브리핑은 다른 소개서에 쓰지 않음", with_run.trusted_briefing is None and with_default.trusted_briefing is not None)
    texts = " ".join(x["content"] for x in found)
    t.check("기억 검색: 들고 간 소개서의 내용은 나오고", "10km" in texts and "러닝" in texts, texts[:200])
    t.check("기억 검색: 다른 소개서의 내용은 섞이지 않음", "재즈" not in texts, texts[:300])
    t.check(
        "기억 검색: 소개서를 고르지 않으면 어떤 소개서 내용도 나오지 않음 (공유 정보만)",
        not any("10km" in x["content"] or "재즈" in x["content"] for x in default_only) and shared_has_intro is None,
    )

    r = c.post("/api/scout", headers=ha, json={"card_id": run_card["id"]})
    assert r.status_code == 200, r.text
    meeting_id = r.json()["meeting"]["id"]
    t.check("출근 응답에 들려 보낸 소개서 기록", (r.json()["meeting"].get("my_card") or {}).get("title") == "러닝 모임용", r.json()["meeting"].get("my_card"))
    for _ in range(14):
        c.post(f"/api/meetings/{meeting_id}/step", headers=ha)
        m = c.get(f"/api/meetings/{meeting_id}", headers=ha).json()
        if m["status"] in ("matched", "passed", "error"):
            break
    spoken = " ".join(x["content"] for x in m["messages"] if x["speaker_id"] == a_id)
    t.check("미팅이 끝까지 진행됨", m["status"] in ("matched", "passed"), m["status"])
    t.check("내 비서는 러닝 소개서의 취미를 말함", "러닝" in spoken, spoken[:200])
    t.check("내 비서는 기본 소개서의 취미·소개를 말하지 않음", "재즈" not in spoken and "요리" not in spoken, spoken[:300])
    sources = " ".join(s["snippet"] for x in m["messages"] if x["speaker_id"] == a_id for s in x["sources"])
    t.check("근거로 삼은 기억에도 기본 소개서 내용 없음", "재즈" not in sources, sources[:200])
    listed = next(x for x in c.get("/api/meetings", headers=ha).json() if x["id"] == meeting_id)
    t.check("미팅 목록·보고서에 어떤 소개서로 다녀왔는지 남음", (listed.get("my_card") or {}).get("title") == "러닝 모임용")
    mine = m["a"] if m["a"]["user_id"] == a_id else m["b"]
    default_liner = next(x for x in c.get("/api/village", headers=ha).json()["residents"] if x["user_id"] == a_id)["one_liner"]
    t.check(
        "미팅 화면의 한 줄 소개도 들고 간 소개서 기준 (기본 소개서의 문구가 아님)",
        "러닝" in mine["one_liner"] and "재즈" not in mine["one_liner"] and mine["one_liner"] != default_liner
        and listed["a" if listed["a"]["user_id"] == a_id else "b"]["one_liner"] == mine["one_liner"],
        f"{mine['one_liner']} / 기본: {default_liner}",
    )
    r = c.delete(f"/api/me/cards/{run_card['id']}", headers=ha)
    t.check("소개서 삭제", r.status_code == 200 and len(r.json()["cards"]) == 1)
    m = c.get(f"/api/meetings/{meeting_id}", headers=ha).json()
    t.check("소개서를 지워도 보고서의 기록은 남음", (m.get("my_card") or {}).get("title") == "러닝 모임용")
    mine = m["a"] if m["a"]["user_id"] == a_id else m["b"]
    t.check("지운 소개서로 다녀온 미팅의 한 줄 소개는 직업만 (다른 소개서 내용으로 채우지 않음)", mine["one_liner"] == profile_a["job"], mine["one_liner"])
    r = c.post(
        "/api/me/cards", headers=ha,
        json={"title": "러닝 모임용", "intro": "한강에서 매주 10km를 뜁니다.", "hobbies": ["러닝", "등산"], "values": ["꾸준함"]},
    )
    run_card = next(x for x in r.json()["cards"] if not x["is_default"])
    c.post(f"/api/me/cards/{run_card['id']}/photo", headers=ha, files={"file": ("run.png", io.BytesIO(PNG2), "image/png")})
    run_card = next(x for x in cards_of(c, ha) if not x["is_default"])

    t.section("4) 소개팅 사진: 둘 다 수락한 뒤에만 공개")
    mid = make_match(a_id, b_id, a_card_id=run_card["id"])
    va, vb = c.get(f"/api/matches/{mid}", headers=ha).json(), c.get(f"/api/matches/{mid}", headers=hb).json()
    t.check("결재 전: 양쪽 모두 상대 사진 없음", va["partner_photo_url"] is None and vb["partner_photo_url"] is None)
    t.check("결재 전: 내 사진은 내가 들려 보낸 소개서의 사진", va["my_photo_url"] == run_card["photo_url"], va["my_photo_url"])
    t.check("매칭 보고서에 들려 보낸 소개서 기록", (va.get("my_card") or {}).get("title") == "러닝 모임용" and (vb.get("my_card") or {}).get("title") == "소개팅용")
    t.check(
        "상대가 보는 내 한 줄 소개는 들려 보낸 소개서 기준",
        "러닝" in vb["partner"]["one_liner"] and "재즈" not in vb["partner"]["one_liner"]
        and vb["meeting"]["a"]["one_liner"] == vb["partner"]["one_liner"],
        vb["partner"]["one_liner"],
    )
    va = decide(c, ha, mid)
    vb = c.get(f"/api/matches/{mid}", headers=hb).json()
    t.check("한쪽만 수락: 여전히 사진·연락처 없음", va["partner_photo_url"] is None and vb["partner_photo_url"] is None and vb["partner_contact"] is None)
    listed = next(x for x in c.get("/api/matches", headers=hb).json() if x["id"] == mid)
    t.check("한쪽만 수락: 목록에서도 사진 없음", listed["partner_photo_url"] is None)
    vb = decide(c, hb, mid)
    va = c.get(f"/api/matches/{mid}", headers=ha).json()
    t.check("둘 다 수락: 서로의 사진·연락처 공개", va["status"] == "connected" and bool(va["partner_photo_url"]) and bool(vb["partner_photo_url"]) and va["partner_contact"] == "카카오톡 cards_b")
    t.check("상대에게 보이는 것은 고른 소개서의 사진", vb["partner_photo_url"] == run_card["photo_url"] and c.get(vb["partner_photo_url"]).content == PNG2)

    t.section("5) 대화방 나가기")
    c.post(f"/api/matches/{mid}/chat", headers=ha, json={"content": "반갑습니다"})
    pending_mid = make_match(b_id, a_id)
    r = c.post(f"/api/matches/{pending_mid}/leave", headers=ha)
    t.check("성사 전 매칭은 나가기 대신 거절로 종료 (400)", r.status_code == 400, r.status_code)
    hc, c_id = onboard(c, "c", "카드C", {"job": "기획자", "hobbies": ["러닝"], "intro": "달립니다."})
    t.check("당사자가 아니면 나갈 수 없음 (403)", c.post(f"/api/matches/{mid}/leave", headers=hc).status_code == 403)
    r = c.post(f"/api/matches/{mid}/leave", headers=ha)
    va, vb = r.json(), c.get(f"/api/matches/{mid}", headers=hb).json()
    t.check("나가면 ended, 누가 나갔는지 기록", r.status_code == 200 and va["status"] == vb["status"] == "ended" and va["ended_by_me"] is True and vb["ended_by_me"] is False)
    t.check(
        "종료 뒤: 양쪽 모두 연락처·사진·대화 잠김",
        all(v["partner_contact"] is None and v["partner_photo_url"] is None and v["chat"] == [] for v in (va, vb)),
    )
    t.check("종료 뒤: 채팅 전송 403, 조회는 빈 목록", c.post(f"/api/matches/{mid}/chat", headers=hb, json={"content": "x"}).status_code == 403 and c.get(f"/api/matches/{mid}/chat", headers=hb).json() == [])
    c.post(f"/api/matches/{mid}/leave", headers=hb)
    c.post(f"/api/matches/{mid}/leave", headers=ha)
    t.check("남은 사람에게만 '대화방이 닫혔습니다' 알림 1건", notes(b_id, "match_ended", mid) == 1 and notes(a_id, "match_ended", mid) == 0)
    t.check("종료된 매칭은 다시 결재해도 되살아나지 않음", decide(c, hb, mid)["status"] == "ended")
    decide(c, ha, pending_mid, "declined")

    t.section("6) 모임: 참여할 때 소개서 고르기")
    day = (datetime.now(timezone(timedelta(hours=9))) + timedelta(days=3)).strftime("%Y-%m-%d")
    r = c.post(
        "/api/events", headers=hc,
        json={"title": "한강 러닝 크루", "description": "가볍게 5km를 함께 뜁니다.", "category": "운동", "tags": ["러닝"],
              "date": day, "time": "10:00", "place": "여의도 한강공원", "capacity": 8},
    )
    assert r.status_code == 200, r.text
    eid = r.json()["event"]["id"]
    ev = c.get(f"/api/events/{eid}", headers=ha).json()
    pick = ev.get("card_pick") or {}
    t.check("루돌프가 러닝 모임에는 러닝 소개서를 먼저 추천", pick.get("card_id") == run_card["id"] and "러닝 모임용 소개서가 어울리겠습니다" in pick.get("reason", ""), dump(pick))
    t.check("참여 전: 참가자의 사진·소개는 보이지 않음", all(p["card"] is None for p in ev["participants"]) and ev["host"]["card"] is None)
    t.check("참여 전: 내 소개서 기록 없음", ev["my_card"] is None and ev["joined"] is False)
    r = c.post(f"/api/events/{eid}/join", headers=ha, json={"card_id": run_card["id"]})
    ev = r.json()
    t.check("참여: 고른 소개서 기록", r.status_code == 200 and ev["joined"] and (ev["my_card"] or {}).get("title") == "러닝 모임용", dump(ev.get("my_card")))
    host = next(p for p in ev["participants"] if p["user_id"] == c_id)
    t.check("참여 뒤: 다른 참가자의 사진·소개가 보임", bool(host["card"]) and bool(host["card"]["photo_url"]) and host["card"]["intro"] == "달립니다.")
    seen = next(p for p in c.get(f"/api/events/{eid}", headers=hc).json()["participants"] if p["user_id"] == a_id)
    t.check(
        "다른 참가자에게는 내가 고른 소개서의 사진과 소개만 보임",
        seen["card"]["photo_url"] == run_card["photo_url"] and "10km" in seen["card"]["intro"]
        and seen["card"]["hobbies"] == ["러닝", "등산"] and "재즈" not in dump(seen),
        dump(seen)[:300],
    )
    outsider = c.get(f"/api/events/{eid}", headers=hb).json()
    t.check("참여하지 않은 사람에게는 누구의 사진·소개도 보이지 않음", all(p["card"] is None for p in outsider["participants"]) and "10km" not in dump(outsider))
    r = c.post(f"/api/events/{eid}/join", headers=ha, json={"card_id": first["id"]})
    t.check("참여한 뒤에도 들고 갈 소개서를 바꿀 수 있음", (r.json()["my_card"] or {}).get("title") == "소개팅용" and r.json()["joined_count"] == ev["joined_count"])
    c.delete(f"/api/events/{eid}/join", headers=ha)
    t.check("나가면 다시 보이지 않음", all(p["card"] is None for p in c.get(f"/api/events/{eid}", headers=ha).json()["participants"]))
    c.delete(f"/api/events/{eid}", headers=hc)

    t.section("7) 루돌프와 대화로 소개서 만들기 · 고치기 (승인 뒤 반영)")
    msg = ask(c, ha, "보드게임 모임용 소개서 만들어줘")
    proposal = msg.get("proposal") or {}
    t.check("새 소개서 제안이 올라옴 (승인 전에는 그대로)", proposal.get("status") == "pending" and len(cards_of(c, ha)) == 2, dump(msg)[:300])
    t.check("초안은 프로필에 이미 있는 내용만 옮겨 담음", all(ch["after"] in ("보드게임 모임용", "주말마다 재즈바와 LP 가게를 찾아다닙니다.", "재즈 LP 수집, 요리, 전시", "솔직함") for ch in proposal.get("changes", [])), dump(proposal.get("changes")))
    r = c.post(f"/api/assistant/proposals/{proposal['id']}", headers=ha, json={"decision": "approve"})
    titles = [x["title"] for x in r.json()["me"]["cards"]]
    t.check("승인하면 소개서가 만들어짐", r.status_code == 200 and "보드게임 모임용" in titles, titles)
    msg = ask(c, ha, "보드게임 모임용 소개서 취미에 보드게임 추가해줘")
    proposal = msg.get("proposal") or {}
    r = c.post(f"/api/assistant/proposals/{proposal.get('id')}", headers=ha, json={"decision": "approve"})
    board = next((x for x in r.json().get("me", {}).get("cards", []) if x["title"] == "보드게임 모임용"), {})
    t.check("대화로 그 소개서의 취미만 고침", "보드게임" in board.get("hobbies", []) and "보드게임" not in r.json()["me"]["profile"]["hobbies"], dump(board)[:200])
    msg = ask(c, ha, "러닝 모임용 소개서 소개 문구를 한강을 달리는 사람입니다로 바꿔줘")
    proposal = msg.get("proposal") or {}
    r = c.post(f"/api/assistant/proposals/{proposal.get('id')}", headers=ha, json={"decision": "reject"})
    t.check("거절하면 반영하지 않음", r.status_code == 200 and "10km" in next(x for x in r.json()["me"]["cards"] if x["title"] == "러닝 모임용")["intro"])
    t.check("이름 없는 소개서 요청은 되물음", ask(c, ha, "소개서 하나 더 만들어줘").get("proposal") is None)

    t.section("8) 가능한 일정: 달력에서 고른 날짜")
    t.check("12월의 다른 날짜도 인식", assistant.parse_slots("27일 저녁이랑 12/30 낮") == ["12/27 저녁", "12/30 낮"], assistant.parse_slots("27일 저녁이랑 12/30 낮"))
    t.check("크리스마스·이브 표현", assistant.parse_slots("이브 저녁, 크리스마스") == ["12/24 저녁", "12/25 낮", "12/25 저녁"])
    with SessionLocal() as db:
        ua, ub = db.get(User, a_id), db.get(User, b_id)
        ub.profile = {**(ub.profile or {}), "availability": ["12/28 낮"]}
        db.flush()
        plan = mock.plan(owner_card(ua, get_rudolph(db, ua)), owner_card(ub, get_rudolph(db, ub)))
        db.rollback()
    t.check("약속 초안이 겹치는 날짜와 요일을 계산", plan["date"] == "12월 28일 (월)" and plan["time"] == "13:00", dump(plan)[:200])

    t.section("9) 소개서마다 올리는 자료")

    def txt(name: str, body: str) -> dict:
        return {"file": (name, io.BytesIO(body.encode()), "text/plain")}

    def texts_of(chunks: list[dict]) -> str:
        return " ".join(x["content"] for x in chunks)

    hd, d_id = onboard(c, "d", "카드D", {"job": "디자이너", "intro": "전시를 좋아합니다.", "hobbies": ["전시"], "availability": ["12/24 저녁"]})
    r = c.post("/api/me/cards", headers=hd, json={"title": "러닝 모임용", "intro": "한강을 달립니다.", "hobbies": ["러닝"]})
    run = next(x for x in r.json()["cards"] if x["title"] == "러닝 모임용")
    base = next(x for x in r.json()["cards"] if x["is_default"])
    t.check("새 소개서의 자료 목록은 비어 있음", run["documents"] == [] and base["documents"] == [], dump(run)[:200])

    r = c.post(f"/api/me/cards/{run['id']}/documents", headers=hd, files=txt("record.txt", "춘천 마라톤 풀코스를 3시간 58분에 완주했습니다."))
    me = r.json()
    run = next(x for x in me.get("cards", []) if x["id"] == run["id"])
    t.check(
        "소개서에 올린 자료는 그 소개서에만 실림 (공통 자료 목록에는 없음)",
        r.status_code == 200 and [d["filename"] for d in run["documents"]] == ["record.txt"] and me["documents"] == [],
        r.text[:200],
    )
    t.check("소개서 전용 자료는 브리핑을 낡게 만들지 않음", me["rudolph"]["briefing"]["stale"] is False)
    with SessionLocal() as db:
        with_card = texts_of(memory.retrieve(db, d_id, "마라톤 완주 기록", k=12, card_id=run["id"]))
        without = texts_of(memory.retrieve(db, d_id, "마라톤 완주 기록", k=12))
        other = texts_of(memory.retrieve(db, d_id, "마라톤 완주 기록", k=12, card_id=base["id"]))
        for_briefing = memory.top_chunks(db, d_id, limit=20)
    t.check(
        "기억 검색: 그 소개서를 들고 간 자리에서만 나옴",
        "춘천" in with_card and "춘천" not in without and "춘천" not in other,
        (with_card[:120], without[:120]),
    )
    t.check("브리핑 재료에는 공통 자료만 사용", for_briefing == [], for_briefing)

    c.put(f"/api/me/cards/{run['id']}", headers=hd, json={"intro": "한강과 남산을 달립니다."})
    with SessionLocal() as db:
        kept = texts_of(memory.retrieve(db, d_id, "마라톤 완주 기록", k=12, card_id=run["id"]))
    t.check("소개서 문구를 고쳐도 올린 자료는 남음", "춘천" in kept and "남산" in kept, kept[:200])

    r = c.post(f"/api/me/cards/{base['id']}/documents", headers=hd, files=txt("portfolio.txt", "브랜드 디자인 프로젝트를 이끌었습니다."))
    me = r.json()
    t.check(
        "기본 소개서에 올리면 공통 자료로 저장되고 브리핑은 다시 작성 대상",
        r.status_code == 200 and [d["filename"] for d in me["documents"]] == ["portfolio.txt"]
        and next(x for x in me["cards"] if x["is_default"])["documents"] == [] and me["rudolph"]["briefing"]["stale"] is True,
        r.text[:200],
    )
    with SessionLocal() as db:
        shared = texts_of(memory.retrieve(db, d_id, "브랜드 디자인 프로젝트", k=12, card_id=run["id"]))
        for_briefing = texts_of(memory.top_chunks(db, d_id, limit=20))
    t.check("공통 자료는 어느 소개서를 들어도 참고하고 브리핑 재료에도 포함", "브랜드" in shared and "브랜드" in for_briefing and "춘천" not in for_briefing)

    for i in range(2):
        c.post(f"/api/me/cards/{run['id']}/documents", headers=hd, files=txt(f"more{i}.txt", f"러닝 크루 활동 기록 {i}번입니다."))
    r = c.post(f"/api/me/cards/{run['id']}/documents", headers=hd, files=txt("over.txt", "네 번째 자료입니다. 올라가면 안 됩니다."))
    t.check("소개서 한 장에 자료는 3개까지 (400)", r.status_code == 400 and "3개" in r.json()["detail"], f"{r.status_code} {r.text[:80]}")
    r = c.post(f"/api/me/cards/{run['id']}/documents", headers=ha, files=txt("x.txt", "남의 소개서에 올리는 자료입니다."))
    t.check("남의 소개서에는 올릴 수 없음 (404)", r.status_code == 404, r.status_code)
    docs = next(x for x in cards_of(c, hd) if x["id"] == run["id"])["documents"]
    r = c.delete(f"/api/me/documents/{docs[0]['id']}", headers=hd)
    left = next(x for x in r.json()["cards"] if x["id"] == run["id"])["documents"]
    t.check("소개서의 자료 하나 삭제", r.status_code == 200 and len(docs) == 3 and len(left) == 2, (len(docs), len(left)))
    c.delete(f"/api/me/cards/{run['id']}", headers=hd)
    with SessionLocal() as db:
        docs_left = db.execute(select(Document.id).where(Document.user_id == d_id, Document.card_id.is_not(None))).all()
        chunks_left = db.execute(select(MemoryChunk.id).where(MemoryChunk.user_id == d_id, MemoryChunk.card_id == run["id"])).all()
        shared_left = db.execute(select(Document.id).where(Document.user_id == d_id, Document.card_id.is_(None))).all()
    t.check("소개서를 지우면 그 자료와 기억 조각도 함께 삭제 (공통 자료는 유지)", not docs_left and not chunks_left and len(shared_left) == 1)

    t.section("10) 시연 모드: 출근 즉시 매칭 메일")
    c.post("/api/me/briefing", headers=hd)
    r = c.post("/api/scout", headers=hd, json={"card_id": base["id"], "instant": True})
    m = r.json().get("meeting", {})
    t.check(
        "출근 요청 한 번으로 미팅이 성사 상태 (대화 전부 · 양쪽 판정 · 약속 초안)",
        r.status_code == 200 and m.get("status") == "matched" and m.get("engine") == "instant"
        and len(m.get("messages", [])) == m.get("max_turns") and m["verdict_a"]["verdict"] == "match"
        and m["verdict_b"]["verdict"] == "match" and bool((m.get("plan") or {}).get("date")) and bool(m.get("match_id")),
        r.text[:300],
    )
    with SessionLocal() as db:
        meeting = db.get(Meeting, m.get("id"))
        partner = db.get(User, meeting.b_user_id) if meeting else None
        mine = db.execute(select(Outbox).where(Outbox.user_id == d_id)).scalars().all()
        theirs = db.execute(select(Outbox).where(Outbox.match_id == m.get("match_id"), Outbox.user_id != d_id)).scalars().all()
        noted = notes(d_id, "match_created", m.get("match_id") or "")
    t.check(
        "매칭 메일이 그 요청 안에서 주인에게 나감 (점검에서는 미리보기로 기록)",
        len(mine) == 1 and mine[0].status == "preview" and mine[0].match_id == m.get("match_id"),
        [(o.status, o.match_id) for o in mine],
    )
    t.check(
        "상대는 데모 주민 (실제 주인에게 시연용 메일이 가지 않음)",
        partner is not None and partner.is_demo and [o.status for o in theirs] == ["skipped"],
        (partner and partner.is_demo, [o.status for o in theirs]),
    )
    t.check("매칭 알림도 함께 기록", noted == 1, noted)
    r = c.post(f"/api/meetings/{m.get('id')}/step", headers=hd)
    t.check("이미 끝난 미팅은 더 진행되지 않음", r.status_code == 200 and r.json()["status"] == "matched" and len(r.json()["messages"]) == m.get("max_turns"))
    statuses = [c.post("/api/scout", headers=hd, json={"instant": True}).json().get("meeting", {}).get("status") for _ in range(12)]
    t.check("데모 주민을 모두 만난 뒤에도 시연은 계속 가능", statuses == ["matched"] * 12, statuses)
    r = c.post("/api/scout", headers=hd, json={})
    live = r.json().get("meeting", {})
    t.check("시연 모드를 끄면 원래대로 한 턴씩 진행하는 미팅", r.status_code in (200, 404) and (r.status_code == 404 or (live["status"] == "running" and live["engine"] != "instant")), r.text[:120])

t.finish()
