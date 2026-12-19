"""데모 주민: 혼자서도 전체 플로우(스카우트 → 미팅 → 매칭 → 수락 → 채팅)를 시연할 수 있게 해 주는 가상의 주인들.

- 이메일은 `*@demo.merrydarry.app`, `is_demo=True`. 화면에는 '데모 주민'으로 표시된다.
- 메일은 발송하지 않고(skipped), 실제 주인이 수락하면 몇 초 뒤 수락(먼저 결재하지 않음), 채팅에는 페르소나로 답한다.
"""
from __future__ import annotations

import logging
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from ..models import Rudolph, User
from ..profile import normalise_profile, normalise_style
from . import memory

log = logging.getLogger("merrydarry.demo")

DEMO_DOMAIN = "demo.merrydarry.app"


def _persona(
    slug: str,
    nickname: str,
    gender: str,
    seeking: str,
    profile: dict[str, Any],
    rudolph: str,
    style: dict[str, str],
    tone: str,
    briefing: dict[str, Any],
) -> dict[str, Any]:
    return {
        "email": f"{slug}@{DEMO_DOMAIN}",
        "nickname": nickname,
        "gender": gender,
        "seeking": seeking,
        "contact": f"카카오톡 ID: demo_{slug} (데모 계정)",
        "profile": profile,
        "rudolph": rudolph,
        "style": style,
        "tone": tone,
        "briefing": briefing,
    }


