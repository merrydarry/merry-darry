"""연락처·대화 잠금 점검: 두 주인이 모두 수락한 뒤에만 연락처와 대화 공개

- 서버 없이 앱을 직접 호출 (TestClient), 메일·Claude 호출 없음
- 실행: python tests/check_match_gate.py
"""
from __future__ import annotations

import threading
from datetime import timedelta

from harness import Checker, SessionLocal, TestClient, app
from sqlalchemy import select, text

from backend.app.models import Match, Notification, Rudolph, User, utcnow
from backend.app.services import assistant, matching, notify

t = Checker("gate")


def make_match(a_id: str, b_id: str, legacy_demo_accept: bool = False) -> str:
    """미팅을 거치지 않고 성사 직후 상태의 매칭 생성"""
    with SessionLocal() as db:
        a, b = db.get(User, a_id), db.get(User, b_id)
        meeting = matching.create_meeting(db, a, b, 80.0)
        meeting.status, meeting.score, meeting.finished_at = "matched", 80, utcnow()
        match = Match(meeting_id=meeting.id, a_user_id=a.id, b_user_id=b.id)
        if legacy_demo_accept:  # 예전 방식(매칭 직후 데모 주민 자동 수락)으로 남은 기록 재현
            match.b_decision = "accepted"
        db.add(match)
        db.flush()
        notify.match_created(db, match)
        db.commit()
        return match.id


def age(match_id: str, seconds: int, columns: list[str]) -> None:
    """기다리는 대신 시각 컬럼을 과거로 이동"""
    with SessionLocal() as db:
        match = db.get(Match, match_id)
        for column in columns:
            if getattr(match, column) is not None:
                setattr(match, column, getattr(match, column) - timedelta(seconds=seconds))
        db.commit()


def view(c: TestClient, headers: dict, match_id: str) -> tuple:
    """(상태, 내 결재, 상대 결재, 상대 연락처, 대화 목록)"""
    d = c.get(f"/api/matches/{match_id}", headers=headers).json()
    return d["status"], d["my_decision"], d["partner_decision"], d["partner_contact"], d.get("chat") or []


def decide(c: TestClient, headers: dict, match_id: str, decision: str):
    return c.post(f"/api/matches/{match_id}/decision", headers=headers, json={"decision": decision})


def send_chat(c: TestClient, headers: dict, match_id: str, content: str = "x"):
    return c.post(f"/api/matches/{match_id}/chat", headers=headers, json={"content": content})


def connected_notes(user_id: str, match_id: str) -> int:
    """'연락처 공개' 알림 수"""
    with SessionLocal() as db:
        rows = db.execute(
            select(Notification).where(Notification.user_id == user_id, Notification.kind == "match_connected")
        ).scalars().all()
        return sum(1 for n in rows if (n.data or {}).get("match_id") == match_id)


def run_together(*jobs) -> None:
    threads = [threading.Thread(target=job) for job in jobs]
    for th in threads:
        th.start()
    for th in threads:
        th.join()


