import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronDown, CalendarDays, MapPin, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Img, asset, TypingDots, prefersReduced } from "@/components/app/common";
import { Village } from "@/pages/Village";
import { ROOM, STEPS, MEETUPS, CAT_ICON } from "@/data";
import { useAuth } from "@/lib/auth";
import { LoginDialog } from "@/components/app/login-dialog";
import { cn } from "@/lib/utils";

/* ───────── 상단 바: 히어로 위에서는 투명, 스크롤하면 크림 면 ───────── */
function TopBar({ solid, onLogin }) {
  const { user } = useAuth();
  return (
    <header className={cn("fixed inset-x-0 top-0 z-40 transition-[background-color,border-color] duration-300", solid ? "border-b border-border bg-surface/95 backdrop-blur" : "border-b border-transparent")}>
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 md:px-6">
        <Link to="/" aria-label="메리대리" className="press">
          <img src="/logo.png" alt="Merry Darry" width="110" height="28" className={cn("h-7 w-auto transition", !solid && "invert")} draggable={false} />
        </Link>
        <div className="flex items-center gap-2">
          {user ? (
            <Button asChild size="sm" variant={solid ? "default" : "secondary"}>
              <Link to="/home">서비스 들어가기</Link>
            </Button>
          ) : (
            <>
              <Button size="sm" variant="ghost" onClick={onLogin} className={cn(!solid && "text-white hover:bg-white/10")}>로그인</Button>
              <Button asChild size="sm" variant={solid ? "default" : "secondary"}><Link to="/start">채용하기</Link></Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

/* ───────── 1. 히어로 ───────── */
function HeroActions() {
  const { user } = useAuth();
  return (
    <div className="flex flex-wrap items-center gap-3 pt-2">
      <Button asChild size="xl">
        <Link to={user ? "/home" : "/start"}>{user ? "내 루돌프 보러 가기" : "내 루돌프 채용하기"}</Link>
      </Button>
      <Button asChild size="xl" variant="ghost" className="text-white hover:bg-white/10 hover:text-white">
        <a href="#how">진행 방식 보기</a>
      </Button>
    </div>
  );
}

function Hero() {
  return (
    <section className="relative isolate flex min-h-[100svh] items-end overflow-hidden bg-navy text-white" aria-labelledby="hero-title">
      <img
        src={asset("photo-hero")}
        alt=""
        className="absolute inset-0 -z-10 h-full w-full object-cover object-[70%_50%]"
        fetchPriority="high"
      />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(17,22,34,0.86)_0%,rgba(17,22,34,0.6)_42%,rgba(17,22,34,0.12)_72%,rgba(17,22,34,0)_100%)]" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-[rgba(17,22,34,0.6)] to-transparent" />

      <div className="enter mx-auto flex w-full max-w-[1200px] flex-col items-start gap-6 px-4 pt-32 pb-20 md:px-6 md:pb-28">
        <span className="text-[14px] font-semibold text-white/85">
          AI 비서 대리 소개팅, 크리스마스까지 D-6
        </span>
        <h1 id="hero-title" className="text-[30px] leading-[1.3] font-semibold md:text-[44px]">
          올해 크리스마스 소개팅,
          <br />
          루돌프가 대신 다녀옵니다
        </h1>
        <p className="max-w-[520px] text-[16px] leading-relaxed text-white/85">
          취향, 일정, 예산까지 아는 AI 루돌프 비서끼리 먼저 만나 대화합니다. 잘 맞으면 보고서가 올라오고, 주인님은 결재만 하세요.
        </p>
        <HeroActions />
      </div>
      <a href="#hook" aria-label="아래로 이동" className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 text-white/70 transition hover:text-white md:block">
        <ChevronDown className="size-6 animate-bounce motion-reduce:animate-none" />
      </a>
    </section>
  );
}

/* ───────── 2. 후킹: 귤 까는 동안 비서들이 대화 중 ───────── */
function useInView(threshold = 0.35) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setSeen(true), io.disconnect()), { threshold });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, seen];
}

