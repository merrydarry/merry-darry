"""구글 로그인 점검

- ID 토큰 검증: 직접 만든 키로 서명한 토큰으로 서명·대상(aud)·발급자(iss)·만료 확인 (구글 서버 호출 없음)
- 계정: 첫 로그인 = 가입, 같은 구글 계정은 같은 사용자, 이메일 가입 시절 계정 연결 규칙
- 구글 로그인 말고는 들어올 길이 없음: 예전 가입·로그인·메일 링크 API 제거, 예전 세션 무효
- 서버 없이 앱을 직접 호출 (TestClient), 메일·Claude 호출 없음
- 실행: python tests/check_google_auth.py
"""
from __future__ import annotations

import time

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from google.auth import crypt, exceptions as google_exceptions, jwt
from google.oauth2 import id_token
from harness import REAL_CLAIMS, Checker, SessionLocal, TestClient, app, fake_credential
from sqlalchemy import select

from backend.app.config import settings
from backend.app.models import Match, Outbox, Rudolph, User
from backend.app.profile import DEFAULT_STYLE, default_profile
from backend.app.security import make_token, session_token
from backend.app.services import google_auth, matching
from backend.app.services.cards import owner_card

t = Checker("gauth")
CLIENT_ID = settings.google_client_id


def keypair(kid: str) -> tuple[crypt.RSASigner, str]:
    """(서명기, 공개 키 PEM)"""
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private = key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.TraditionalOpenSSL, serialization.NoEncryption()
    )
    public = key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
    return crypt.RSASigner.from_string(private, kid), public.decode()


def signed(signer: crypt.RSASigner, **override: object) -> str:
    """구글이 발급한 것과 같은 모양의 ID 토큰"""
    now = int(time.time())
    claims = {
        "iss": "https://accounts.google.com", "aud": CLIENT_ID, "sub": "sub-gauth-real", "iat": now, "exp": now + 600,
        "email": t.email("real"), "email_verified": True, "given_name": "실검증",
    }
    claims.update(override)
    return jwt.encode(signer, claims).decode()


def login(c: TestClient, credential: str):
    return c.post("/api/auth/google", json={"credential": credential})


def google(key: str, **claims: object) -> str:
    """가짜 검증기용 토큰 — 점검 계정의 기본 클레임 위에 덮어쓰기"""
    base = {"sub": f"sub-gauth-{key}", "email": t.email(key), "email_verified": True, "given_name": key}
    base.update(claims)
    return fake_credential(**base)


def legacy_user(key: str, **fields: object) -> str:
    """구글 로그인 도입 전에 이메일만으로 만들어진 계정 (google_sub 없음)"""
    with SessionLocal() as db:
        user = User(email=t.email(key), nickname=f"예전{key}", profile=default_profile(), **fields)
        db.add(user)
        db.flush()
        db.add(Rudolph(user_id=user.id, name="예전 비서", style=dict(DEFAULT_STYLE), tone="formal"))
        db.commit()
        return user.id


def row(user_id: str) -> tuple:
    with SessionLocal() as db:
        u = db.get(User, user_id)
        return (u.email, u.google_sub, u.nickname) if u else ()