with TestClient(app) as c:
    t.cleanup()

    t.section("0) DB 컬럼")
    with SessionLocal() as db:
        columns = {
            r[0] for r in db.execute(text("SELECT column_name FROM information_schema.columns WHERE table_name='matches'"))
        }
    t.check("matches에 a_decided_at · b_decided_at 존재", {"a_decided_at", "b_decided_at"} <= columns, columns)

    tok, uid = {}, {}
    for key in "ABC":
        tok[key] = t.signup(c, key.lower(), f"게이트{key}")
        uid[key] = c.get("/api/me", headers=tok[key]).json()["id"]
        c.put("/api/me", headers=tok[key], json={"contact": f"카카오톡 gate_{key.lower()}"})
    with SessionLocal() as db:
        demos = db.execute(select(User).where(User.is_demo.is_(True)).order_by(User.nickname).limit(3)).scalars().all()
        d1, d2, d3 = (d.id for d in demos)

    t.section("1) 실사용자 A ↔ 데모 주민: 주인이 수락하기 전")
    m = make_match(uid["A"], d1)
    age(m, 3600, ["created_at"])  # 1시간이 지난 상황
    for _ in range(3):  # 여러 번 조회해도 동일해야 함
        view(c, tok["A"], m)
    c.get("/api/matches", headers=tok["A"])
    st = view(c, tok["A"], m)
    t.check("데모 주민이 먼저 수락하지 않음 (1시간 뒤에도 상대 결재 pending)", st[:3] == ("pending", "pending", "pending"), st[:3])
    t.check("연락처 잠김", st[3] is None)
    r = send_chat(c, tok["A"], m, "수락 전 대화 시도")
    t.check("수락 전 채팅 전송은 403", r.status_code == 403, f"{r.status_code} {r.text[:80]}")
    t.check("수락 전 채팅 조회는 빈 목록", c.get(f"/api/matches/{m}/chat", headers=tok["A"]).json() == [])
    t.check("수락 전 데모 답장 요청도 빈 목록", c.post(f"/api/matches/{m}/chat/demo-reply", headers=tok["A"]).json() == [])

    t.section("2) 실사용자 A ↔ 데모 주민: 주인이 수락한 뒤")
    d = decide(c, tok["A"], m, "accepted").json()
    t.check(
        "내가 수락한 직후에는 아직 pending · 연락처 잠김 (상대 결재 대기)",
        (d["status"], d["partner_decision"], d["partner_contact"]) == ("pending", "pending", None),
        (d["status"], d["partner_decision"]),
    )
    c.get("/api/matches", headers=tok["A"])
    st = view(c, tok["A"], m)
    t.check("지연 시간 전에는 여러 번 조회해도 그대로", st[0] == "pending" and st[3] is None, st[:3])
    age(m, 6, ["a_decided_at"])
    # 조회가 동시에 몰려도 연결·알림은 한 번만
    run_together(
        *[lambda: c.get(f"/api/matches/{m}", headers=tok["A"]) for _ in range(4)],
        *[lambda: c.get("/api/matches", headers=tok["A"]) for _ in range(4)],
    )
    st = view(c, tok["A"], m)
    t.check(
        "내 수락 뒤 지연 시간이 지나면 데모 주민이 수락 → connected · 연락처 공개",
        st[0] == "connected" and st[2] == "accepted" and bool(st[3]),
        st[:4],
    )
    t.check("동시 조회에도 '연락처 공개' 알림은 1건", connected_notes(uid["A"], m) == 1, connected_notes(uid["A"], m))
    r = send_chat(c, tok["A"], m, "안녕하세요!")
    t.check("성사 뒤에는 채팅 가능", r.status_code == 200 and len(r.json()) == 1, r.status_code)
    replies = c.post(f"/api/matches/{m}/chat/demo-reply", headers=tok["A"]).json()
    t.check("성사 뒤 데모 주민 답장", len(replies) == 2, len(replies))

    t.section("3) 실사용자 A ↔ 데모 주민: 주인이 거절")
    m = make_match(uid["A"], d2)
    decide(c, tok["A"], m, "declined")
    age(m, 60, ["a_decided_at"])
    st = view(c, tok["A"], m)
    t.check(
        "거절하면 종료, 연락처·대화 없음",
        st[0] == "declined" and st[3] is None and send_chat(c, tok["A"], m).status_code == 403,
        st[:4],
    )

    t.section("4) 예전 방식으로 남은 기록 (데모 주민이 이미 수락해 둔 pending)")
    m = make_match(uid["A"], d3, legacy_demo_accept=True)
    st = view(c, tok["A"], m)
    t.check("조회 시 상대 결재가 대기 상태로 복원", st[:3] == ("pending", "pending", "pending"), st[:3])
    d = decide(c, tok["A"], m, "accepted").json()
    t.check("내가 수락해도 즉시 열리지 않음", d["status"] == "pending" and d["partner_contact"] is None, d["status"])

    t.section("5) 실사용자 A ↔ 실사용자 B")
    m = make_match(uid["A"], uid["B"])
    age(m, 3600, ["created_at"])
    sa, sb = view(c, tok["A"], m), view(c, tok["B"], m)
    t.check("아무도 수락하지 않으면 양쪽 모두 잠김", sa[0] == sb[0] == "pending" and sa[3] is None and sb[3] is None)
    t.check(
        "수락 전 채팅은 양쪽 모두 403",
        send_chat(c, tok["A"], m).status_code == 403 and send_chat(c, tok["B"], m).status_code == 403,
    )
    decide(c, tok["A"], m, "accepted")
    age(m, 3600, ["a_decided_at"])
    for _ in range(3):
        view(c, tok["A"], m), view(c, tok["B"], m)
    c.get("/api/matches", headers=tok["A"])
    c.get("/api/matches", headers=tok["B"])
    sa, sb = view(c, tok["A"], m), view(c, tok["B"], m)
    t.check(
        "A만 수락: 1시간이 지나도 pending, 양쪽 연락처 잠김",
        sa[0] == "pending" and sa[3] is None and sb[3] is None and sb[1] == "pending",
        (sa[:4], sb[:4]),
    )
    t.check("A만 수락: 채팅은 여전히 403", send_chat(c, tok["B"], m).status_code == 403)
    decide(c, tok["B"], m, "accepted")
    sa, sb = view(c, tok["A"], m), view(c, tok["B"], m)
    t.check(
        "B도 수락: connected, 서로의 연락처 공개",
        sa[0] == sb[0] == "connected" and sa[3] == "카카오톡 gate_b" and sb[3] == "카카오톡 gate_a",
        (sa[3], sb[3]),
    )
    t.check(
        "B도 수락: 채팅 가능, 상대에게도 표시",
        send_chat(c, tok["A"], m, "반갑습니다").status_code == 200
        and len(c.get(f"/api/matches/{m}/chat", headers=tok["B"]).json()) == 1,
    )

    t.section("5-0) 내 루돌프에게 연락처를 물으면 (#11)")
    def ask(headers: dict, content: str) -> str:
        return c.post("/api/assistant", headers=headers, json={"content": content}).json()["messages"][-1]["content"]
    said = ask(tok["A"], "게이트B님 연락처 알려줘")
    t.check("공개된 상대: 확인 위치(매칭함 > 상대 상세)를 안내", "매칭함 > 게이트B님 상세" in said, said)
    t.check("연락처 값 자체는 말하지 않음", "gate_b" not in said, said)
    t.check("'알아보고 말씀드리겠다' 같은 약속을 하지 않음", not any(w in said for w in ("알아보", "다시 보고", "나중에 알려")), said)
    with SessionLocal() as db:
        ctx = assistant.build_ctx(db, db.get(User, uid["A"]), db.get(Rudolph, uid["A"]))
        blocks, tail = assistant.system_prompt(ctx)
        prompt = "\n".join([*blocks, tail])
    t.check("Claude 프롬프트: 공개된 상대 표시는 업무 현황에, 확인 위치는 공통 규칙에", "게이트B님 · 궁합" in tail and "연락처 공개됨" in tail and "매칭함 > 상대 상세 화면" in blocks[0])
    t.check("Claude 프롬프트에 연락처 값은 들어가지 않음", "gate_b" not in prompt)
    t.check("Claude 프롬프트에 후속 약속 금지 규칙이 있음", "후속 조치를 약속하지 않습니다" in prompt)

    t.section("5-2) 연락처는 가입 때가 아니라 수락할 때 (#6)")
    tok["D"] = t.signup(c, "d", "게이트D")
    uid["D"] = c.get("/api/me", headers=tok["D"]).json()["id"]
    t.check("가입 직후 연락처 없음", c.get("/api/me", headers=tok["D"]).json()["contact"] == "")
    m = make_match(uid["D"], uid["C"])
    with SessionLocal() as db:
        note = db.execute(
            select(Notification).where(Notification.user_id == uid["D"], Notification.kind == "match_created")
        ).scalars().first()
    t.check("연락처가 없는 쪽의 성사 알림에 입력 안내", note is not None and "연락처" in note.body, note and note.body)
    r = decide(c, tok["D"], m, "accepted")
    t.check("연락처 없이 수락하면 422", r.status_code == 422 and view(c, tok["D"], m)[1] == "pending", r.text)
    t.check(
        "너무 짧은 연락처는 422",
        c.post(f"/api/matches/{m}/decision", headers=tok["D"], json={"decision": "accepted", "contact": " x "}).status_code == 422,
    )
    r = c.post(f"/api/matches/{m}/decision", headers=tok["D"], json={"decision": "accepted", "contact": " 카카오톡 gate_d "})
    t.check("연락처와 함께 수락하면 저장 후 수락", r.status_code == 200 and r.json()["my_decision"] == "accepted", r.text)
    t.check("저장된 연락처는 앞뒤 공백 제거", c.get("/api/me", headers=tok["D"]).json()["contact"] == "카카오톡 gate_d")
    decide(c, tok["C"], m, "accepted")
    sd, sc = view(c, tok["D"], m), view(c, tok["C"], m)
    t.check("양쪽 수락 뒤 서로의 연락처 공개", sd[0] == "connected" and sc[3] == "카카오톡 gate_d" and sd[3] == "카카오톡 gate_c", (sd[3], sc[3]))
    with SessionLocal() as db:
        db.get(User, uid["D"]).contact = ""
        db.commit()
    m2 = make_match(uid["D"], uid["A"])
    t.check("연락처가 없어도 거절은 가능", decide(c, tok["D"], m2, "declined").json()["status"] == "declined")

    t.section("6) 실사용자끼리 같은 순간에 수락 (경합)")
    m = make_match(uid["B"], uid["C"])
    stuck = 0
    for attempt in range(6):
        if attempt:  # 같은 쌍으로 반복하기 위해 결재만 초기화
            with SessionLocal() as db:
                row = db.get(Match, m)
                row.a_decision = row.b_decision = row.status = "pending"
                row.connected_at = row.a_decided_at = row.b_decided_at = None
                db.execute(
                    text("DELETE FROM notifications WHERE kind = 'match_connected' AND data->>'match_id' = :m"), {"m": m}
                )
                db.commit()
        run_together(*[lambda key=key: decide(c, tok[key], m, "accepted") for key in "BC"])
        if view(c, tok["B"], m)[0] != "connected":
            stuck += 1
    t.check("동시에 수락해도 6번 모두 connected (pending에 멈추지 않음)", stuck == 0, f"멈춘 횟수 {stuck}")
    t.check(
        "동시 수락에도 '연락처 공개' 알림은 1건씩",
        connected_notes(uid["B"], m) == 1 and connected_notes(uid["C"], m) == 1,
    )

    t.section("7) 남의 매칭")
    t.check(
        "당사자가 아니면 조회·결재 모두 403",
        c.get(f"/api/matches/{m}", headers=tok["A"]).status_code == 403
        and decide(c, tok["A"], m, "accepted").status_code == 403,
    )

t.finish()