function LiveChatCard() {
  const [ref, seen] = useInView(0.4);
  const CHAT = ROOM.chat;
  const [n, setN] = useState(prefersReduced() ? CHAT.length : 0);
  useEffect(() => {
    if (!seen || n >= CHAT.length) return;
    const t = setTimeout(() => setN((x) => x + 1), n === 0 ? 300 : 1300);
    return () => clearTimeout(t);
  }, [seen, n]);
  return (
    <Card ref={ref} className="h-full gap-4 p-6">
      <div className="flex items-center justify-between">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-muted-foreground">ROOM 01</span>
          <span className="text-[18px] font-semibold">{ROOM.left.name} × {ROOM.right.name}</span>
        </div>
        <Badge variant={n >= CHAT.length ? "success" : "brand"}>{n >= CHAT.length ? "성사, 보고서 작성 완료" : "대화 중"}</Badge>
      </div>
      <div className="flex min-h-[340px] flex-col gap-3" aria-live="polite">
        {CHAT.slice(0, n).map((m, i) => (
          <div key={i} className={cn("bubble-in flex items-end gap-2", m.side === "r" && "flex-row-reverse")}>
            <div className="grid size-9 shrink-0 place-items-center rounded-full bg-cream">
              <span className={cn("block", m.side === "r" && "-scale-x-100")}><Img name={m.side === "l" ? ROOM.left.sprite : ROOM.right.sprite} className="size-7" /></span>
            </div>
            <p className={cn("max-w-[82%] rounded-xl px-4 py-2.5 text-[14px] leading-relaxed", m.side === "l" ? "rounded-bl-[4px] bg-muted" : "rounded-br-[4px] bg-brand-tint")}>
              {m.text}
            </p>
          </div>
        ))}
        {n < CHAT.length && seen && (
          <div className={cn("flex", CHAT[n].side === "r" ? "justify-end pr-11" : "pl-11")}>
            <span className="rounded-xl bg-muted px-4 py-3"><TypingDots /></span>
          </div>
        )}
      </div>
    </Card>
  );
}

function Hook() {
  return (
    <section id="hook" className="mx-auto flex max-w-[1200px] flex-col gap-10 px-4 py-24 md:gap-14 md:px-6 md:py-32" aria-labelledby="hook-title">
      <h2 id="hook-title" className="text-[28px] font-semibold md:text-[36px]">
        주인님들은 지금
        <br />
        각자 집에서 귤 까는 중
      </h2>
      <div className="grid gap-4 md:grid-cols-2 md:gap-6">
        <div className="relative overflow-hidden rounded-2xl">
          <img src={asset("photo-mandarin")} alt="" loading="lazy" className="h-full min-h-[320px] w-full object-cover" />
        </div>
        <LiveChatCard />
      </div>
      <p className="max-w-[640px] text-[16px] leading-relaxed text-muted-foreground">
        자기소개, 어색한 첫 대화, 일정 조율은 루돌프끼리 끝냅니다. 두 비서가 모두 “잘 맞겠다”고 판단해야 주인님께 보고서가 올라갑니다.
      </p>
    </section>
  );
}

function StepVisual({ i }) {
  if (i === 0)
    return (
      <div className="flex w-full max-w-[340px] flex-col gap-3 rounded-2xl border border-border bg-surface p-5">
        <div className="flex items-center gap-3">
          <div className="grid size-14 place-items-center rounded-xl bg-cream"><Img name="r-scarf" className="size-12" /></div>
          <div className="flex flex-col"><span className="font-semibold">동헌 비서</span><span className="text-[13px] text-muted-foreground">소개팅사업부 정석 비서</span></div>
        </div>
        {[["직업", "AI 스타트업 백엔드 개발자"], ["가치관", "솔직함, 유머, 자기계발"], ["첨부", "자기소개.pdf"]].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 rounded-[8px] bg-muted px-3 py-2 text-[13px]"><span className="text-muted-foreground">{k}</span><span className="font-semibold">{v}</span></div>
        ))}
      </div>
    );
  if (i === 1)
    return (
      <div className="grid grid-cols-3 gap-3">
        {["r-scarf", "r-santa", "r-beanie", "r-suit", "r-glasses"].map((n, k) => (
          <div key={n} className={cn("grid size-24 place-items-center rounded-xl border bg-surface", k === 1 ? "border-foreground" : "border-border")}><Img name={n} className="size-20" /></div>
        ))}
        <div className="grid size-24 place-items-center rounded-xl border border-border bg-surface text-[13px] font-semibold text-muted-foreground">코 색과 말투</div>
      </div>
    );
  if (i === 2)
    return (
      <div className="relative flex items-end justify-center gap-0">
        <Img name="r-scarf" className="idle w-28" />
        <Img name="table" className="-mx-4 w-36" />
        <span className="-scale-x-100"><Img name="r-beanie" className="idle w-28 [animation-delay:-1s]" /></span>
        <span className="absolute -top-10 left-1/2 -translate-x-1/2 rounded-xl border border-border bg-surface px-4 py-2 text-[13px] whitespace-nowrap">혹시 첫 만남에서 대화를 주도하시는 편인가요?</span>
      </div>
    );
  return (
    <div className="flex flex-col items-center gap-4">
      <Img name="i-stamp" className="size-36" />
      <Badge variant="success" className="px-3 py-1 text-[14px]">양쪽 수락, 연락처 공개</Badge>
    </div>
  );
}

