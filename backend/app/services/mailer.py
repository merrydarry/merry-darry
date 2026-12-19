"""메일 발송. Gmail SMTP가 설정되어 있으면 실제로 보내고, 아니면 outbox에 미리보기로만 남긴다 (예외를 올리지 않는다)."""
from __future__ import annotations

import logging
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr
from html import escape
from typing import Any, Optional

from sqlalchemy.orm import Session

from ..config import settings
from ..models import Outbox, User
from .mock import josa

log = logging.getLogger("merrydarry.mail")

NIGHT = "#101C31"
NIGHT_DEEP = "#0B1424"
CREAM = "#FFFBF2"
RED = "#E5383B"
GOLD = "#F4C152"
INK = "#1B2233"
INK_SOFT = "#5B6680"
LINE = "#EADFCB"
FONT = "'Apple SD Gothic Neo','Malgun Gothic','맑은 고딕',Pretendard,Helvetica,Arial,sans-serif"


# ── 전송 ────────────────────────────────────────────────────────────────────


def _smtp_send(to_email: str, subject: str, html: str, text: str) -> None:
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = formataddr((settings.mail_from_name, settings.gmail_user))
    msg["To"] = to_email
    msg.set_content(text)
    msg.add_alternative(html, subtype="html")
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=20, context=ssl.create_default_context()) as smtp:
        smtp.login(settings.gmail_user, settings.gmail_app_password)
        smtp.send_message(msg)


def deliver(db: Session, user: User, subject: str, html: str, text: str, match_id: Optional[str] = None) -> Outbox:
    """주인에게 메일 한 통. 데모 주민에게는 보내지 않는다(skipped)."""
    status, error = "preview", None
    if user.is_demo:
        status = "skipped"
    elif settings.smtp_configured:
        try:
            _smtp_send(user.email, subject, html, text)
            status = "sent"
        except Exception as exc:  # 메일 실패가 매칭 자체를 막으면 안 된다
            log.warning("mail to %s failed: %s", user.id, exc)
            status, error = "failed", str(exc)[:500]
    row = Outbox(
        user_id=user.id, match_id=match_id, to_email=user.email, subject=subject[:300], html=html, status=status, error=error
    )
    db.add(row)
    db.flush()
    return row


# ── 템플릿 조각 ─────────────────────────────────────────────────────────────