with TestClient(app) as c:
    t.cleanup()

    t.section("1) ID 토큰 검증 (실제 검증기 · 직접 만든 키)")
    signer, public = keypair("kid-ok")
    other_signer, _ = keypair("kid-ok")
    fake_claims, real_fetch = google_auth._claims, id_token._fetch_certs
    google_auth._claims = REAL_CLAIMS
    id_token._fetch_certs = lambda request, url: {"kid-ok": public}
    try:
        r = login(c, signed(signer))
        t.check("올바른 토큰: 로그인되고 계정이 만들어짐", r.status_code == 200 and r.json()["created"] is True, r.text[:200])
        real_id = r.json()["me"]["id"] if r.status_code == 200 else ""
        t.check("계정에 구글 식별자(sub)와 이메일이 저장됨", row(real_id)[:2] == (t.email("real"), "sub-gauth-real"), row(real_id))
        t.check("iss가 accounts.google.com(스킴 없음)이어도 통과", login(c, signed(signer, iss="accounts.google.com")).status_code == 200)
        t.check("다른 서비스용 토큰(aud 불일치)은 거절", login(c, signed(signer, aud="other-app.apps.googleusercontent.com")).status_code == 401)
        t.check("발급자가 구글이 아니면 거절", login(c, signed(signer, iss="https://evil.example.com")).status_code == 401)
        now = int(time.time())
        t.check("만료된 토큰은 거절", login(c, signed(signer, iat=now - 7200, exp=now - 3600)).status_code == 401)
        t.check("다른 키로 서명한 토큰은 거절", login(c, signed(other_signer)).status_code == 401)
        head, body, sig = signed(signer).split(".")
        forged = jwt.encode(signer, {"sub": "x"}).decode().split(".")[1]
        t.check("내용을 바꿔 끼운 토큰은 거절", login(c, f"{head}.{forged}.{sig}").status_code == 401)
        t.check("토큰 모양이 아닌 값은 거절", login(c, "not-a-token").status_code == 401)
        t.check("빈 값은 입력 오류", login(c, "").status_code == 422)

        def unreachable(request, url):
            raise google_exceptions.TransportError("down")

        id_token._fetch_certs = unreachable
        r = login(c, signed(signer))
        t.check("구글 공개 키를 못 받아 오면 502 (로그인되지 않음)", r.status_code == 502 and "token" not in r.json(), r.text[:200])
    finally:
        google_auth._claims, id_token._fetch_certs = fake_claims, real_fetch

    t.section("2) 설정")
    t.check("화면에 클라이언트 ID 전달", c.get("/api/auth/config").json() == {"google_client_id": CLIENT_ID})
    t.check("헬스 체크에 구글 로그인 설정 여부 표시", c.get("/api/health").json().get("google_login") is True)
    settings.google_client_id = ""
    try:
        r = login(c, google("noconf"))
        t.check("클라이언트 ID가 없으면 503 (검증 없이 통과시키지 않음)", r.status_code == 503, r.text[:200])
        t.check("미설정 상태를 화면이 알 수 있음", c.get("/api/auth/config").json() == {"google_client_id": ""})
    finally:
        settings.google_client_id = CLIENT_ID
    t.check("미설정 상태에서 계정이 만들어지지 않음", login(c, google("noconf")).json().get("created") is True)

    t.section("3) 첫 로그인 = 가입")
    r = login(c, google("new", email=t.email("new").upper(), given_name="열두글자를넘는아주긴이름입니다", name="성 이름"))
    me = r.json()["me"]
    h_new = {"Authorization": f"Bearer {r.json()['token']}"}
    t.check("새 계정 생성", r.status_code == 200 and r.json()["created"] is True, r.text[:200])
    t.check("이메일은 소문자로 저장", me["email"] == t.email("new"), me["email"])
    t.check("닉네임은 구글 이름에서 12자까지", me["nickname"] == "열두글자를넘는아주긴이름입니다"[:12], me["nickname"])
    t.check("채용 전 상태로 시작", me["onboarded"] is False)
    t.check("발급된 세션으로 내 정보 조회", c.get("/api/me", headers=h_new).status_code == 200)
    r2 = login(c, google("new"))
    t.check("같은 구글 계정으로 다시 로그인하면 같은 사용자", r2.json()["me"]["id"] == me["id"] and r2.json()["created"] is False)
    r = login(c, google("noname", given_name="", name=""))
    t.check("이름이 없는 계정은 이메일 앞부분을 닉네임으로", r.json()["me"]["nickname"] == t.email("noname").split("@")[0][:12], r.json()["me"]["nickname"])
    t.check("이메일 인증이 안 된 구글 계정은 거절", login(c, google("unverified", email_verified=False)).status_code == 403)
    t.check("이메일이 없는 토큰은 거절", login(c, google("noemail", email="")).status_code == 403)
    t.check("sub가 없는 토큰은 거절", login(c, google("nosub", sub="")).status_code == 401)
    with SessionLocal() as db:
        leaked = db.execute(select(User.email).where(User.email.in_([t.email("unverified"), t.email("nosub")]))).all()
    t.check("거절된 로그인은 계정을 남기지 않음", leaked == [], leaked)

    t.section("4) 구글 쪽 이메일 변경")
    r = login(c, google("new", email=t.email("moved")))
    t.check("같은 sub · 새 이메일: 같은 사용자이고 이메일만 갱신", r.json()["me"]["id"] == me["id"] and r.json()["me"]["email"] == t.email("moved"))
    r = login(c, google("new", email=t.email("noname")))
    t.check("새 이메일을 다른 계정이 쓰고 있으면 기존 이메일 유지", r.status_code == 200 and r.json()["me"]["email"] == t.email("moved"), r.text[:200])

    t.section("5) 이메일 가입 시절 계정 연결")
    old_id = legacy_user("old")
    old_session = make_token("session", old_id, 3600)
    t.check("예전 방식 세션은 더 이상 통하지 않음", c.get("/api/me", headers={"Authorization": f"Bearer {old_session}"}).status_code == 401)
    r = login(c, google("old"))
    t.check("구글이 소유를 보증하지 않는 주소로는 예전 계정을 넘겨받지 못함", r.status_code == 409 and row(old_id)[1] is None, r.text[:200])
    r = login(c, google("old", hd="example.com"))
    t.check("Workspace 계정(hd)이면 예전 계정에 연결", r.status_code == 200 and r.json()["me"]["id"] == old_id and r.json()["created"] is False, r.text[:200])
    t.check("연결 뒤 예전 계정에 sub 저장, 닉네임은 그대로", row(old_id)[1:] == ("sub-gauth-old", "예전old"), row(old_id))
    t.check("연결 뒤에도 예전 방식 세션은 무효", c.get("/api/me", headers={"Authorization": f"Bearer {old_session}"}).status_code == 401)
    r = login(c, google("old", sub="sub-gauth-someone-else", hd="example.com"))
    t.check("이미 연결된 이메일에 다른 구글 계정이 오면 거절", r.status_code == 409, r.text[:200])
    demo_id = legacy_user("demo", is_demo=True)
    r = login(c, google("demo", hd="example.com"))
    t.check("데모 주민 계정은 구글 로그인으로도 넘겨받지 못함", r.status_code == 403 and row(demo_id)[1] is None, r.text[:200])
    who = google_auth.verify(fake_credential(sub="s", email="rudolph.gauth.check@gmail.com", email_verified=True))
    t.check("gmail.com 주소는 소유 보증으로 판정", who.authoritative is True)
    who = google_auth.verify(fake_credential(sub="s", email=t.email("plain"), email_verified=True))
    t.check("그 밖의 주소는 hd가 없으면 보증하지 않음", who.authoritative is False)

    t.section("6) 구글 로그인 말고는 들어올 길 없음")
    gone = {
        "/api/auth/signup": {"email": t.email("x"), "nickname": "x"},
        "/api/auth/login": {"email": t.email("new")},
        "/api/auth/magic": {"token": "x"},
        "/api/matches/open-by-token": {"token": "x"},
        "/api/matches/decide-by-token": {"token": "x"},
    }
    codes = {path: c.post(path, json=body).status_code for path, body in gone.items()}
    t.check("이메일 가입 · 로그인 · 메일 링크 로그인 API 제거", all(code in (404, 405) for code in codes.values()), codes)
    with SessionLocal() as db:
        t.check("예전 API로는 계정이 만들어지지 않음", db.execute(select(User.id).where(User.email == t.email("x"))).first() is None)
    for purpose in ("session", "magic", "open", "decide"):
        token = make_token(purpose, me["id"], 3600, m="x", d="accepted")
        code = c.get("/api/me", headers={"Authorization": f"Bearer {token}"}).status_code
        t.check(f"예전 '{purpose}' 토큰으로는 로그인되지 않음", code == 401, code)
    t.check("서명이 다른 세션 토큰은 거절", c.get("/api/me", headers={"Authorization": f"Bearer {session_token(me['id'])}x"}).status_code == 401)
    t.check("토큰 없이 내 정보 조회 불가", c.get("/api/me").status_code == 401)

    t.section("7) 매칭 메일의 링크")
    with SessionLocal() as db:
        a, b = db.get(User, me["id"]), db.get(User, old_id)
        meeting = matching.create_meeting(db, a, b, 80.0)
        meeting.status, meeting.score = "matched", 80
        match = Match(meeting_id=meeting.id, a_user_id=a.id, b_user_id=b.id)
        db.add(match)
        db.flush()
        owners = [owner_card(u, db.get(Rudolph, u.id)) for u in (a, b)]
        matching._send_match_mails(db, meeting, match, owners[0], owners[1], a, b, [])
        db.commit()
        match_id = match.id
        mails = db.execute(select(Outbox).where(Outbox.match_id == match_id)).scalars().all()
        htmls = [m.html for m in mails]
        statuses = {m.status for m in mails}
    link = f"{settings.app_url}/matches/{match_id}?from=mail"
    t.check("양쪽 주인에게 한 통씩 (점검 중에는 발송하지 않고 기록만)", len(htmls) == 2 and statuses == {"preview"}, statuses)
    t.check("메일 버튼은 매칭 화면 주소", all(link in html for html in htmls), link)
    t.check("메일 링크에 로그인 토큰 없음", not any("token=" in html or "/open?" in html or "/magic?" in html for html in htmls))
    t.check("로그인하지 않으면 그 매칭을 볼 수 없음", c.get(f"/api/matches/{match_id}").status_code == 401)
    t.check("구글로 로그인한 당사자는 볼 수 있음", c.get(f"/api/matches/{match_id}", headers=h_new).status_code == 200)

t.finish()