PERSONAS: list[dict[str, Any]] = [
    _persona(
        "jimin", "지민", "female", "male",
        {
            "job": "콘텐츠 마케터", "mbti": "ENFP", "age": 27, "region": "서울 성수",
            "intro": "주말마다 독립영화관을 도는 영화 덕후입니다. 엔딩 크레딧이 다 올라갈 때까지 자리에서 안 일어나요. 본 영화는 꼭 누군가와 두 시간은 떠들어야 직성이 풀립니다.",
            "hobbies": ["독립영화", "필름카메라", "와인바 탐방"],
            "values": ["유머", "솔직함", "취향 존중"],
            "ideal_type": "티키타카가 잘 되고, 자기 얘기만 하지 않는 사람. 영화 취향이 달라도 왜 좋아하는지 설명할 줄 아는 사람.",
            "dealbreakers": "영화 보는 중에 휴대폰 보는 사람",
            "christmas_wish": "크리스마스이브에 영화 한 편 보고 늦게까지 수다 떨기",
            "availability": ["12/24 저녁", "12/25 저녁"], "budget": "3~5만원",
            "talk_style": "리액션이 크고 질문이 많은 편. 침묵을 3초 이상 못 견딤.",
        },
        "지민 비서", {"fur": "cream", "nose": "pink", "hat": "santa", "scarf": "red", "acc": "blush"}, "witty",
        {
            "one_liner": "성수동 영화 덕후 마케터, 수다 2시간은 기본",
            "selling_points": ["어떤 영화든 재밌게 설명해 주는 입담", "리액션이 좋아 말하는 사람이 신납니다", "맛있는 와인바 지도를 보유하고 계십니다"],
            "cautions": ["엔딩 크레딧이 끝날 때까지 일어나지 않으십니다", "스포일러에 매우 엄격하십니다"],
            "pitch": "저희 대표님께서는 영화를 상당히 좋아하십니다. 영화가 끝난 뒤 두 시간쯤 함께 떠들어 주실 분을 찾고 계십니다.",
        },
    ),
    _persona(
        "seoyun", "서윤", "female", "male",
        {
            "job": "대학병원 간호사", "mbti": "ESTJ", "age": 29, "region": "서울 마포",
            "intro": "3교대 근무하면서도 러닝크루는 안 빠지는 사람입니다. 맛집은 직접 지도로 만들어 관리해요. 계획 세우는 걸 좋아하고, 약속 시간은 칼같이 지킵니다.",
            "hobbies": ["러닝", "클라이밍", "맛집 지도 만들기"],
            "values": ["성실함", "건강", "약속 시간"],
            "ideal_type": "자기 일을 열심히 하고, 주말 아침에 같이 한강을 뛸 수 있는 사람",
            "dealbreakers": "약속 30분 전에 취소하는 사람",
            "christmas_wish": "낮에 한강 러닝하고 뜨끈한 국밥 먹기",
            "availability": ["12/25 낮", "12/26 낮"], "budget": "3만원 이하",
            "talk_style": "직설적이고 결론부터 말하는 편. 돌려 말하면 못 알아들음.",
        },
        "박 실장", {"fur": "slate", "nose": "sky", "hat": "headset", "scarf": "tie", "acc": "glasses"}, "formal",
        {
            "one_liner": "마포의 러닝크루 간호사, 약속 시간은 칼같이",
            "selling_points": ["체력과 생활력이 검증된 분입니다", "직접 만든 맛집 지도를 공유해 주십니다", "약속을 어긴 기록이 없습니다"],
            "cautions": ["크리스마스에도 10km를 뛰자고 하실 수 있습니다", "돌려 말하면 못 알아들으십니다"],
            "pitch": "저희 주인님께서는 대학병원에서 근무하시며 주말마다 한강을 뛰십니다. 함께 뛰고 국밥을 드실 분을 찾고 계십니다.",
        },
    ),
    _persona(
        "haeun", "하은", "female", "any",
        {
            "job": "프리랜서 일러스트레이터", "mbti": "INFP", "age": 26, "region": "서울 연남",
            "intro": "고양이 두 마리(두부, 모찌)와 사는 집사입니다. 낯을 많이 가리지만 친해지면 말이 많아져요. 카페에서 사람 구경하며 낙서하는 시간을 제일 좋아합니다.",
            "hobbies": ["드로잉", "보드게임", "고양이 사진 찍기"],
            "values": ["다정함", "느긋함", "동물 사랑"],
            "ideal_type": "말수가 적어도 같이 있으면 편안한 사람. 고양이 알레르기가 없으면 더 좋아요.",
            "dealbreakers": "동물을 싫어하는 사람",
            "christmas_wish": "조용한 카페에서 서로 얼굴 그려 주기",
            "availability": ["12/24 낮", "12/24 저녁", "12/25 낮"], "budget": "3~5만원",
            "talk_style": "처음엔 조용하지만 고양이 얘기가 나오면 멈추지 않음.",
        },
        "모찌 대리", {"fur": "snow", "nose": "mint", "hat": "beanie", "scarf": "stripe", "acc": "earmuffs"}, "tsundere",
        {
            "one_liner": "연남동 고양이 집사 일러스트레이터",
            "selling_points": ["만나면 초상화를 한 장 그려 주십니다", "같이 있으면 조용하고 편안합니다", "고양이 두 마리가 사람 보는 눈을 보증합니다"],
            "cautions": ["고양이 사진을 300장 보여 주실 수 있습니다", "낯가림 해제까지 약 40분이 소요됩니다"],
            "pitch": "저희 주인님께서는 그림을 그리시며 고양이 두 마리를 모시고 계십니다. 말수가 적어도 편안한 분을 찾으십니다.",
        },
    ),
    _persona(
        "yuna", "유나", "female", "male",
        {
            "job": "스타트업 PM", "mbti": "ENTJ", "age": 31, "region": "경기 판교",
            "intro": "일을 좋아해서 주말에도 가끔 노트북을 엽니다. 대신 쉴 때는 확실히 쉬어요. 와인 클래스를 2년째 듣고 있고, 연말에는 꼭 한 해 회고를 씁니다.",
            "hobbies": ["와인 클래스", "전시 관람", "필라테스"],
            "values": ["성장", "존중", "경제관념"],
            "ideal_type": "자기 분야 이야기를 재밌게 할 줄 아는 사람. 서로의 일을 존중해 주는 사람.",
            "dealbreakers": "허세 부리는 사람",
            "christmas_wish": "분위기 좋은 와인바에서 올해 회고 나누기",
            "availability": ["12/24 저녁"], "budget": "5~10만원",
            "talk_style": "논리정연한 편. 가끔 대화를 회의처럼 진행함.",
        },
        "유나 비서실장", {"fur": "cocoa", "nose": "gold", "hat": "crown", "scarf": "bow", "acc": "glasses"}, "formal",
        {
            "one_liner": "판교의 일잘러 PM, 와인과 회고를 사랑함",
            "selling_points": ["어떤 주제든 대화가 깊어집니다", "와인 추천이 정확합니다", "계획과 예약은 알아서 해 두십니다"],
            "cautions": ["데이트 중 '아젠다'라는 단어를 쓰실 수 있습니다", "연말 회고 발표를 요청하실 수 있습니다"],
            "pitch": "저희 대표님께서는 스타트업에서 일하시며 와인을 공부하고 계십니다. 한 해를 함께 돌아볼 분을 찾으십니다.",
        },
    ),
    _persona(
        "chaewon", "채원", "female", "any",
        {
            "job": "심리학 대학원생", "mbti": "ISFJ", "age": 25, "region": "서울 신촌",
            "intro": "논문 쓰다 지치면 쿠키를 굽습니다. 남의 얘기 들어 주는 걸 좋아하고, 사소한 걸 잘 기억해요. 방탈출은 60번 넘게 했는데 탈출률은 비밀입니다.",
            "hobbies": ["베이킹", "방탈출", "아이돌 덕질"],
            "values": ["공감", "배려", "소소한 행복"],
            "ideal_type": "이야기를 잘 들어 주고, 지나가듯 한 말을 기억해 주는 사람",
            "dealbreakers": "무례한 말투",
            "christmas_wish": "직접 구운 케이크 나눠 먹고 방탈출 하기",
            "availability": ["12/24 낮", "12/25 낮", "12/25 저녁"], "budget": "3만원 이하",
            "talk_style": "경청형. 리액션 장인이라 상대가 말을 많이 하게 됨.",
        },
        "버터 회장", {"fur": "rose", "nose": "red", "hat": "santa", "scarf": "green", "acc": "blush"}, "hype",
        {
            "one_liner": "신촌의 베이킹하는 대학원생, 리액션 장인",
            "selling_points": ["직접 구운 케이크를 들고 오십니다", "지나가듯 한 말도 기억해 주십니다", "무슨 얘기든 재밌게 들어 주십니다"],
            "cautions": ["방탈출 힌트를 쓰면 살짝 실망하십니다", "최애 이야기가 나오면 목소리가 커지십니다"],
            "pitch": "저희 주인님은 정말 최고이십니다. 케이크도 구우시고 이야기도 잘 들어 주시는데, 이런 분과 크리스마스를 보내실 분을 찾습니다.",
        },
    ),
    _persona(
        "doyun", "도윤", "male", "female",
        {
            "job": "백엔드 개발자", "mbti": "INTP", "age": 28, "region": "서울 성수",
            "intro": "언젠가 재즈바 사장이 되는 게 꿈인 개발자입니다. 퇴근하면 LP를 닦고 위스키를 한 잔 합니다. 말은 느리지만 좋아하는 얘기가 나오면 길어져요.",
            "hobbies": ["재즈 LP 수집", "위스키", "사이드 프로젝트"],
            "values": ["지적 호기심", "솔직함", "개인 시간 존중"],
            "ideal_type": "음악 취향 이야기가 통하고, 시끄러운 곳보다 조용한 곳을 좋아하는 사람",
            "dealbreakers": "시끄러운 클럽에 가자는 사람",
            "christmas_wish": "재즈바에서 라이브 공연 듣기",
            "availability": ["12/24 저녁", "12/25 저녁"], "budget": "5~10만원",
            "talk_style": "느리지만 깊게 말하는 편. 관심사가 나오면 말이 길어짐.",
        },
        "도윤 비서", {"fur": "cocoa", "nose": "gold", "hat": "beanie", "scarf": "tie", "acc": "glasses"}, "witty",
        {
            "one_liner": "성수동 개발자, 장래 희망은 재즈바 사장",
            "selling_points": ["좋은 재즈바를 많이 알고 계십니다", "조용히 잘 들어 주십니다", "한번 시작한 건 끝까지 하십니다"],
            "cautions": ["LP 이야기가 시작되면 A면이 끝날 때까지 이어집니다", "답장은 느리나 내용은 성실합니다"],
            "pitch": "저희 주인님께서는 낮에는 코드를 짜시고 밤에는 LP를 닦으십니다. 재즈바에서 조용히 음악을 들을 분을 찾고 계십니다.",
        },
    ),
    _persona(
        "junho", "준호", "male", "female",
        {
            "job": "중학교 체육 교사", "mbti": "ESFJ", "age": 30, "region": "서울 잠실",
            "intro": "주말엔 산에 가고, 평일 저녁엔 요리를 합니다. 야구 시즌에는 직관을 빠지지 않아요. 잘 먹고 잘 웃는 사람과 있으면 제일 행복합니다.",
            "hobbies": ["등산", "요리", "야구 직관"],
            "values": ["유머", "꾸준함", "가족"],
            "ideal_type": "잘 먹고 잘 웃는 사람. 같이 장 보러 가는 걸 귀찮아하지 않는 사람.",
            "dealbreakers": "음식 사진 찍는 동안 기다려 주지 않는 사람",
            "christmas_wish": "직접 요리한 크리스마스 디너 대접하기",
            "availability": ["12/25 낮", "12/25 저녁", "12/26 낮"], "budget": "3~5만원",
            "talk_style": "에너지가 넘치고 농담이 많은 편. 목소리가 큼.",
        },
        "준호 응원단장", {"fur": "caramel", "nose": "red", "hat": "santa", "scarf": "red", "acc": "none"}, "hype",
        {
            "one_liner": "잠실의 요리하는 체육 선생님",
            "selling_points": ["크리스마스 디너를 직접 차려 주십니다", "같이 있으면 일단 웃게 됩니다", "체력이 좋아 짐은 전부 들어 주십니다"],
            "cautions": ["목소리가 커서 귓속말이 불가능합니다", "야구 시즌에는 기분이 경기 결과를 따라갑니다"],
            "pitch": "저희 주인님은 요리도 하시고 산도 타시는 대단한 분이십니다. 잘 드시고 잘 웃으시는 분이면 바로 환영입니다.",
        },
    ),
    _persona(
        "siwoo", "시우", "male", "any",
        {
            "job": "영상 편집자 겸 유튜버", "mbti": "ENFP", "age": 27, "region": "서울 합정",
            "intro": "영화 리뷰 채널을 운영합니다 (구독자는 묻지 말아 주세요). 카페 투어를 좋아하고 필름카메라를 늘 들고 다녀요. 계획보다 즉흥이 편한 사람입니다.",
            "hobbies": ["영화 리뷰", "카페 투어", "필름카메라"],
            "values": ["창의성", "자유", "유머"],
            "ideal_type": "같이 엉뚱한 짓을 해 줄 사람. 영화 보고 나와서 걷는 걸 좋아하는 사람.",
            "dealbreakers": "분 단위 계획을 강요하는 사람",
            "christmas_wish": "심야 영화 보고 새벽 산책하기",
            "availability": ["12/24 저녁", "12/25 저녁"], "budget": "3~5만원",
            "talk_style": "말이 많고 주제가 자주 튀는 편.",
        },
        "시우 매니저", {"fur": "cream", "nose": "violet", "hat": "headset", "scarf": "stripe", "acc": "shades"}, "witty",
        {
            "one_liner": "합정의 영화 유튜버, 즉흥의 달인",
            "selling_points": ["숨은 명작 영화를 추천해 주십니다", "사진을 잘 찍어 주십니다", "어색한 침묵이 생길 틈이 없습니다"],
            "cautions": ["대화 주제가 5분마다 바뀝니다", "데이트 중 '이거 콘텐츠 각인데'라고 하실 수 있습니다"],
            "pitch": "저희 주인님께서는 영화를 보시고 그 영화 이야기로 영상을 만드십니다. 심야 영화 뒤 새벽 산책을 함께할 분을 찾으십니다.",
        },
    ),
    _persona(
        "minjae", "민재", "male", "female",
        {
            "job": "회계사", "mbti": "ISTJ", "age": 32, "region": "서울 여의도",
            "intro": "숫자를 다루는 일을 합니다. 가계부를 12년째 쓰고 있고, 한 달에 한 번은 클래식 공연을 봅니다. 말수는 적지만 한 약속은 꼭 지킵니다.",
            "hobbies": ["클래식 공연", "수영", "가계부 쓰기"],
            "values": ["신뢰", "계획성", "경제관념"],
            "ideal_type": "약속을 잘 지키고 차분한 사람. 조용한 시간을 어색해하지 않는 사람.",
            "dealbreakers": "충동구매를 자랑하는 사람",
            "christmas_wish": "크리스마스 클래식 공연 보고 조용한 저녁 식사",
            "availability": ["12/24 저녁", "12/26 저녁"], "budget": "5~10만원",
            "talk_style": "과묵한 편. 중요한 말은 숫자로 함.",
        },
        "민재 감사팀장", {"fur": "slate", "nose": "sky", "hat": "none", "scarf": "tie", "acc": "glasses"}, "tsundere",
        {
            "one_liner": "여의도 회계사, 가계부 12년 차",
            "selling_points": ["한번 한 약속은 반드시 지키십니다", "공연 예매와 식당 예약이 완벽합니다", "조용하지만 세심하게 챙기십니다"],
            "cautions": ["더치페이를 원 단위까지 계산하실 수 있습니다", "감동해도 표정 변화가 3% 이내입니다"],
            "pitch": "저희 주인님께서는 말수가 적으시나 약속만큼은 정확하십니다. 클래식 공연을 함께 보실 차분한 분을 찾습니다.",
        },
    ),
    _persona(
        "taeo", "태오", "male", "any",
        {
            "job": "바리스타 겸 싱어송라이터", "mbti": "ISFP", "age": 26, "region": "서울 망원",
            "intro": "낮에는 커피를 내리고 밤에는 곡을 씁니다. 동네 길고양이들 밥을 챙겨 준 지 3년 됐어요. 수줍음이 많지만 좋아하는 사람에게는 노래를 만들어 줍니다.",
            "hobbies": ["기타", "홈카페", "길고양이 밥 주기"],
            "values": ["다정함", "여유", "진심"],
            "ideal_type": "말없이 같이 있어도 편한 사람. 동물을 좋아하는 사람.",
            "dealbreakers": "동물을 싫어하는 사람",
            "christmas_wish": "작은 카페에서 직접 내린 커피 마시며 버스킹 구경하기",
            "availability": ["12/24 낮", "12/25 낮", "12/25 저녁"], "budget": "3만원 이하",
            "talk_style": "수줍지만 다정한 편. 말보다 행동이 먼저 나감.",
        },
        "태오 비서", {"fur": "snow", "nose": "pink", "hat": "beanie", "scarf": "green", "acc": "earmuffs"}, "formal",
        {
            "one_liner": "망원동 바리스타, 밤에는 곡을 씁니다",
            "selling_points": ["인생 커피를 내려 주십니다", "동네 고양이들이 먼저 알아보는 다정함", "마음에 들면 노래를 만들어 주십니다"],
            "cautions": ["첫 10분간 눈을 잘 못 마주치십니다", "길고양이를 만나면 일정이 20분 지연됩니다"],
            "pitch": "저희 주인님께서는 낮에는 커피를, 밤에는 곡을 만드십니다. 말없이 함께 있어도 편안한 분을 찾고 계십니다.",
        },
    ),
]