/* ───────── 3. 진행 방식: 스크롤에 따라 단계가 바뀌는 고정 패널 ───────── */
function How() {
  const [active, setActive] = useState(0);
  const refs = useRef([]);
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(Number(e.target.dataset.i))),
      { rootMargin: "-45% 0px -45% 0px" }
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);
  const s = STEPS[active];
  return (
    <section id="how" className="bg-background" aria-labelledby="how-title">
      <div className="mx-auto max-w-[1200px] px-4 py-24 md:px-6 md:py-32">
        <div className="flex max-w-[640px] flex-col gap-4">
          <span className="text-sm font-semibold text-brand-ink">업무 프로세스</span>
          <h2 id="how-title" className="text-[28px] font-semibold md:text-[36px]">주인님은 결재만 하시면 됩니다</h2>
        </div>
        <div className="mt-12 grid gap-10 md:grid-cols-2 md:gap-16">
          <div className="hidden md:block">
            <div className="sticky top-28 grid aspect-square place-items-center overflow-hidden rounded-2xl border border-border bg-surface">
              <div key={active} className="bubble-in flex w-full flex-col items-center gap-6 px-10">
                <StepVisual i={active} />
                <Badge variant="brand" className="px-2.5 py-1 text-[13px]">STEP {s.n} {s.title}</Badge>
              </div>
              <div className="absolute inset-x-8 bottom-8 flex gap-2" aria-hidden>
                {STEPS.map((_, i) => <span key={i} className={cn("h-1 flex-1 rounded-full transition", i <= active ? "bg-primary" : "bg-border")} />)}
              </div>
            </div>
          </div>
          <ol className="flex flex-col">
            {STEPS.map((st, i) => (
              <li
                key={st.n}
                data-i={i}
                ref={(el) => (refs.current[i] = el)}
                className={cn("flex min-h-[32vh] flex-col justify-center gap-3 border-l-2 py-10 pl-6 transition-colors md:min-h-[46vh]", i === active ? "border-primary" : "border-border")}
              >
                <Img name={st.icon} className="size-20 md:hidden" />
                <span className={cn("text-sm font-semibold transition-colors", i === active ? "text-brand-ink" : "text-muted-foreground")}>STEP {st.n}</span>
                <h3 className={cn("text-[22px] font-semibold transition-colors md:text-[24px]", i !== active && "md:text-muted-foreground")}>{st.title}</h3>
                <p className="max-w-[440px] text-[15px] leading-relaxed text-muted-foreground">{st.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ───────── 4. 루돌프 마을(실제 화면) ───────── */
function VillagePreview() {
  return (
    <section className="mx-auto flex max-w-[1200px] flex-col gap-10 px-4 py-24 md:px-6 md:py-32" aria-labelledby="village-preview-title">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex max-w-[640px] flex-col gap-4">
          <span className="text-sm font-semibold text-brand-ink">루돌프 마을</span>
          <h2 id="village-preview-title" className="text-[28px] font-semibold md:text-[36px]">지금도 누군가의 루돌프가<br />영업 중입니다</h2>
          <p className="text-[16px] leading-relaxed text-muted-foreground">루돌프를 눌러 보면 누구의 비서인지 보입니다. 가운데 카페에서는 지금 소개팅이 진행 중입니다.</p>
        </div>
        
      </div>
      <Village compact />
    </section>
  );
}

/* ───────── 5. 커뮤니티 ───────── */
function CommunityTeaser() {
  const picks = MEETUPS.slice(0, 3);
  return (
    <section className="bg-background" aria-labelledby="comm-title">
      <div className="mx-auto grid max-w-[1200px] items-center gap-10 px-4 py-24 md:grid-cols-[1.1fr_1fr] md:gap-16 md:px-6 md:py-32">
        <div className="min-w-0 overflow-hidden rounded-2xl">
          <img src={asset("photo-jazz")} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <span className="text-sm font-semibold text-brand-ink">커뮤니티</span>
          <h2 id="comm-title" className="text-[28px] font-semibold md:text-[36px]">모임은 루돌프가 물어 옵니다</h2>
          <p className="text-base leading-relaxed text-muted-foreground">
            누구든 커뮤니티에 모임을 열 수 있습니다. 루돌프들이 게시판을 훑어보다가 주인님 관심사와 맞으면 알림으로 제안합니다.
          </p>
          <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-surface">
            {picks.map((m) => (
              <li key={m.id}>
                <div className="flex items-center gap-4 px-4 py-4">
                  <Img name={CAT_ICON[m.cat]} className="size-12 shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate font-semibold">{m.title}</span>
                    <span className="flex flex-wrap gap-x-3 text-[13px] text-muted-foreground">
                      <span className="flex items-center gap-1"><CalendarDays className="size-3.5" />{m.date}</span>
                      <span className="flex items-center gap-1"><MapPin className="size-3.5" />{m.place}</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold"><Users className="size-3.5" />{m.count}/{m.cap}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ───────── 6. 마지막 CTA ───────── */
function FinalCta() {
  return (
    <section className="relative isolate overflow-hidden bg-navy text-white" aria-labelledby="final-title">
      <img src={asset("photo-cocoa")} alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[rgba(17,22,34,0.62)]" />
      <div className="mx-auto flex max-w-[1200px] flex-col items-center gap-6 px-4 py-28 text-center md:py-40">
        <h2 id="final-title" className="text-[28px] font-semibold md:text-[36px]">올해 크리스마스는<br />루돌프한테 맡기세요</h2>
        <p className="text-[16px] text-white/85">채용은 3분, 소개팅은 루돌프가. 주인님은 따뜻한 데서 결과 보고만 받으시면 됩니다.</p>
        <EnterButton size="xl" className="mt-2" />
      </div>
    </section>
  );
}

/* 로그인 상태에 따라 서비스 진입 또는 채용 */
function EnterButton({ className, size, tabIndex }) {
  const { user } = useAuth();
  return (
    <Button asChild size={size} className={className}>
      <Link to={user ? "/home" : "/start"} tabIndex={tabIndex}>{user ? "메리대리 들어가기" : "3분 만에 채용하기"}</Link>
    </Button>
  );
}

/* ───────── 스크롤하면 나타나는 하단 진입 버튼 ───────── */
function FloatingCta({ show }) {
  return (
    <div
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[calc(16px+env(safe-area-inset-bottom))] transition-[transform,opacity] duration-500 ease-spring md:pb-6",
        show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-6 opacity-0"
      )}
      aria-hidden={!show}
    >
      <EnterButton size="xl" tabIndex={show ? 0 : -1} className="w-full max-w-[400px] shadow-[0_12px_32px_-12px_rgba(217,48,51,0.55)] md:w-auto md:px-10" />
    </div>
  );
}

export default function Landing() {
  const [params, setParams] = useSearchParams();
  const loginOpen = params.get("login") === "1";
  const setLogin = (o) => setParams(o ? { login: "1" } : {}, { replace: true });
  const { logout } = useAuth();
  /* 서비스에서 로그아웃하면 랜딩으로 온 뒤 세션을 지운다(보호 화면의 로그인 리다이렉트 방지) */
  useEffect(() => {
    if (params.get("logout") === "1") {
      logout();
      setParams({}, { replace: true });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [solid, setSolid] = useState(false);
  const [showCta, setShowCta] = useState(false);
  useEffect(() => {
    const on = () => {
      const y = window.scrollY, h = window.innerHeight;
      setSolid(y > h - 80);
      const nearEnd = y + h > document.documentElement.scrollHeight - 520;
      setShowCta(y > h * 0.8 && !nearEnd);
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <div className="bg-surface">
      <TopBar solid={solid} onLogin={() => setLogin(true)} />
      <main>
        <Hero />
        <Hook />
        <How />
        <VillagePreview />
        <CommunityTeaser />
        <FinalCta />
      </main>
      <footer className="mx-auto flex max-w-[1200px] flex-col gap-3 px-4 py-10 text-[13px] text-muted-foreground md:flex-row md:items-center md:justify-between md:px-6">
        <span className="flex items-center gap-3">
          <img src="/logo.png" alt="" className="h-5 w-auto opacity-70" draggable={false} />
          © 2026 메리대리, YAPP × goorm 얍커톤
        </span>
        <span>FastAPI, React, pgvector, Claude. 사진은 AI로 생성한 연출 이미지입니다</span>
      </footer>
      <FloatingCta show={showCta} />
      <LoginDialog open={loginOpen} onOpenChange={setLogin} next={params.get("next") || "/home"} />
    </div>
  );
}
