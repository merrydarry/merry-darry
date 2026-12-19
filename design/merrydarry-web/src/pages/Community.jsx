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
import { Img, PageHeader } from "@/components/app/common";
import { CATEGORIES, KEYWORDS, MEETUPS, CAT_ICON, ME } from "@/data";
import { cn } from "@/lib/utils";

function Chip({ selected, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "press h-10 rounded-full border px-4 text-sm font-semibold transition",
        selected ? "border-primary bg-accent text-accent-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground"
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
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const toggleKw = (k) =>
    setF((p) => ({ ...p, keywords: p.keywords.includes(k) ? p.keywords.filter((x) => x !== k) : p.keywords.length >= 6 ? p.keywords : [...p.keywords, k] }));
  const missing = ["title", "desc", "date", "time", "place"].filter((k) => !f[k]);

  const submit = (e) => {
    e.preventDefault();
    setTried(true);
    if (missing.length) return;
    onCreate(f);
    setF(empty);
    setTried(false);
    onOpenChange(false);
  };

  const req = (k) => tried && !f[k];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <span className="text-xs font-semibold text-[#c8282b]">HOST · 모임 공고</span>
          <DialogTitle>모임 개최하기</DialogTitle>
          <DialogDescription>게시하면 루돌프들이 관심 있을 주인님께 알림으로 제안합니다.</DialogDescription>
        </DialogHeader>
        <Button type="button" variant="secondary" size="sm" className="press w-fit" onClick={() => setF(EXAMPLE)}>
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
            <p className="mb-1 text-[13px] text-muted-foreground">루돌프가 관심사와 맞춰 보는 단서 · {f.keywords.length} / 6</p>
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
                className="press h-10 shrink-0"
                onClick={() => { const v = custom.trim(); if (v && !f.keywords.includes(v)) toggleKw(v); setCustom(""); }}
              >
                추가
              </Button>
            </div>
          </fieldset>
          {tried && missing.length > 0 && (
            <p role="alert" className="rounded-xl bg-accent px-4 py-3 text-sm text-accent-foreground">
              모임 이름, 소개, 날짜, 시간, 장소를 채워야 게시할 수 있습니다.
            </p>
          )}
          <p className="text-[13px] text-muted-foreground">호스트는 자동으로 참여자가 됩니다.</p>
          <DialogFooter>
            <Button type="submit" size="lg" className="press w-full sm:w-auto">게시하기</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MeetupDetail({ m, onClose, onToggle }) {
  return (
    <Sheet open={!!m} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        {m && (
          <>
            <div className="grid h-40 shrink-0 place-items-center rounded-2xl bg-secondary/60">
              <Img name={CAT_ICON[m.cat]} className="size-28" />
            </div>
            <SheetHeader>
              <div className="flex gap-1.5">
                <Badge variant="secondary">{m.cat}</Badge>
                <Badge variant="mint">모집 중</Badge>
              </div>
              <SheetTitle className="text-2xl">{m.title}</SheetTitle>
              <SheetDescription className="flex flex-col gap-1">
                <span className="flex items-center gap-1.5"><CalendarDays className="size-4" />{m.date}</span>
                <span className="flex items-center gap-1.5"><MapPin className="size-4" />{m.place}</span>
                <span className="flex items-center gap-1.5"><Users className="size-4" />{m.count} / {m.cap}명</span>
              </SheetDescription>
            </SheetHeader>
            {m.note && (
              <div className="flex flex-col gap-2 rounded-2xl bg-accent/70 p-4">
                <span className="flex items-center gap-1.5 text-[13px] font-semibold text-accent-foreground">
                  <Sparkles className="size-4" />내 루돌프의 제안 · 관심사 일치 {m.score}점
                </span>
                <p className="text-sm leading-relaxed">{m.note}</p>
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
                <div className="grid size-11 place-items-center rounded-full bg-secondary"><Img name="r-beanie" className="size-9" /></div>
                <div>
                  <div className="text-sm font-semibold">{m.host.name} · {m.host.role}</div>
                  <div className="text-[13px] text-muted-foreground">{m.host.job}</div>
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">참여자 · {m.count}명</span>
              <div className="flex flex-wrap gap-2">
                {m.members.map((name) => (
                  <span key={name} className={cn("rounded-full px-3 py-1.5 text-[13px] font-semibold", name === "사이나" ? "bg-accent text-accent-foreground" : "bg-secondary")}>
                    {name}
                  </span>
                ))}
              </div>
            </div>
            <div className="sticky bottom-0 -mx-6 mt-auto flex flex-col gap-2 border-t border-border bg-card px-6 pt-4">
              {m.joined ? (
                <>
                  <p className="text-center text-sm font-semibold text-[#1f7a58]">참여 신청 완료</p>
                  <Button variant="outline" size="lg" className="press" onClick={() => onToggle(m)}>참여 취소하기</Button>
                </>
              ) : (
                <Button size="lg" className="press" disabled={m.count >= m.cap} onClick={() => onToggle(m)}>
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
  const [items, setItems] = useState(MEETUPS);
  const [tab, setTab] = useState("all");
  const [hostOpen, setHostOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const selected = items.find((m) => m.id === params.get("event")) || null;

  const counts = {
    all: items.length,
    rec: items.filter((m) => m.recommended).length,
    mine: items.filter((m) => m.joined).length,
  };
  const list = useMemo(
    () => items.filter((m) => (tab === "rec" ? m.recommended : tab === "mine" ? m.joined : true)),
    [items, tab]
  );

  const toggle = (m) => {
    setItems((prev) => prev.map((x) => (x.id === m.id ? { ...x, joined: !x.joined, count: x.count + (x.joined ? -1 : 1), members: x.joined ? x.members.filter((n) => n !== "사이나") : [...x.members, "사이나"] } : x)));
    toast(m.joined ? "참여를 취소했습니다" : "참여 신청을 마쳤습니다", { description: m.title });
  };

  const create = (f) => {
    const [, mm, dd] = f.date.split("-");
    const day = ["일", "월", "화", "수", "목", "금", "토"][new Date(f.date).getDay()];
    const m = {
      id: `new-${Date.now()}`, cat: f.cat || "기타", title: f.title, desc: f.desc, joined: true,
      date: `${Number(mm)}/${Number(dd)}(${day}) ${f.time}`, place: f.place, count: 1, cap: Number(f.cap) || 6,
      tags: f.keywords.length ? f.keywords : [f.cat || "모임"], host: { name: `${ME.owner}님`, role: "호스트", job: `${ME.job} · ${ME.city}` }, members: ["사이나"],
    };
    setItems((p) => [m, ...p]);
    setTab("mine");
    toast("모임을 게시했습니다", { description: "루돌프들이 관심 있을 주인님께 제안을 보내기 시작합니다." });
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="COMMUNITY · 마을 게시판"
        title={<>모임을 열면, 루돌프들이<br className="hidden md:block" /> 어울릴 주인님을 찾아갑니다</>}
        desc="호스트가 모임을 개최하면 마을의 루돌프들이 게시판을 훑어보고, 평소 주인님이 관심 있어 하던 것과 맞으면 알림으로 제안합니다."
        action={<Button size="lg" className="press shrink-0" onClick={() => setHostOpen(true)}><Plus />모임 개최하기</Button>}
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="모임 필터">
          <TabsTrigger value="all">전체 {counts.all}</TabsTrigger>
          <TabsTrigger value="rec">루돌프 추천 {counts.rec}</TabsTrigger>
          <TabsTrigger value="mine">참여 · 개최 {counts.mine}</TabsTrigger>
        </TabsList>
      </Tabs>

      {list.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((m) => (
            <button
              key={m.id}
              onClick={() => setParams({ event: m.id })}
              className="lift group rounded-2xl text-left focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
            >
              <Card className="h-full gap-4 pt-0">
                <div className="relative grid h-36 place-items-center rounded-t-2xl bg-secondary/60">
                  <Img name={CAT_ICON[m.cat] || "i-letter"} className="size-24 drop-shadow-[0_12px_14px_rgba(27,34,51,0.16)] transition duration-300 group-hover:scale-[1.03]" />
                  <div className="absolute top-4 left-4 flex gap-1.5">
                    <Badge variant="secondary">{m.cat}</Badge>
                    <Badge variant="mint">모집 중</Badge>
                    {m.joined && <Badge variant="red">참여 중</Badge>}
                  </div>
                </div>
                <CardHeader>
                  <CardTitle className="text-lg">{m.title}</CardTitle>
                  <CardDescription className="line-clamp-2 leading-relaxed">{m.desc}</CardDescription>
                </CardHeader>
                {m.note && (
                  <div className="mx-6 rounded-xl bg-accent/70 px-3 py-2">
                    <p className="line-clamp-2 text-[13px] leading-relaxed text-accent-foreground">{m.note}</p>
                  </div>
                )}
                <CardFooter className="mt-auto justify-between text-[13px] text-muted-foreground">
                  <span className="flex flex-col gap-1">
                    <span className="flex items-center gap-1.5"><CalendarDays className="size-4" />{m.date}</span>
                    <span className="flex items-center gap-1.5"><MapPin className="size-4" />{m.place}</span>
                  </span>
                  <span className="flex items-center gap-1 font-semibold text-foreground"><Users className="size-4" />{m.count} / {m.cap}</span>
                </CardFooter>
              </Card>
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-3xl bg-card px-6 py-16 text-center">
          <Img name="i-tent" className="size-20" />
          <p className="font-semibold">아직 참여하거나 개최한 모임이 없습니다</p>
          <p className="text-sm text-muted-foreground">관심 가는 모임에 참여하거나 직접 모임을 열어 보세요.</p>
          <Button className="press mt-2" onClick={() => setHostOpen(true)}><Plus />모임 개최하기</Button>
        </div>
      )}

      <HostDialog open={hostOpen} onOpenChange={setHostOpen} onCreate={create} />
      <MeetupDetail m={selected} onClose={() => setParams({})} onToggle={toggle} />
    </div>
  );
}