def seed_demo_residents(db: Session) -> int:
    """데모 주민이 하나도 없을 때만 심는다. 동시 콜드 스타트에 대비해 advisory lock을 잡는다."""
    db.execute(text("SELECT pg_advisory_xact_lock(72190426)"))
    existing = db.execute(select(func.count()).select_from(User).where(User.is_demo.is_(True))).scalar_one()
    if existing:
        db.commit()
        return 0
    for persona in PERSONAS:
        user = User(
            email=persona["email"],
            nickname=persona["nickname"],
            gender=persona["gender"],
            seeking=persona["seeking"],
            contact=persona["contact"],
            profile=normalise_profile(persona["profile"]),
            onboarded=True,
            is_demo=True,
        )
        db.add(user)
        db.flush()
        rudolph = Rudolph(
            user_id=user.id,
            name=persona["rudolph"],
            style=normalise_style(persona["style"]),
            tone=persona["tone"],
            briefing=persona["briefing"],
        )
        db.add(rudolph)
        memory.rebuild_profile_memory(db, user)
        memory.compute_vectors(user, rudolph)
    db.commit()
    log.info("seeded %d demo residents", len(PERSONAS))
    return len(PERSONAS)


# ── 데모 모임 (커뮤니티가 비어 보이지 않도록) ───────────────────────────────

