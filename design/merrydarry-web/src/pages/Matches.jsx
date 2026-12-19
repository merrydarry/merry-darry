import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, X, Mail, Lock, Copy, CalendarDays, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Img, PageHeader, TypingDots } from "@/components/app/common";
import { CHAT, ME } from "@/data";
import { cn } from "@/lib/utils";

// 샘플 보고서: 데모 홈의 ROOM 01 대화를 바탕으로 만든 예시입니다.
const SAMPLE = [
  {
    id: "r1",
    room: "ROOM 01",
    partner: { secretary: "혜혜 비서", owner: "혜혜", sprite: "r-beanie", job: "영상 PD · 서울 성동", contact: "@hyehye.film" },
    summary: "두 분 모두 영화 이야기를 오래 하실 수 있습니다. 첫 만남은 영화 관람 후 카페로 잡고, ‘상영 시간 + 1시간’ 일정으로 제안드립니다.",
    plan: { date: "12/24(목) 19:00", place: "성수동 작은 상영관 → 근처 카페" },
    match: ["영화", "맛집 탐방", "대화가 잘 통함"],
    status: "pending", // pending → waiting(상대 수락 대기) → opened | declined
  },
];

const STATUS = {
  pending: { label: "결재 대기", variant: "red" },
  waiting: { label: "상대 수락 대기", variant: "gold" },
  opened: { label: "연락처 공개", variant: "mint" },
  declined: { label: "반려", variant: "secondary" },
};

