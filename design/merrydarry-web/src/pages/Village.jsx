import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Search, MessageCircle, BriefcaseBusiness, ChevronRight, CalendarDays, MapPin, Paperclip, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Img, asset as a, CountUp, TypingDots, prefersReduced as reduced } from "@/components/app/common";
import { RUNNERS, CHAT, ME, NOTES, MEETUPS, CAT_ICON } from "@/data";

const LANES = [
  { bottom: 5, scale: 1, z: 40 },
  { bottom: 13, scale: 0.88, z: 30 },
  { bottom: 22, scale: 0.76, z: 20 },
];

const STATS = [
  { label: "마을 주민", value: 14, unit: "마리", icon: "i-cottage" },
  { label: "누적 소개팅", value: 2, unit: "회", icon: "i-mugs" },
  { label: "성사된 매칭", value: 1, unit: "건", icon: "i-heart-gift" },
];

/* ───────── 루돌프 마을 (메인) ───────── */
function Runner({ r, idx, stageRef, paused }) {
  const elRef = useRef(null);
  const imgRef = useRef(null);
  const [open, setOpen] = useState(false);
  const lane = LANES[idx % LANES.length];
  const state = useRef({
    x: 6 + ((idx * 23) % 86),
    dir: idx % 2 ? -1 : 1,
    speed: 4 + ((idx * 7) % 5),
    restUntil: 0,
    nextTurn: 0,
  });

  useEffect(() => {
    let raf, last;
    const still = reduced();
    const step = (t) => {
      const s = state.current;
      last ??= t;
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const resting = open || paused.current === idx || t < s.restUntil || still;
      if (!resting) {
        s.x += s.dir * s.speed * dt;
        if (s.x > 92) { s.x = 92; s.dir = -1; }
        if (s.x < 2) { s.x = 2; s.dir = 1; }
        if (t > s.nextTurn) {
          s.nextTurn = t + 4000 + Math.random() * 6000;
          const roll = Math.random();
          if (roll < 0.3) s.dir *= -1;
          else if (roll < 0.55) s.restUntil = t + 900 + Math.random() * 1400;
        }
      }
      if (elRef.current) {
        elRef.current.style.left = `${s.x}%`;
        elRef.current.style.setProperty("--flip", s.dir < 0 ? "-1" : "1");
      }
      if (imgRef.current) imgRef.current.className = resting ? "idle block w-full" : "hop block w-full";
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [open, idx, paused]);

  return (
    <div
      ref={elRef}
      className="absolute"
      style={{ bottom: `${lane.bottom}%`, zIndex: lane.z, width: `calc(var(--runner) * ${lane.scale})` }}
      onMouseEnter={() => (paused.current = idx)}
      onMouseLeave={() => paused.current === idx && (paused.current = -1)}
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          aria-label={`${r.name}, ${r.owner} 주인님의 비서`}
          className="group relative block w-full cursor-pointer rounded-full outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
        >
          <span className="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-card/95 px-2.5 py-1 text-[12px] font-semibold opacity-0 shadow-sm transition group-hover:opacity-100 group-focus-visible:opacity-100">
            {r.name}
          </span>
          <span className="block" style={{ transform: "scaleX(var(--flip))" }}>
            <img ref={imgRef} src={a(r.sprite)} alt="" draggable={false} className="hop block w-full" />
          </span>
          <span className="absolute -bottom-1 left-1/2 h-3 w-3/4 -translate-x-1/2 rounded-[50%] bg-navy/15 blur-[3px]" />
        </PopoverTrigger>
        <PopoverContent side="top" className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <div className="grid size-12 place-items-center rounded-2xl bg-secondary">
              <Img name={r.sprite} className="size-10" />
            </div>
            <div>
              <div className="font-semibold">{r.name}</div>
              <div className="text-sm text-muted-foreground">{r.owner} 주인님의 비서</div>
            </div>
          </div>
          <p className="rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">마을을 돌며 잘 맞을 상대를 찾는 중입니다.</p>
          <Button size="sm" variant="outline" className="press">프로필 보기<ChevronRight /></Button>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function Snowfall() {
  const flakes = useMemo(
    () => Array.from({ length: 36 }, (_, i) => ({
      left: `${(i * 29) % 100}%`, size: 2 + ((i * 7) % 4) * 2, dur: 8 + ((i * 13) % 9), delay: -((i * 3) % 12), op: 0.5 + ((i * 11) % 5) / 10,
    })),
    []
  );
  return (
    <div aria-hidden className="snowfall pointer-events-none absolute inset-0 z-[45] overflow-hidden">
      {flakes.map((f, i) => (
        <span key={i} style={{ left: f.left, width: f.size, height: f.size, opacity: f.op, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s` }} />
      ))}
    </div>
  );
}

function CafeDate() {
  const [i, setI] = useState(0);
  const [typing, setTyping] = useState(true);
  useEffect(() => {
    if (reduced()) return setTyping(false);
    const t1 = setTimeout(() => setTyping(false), 1100);
    const t2 = setTimeout(() => { setI((n) => (n + 1) % CHAT.length); setTyping(true); }, 4600);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [i]);
  const msg = CHAT[i];
  return (
    <div className="absolute bottom-[17%] left-1/2 z-[25] w-[clamp(220px,26%,340px)] -translate-x-1/2">
      <div
        key={`${i}-${typing}`}
        className={cn(
          "bubble-in absolute -top-10 max-w-[280px] -translate-y-full rounded-2xl bg-card px-4 py-3 text-[13px] leading-relaxed shadow-[0_12px_32px_-12px_rgba(27,34,51,0.35)]",
          msg.side === "l" ? "left-0 rounded-bl-sm" : "right-0 rounded-br-sm"
        )}
        aria-live="polite"
      >
        <div className="mb-1 text-xs font-semibold text-primary">{msg.who}</div>
        {typing ? (
          <span className="flex gap-1 py-1" aria-label="입력 중">
            {[0, 1, 2].map((d) => <span key={d} className="dot size-1.5 rounded-full bg-muted-foreground" style={{ animationDelay: `${d * 0.15}s` }} />)}
          </span>
        ) : (
          <span className="line-clamp-3">{msg.text}</span>
        )}
      </div>
      <div className="relative flex items-end justify-center">
        <div className="relative w-[30%]">
          <span className="absolute -top-6 left-1/2 -translate-x-1/2 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white">★ 사이 비서</span>
          <Img name="r-scarf" className="idle w-full" />
        </div>
        <Img name="table" className="-mx-[4%] w-[44%]" />
        <div className="relative w-[30%]">
          <span className="absolute -top-6 left-1/2 -translate-x-1/2 rounded-full bg-card px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap shadow-sm">혜혜 비서</span>
          <span className="block -scale-x-100"><Img name="r-beanie" className="idle w-full [animation-delay:-1.2s]" /></span>
        </div>
      </div>
    </div>
  );
}

export function Village({ showIntro = true, rounded = true, compact = false }) {
  const stageRef = useRef(null);
  const scrollRef = useRef(null);
  const paused = useRef(-1);
  useEffect(() => {
    const el = scrollRef.current;
    if (el && el.scrollWidth > el.clientWidth) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, []);
  return (
    <section aria-labelledby="village-title" className="relative -mx-4 md:mx-0">
      <h2 id="village-title" className="sr-only">루돌프 마을</h2>
      <div ref={scrollRef} className="overflow-x-auto overscroll-x-contain [scrollbar-width:none] md:overflow-visible [&::-webkit-scrollbar]:hidden">
        <div
          ref={stageRef}
          className={`relative h-[440px] min-w-[860px] overflow-hidden md:min-w-0 ${compact ? "md:h-[clamp(460px,52vh,560px)]" : "md:h-[clamp(560px,76vh,760px)]"} ${rounded ? "md:rounded-[40px]" : ""} [--runner:64px] md:[--runner:clamp(64px,6.4vw,96px)]`}
          style={{ background: "linear-gradient(180deg, #fbf4e6 0%, #f6ead4 52%, #f1e3c8 100%)" }}
        >
          {/* 원경 언덕 */}
          <svg aria-hidden viewBox="0 0 1200 400" preserveAspectRatio="none" className="absolute inset-x-0 bottom-[27%] h-[26%] w-full">
            <path d="M0 260 C 180 150 340 170 520 220 S 860 120 1200 210 L1200 400 L0 400Z" fill="#fbf6ec" />
            <path d="M0 320 C 220 240 420 280 640 300 S 1000 230 1200 280 L1200 400 L0 400Z" fill="#fffdf8" />
          </svg>
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-[34%] bg-gradient-to-b from-[#fffdf8] to-[#f3ece0]" />

          {/* 뒷줄 소품 */}
          <Img name="pine-tall" className="sway absolute bottom-[28%] left-[1%] z-[5] w-[9%]" />
          <Img name="house-red" className="absolute bottom-[27%] left-[9%] z-[6] w-[13%]" />
          <Img name="lamp" className="absolute bottom-[27%] left-[24%] z-[6] w-[4%]" />
          <Img name="bench" className="absolute bottom-[26%] left-[30%] z-[6] w-[8%]" />
          <Img name="cafe" className="absolute bottom-[27%] left-[63%] z-[6] w-[13%]" />
          <Img name="house-cream" className="absolute bottom-[27%] right-[5%] z-[5] w-[13%]" />
          <Img name="pine-small" className="sway absolute bottom-[28%] right-[0.5%] z-[4] w-[6%] [animation-delay:-2s]" />

          {/* 앞줄 소품 */}
          <Img name="snowman" className="absolute bottom-[3%] left-[3%] z-[50] w-[7%]" />
          <Img name="signpost" className="absolute bottom-[3%] left-[20%] z-[50] w-[7%]" />
          <Img name="mailbox" className="absolute bottom-[3%] right-[15%] z-[50] w-[5%]" />
          <Img name="gifts" className="absolute bottom-[3%] right-[3%] z-[50] w-[8%]" />

          <CafeDate />
          {RUNNERS.map((r, idx) => (
            <Runner key={r.name} r={r} idx={idx} stageRef={stageRef} paused={paused} />
          ))}
          <Snowfall />

          {/* 데스크톱: 하늘 영역에 인사 문구 */}
          {showIntro && (
            <div className="absolute top-10 left-10 z-[60] hidden max-w-[640px] md:block">
              <IntroText />
            </div>
          )}
          <div className="absolute top-6 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 md:top-10 md:right-10 md:left-auto md:translate-x-0 md:flex-col md:items-end">
            <LiveChips />
          </div>
          <p className="absolute right-6 bottom-5 z-[60] hidden rounded-full bg-card/80 px-3 py-1.5 text-xs font-semibold text-muted-foreground backdrop-blur md:block">
            루돌프를 눌러 보면 누구의 비서인지 알 수 있어요
          </p>
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-muted-foreground md:hidden">옆으로 밀어서 마을을 둘러보세요 · 루돌프를 누르면 누구의 비서인지 보여요</p>
    </section>
  );
}

function LiveChips() {
  return (
    <>
      <span className="flex items-center gap-2 rounded-full bg-card/90 px-3 py-1.5 text-[13px] font-semibold shadow-sm backdrop-blur">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-mint opacity-75" />
          <span className="relative inline-flex size-2 rounded-full bg-mint" />
        </span>
        실시간 · 14마리 근무 중
      </span>
      <span className="rounded-full bg-primary px-3 py-1.5 text-[13px] font-semibold text-white shadow-sm">ROOM 01 소개팅 중</span>
    </>
  );
}

function IntroText() {
  return (
    <div className="flex flex-col items-start gap-4">
      <span className="text-sm font-semibold text-[#c8282b]">오늘의 업무 보고</span>
      <h1 className="text-[28px] leading-[1.28] font-semibold md:text-[44px]">
        사이 주인님, 좋은 오후입니다.
        <br />
        <span className="text-primary">사이 비서</span>가 출근 대기 중입니다.
      </h1>
      <p className="text-[15px] leading-relaxed text-muted-foreground md:text-base">
        마을을 돌며 가장 잘 맞는 상대를 찾아 그쪽 루돌프와 대신 대화합니다.
      </p>
      <Button
        size="lg"
        className="press mt-2"
        onClick={() => toast("사이 비서가 출근했습니다", { description: "마을을 돌며 잘 맞을 상대를 찾기 시작합니다." })}
      >
        <Search />루돌프 출근시키기
      </Button>
    </div>
  );
}

/* ───────── 히어로 문구 + 통계 ───────── */
function Intro() {
  return (
    <section className="pt-6 md:hidden">
      <IntroText />
    </section>
  );
}

function Stats() {
  return (
    <section className="grid grid-cols-3 gap-3 md:gap-4" aria-label="마을 현황">
      {STATS.map((s) => (
        <Card key={s.label} className="lift flex-col items-start gap-2 px-4 py-4 md:flex-row md:items-center md:gap-4 md:px-6 md:py-6">
          <Img name={s.icon} className="size-10 shrink-0 md:size-16" />
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-muted-foreground md:text-sm">{s.label}</div>
            <div className="text-xl font-semibold md:text-[32px]">
              <CountUp to={s.value} />
              <span className="ml-1 text-sm font-semibold text-muted-foreground md:text-base">{s.unit}</span>
            </div>
          </div>
        </Card>
      ))}
    </section>
  );
}

/* ───────── ROOM 01 대화 + 사원증 ───────── */
function LiveRoom() {
  const [shown, setShown] = useState(reduced() ? CHAT.length : 1);
  const ref = useRef(null);
  useEffect(() => {
    if (shown >= CHAT.length) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      let n = 1;
      const id = setInterval(() => { n++; setShown(n); if (n >= CHAT.length) clearInterval(id); }, 900);
    }, { threshold: 0.2 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Card ref={ref} className="gap-4">
      <CardHeader className="grid-cols-[1fr_auto]">
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-muted-foreground">ROOM 01</span>
          <CardTitle className="text-xl">사이 비서 × 혜혜 비서</CardTitle>
        </div>
        <Badge variant="red">소개팅 중</Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3" aria-live="polite">
        {CHAT.slice(0, shown).map((m, i) => (
          <div key={i} className={cn("bubble-in flex items-end gap-2", m.side === "r" && "flex-row-reverse")}>
            <div className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary">
              <span className={cn("block", m.side === "r" && "-scale-x-100")}>
                <Img name={m.side === "l" ? "r-scarf" : "r-beanie"} className="size-8" />
              </span>
            </div>
            <div className={cn("max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed", m.side === "l" ? "rounded-bl-sm bg-muted" : "rounded-br-sm bg-accent")}>
              <div className="mb-1 text-xs font-semibold text-muted-foreground">{m.who}</div>
              {m.text}
            </div>
          </div>
        ))}
        {shown < CHAT.length && (
          <div className={cn("flex items-center gap-2 pl-12", CHAT[shown].side === "r" && "flex-row-reverse pr-12 pl-0")} aria-hidden>
            <span className="flex gap-1 rounded-2xl bg-muted px-4 py-3">
              {[0, 1, 2].map((d) => <span key={d} className="dot size-1.5 rounded-full bg-muted-foreground" style={{ animationDelay: `${d * 0.15}s` }} />)}
            </span>
          </div>
        )}
        {shown >= CHAT.length && (
          <div className="bubble-in flex items-center justify-center gap-2 pt-2">
            <Img name="i-stamp" className="size-10" />
            <span className="text-sm font-semibold text-primary">성사 · 보고서 작성 완료</span>
          </div>
        )}
      </CardContent>
      <CardFooter className="mt-auto justify-between text-xs text-muted-foreground">
        주인님들은 지금 각자 집에서 귤 까는 중
        <Button asChild size="sm" variant="ghost" className="press"><Link to="/matches">보고서 확인하기<ChevronRight /></Link></Button>
      </CardFooter>
    </Card>
  );
}

function IdCard() {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex items-center justify-between bg-primary px-6 py-3 text-white">
        <span className="text-xs font-semibold tracking-[0.12em]">MERRYDARRY INC. · 사원증</span>
        <Button size="sm" variant="secondary" className="press h-8 bg-white text-primary hover:bg-white/90"><MessageCircle />대화</Button>
      </div>
      <CardContent className="flex flex-col gap-4 py-6">
        <div className="flex items-center gap-4">
          <div className="grid size-20 shrink-0 place-items-center rounded-2xl bg-secondary">
            <Img name={ME.sprite} className="size-16" />
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="text-xl font-semibold">사이 비서</div>
            <div className="text-sm text-muted-foreground">소개팅사업부 · 정석 비서</div>
            <Badge variant="outline"><BriefcaseBusiness />사이 주인님 전담</Badge>
          </div>
        </div>
        <p className="rounded-xl bg-muted px-4 py-3 text-sm font-semibold">“평일엔 코드를, 주말엔 비트를 타는 ENTP 백엔드 개발자”</p>
        <Alert variant="gold">
          <Img name="i-mugs" />
          <AlertDescription>영화 관람 후 최소 한 시간의 수다가 기본 사양입니다. 일정 수립 시 ‘상영 시간 + 1시간’으로 계산하실 것을 권고드립니다.</AlertDescription>
        </Alert>
        <Alert variant="mint">
          <Img name="i-laptop" />
          <AlertDescription>새로운 것을 배우는 걸 좋아하시는 ENTP이십니다. 상대분의 관심사가 대화 시작 30분 내에 주인님의 학습 대상이 되어 질문 공세가 이어질 수 있으니, 미리 대비하시기 바랍니다.</AlertDescription>
        </Alert>
      </CardContent>
      <Separator />
      <CardFooter className="gap-4 py-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><Paperclip className="size-3.5" />첨부 문서 0건</span>
        <span className="flex items-center gap-1"><Heart className="size-3.5" />취미 5개</span>
        <span className="flex items-center gap-1"><CalendarDays className="size-3.5" />가능 일정 3개</span>
      </CardFooter>
    </Card>
  );
}


function MeetupPreview() {
  const picks = MEETUPS.filter((m) => m.recommended);
  return (
    <section className="flex flex-col gap-6" aria-labelledby="meetup-title">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold text-[#c8282b]">커뮤니티</span>
          <h2 id="meetup-title" className="text-[24px] leading-snug font-semibold md:text-[32px]">{ME.secretary}가 물어 온 모임</h2>
        </div>
        <Button asChild variant="ghost" className="press"><Link to="/community">모임 전체 보기<ChevronRight /></Link></Button>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {picks.map((m) => (
          <Link key={m.id} to={`/community?event=${m.id}`} className="lift group rounded-2xl focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none">
            <Card className="h-full gap-4 pt-0">
              <div className="relative grid h-40 place-items-center rounded-t-2xl bg-secondary/60">
                <Img name={CAT_ICON[m.cat]} className="size-28 drop-shadow-[0_12px_14px_rgba(27,34,51,0.16)] transition duration-300 group-hover:scale-[1.03]" />
                <div className="absolute top-4 left-4 flex gap-1.5">
                  <Badge variant="secondary">{m.cat}</Badge>
                  <Badge variant="red">루돌프 추천</Badge>
                </div>
              </div>
              <CardHeader>
                <CardTitle className="text-lg">{m.title}</CardTitle>
                <CardDescription className="line-clamp-3 leading-relaxed">{m.note}</CardDescription>
              </CardHeader>
              <CardFooter className="mt-auto flex-col items-start gap-1.5 text-[13px] text-muted-foreground">
                <span className="flex items-center gap-1.5"><CalendarDays className="size-4" />{m.date}</span>
                <span className="flex items-center gap-1.5"><MapPin className="size-4" />{m.place}</span>
              </CardFooter>
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
}

export default function VillagePage() {
  return (
    <div className="flex flex-col gap-10 pt-4 md:gap-16 md:pt-6">
      <div className="flex flex-col gap-6 md:gap-8">
        <Intro />
        <Village />
        <Stats />
      </div>
      <section className="grid gap-4 lg:grid-cols-[1fr_420px]" aria-label="오늘의 소개팅">
        <LiveRoom />
        <IdCard />
      </section>
      <MeetupPreview />
    </div>
  );
}