# host/participants는 PERSONAS의 이메일 앞부분(slug)
DEMO_EVENTS: list[dict[str, Any]] = [
    {
        "host": "jimin", "participants": ["siwoo"],
        "title": "독립영화 상영 후 수다", "category": "영화", "tags": ["독립영화", "영화", "수다"],
        "date": "2026-12-23", "time": "19:30", "place": "성수동 작은 상영관", "capacity": 6,
        "description": "독립영화 한 편을 같이 보고, 엔딩 크레딧이 끝나면 근처에서 두 시간쯤 떠듭니다. "
        "영화 취향이 달라도 환영합니다. 왜 좋았는지(혹은 왜 별로였는지)만 말할 수 있으면 됩니다. 상영 중 휴대폰은 넣어 두기.",
    },
    {
        "host": "seoyun", "participants": ["junho", "minjae"],
        "title": "크리스마스이브 러닝 크루", "category": "운동", "tags": ["러닝", "한강", "국밥"],
        "date": "2026-12-24", "time": "10:00", "place": "여의도 한강공원 물빛광장", "capacity": 8,
        "description": "이브 아침에 한강을 5km만 가볍게 뜁니다. 페이스는 대화가 가능한 속도이고, "
        "끝나고 뜨끈한 국밥까지가 정식 코스입니다. 러닝화만 챙겨 오세요. 약속 시간은 지켜 주세요.",
    },
    {
        "host": "doyun", "participants": ["taeo", "yuna"],
        "title": "연말 재즈바 번개", "category": "음악", "tags": ["재즈", "LP", "위스키"],
        "date": "2026-12-26", "time": "20:00", "place": "성수동 재즈바", "capacity": 6,
        "description": "라이브 재즈 한 세트 듣고 각자 올해의 앨범 한 장씩 추천하는 번개입니다. "
        "재즈를 몰라도 괜찮습니다. 위스키는 선택, 조용히 듣는 시간은 필수입니다.",
    },
    {
        "host": "haeun", "participants": ["chaewon"],
        "title": "보드게임 나이트", "category": "게임", "tags": ["보드게임", "방탈출", "게임"],
        "date": "2026-12-27", "time": "18:00", "place": "연남동 보드게임 카페", "capacity": 8,
        "description": "처음 만난 사람끼리도 금방 친해지는 협력 보드게임 위주로 준비했습니다. "
        "룰 설명은 제가 합니다. 느긋하게 웃고 떠들 분이면 누구든 좋습니다.",
    },
    {
        "host": "junho", "participants": ["yuna"],
        "title": "파스타 쿠킹 클래스", "category": "요리", "tags": ["요리", "파스타", "와인"],
        "date": "2026-12-28", "time": "14:00", "place": "잠실 공유주방", "capacity": 6,
        "description": "생면 파스타를 같이 만들어 먹는 원데이 클래스입니다. 재료는 준비해 둘 테니 앞치마만 가져오세요. "
        "요리 초보 환영, 설거지는 가위바위보로 정합니다.",
    },
    {
        "host": "yuna", "participants": ["minjae", "doyun"],
        "title": "연말 회고 카공", "category": "스터디", "tags": ["카공", "회고", "자기계발"],
        "date": "2026-12-30", "time": "14:00", "place": "판교 조용한 카페", "capacity": 10,
        "description": "각자 노트북을 들고 모여 두 시간 동안 올해 회고와 내년 계획을 조용히 씁니다. "
        "마지막 30분에는 원하는 분만 한 가지씩 공유합니다. 성장 이야기를 좋아하는 분께 추천합니다.",
    },
]


