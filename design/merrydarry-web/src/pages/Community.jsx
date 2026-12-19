import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarDays, MapPin, Users, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Img, PageHeader, EmptyState } from "@/components/app/common";
import { CATEGORIES, KEYWORDS, MEETUPS, CAT_ICON, recommend } from "@/data";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

function Chip({ selected, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "press h-10 rounded-[10px] border px-3.5 text-[14px] font-semibold transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/30 focus-visible:outline-none",
        selected ? "border-foreground bg-foreground text-white" : "border-input bg-surface text-foreground hover:bg-muted"
      )}
    >
      {children}
    </button>
  );
}

const EXAMPLE = {
  title: "이브에 혼자인 사람들끼리, 성수 재즈바 번개",
  desc: "라이브 재즈 한 세트 듣고, 올해 좋았던 노래를 하나씩 소개해요. 재즈를 몰라도 괜찮고, 처음 오는 분을 반겨요.",
  cat: "음악",
  date: "2026-12-24",
  time: "20:00",
  cap: "6",
  place: "서울 성수 재즈바",
  keywords: ["크리스마스", "솔로 환영", "재즈"],
};

function HostDialog({ open, onOpenChange, onCreate }) {
  const empty = { title: "", desc: "", cat: "", date: "", time: "", cap: "", place: "", keywords: [] };
  const [f, setF] = useState(empty);
  const [custom, setCustom] = useState("");
  const [tried, setTried] = useState(false);
  const [posting, setPosting] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const toggleKw = (k) =>
    setF((p) => ({ ...p, keywords: p.keywords.includes(k) ? p.keywords.filter((x) => x !== k) : p.keywords.length >= 6 ? p.keywords : [...p.keywords, k] }));
  const missing = ["title", "desc", "date", "time", "place"].filter((k) => !f[k]);

  const submit = (e) => {
    e.preventDefault();
    setTried(true);
    if (missing.length) return;
    setPosting(true);
    setTimeout(() => {
      onCreate(f);
      setF(empty);
      setTried(false);
      setPosting(false);
      onOpenChange(false);
    }, 600);
  };

  const req = (k) => tried && !f[k];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <span className="text-[13px] font-semibold text-brand-ink">모임 공고</span>
          <DialogTitle>모임 개최하기</DialogTitle>
          <DialogDescription>게시하면 루돌프들이 관심 있을 주인님께 알림으로 제안합니다.</DialogDescription>
        </DialogHeader>
        <Button type="button" variant="secondary" size="sm" className="w-fit" onClick={() => setF(EXAMPLE)}>
          예시로 채우기
        </Button>
        <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
          <div className="flex flex-col gap-2">
            <Label htmlFor="h-title">모임 이름<span className="text-primary">*</span></Label>
            <Input id="h-title" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="이브에 혼자인 사람들끼리, 성수 재즈바 번개" aria-invalid={req("title")} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="h-desc">소개<span className="text-primary">*</span></Label>
            <Textarea id="h-desc" value={f.desc} onChange={(e) => set("desc", e.target.value)} placeholder="무엇을 하는 모임인지, 분위기는 어떤지 알려 주세요." aria-invalid={req("desc")} aria-describedby="h-desc-hint" />
            <p id="h-desc-hint" className="text-[13px] text-muted-foreground">어떤 분이 오면 좋을지도 적어 주세요</p>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-semibold">종류</legend>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => <Chip key={c} selected={f.cat === c} onClick={() => set("cat", f.cat === c ? "" : c)}>{c}</Chip>)}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="h-date">날짜<span className="text-primary">*</span></Label>
              <Input id="h-date" type="date" value={f.date} onChange={(e) => set("date", e.target.value)} aria-invalid={req("date")} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="h-time">시간<span className="text-primary">*</span></Label>
              <Input id="h-time" type="time" value={f.time} onChange={(e) => set("time", e.target.value)} aria-invalid={req("time")} />
            </div>
            <div className="col-span-2 flex flex-col gap-2 sm:col-span-1">
              <Label htmlFor="h-cap">정원</Label>
              <Input id="h-cap" type="number" min="2" max="30" inputMode="numeric" value={f.cap} onChange={(e) => set("cap", e.target.value)} placeholder="6" />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="h-place">장소<span className="text-primary">*</span></Label>
            <Input id="h-place" value={f.place} onChange={(e) => set("place", e.target.value)} placeholder="서울 성수 재즈바" aria-invalid={req("place")} />
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold">키워드</legend>
            <p className="mb-1 text-[13px] text-muted-foreground">루돌프가 관심사와 맞춰 보는 단서 ({f.keywords.length}/6)</p>
            <div className="flex flex-wrap gap-2">
              {[...KEYWORDS, ...f.keywords.filter((k) => !KEYWORDS.includes(k))].map((k) => (
                <Chip key={k} selected={f.keywords.includes(k)} onClick={() => toggleKw(k)}>{k}</Chip>
              ))}
            </div>
            <div className="mt-1 flex gap-2">
              <Input aria-label="키워드 직접 입력" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="직접 입력" className="h-10" />
              <Button
                type="button"
                variant="outline"
                className="h-10 shrink-0"
                onClick={() => { const v = custom.trim(); if (v && !f.keywords.includes(v)) toggleKw(v); setCustom(""); }}
              >
                추가
              </Button>
            </div>
          </fieldset>
          {tried && missing.length > 0 && (
            <p role="alert" className="rounded-[10px] bg-destructive-tint px-4 py-3 text-[14px] text-destructive">
              모임 이름, 소개, 날짜, 시간, 장소를 채워야 게시할 수 있습니다.
            </p>
          )}
          <p className="text-[13px] text-muted-foreground">호스트는 자동으로 참여자가 됩니다.</p>
          <DialogFooter>
            <Button type="submit" size="lg" loading={posting} className="w-full sm:w-auto">게시하기</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MeetupDetail({ m, onClose, onToggle, me }) {
  return (
    <Sheet open={!!m} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        {m && (
          <>
            <div className="grid h-40 shrink-0 place-items-center rounded-2xl bg-cream">
              <Img name={CAT_ICON[m.cat]} className="size-28" />
            </div>
            <SheetHeader>
              <div className="flex gap-1.5">
                <Badge>{m.cat}</Badge>
                <Badge variant="success">모집 중</Badge>
              </div>
              <SheetTitle className="text-2xl">{m.title}</SheetTitle>
              <SheetDescription className="flex flex-col gap-1">
                <span className="flex items-center gap-1.5"><CalendarDays className="size-4" />{m.date}</span>
                <span className="flex items-center gap-1.5"><MapPin className="size-4" />{m.place}</span>
                <span className="flex items-center gap-1.5"><Users className="size-4" />{m.count} / {m.cap}명</span>
              </SheetDescription>
            </SheetHeader>
            {m.rec && (
              <div className="flex flex-col gap-2 rounded-xl bg-brand-tint p-4">
                <span className="flex items-center gap-1.5 text-[13px] font-semibold text-brand-ink">
                  <Sparkles className="size-4" />내 루돌프의 제안, 관심사 일치 {m.rec.score}점
                </span>
                <p className="text-[14px] leading-relaxed">주인님 관심사({m.rec.hit.join(", ")})와 맞는 모임입니다. {m.tip}</p>
              </div>
            )}
            <p className="text-[15px] leading-relaxed">{m.desc}</p>
            <div className="flex flex-wrap gap-1.5">
              {m.tags.map((t) => <Badge key={t} variant="outline">#{t}</Badge>)}
            </div>
            <Separator />
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">호스트</span>
              <div className="flex items-center gap-3">
                <div className="grid size-11 place-items-center rounded-full bg-cream"><Img name="r-beanie" className="size-9" /></div>
                <div>
                  <div className="text-sm font-semibold">{m.host.name} ({m.host.role})</div>
                  <div className="text-[13px] text-muted-foreground">{m.host.job}</div>
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">참여자 {m.count}명</span>
              <div className="flex flex-wrap gap-2">
                {m.members.map((name) => (
                  <span key={name} className={cn("rounded-[8px] px-2.5 py-1 text-[13px] font-semibold", name === me ? "bg-brand-tint text-brand-ink" : "bg-muted")}>
                    {name}
                  </span>
                ))}
              </div>
            </div>
            <div className="sticky bottom-0 -mx-6 mt-auto flex flex-col gap-2 border-t border-border bg-surface px-6 pt-4">
              {m.hostId ? (
                <p className="py-2 text-center text-[14px] text-muted-foreground">주인님이 개최한 모임입니다. 호스트는 자동으로 참여자가 됩니다.</p>
              ) : m.joined ? (
                <>
                  <p className="text-center text-[14px] font-semibold text-success">참여 신청 완료</p>
                  <Button variant="outline" size="lg" onClick={() => onToggle(m)}>참여 취소하기</Button>
                </>
              ) : (
                <Button size="lg" disabled={m.count >= m.cap} onClick={() => onToggle(m)}>
                  {m.count >= m.cap ? "정원이 찼습니다" : "참여 신청하기"}
                </Button>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

export default function CommunityPage() {
  const { user, update } = useAuth();
  const [tab, setTab] = useState("all");
  const [hostOpen, setHostOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const me = user.nickname;

  const items = useMemo(() => {
    const all = [...user.state.hosted, ...MEETUPS];
    return all.map((m) => {
      const joined = user.state.joined.includes(m.id) || m.hostId === user.id;
      return { ...m, joined, count: m.count + (joined && m.hostId !== user.id ? 1 : 0), members: joined && m.hostId !== user.id ? [...m.members, me] : m.members, rec: m.interests ? recommend(m, user) : null };
    });
  }, [user, me]);
  const selected = items.find((m) => m.id === params.get("event")) || null;
  const counts = { all: items.length, rec: items.filter((m) => m.rec).length, mine: items.filter((m) => m.joined).length };
  const list = items.filter((m) => (tab === "rec" ? m.rec : tab === "mine" ? m.joined : true));

  const toggle = (m) => {
    if (m.hostId === user.id) return;
    update((u) => ({ ...u, state: { ...u.state, joined: m.joined ? u.state.joined.filter((x) => x !== m.id) : [...u.state.joined, m.id] } }));
    toast(m.joined ? "참여를 취소했습니다" : "참여 신청을 마쳤습니다", { description: m.title });
  };

  const create = (f) => {
    const [, mm, dd] = f.date.split("-");
    const day = ["일", "월", "화", "수", "목", "금", "토"][new Date(f.date).getDay()];
    const m = {
      id: `h_${Date.now()}`, hostId: user.id, cat: f.cat || "기타", title: f.title, desc: f.desc,
      date: `${Number(mm)}/${Number(dd)}(${day}) ${f.time}`, place: f.place, count: 1, cap: Number(f.cap) || 6,
      tags: f.keywords.length ? f.keywords : [f.cat || "모임"], host: { name: `${me}님`, role: "호스트", job: [user.job, user.city].filter(Boolean).join(", ") }, members: [me],
    };
    update((u) => ({ ...u, state: { ...u.state, hosted: [m, ...u.state.hosted] } }));
    setTab("mine");
    toast("모임을 게시했습니다", { description: "루돌프들이 관심 있을 주인님께 제안을 보내기 시작합니다." });
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="마을 게시판"
        title={<>모임을 열면, 루돌프들이<br className="hidden md:block" /> 어울릴 주인님을 찾아갑니다</>}
        desc="호스트가 모임을 개최하면 마을의 루돌프들이 게시판을 훑어보고, 평소 주인님이 관심 있어 하던 것과 맞으면 알림으로 제안합니다."
        action={<Button size="lg" className="shrink-0" onClick={() => setHostOpen(true)}><Plus />모임 개최하기</Button>}
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="모임 필터">
          <TabsTrigger value="all">전체 {counts.all}</TabsTrigger>
          <TabsTrigger value="rec">루돌프 추천 {counts.rec}</TabsTrigger>
          <TabsTrigger value="mine">참여와 개최 {counts.mine}</TabsTrigger>
        </TabsList>
      </Tabs>

      {list.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((m) => (
            <button key={m.id} onClick={() => setParams({ event: m.id })} className="group rounded-2xl text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30">
              <Card className="lift h-full gap-0 overflow-hidden">
                <div className="relative grid h-32 place-items-center bg-cream">
                  <Img name={CAT_ICON[m.cat] || "i-letter"} className="size-20 transition duration-300 group-hover:scale-[1.03]" />
                  {m.joined && <Badge variant="solid" className="absolute top-3 right-3">{m.hostId === user.id ? "내가 개최" : "참여 중"}</Badge>}
                </div>
                <div className="flex flex-1 flex-col gap-3 p-5">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge>{m.cat}</Badge>
                    {m.rec && <Badge variant="brand"><Sparkles />추천 {m.rec.score}점</Badge>}
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[16px] font-semibold">{m.title}</span>
                    <span className="line-clamp-2 text-[14px] leading-relaxed text-muted-foreground">{m.desc}</span>
                  </div>
                  <div className="mt-auto flex items-end justify-between gap-3 pt-1 text-[13px] text-muted-foreground">
                    <span className="flex flex-col gap-1">
                      <span className="flex items-center gap-1.5"><CalendarDays className="size-4" />{m.date}</span>
                      <span className="flex items-center gap-1.5"><MapPin className="size-4" />{m.place}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 font-semibold text-foreground"><Users className="size-4" />{m.count}/{m.cap}</span>
                  </div>
                </div>
              </Card>
            </button>
          ))}
        </div>
      ) : (
        <EmptyState
          icon="i-tent"
          title={tab === "rec" ? "아직 관심사와 맞는 모임이 없습니다" : "아직 참여하거나 개최한 모임이 없습니다"}
          desc={tab === "rec" ? "인사 기록에 취미를 더 적어 주시면 루돌프가 맞는 모임을 찾아 옵니다." : "관심 가는 모임에 참여하거나 직접 모임을 열어 보세요."}
          action={<Button onClick={() => setHostOpen(true)}><Plus />모임 개최하기</Button>}
        />
      )}

      <HostDialog open={hostOpen} onOpenChange={setHostOpen} onCreate={create} />
      <MeetupDetail m={selected} me={me} onClose={() => setParams({})} onToggle={toggle} />
    </div>
  );
}