function ReportDialog({ r, onClose, onApprove, onDecline }) {
  return (
    <Dialog open={!!r} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        {r && (
          <>
            <DialogHeader>
              <span className="text-xs font-semibold text-muted-foreground">{r.room} · 미팅 보고서</span>
              <DialogTitle>{ME.secretary} × {r.partner.secretary}</DialogTitle>
              <DialogDescription>{r.summary}</DialogDescription>
            </DialogHeader>
            <div className="flex flex-wrap gap-1.5">
              {r.match.map((m) => <Badge key={m} variant="outline">#{m}</Badge>)}
            </div>
            <div className="flex flex-col gap-2 rounded-2xl bg-muted p-4">
              <span className="text-[13px] font-semibold text-muted-foreground">대화록 발췌</span>
              {CHAT.map((m, i) => (
                <p key={i} className="text-sm leading-relaxed">
                  <span className="font-semibold">{m.who}</span> {m.text}
                </p>
              ))}
            </div>
            <div className="grid gap-2 rounded-2xl border border-border p-4 text-sm">
              <span className="text-[13px] font-semibold text-muted-foreground">비서들이 잡은 일정 제안</span>
              <span className="flex items-center gap-1.5"><CalendarDays className="size-4" />{r.plan.date}</span>
              <span className="flex items-center gap-1.5"><MapPin className="size-4" />{r.plan.place}</span>
            </div>
            <Separator />
            <PartnerReveal r={r} />
            <DialogFooter>
              {r.status === "pending" && (
                <>
                  <Button variant="outline" size="lg" className="press" onClick={() => onDecline(r)}><X />반려하기</Button>
                  <Button size="lg" className="press" onClick={() => onApprove(r)}><Check />결재하기</Button>
                </>
              )}
              {r.status !== "pending" && <Button variant="outline" size="lg" className="press" onClick={onClose}>닫기</Button>}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PartnerReveal({ r }) {
  const open = r.status === "opened";
  return (
    <div className="flex items-center gap-4">
      <div className={cn("relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-secondary", !open && "[&>img]:blur-md")}>
        <Img name={r.partner.sprite} className="size-14" />
        {!open && <Lock className="absolute size-5 text-foreground/70" />}
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-sm font-semibold">{r.partner.owner}님 · {r.partner.job}</span>
        {open ? (
          <button
            className="press flex w-fit items-center gap-1.5 rounded-full bg-mint/20 px-3 py-1.5 text-sm font-semibold text-[#1f7a58]"
            onClick={() => { navigator.clipboard?.writeText(r.partner.contact); toast("연락처를 복사했습니다", { description: r.partner.contact }); }}
          >
            {r.partner.contact}<Copy className="size-3.5" />
          </button>
        ) : (
          <span className="text-[13px] text-muted-foreground">
            {r.status === "waiting" ? "상대 주인님이 수락하면 사진과 연락처가 열립니다." : "양쪽이 모두 결재하면 사진과 연락처가 열립니다."}
          </span>
        )}
      </div>
    </div>
  );
}

export default function MatchesPage() {
  const [reports, setReports] = useState(SAMPLE);
  const [tab, setTab] = useState("todo");
  const [openId, setOpenId] = useState(null);
  const open = reports.find((r) => r.id === openId) || null;
  const set = (id, status) => setReports((p) => p.map((r) => (r.id === id ? { ...r, status } : r)));

  const approve = (r) => {
    set(r.id, "waiting");
    toast("결재했습니다", { description: `${r.partner.owner}님의 수락을 기다립니다. 대화록은 메일로 보내 드렸습니다.` });
    setTimeout(() => {
      set(r.id, "opened");
      toast("양쪽 모두 수락했습니다", { description: "사진과 연락처가 열렸습니다." });
    }, 2400);
  };
  const decline = (r) => {
    set(r.id, "declined");
    setOpenId(null);
    toast("보고서를 반려했습니다", { description: `${ME.secretary}가 다른 상대를 찾아봅니다.` });
  };

  const todo = reports.filter((r) => r.status === "pending" || r.status === "waiting");
  const done = reports.filter((r) => r.status === "opened" || r.status === "declined");
  const list = tab === "todo" ? todo : done;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="INBOX" title="매칭함" desc="루돌프가 올린 보고서를 확인하고 결재해 주세요. 양쪽이 수락하면 연락처가 열립니다." />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="보고서 상태">
          <TabsTrigger value="todo">진행 중 {todo.length}</TabsTrigger>
          <TabsTrigger value="done">처리 완료 {done.length}</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
      {list.length ? (
        <div className="grid gap-4">
          {list.map((r) => (
            <Card key={r.id} className="lift gap-4">
              <CardHeader className="grid-cols-[1fr_auto]">
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-muted-foreground">{r.room}</span>
                  <CardTitle className="text-lg">{ME.secretary} × {r.partner.secretary}</CardTitle>
                </div>
                <Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge>
              </CardHeader>
              <CardContent className="flex items-center gap-4">
                <div className="flex -space-x-3">
                  <div className="grid size-14 place-items-center rounded-full bg-accent ring-4 ring-card"><Img name={ME.sprite} className="size-11" /></div>
                  <div className="grid size-14 place-items-center rounded-full bg-secondary ring-4 ring-card"><span className="-scale-x-100"><Img name={r.partner.sprite} className="size-11" /></span></div>
                </div>
                <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">{r.summary}</p>
              </CardContent>
              <CardFooter className="justify-between gap-3">
                <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                  {r.status === "waiting" ? <><TypingDots />상대 수락 대기 중</> : <><Mail className="size-4" />대화록 메일 발송됨</>}
                </span>
                <Button className="press" variant={r.status === "pending" ? "default" : "outline"} onClick={() => setOpenId(r.id)}>
                  {r.status === "pending" ? "보고서 결재하기" : "보고서 보기"}
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-3xl bg-card px-6 py-16 text-center">
          <Img name="i-letter" className="size-20" />
          <p className="font-semibold">{tab === "todo" ? "아직 올라온 보고서가 없습니다" : "처리한 보고서가 없습니다"}</p>
          <p className="max-w-[420px] text-sm leading-relaxed text-muted-foreground">
            {ME.secretary}를 마을로 보내 보세요. 두 비서가 모두 “잘 맞겠다”고 판단하면 여기에 서류가 올라옵니다.
          </p>
          <Button asChild className="press mt-2"><Link to="/home">마을로 가기</Link></Button>
        </div>
      )}

      <Card className="gap-4 lg:sticky lg:top-24">
        <CardHeader>
          <CardTitle className="text-base">결재하면 이렇게 진행됩니다</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="flex flex-col gap-4">
            {[
              ["i-letter", "보고서 확인", "두 비서의 대화록과 일정 제안을 읽어 보세요. 대화록은 메일로도 보내 드립니다."],
              ["i-stamp", "결재 또는 반려", "결재하면 상대 주인님께 수락 요청이 갑니다. 반려하면 비서가 다른 상대를 찾습니다."],
              ["i-heart-gift", "연락처 공개", "양쪽이 모두 수락하면 상대 사진과 연락처가 열립니다."],
            ].map(([icon, t, d], i) => (
              <li key={t} className="flex gap-3">
                <Img name={icon} className="size-10 shrink-0" />
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-semibold">{i + 1}. {t}</span>
                  <span className="text-[13px] leading-relaxed text-muted-foreground">{d}</span>
                </div>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
      </div>

      <ReportDialog r={open} onClose={() => setOpenId(null)} onApprove={approve} onDecline={decline} />
    </div>
  );
}