def seed_demo_events(db: Session) -> int:
    """데모 주민이 호스트인 모임이 하나도 없을 때만 심는다 (여러 번 불러도 한 번만)."""
    from ..models import Event, EventParticipant
    from . import events as event_service

    db.execute(text("SELECT pg_advisory_xact_lock(72190427)"))
    existing = db.execute(
        select(func.count()).select_from(Event).join(User, User.id == Event.host_id).where(User.is_demo.is_(True))
    ).scalar_one()
    if existing:
        db.commit()
        return 0
    by_slug = {
        user.email.split("@")[0]: user
        for user in db.execute(select(User).where(User.is_demo.is_(True))).scalars()
    }
    created = 0
    for spec in DEMO_EVENTS:
        host = by_slug.get(spec["host"])
        if host is None:
            continue
        event = Event(
            host_id=host.id,
            title=spec["title"],
            description=spec["description"],
            category=spec["category"],
            tags=list(spec["tags"]),
            date=spec["date"],
            time=spec["time"],
            place=spec["place"],
            capacity=spec["capacity"],
        )
        event_service.embed_event(event)
        db.add(event)
        db.flush()
        for slug in [spec["host"], *spec["participants"]]:
            member = by_slug.get(slug)
            if member is not None:
                db.add(EventParticipant(event_id=event.id, user_id=member.id))
        created += 1
    db.commit()
    if created:
        log.info("seeded %d demo events", created)
    return created