def _shell(preheader: str, header_html: str, body_html: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>메리대리</title>
</head>
<body style="margin:0;padding:0;background:{NIGHT_DEEP};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:{NIGHT_DEEP};">{escape(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{NIGHT_DEEP};">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td style="background:{NIGHT};border-radius:20px 20px 0 0;padding:32px 32px 28px 32px;font-family:{FONT};">
{header_html}
</td></tr>
<tr><td style="background:{CREAM};border-radius:0 0 20px 20px;padding:32px;font-family:{FONT};color:{INK};">
{body_html}
</td></tr>
<tr><td align="center" style="padding:20px 16px 0 16px;font-family:{FONT};font-size:12px;line-height:18px;color:#7C8AA5;">
메리대리 · 제가 솔로라서, 제 루돌프가 대신 소개팅을 다녀왔습니다.<br>
본 메일은 루돌프 비서의 업무 보고로 발송되었습니다.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>"""


def _button(label: str, url: str, primary: bool) -> str:
    if primary:
        style = f"background:{RED};color:#FFFFFF;border:2px solid {RED};"
    else:
        style = f"background:{CREAM};color:{INK_SOFT};border:2px solid {LINE};"
    return (
        f'<a href="{escape(url, quote=True)}" target="_blank" '
        f'style="display:inline-block;padding:14px 26px;border-radius:999px;font-family:{FONT};font-size:15px;'
        f'font-weight:700;text-decoration:none;{style}">{escape(label)}</a>'
    )


def _section_title(text: str) -> str:
    return (
        f'<p style="margin:28px 0 10px 0;font-size:12px;letter-spacing:2px;font-weight:700;color:{RED};">'
        f"{escape(text)}</p>"
    )


def _bullets(items: list[str], mark: str) -> str:
    rows = "".join(
        f'<tr><td valign="top" style="padding:3px 8px 3px 0;font-size:14px;line-height:22px;">{mark}</td>'
        f'<td style="padding:3px 0;font-size:14px;line-height:22px;color:{INK};">{escape(item)}</td></tr>'
        for item in items
    )
    return f'<table role="presentation" cellpadding="0" cellspacing="0" border="0">{rows}</table>' if rows else ""


def _plan_table(plan: Optional[dict[str, Any]]) -> str:
    if not plan:
        return ""
    labels = [("일시", f"{plan.get('date', '')} {plan.get('time', '')}".strip()), ("장소", plan.get("place", "")),
              ("일정", plan.get("activity", "")), ("예산", plan.get("budget", "")), ("비고", plan.get("note", ""))]
    rows = "".join(
        f'<tr><td valign="top" width="64" style="padding:9px 0;border-bottom:1px solid {LINE};font-size:13px;'
        f'font-weight:700;color:{INK_SOFT};">{escape(key)}</td>'
        f'<td style="padding:9px 0;border-bottom:1px solid {LINE};font-size:14px;line-height:21px;color:{INK};">'
        f"{escape(str(value))}</td></tr>"
        for key, value in labels
        if value
    )
    return (
        _section_title("약속 초안 (비서 간 합의)")
        + f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        f'style="background:#FFFFFF;border:1px solid {LINE};border-radius:14px;"><tr><td style="padding:6px 18px;">'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">{rows}</table>'
        "</td></tr></table>"
    )


def _transcript_rows(transcript: list[dict[str, str]], my_id: str, names: dict[str, str]) -> str:
    rows = []
    for line in transcript:
        mine = line["speaker_id"] == my_id
        align = "right" if mine else "left"
        bubble_bg = "#FFE9E2" if mine else "#EEF2F8"
        name_color = RED if mine else "#35507E"
        radius = "16px 16px 4px 16px" if mine else "16px 16px 16px 4px"
        icon = "🦌" if mine else "🎅"
        rows.append(
            f'<tr><td align="{align}" style="padding:6px 0;">'
            f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="max-width:86%;">'
            f'<tr><td align="{align}" style="padding:0 6px 4px 6px;font-size:12px;font-weight:700;color:{name_color};">'
            f"{icon} {escape(names.get(line['speaker_id'], '비서'))}</td></tr>"
            f'<tr><td style="background:{bubble_bg};border-radius:{radius};padding:11px 15px;font-size:14px;'
            f'line-height:22px;color:{INK};">{escape(line["content"])}</td></tr>'
            "</table></td></tr>"
        )
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + "".join(rows) + "</table>"
    )


# ── 매칭 보고 메일 ──────────────────────────────────────────────────────────


def match_mail(
    *,
    owner_nickname: str,
    my_rudolph: str,
    partner_rudolph: str,
    partner_nickname: str,
    partner_job: str,
    partner_region: str,
    room_no: int,
    score: int,
    verdict: Optional[dict[str, Any]],
    plan: Optional[dict[str, Any]],
    transcript: list[dict[str, str]],
    my_id: str,
    names: dict[str, str],
    open_url: str,
) -> tuple[str, str, str]:
    """(subject, html, text)"""
    room = f"ROOM {room_no:02d}"
    subject = f"[메리대리] {josa(my_rudolph, '이/가')} 소개팅을 다녀왔습니다 🦌 ({room})"
    verdict = verdict or {}
    headline = verdict.get("headline") or "서류 통과입니다. 면접은 크리스마스에 보시면 됩니다."
    partner_meta = " · ".join(x for x in (partner_job, partner_region) if x)

    header = (
        f'<p style="margin:0 0 14px 0;font-size:11px;letter-spacing:3px;font-weight:700;color:{GOLD};">'
        "MERRY DARRY · 소개팅 대리 출석 보고</p>"
        f'<h1 style="margin:0;font-size:24px;line-height:33px;font-weight:800;color:#FFFFFF;">'
        f"🦌 {escape(josa(my_rudolph, '이/가'))}<br>소개팅을 다녀왔습니다</h1>"
        f'<p style="margin:14px 0 0 0;font-size:13px;line-height:20px;color:#A9B6CE;">'
        f'<span style="display:inline-block;padding:3px 10px;border:1px solid #3A4C6E;border-radius:999px;'
        f'color:{GOLD};font-weight:700;letter-spacing:1px;">{room}</span>'
        f"&nbsp;&nbsp;{escape(my_rudolph)} × {escape(partner_rudolph)}</p>"
    )

    good = _bullets(list(verdict.get("good_points") or []), "✅")
    concerns = _bullets(list(verdict.get("concerns") or []), "⚠️")
    body = (
        f'<p style="margin:0 0 6px 0;font-size:17px;font-weight:800;color:{INK};">{escape(owner_nickname)} 주인님께,</p>'
        f'<p style="margin:0;font-size:14px;line-height:23px;color:{INK_SOFT};">'
        "주인님께서 솔로이신 관계로, 제가 대신 소개팅에 다녀왔습니다. 상대 비서와 협의한 결과 "
        f'<b style="color:{RED};">매칭 성사</b>로 판단되어 아래와 같이 보고드립니다. 결재(수락)만 남았습니다.</p>'
        # 상대 카드
        + _section_title("소개팅 상대")
        + f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        f'style="background:#FFFFFF;border:1px solid {LINE};border-radius:14px;">'
        f'<tr><td style="padding:18px 20px;">'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
        f'<td valign="top">'
        f'<p style="margin:0;font-size:19px;font-weight:800;color:{INK};">{escape(partner_nickname)} 님</p>'
        f'<p style="margin:4px 0 0 0;font-size:13px;color:{INK_SOFT};">{escape(partner_meta)}</p>'
        f'<p style="margin:12px 0 0 0;font-size:14px;line-height:22px;color:{INK};">“{escape(headline)}”</p>'
        f'<p style="margin:4px 0 0 0;font-size:12px;color:{INK_SOFT};">— {escape(my_rudolph)}의 한 줄 평</p>'
        f"</td>"
        f'<td valign="top" align="right" width="96">'
        f'<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>'
        f'<td align="center" style="background:{NIGHT};border-radius:14px;padding:12px 16px;">'
        f'<p style="margin:0;font-size:10px;letter-spacing:2px;color:{GOLD};font-weight:700;">궁합</p>'
        f'<p style="margin:2px 0 0 0;font-size:28px;font-weight:800;color:#FFFFFF;line-height:32px;">{int(score)}'
        f'<span style="font-size:13px;color:#A9B6CE;">점</span></p>'
        f"</td></tr></table></td>"
        f"</tr></table></td></tr></table>"
        + (_section_title("잘 맞는 점") + good if good else "")
        + (_section_title("참고하실 점") + concerns if concerns else "")
        + _plan_table(plan)
        + _section_title("루돌프 회의록 전문")
        + f'<p style="margin:0 0 10px 0;font-size:13px;line-height:20px;color:{INK_SOFT};">'
        "두 비서가 나눈 대화를 가감 없이 첨부합니다. 주인님의 약점이 일부 공개되었으나 업무상 불가피했습니다.</p>"
        + _transcript_rows(transcript, my_id, names)
        # 버튼 (하나): 사진과 결재는 웹에서만
        + f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:30px;">'
        f'<tr><td align="center" style="padding:22px 12px;background:#FFF4DC;border-radius:16px;">'
        f'<p style="margin:0 0 6px 0;font-size:16px;font-weight:800;color:{INK};">주인님, 결재 부탁드립니다</p>'
        f'<p style="margin:0 0 16px 0;font-size:13px;line-height:20px;color:{INK_SOFT};">'
        "상대 사진은 웹에서만 공개됩니다. 두 분이 모두 수락하면 연락처가 공개됩니다.</p>"
        f"{_button('상대 사진 · 대화록 보러 가기', open_url, True)}"
        "</td></tr></table>"
        f'<p style="margin:22px 0 0 0;font-size:13px;line-height:21px;color:{INK_SOFT};">'
        f"이상입니다. 저는 다음 지시가 있을 때까지 대기하겠습니다.<br>— {escape(my_rudolph)} 올림</p>"
    )
    html = _shell(f"{partner_nickname}님과 궁합 {score}점. 상대 사진은 웹에서 확인하실 수 있습니다.", header, body)

    lines = [
        f"{owner_nickname} 주인님께,",
        "",
        "주인님께서 솔로이신 관계로, 제가 대신 소개팅에 다녀왔습니다. 매칭 성사로 판단되어 보고드립니다.",
        "",
        f"[{room}] {my_rudolph} × {partner_rudolph}",
        f"상대: {partner_nickname} 님 ({partner_meta})" if partner_meta else f"상대: {partner_nickname} 님",
        f"궁합: {score}점",
        f"한 줄 평: {headline}",
    ]
    if plan:
        lines += [
            "",
            "■ 약속 초안",
            f"- 일시: {plan.get('date', '')} {plan.get('time', '')}".rstrip(),
            f"- 장소: {plan.get('place', '')}",
            f"- 일정: {plan.get('activity', '')}",
            f"- 예산: {plan.get('budget', '')}",
        ]
    lines += ["", "■ 루돌프 회의록 전문"]
    lines += [f"{names.get(line['speaker_id'], '비서')}: {line['content']}" for line in transcript]
    lines += [
        "",
        "상대 사진은 웹에서만 공개됩니다. 두 분이 모두 수락하면 연락처가 공개됩니다.",
        f"상대 사진 · 대화록 보러 가기: {open_url}",
        "",
        f"— {my_rudolph} 올림",
    ]
    return subject, html, "\n".join(lines)


# ── 로그인 링크 메일 ────────────────────────────────────────────────────────


def magic_link_mail(nickname: str, url: str) -> tuple[str, str, str]:
    subject = "[메리대리] 로그인 링크를 가져왔습니다 🦌"
    header = (
        f'<p style="margin:0 0 14px 0;font-size:11px;letter-spacing:3px;font-weight:700;color:{GOLD};">MERRY DARRY</p>'
        '<h1 style="margin:0;font-size:24px;line-height:33px;font-weight:800;color:#FFFFFF;">🦌 로그인 링크를<br>가져왔습니다</h1>'
    )
    body = (
        f'<p style="margin:0 0 6px 0;font-size:17px;font-weight:800;color:{INK};">{escape(nickname)} 주인님께,</p>'
        f'<p style="margin:0 0 22px 0;font-size:14px;line-height:23px;color:{INK_SOFT};">'
        "아래 버튼을 누르시면 바로 로그인됩니다. 링크는 30분 동안만 유효합니다. "
        "직접 요청하신 적이 없다면 이 메일은 무시하셔도 됩니다.</p>"
        f'<p style="margin:0;text-align:center;">{_button("메리대리로 돌아가기", url, True)}</p>'
    )
    text = f"{nickname} 주인님께,\n\n아래 링크로 로그인하실 수 있습니다 (30분간 유효).\n{url}\n"
    return subject, _shell("로그인 링크가 도착했습니다.", header, body), text
