import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search, BriefcaseBusiness, ChevronRight, CalendarDays, MapPin, Wallet, Inbox } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Img, asset as a, CountUp, TypingDots, EmptyState, prefersReduced as reduced } from "@/components/app/common";
import { useAuth } from "@/lib/auth";
import { RUNNERS, ROOM, MEETUPS, CAT_ICON, VILLAGE_POPULATION, recommend, makeFirstReport } from "@/data";

const LANES = [
  { bottom: 5, scale: 1, z: 40 },
  { bottom: 13, scale: 0.88, z: 30 },
  { bottom: 22, scale: 0.76, z: 20 },
];

/* ───────── 뛰어다니는 루돌프 ───────── */
function Runner({ r, idx, paused }) {
  const elRef = useRef(null);
  const imgRef = useRef(null);
  const [open, setOpen] = useState(false);
  const lane = LANES[idx % LANES.length];
  const state = useRef({ x: 6 + ((idx * 23) % 86), dir: idx % 2 ? -1 : 1, speed: 4 + ((idx * 7) % 5), restUntil: 0, nextTurn: 0 });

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
      style={{ bottom: `${lane.bottom}%`, zIndex: lane.z, width: `calc(var(--runner) * ${r.mine ? 1.08 : lane.scale})` }}
      onMouseEnter={() => (paused.current = idx)}
      onMouseLeave={() => paused.current === idx && (paused.current = -1)}
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger aria-label={`${r.name}, ${r.owner} 주인님의 비서`} className="group relative block w-full cursor-pointer rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
          <span
            className={cn(
              "absolute -top-7 left-1/2 -translate-x-1/2 rounded-[6px] px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap transition",
              r.mine ? "bg-primary text-white" : "bg-surface opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
            )}
          >
            {r.mine ? `내 비서 ${r.name}` : r.name}
          </span>
          <span className="block" style={{ transform: "scaleX(var(--flip))" }}>
            <img ref={imgRef} src={a(r.sprite)} alt="" draggable={false} className="hop block w-full" />
          </span>
          <span className="absolute -bottom-1 left-1/2 h-3 w-3/4 -translate-x-1/2 rounded-[50%] bg-navy/15 blur-[3px]" />
        </PopoverTrigger>
        <PopoverContent side="top" className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <div className="grid size-12 place-items-center rounded-xl bg-cream"><Img name={r.sprite} className="size-10" /></div>
            <div>
              <div className="font-semibold">{r.name}</div>
              <div className="text-[13px] text-muted-foreground">{r.owner} 주인님의 비서</div>
            </div>
          </div>
          <p className="rounded-[10px] bg-muted px-3 py-2 text-[13px] text-muted-foreground">
            {r.mine ? "주인님과 잘 맞을 상대를 찾는 중입니다." : "마을을 돌며 잘 맞을 상대를 찾는 중입니다."}
          </p>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function Snowfall() {
  const flakes = useMemo(
    () => Array.from({ length: 32 }, (_, i) => ({ left: `${(i * 29) % 100}%`, size: 2 + ((i * 7) % 4) * 2, dur: 8 + ((i * 13) % 9), delay: -((i * 3) % 12), op: 0.5 + ((i * 11) % 5) / 10 })),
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

/* 가운데 카페: 마을 공개 소개팅 ROOM 01 */
function CafeDate() {
  const [i, setI] = useState(0);
  const [typing, setTyping] = useState(true);
  useEffect(() => {
    if (reduced()) { setTyping(false); return; }
    const t1 = setTimeout(() => setTyping(false), 1100);
    const t2 = setTimeout(() => { setI((n) => (n + 1) % ROOM.chat.length); setTyping(true); }, 4600);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [i]);
  const msg = ROOM.chat[i];
  const who = msg.side === "l" ? ROOM.left.name : ROOM.right.name;
  return (
    <div className="absolute bottom-[17%] left-1/2 z-[25] w-[clamp(220px,26%,340px)] -translate-x-1/2">
      <div
        key={`${i}-${typing}`}
        className={cn(
          "bubble-in absolute -top-10 max-w-[280px] -translate-y-full rounded-xl border border-border bg-surface px-4 py-3 text-[13px] leading-relaxed",
          msg.side === "l" ? "left-0 rounded-bl-[4px]" : "right-0 rounded-br-[4px]"
        )}
        aria-live="polite"
      >
        <div className="mb-1 text-[12px] font-semibold text-brand-ink">{who}</div>
        {typing ? <TypingDots className="py-1" /> : <span className="line-clamp-3">{msg.text}</span>}
      </div>
      <div className="relative flex items-end justify-center">
        <div className="relative w-[30%]">
          <span className="absolute -top-6 left-1/2 -translate-x-1/2 rounded-[6px] bg-surface px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap">{ROOM.left.name}</span>
          <Img name={ROOM.left.sprite} className="idle w-full" />
        </div>
        <Img name="table" className="-mx-[4%] w-[44%]" />
        <div className="relative w-[30%]">
          <span className="absolute -top-6 left-1/2 -translate-x-1/2 rounded-[6px] bg-surface px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap">{ROOM.right.name}</span>
          <span className="block -scale-x-100"><Img name={ROOM.right.sprite} className="idle w-full [animation-delay:-1.2s]" /></span>
        </div>
      </div>
    </div>
  );
}

/* 마을 무대(랜딩에서도 재사용) */
export function Village({ intro = null, compact = false, me = null }) {
  const scrollRef = useRef(null);
  const paused = useRef(-1);
  const runners = useMemo(() => (me ? [{ ...me, mine: true }, ...RUNNERS.slice(0, 7)] : RUNNERS), [me]);
  useEffect(() => {
    const el = scrollRef.current;
    if (el && el.scrollWidth > el.clientWidth) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, []);
  return (
    <section aria-label="루돌프 마을" className="relative -mx-4 md:mx-0">
      <div ref={scrollRef} className="overflow-x-auto overscroll-x-contain [scrollbar-width:none] md:overflow-visible [&::-webkit-scrollbar]:hidden">
        <div
          className={cn(
            "relative h-[440px] min-w-[860px] overflow-hidden bg-cream md:min-w-0 md:rounded-2xl [--runner:64px] md:[--runner:clamp(64px,6.4vw,96px)]",
            compact ? "md:h-[clamp(460px,52vh,560px)]" : "md:h-[clamp(560px,72vh,720px)]"
          )}
        >
          <svg aria-hidden viewBox="0 0 1200 400" preserveAspectRatio="none" className="absolute inset-x-0 bottom-[27%] h-[26%] w-full">
            <path d="M0 260 C 180 150 340 170 520 220 S 860 120 1200 210 L1200 400 L0 400Z" fill="#f8f4ec" />
            <path d="M0 320 C 220 240 420 280 640 300 S 1000 230 1200 280 L1200 400 L0 400Z" fill="#fcfaf6" />
          </svg>
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-[34%] bg-[#fcfaf6]" />

          <Img name="pine-tall" className="sway absolute bottom-[28%] left-[1%] z-[5] w-[9%]" />
          <Img name="house-red" className="absolute bottom-[27%] left-[9%] z-[6] w-[13%]" />
          <Img name="lamp" className="absolute bottom-[27%] left-[24%] z-[6] w-[4%]" />
          <Img name="bench" className="absolute bottom-[26%] left-[30%] z-[6] w-[8%]" />
          <Img name="cafe" className="absolute bottom-[27%] left-[63%] z-[6] w-[13%]" />
          <Img name="house-cream" className="absolute right-[5%] bottom-[27%] z-[5] w-[13%]" />
          <Img name="pine-small" className="sway absolute right-[0.5%] bottom-[28%] z-[4] w-[6%] [animation-delay:-2s]" />
          <Img name="snowman" className="absolute bottom-[3%] left-[3%] z-[50] w-[7%]" />
          <Img name="signpost" className="absolute bottom-[3%] left-[20%] z-[50] w-[7%]" />
          <Img name="mailbox" className="absolute right-[15%] bottom-[3%] z-[50] w-[5%]" />
          <Img name="gifts" className="absolute right-[3%] bottom-[3%] z-[50] w-[8%]" />

          <CafeDate />
          {runners.map((r, idx) => <Runner key={r.name} r={r} idx={idx} paused={paused} />)}
          <Snowfall />

          {intro && <div className="absolute top-10 left-10 z-[60] hidden max-w-[600px] md:block">{intro}</div>}
          <div className="absolute top-5 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 md:top-10 md:right-10 md:left-auto md:translate-x-0 md:flex-col md:items-end">
            <span className="flex items-center gap-2 rounded-[8px] bg-surface px-3 py-1.5 text-[13px] font-semibold">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-mint opacity-75 motion-reduce:animate-none" />
                <span className="relative inline-flex size-2 rounded-full bg-mint" />
              </span>
              지금 {VILLAGE_POPULATION}마리 근무 중
            </span>
            <span className="rounded-[8px] bg-primary px-3 py-1.5 text-[13px] font-semibold text-white">{ROOM.id} 소개팅 중</span>
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-[13px] text-muted-foreground">
        <span className="md:hidden">옆으로 밀어서 마을을 둘러보세요. </span>루돌프를 누르면 누구의 비서인지 보여요
      </p>
    </section>
  );
}

/* ───────── 서비스: 인사 + 출근 ───────── */
function greeting() {
  const h = new Date().getHours();
  return h < 11 ? "좋은 아침입니다" : h < 18 ? "좋은 오후입니다" : "좋은 저녁입니다";
}

export function useClockIn() {
  const { user, secretary, update } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const clockIn = () => {
    setBusy(true);
    setTimeout(() => {
      update((u) => ({ ...u, state: { ...u.state, working: true, stats: { ...u.state.stats, explored: VILLAGE_POPULATION - 1, suggested: MEETUPS.filter((m) => recommend(m, u)).length } } }));
      setBusy(false);
      toast(`${secretary}가 출근했습니다`, { description: "마을을 돌며 잘 맞을 상대를 찾기 시작합니다." });
      if (!user.state.reports.length) {
        setTimeout(() => {
          update((u) => {
            if (u.state.reports.length) return u;
            const r = makeFirstReport(u, secretary);
            return { ...u, state: { ...u.state, reports: [r], stats: { ...u.state.stats, dates: u.state.stats.dates + 1, pending: u.state.stats.pending + 1 } } };
          });
          toast("보고서가 도착했습니다", { description: `${secretary}가 첫 미팅 보고서를 올렸습니다.`, action: { label: "확인하기", onClick: () => navigate("/matches") } });
        }, 6000);
      }
    }, 1100);
  };
  return { busy, clockIn };
}

function IntroText() {
  const { user, secretary } = useAuth();
  const { busy, clockIn } = useClockIn();
  const working = user.state.working;
  return (
    <div className="flex flex-col items-start gap-4">
      <span className="text-[13px] font-semibold text-brand-ink">오늘의 업무 보고</span>
      <h1 className="text-[28px] font-semibold md:text-[36px]">
        {user.nickname} 주인님, {greeting()}.
        <br />
        <span className="text-primary">{secretary}</span>가 {working ? "마을을 도는 중입니다." : "출근 대기 중입니다."}
      </h1>
      <p className="text-[15px] leading-relaxed text-muted-foreground md:text-base">
        {working ? "잘 맞을 상대를 찾으면 상대 비서와 먼저 대화하고, 보고서를 올립니다." : "출근시키면 마을을 돌며 가장 잘 맞는 상대를 찾아 그쪽 루돌프와 대신 대화합니다."}
      </p>
      {working ? (
        <Button asChild size="lg" variant="outline"><Link to="/matches"><Inbox />매칭함 확인하기</Link></Button>
      ) : (
        <Button size="lg" loading={busy} onClick={clockIn}>{!busy && <Search />}{busy ? "출근하는 중" : "루돌프 출근시키기"}</Button>
      )}
    </div>
  );
}

function Stats() {
  const { user } = useAuth();
  const items = [
    { label: "마을 주민", value: VILLAGE_POPULATION, unit: "마리", icon: "i-cottage" },
    { label: "누적 소개팅", value: user.state.stats.dates, unit: "회", icon: "i-mugs" },
    { label: "성사된 매칭", value: user.state.stats.matched, unit: "건", icon: "i-heart-gift" },
  ];
  return (
    <section className="grid grid-cols-3 gap-3 md:gap-4" aria-label="마을 현황">
      {items.map((s) => (
        <Card key={s.label} className="flex-col items-start gap-2 p-4 md:flex-row md:items-center md:gap-4 md:p-6">
          <Img name={s.icon} className="size-10 shrink-0 md:size-14" />
          <div className="min-w-0">
            <div className="truncate text-[13px] text-muted-foreground md:text-[14px]">{s.label}</div>
            <div className="text-[20px] font-semibold tabular-nums md:text-[28px]">
              <CountUp to={s.value} />
              <span className="ml-1 text-[13px] font-semibold text-muted-foreground md:text-[15px]">{s.unit}</span>
            </div>
          </div>
        </Card>
      ))}
    </section>
  );
}

function LiveRoom() {
  const [n, setN] = useState(reduced() ? ROOM.chat.length : 1);
  const ref = useRef(null);
  useEffect(() => {
    let id;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      id = setInterval(() => setN((x) => { if (x >= ROOM.chat.length) { clearInterval(id); return x; } return x + 1; }), 1100);
    }, { threshold: 0.2 });
    io.observe(ref.current);
    return () => { io.disconnect(); clearInterval(id); };
  }, []);
  const done = n >= ROOM.chat.length;
  return (
    <Card ref={ref} className="gap-5">
      <CardHeader className="grid-cols-[1fr_auto]">
        <div className="flex flex-col gap-1">
          <span className="text-[12px] font-semibold text-muted-foreground">마을에서 진행 중인 소개팅 {ROOM.id}</span>
          <CardTitle>{ROOM.left.name} × {ROOM.right.name}</CardTitle>
        </div>
        <Badge variant={done ? "success" : "brand"}>{done ? "성사, 보고서 작성 완료" : "대화 중"}</Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3" aria-live="polite">
        {ROOM.chat.slice(0, n).map((m, i) => (
          <div key={i} className={cn("bubble-in flex items-end gap-2", m.side === "r" && "flex-row-reverse")}>
            <div className="grid size-9 shrink-0 place-items-center rounded-full bg-cream">
              <span className={cn("block", m.side === "r" && "-scale-x-100")}><Img name={m.side === "l" ? ROOM.left.sprite : ROOM.right.sprite} className="size-7" /></span>
            </div>
            <p className={cn("max-w-[82%] rounded-xl px-4 py-2.5 text-[14px] leading-relaxed", m.side === "l" ? "rounded-bl-[4px] bg-muted" : "rounded-br-[4px] bg-brand-tint")}>{m.text}</p>
          </div>
        ))}
        {!done && <div className={cn("flex", ROOM.chat[n]?.side === "r" ? "justify-end pr-11" : "pl-11")}><span className="rounded-xl bg-muted px-4 py-3"><TypingDots /></span></div>}
      </CardContent>
      <CardFooter className="mt-auto text-[13px] text-muted-foreground">주인님들은 지금 각자 집에서 귤 까는 중</CardFooter>
    </Card>
  );
}

function IdCard() {
  const { user, secretary, sprite, tone } = useAuth();
  return (
    <Card className="gap-0 overflow-hidden">
      <div className="flex items-center justify-between bg-primary px-6 py-3 text-white">
        <span className="text-[12px] font-semibold tracking-[0.08em]">MERRYDARRY INC. 사원증</span>
        <Badge className="bg-white/15 text-white">{user.state.working ? "근무 중" : "출근 대기"}</Badge>
      </div>
      <div className="flex flex-col gap-4 p-6">
        <div className="flex items-center gap-4">
          <div className="grid size-16 shrink-0 place-items-center rounded-xl bg-cream"><Img name={sprite} className="size-14" /></div>
          <div className="flex min-w-0 flex-col gap-1">
            <div className="truncate text-[18px] font-semibold">{secretary}</div>
            <div className="text-[13px] text-muted-foreground">소개팅사업부 {tone.label}</div>
            <Badge variant="outline"><BriefcaseBusiness />{user.nickname} 주인님 전담</Badge>
          </div>
        </div>
        {user.intro && <p className="rounded-[10px] bg-muted px-4 py-3 text-[14px] font-medium">“{user.intro}”</p>}
        <dl className="grid gap-2 text-[14px]">
          <div className="flex gap-2"><CalendarDays className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><dt className="sr-only">가능 일정</dt><dd>{user.schedule?.join(", ") || "일정 미입력"}</dd></div>
          <div className="flex gap-2"><Wallet className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><dt className="sr-only">예산</dt><dd>{user.budget ? `첫 만남 예산 ${user.budget}` : "예산 미입력"}</dd></div>
        </dl>
      </div>
      <Separator />
      <div className="flex items-center justify-between px-6 py-4 text-[13px] text-muted-foreground">
        <span>취미 {user.hobbies?.length || 0}개, 첨부 {user.attachment ? 1 : 0}건</span>
        <Button asChild variant="link" className="text-[13px]"><Link to="/me">인사 기록 보기</Link></Button>
      </div>
    </Card>
  );
}

function MeetupPreview() {
  const { user, secretary } = useAuth();
  const picks = MEETUPS.map((m) => ({ ...m, rec: recommend(m, user) })).filter((m) => m.rec).slice(0, 3);
  return (
    <section className="flex flex-col gap-6" aria-labelledby="meetup-title">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-[13px] font-semibold text-brand-ink">커뮤니티</span>
          <h2 id="meetup-title" className="text-[20px] font-semibold md:text-[24px]">{secretary}가 물어 온 모임</h2>
        </div>
        <Button asChild variant="ghost"><Link to="/community">전체 모임<ChevronRight /></Link></Button>
      </div>
      {picks.length ? (
        <div className="grid gap-4 md:grid-cols-3">
          {picks.map((m) => (
            <Link key={m.id} to={`/community?event=${m.id}`} className="group rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30">
              <Card className="lift h-full gap-0 overflow-hidden">
                <div className="grid h-36 place-items-center bg-cream">
                  <Img name={CAT_ICON[m.cat]} className="size-24 transition duration-300 group-hover:scale-[1.03]" />
                </div>
                <div className="flex flex-1 flex-col gap-2 p-5">
                  <div className="flex gap-1.5"><Badge>{m.cat}</Badge><Badge variant="brand">관심사 일치 {m.rec.score}점</Badge></div>
                  <span className="text-[16px] font-semibold">{m.title}</span>
                  <span className="flex flex-col gap-1 text-[13px] text-muted-foreground">
                    <span className="flex items-center gap-1.5"><CalendarDays className="size-4" />{m.date}</span>
                    <span className="flex items-center gap-1.5"><MapPin className="size-4" />{m.place}</span>
                  </span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState icon="i-tent" title="아직 관심사와 맞는 모임이 없습니다" desc="인사 기록에 취미를 더 적어 주시면 루돌프가 맞는 모임을 찾아 옵니다." action={<Button asChild variant="outline"><Link to="/community">모든 모임 보기</Link></Button>} />
      )}
    </section>
  );
}

export default function VillagePage() {
  const { user, secretary, sprite } = useAuth();
  const me = user.state.working ? { name: secretary, owner: user.nickname, sprite } : null;
  return (
    <div className="flex flex-col gap-12 pt-6 md:gap-16 md:pt-8">
      <div className="flex flex-col gap-6">
        <div className="md:hidden"><IntroText /></div>
        <Village intro={<IntroText />} me={me} />
        <Stats />
      </div>
      <section className="grid gap-4 lg:grid-cols-[1fr_400px]" aria-label="소개팅 현황">
        <LiveRoom />
        <IdCard />
      </section>
      <MeetupPreview />
    </div>
  );
}
