import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, X, Mail, Lock, Copy, CalendarDays, MapPin, PartyPopper } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Img, PageHeader, TypingDots, EmptyState } from "@/components/app/common";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

const STATUS = {
  pending: { label: "결재 대기", variant: "brand" },
  waiting: { label: "상대 수락 대기", variant: "warning" },
  opened: { label: "연락처 공개", variant: "success" },
  declined: { label: "반려", variant: "neutral" },
};

function PartnerReveal({ r }) {
  const open = r.status === "opened";
  return (
    <div className="flex items-center gap-4">
      <div className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-cream">
        <Img name={r.partner.sprite} className={cn("size-14 transition", !open && "blur-md", open && "cheer")} />
        {!open && <Lock className="absolute size-5 text-foreground/70" aria-hidden />}
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-[14px] font-semibold">{r.partner.owner}님, {r.partner.job}</span>
        {open ? (
          <Button
            variant="tint"
            size="sm"
            className="w-fit"
            onClick={() => { navigator.clipboard?.writeText(r.partner.contact); toast("연락처를 복사했습니다", { description: r.partner.contact }); }}
          >
            {r.partner.contact}<Copy className="size-4" />
          </Button>
        ) : (
          <span className="text-[13px] text-muted-foreground">
            {r.status === "waiting" ? "상대 주인님이 수락하면 사진과 연락처가 열립니다." : "양쪽이 모두 결재하면 사진과 연락처가 열립니다."}
          </span>
        )}
      </div>
    </div>
  );
}

function ReportDialog({ r, secretary, onClose, onApprove, onDecline, busy }) {
  return (
    <Dialog open={!!r} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        {r && (
          <>
            <DialogHeader>
              <span className="text-[12px] font-semibold text-muted-foreground">{r.room} 미팅 보고서</span>
              <DialogTitle>{secretary} × {r.partner.secretary}</DialogTitle>
              <DialogDescription>{r.summary}</DialogDescription>
            </DialogHeader>
            <div className="flex flex-wrap gap-1.5">{r.match.map((m) => <Badge key={m} variant="outline">#{m}</Badge>)}</div>
            <div className="flex flex-col gap-2 rounded-xl bg-muted p-4">
              <span className="text-[13px] font-semibold text-muted-foreground">대화록 발췌</span>
              {r.chat.map((m, i) => (
                <p key={i} className="text-[14px] leading-relaxed"><span className="font-semibold">{m.who}</span> {m.text}</p>
              ))}
            </div>
            <div className="grid gap-2 rounded-xl border border-border p-4 text-[14px]">
              <span className="text-[13px] font-semibold text-muted-foreground">비서들이 잡은 일정 제안</span>
              <span className="flex items-center gap-1.5"><CalendarDays className="size-4 text-muted-foreground" />{r.plan.date}</span>
              <span className="flex items-center gap-1.5"><MapPin className="size-4 text-muted-foreground" />{r.plan.place}</span>
            </div>
            <Separator />
            <PartnerReveal r={r} />
            {r.status === "opened" && (
              <p className="flex items-center gap-2 rounded-[10px] bg-success-tint px-4 py-3 text-[14px] text-[#0b5a40]">
                <PartyPopper className="size-4" />양쪽 모두 수락했습니다. 즐거운 크리스마스 보내세요!
              </p>
            )}
            <DialogFooter>
              {r.status === "pending" ? (
                <>
                  <Button variant="outline" size="lg" onClick={() => onDecline(r)} disabled={busy}><X />반려하기</Button>
                  <Button size="lg" onClick={() => onApprove(r)} loading={busy}>{!busy && <Check />}결재하기</Button>
                </>
              ) : (
                <Button variant="outline" size="lg" onClick={onClose}>닫기</Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function MatchesPage() {
  const { user, secretary, sprite, update } = useAuth();
  const [tab, setTab] = useState("todo");
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState(false);
  const reports = user.state.reports;
  const open = reports.find((r) => r.id === openId) || null;

  const setStatus = (id, status, statsFn = (s) => s) =>
    update((u) => ({ ...u, state: { ...u.state, reports: u.state.reports.map((r) => (r.id === id ? { ...r, status } : r)), stats: statsFn(u.state.stats) } }));

  const approve = (r) => {
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      setStatus(r.id, "waiting", (s) => ({ ...s, pending: Math.max(0, s.pending - 1) }));
      toast("결재했습니다", { description: `${r.partner.owner}님의 수락을 기다립니다. 대화록은 ${user.email}로 보내 드렸습니다.` });
      setTimeout(() => {
        setStatus(r.id, "opened", (s) => ({ ...s, matched: s.matched + 1, contacts: s.contacts + 1 }));
        toast("양쪽 모두 수락했습니다", { description: "사진과 연락처가 열렸습니다." });
      }, 2400);
    }, 600);
  };
  const decline = (r) => {
    setStatus(r.id, "declined", (s) => ({ ...s, pending: Math.max(0, s.pending - 1) }));
    setOpenId(null);
    toast("보고서를 반려했습니다", { description: `${secretary}가 다른 상대를 찾아봅니다.` });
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

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        {list.length ? (
          <div className="flex flex-col gap-4">
            {list.map((r) => (
              <Card key={r.id} className="gap-4 p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] font-semibold text-muted-foreground">{r.room}</span>
                    <span className="text-[18px] font-semibold">{secretary} × {r.partner.secretary}</span>
                  </div>
                  <Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex -space-x-3">
                    <div className="grid size-12 place-items-center rounded-full bg-cream ring-4 ring-surface"><Img name={sprite} className="size-10" /></div>
                    <div className="grid size-12 place-items-center rounded-full bg-cream ring-4 ring-surface"><span className="-scale-x-100"><Img name={r.partner.sprite} className="size-10" /></span></div>
                  </div>
                  <p className="line-clamp-2 text-[14px] leading-relaxed text-muted-foreground">{r.summary}</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                  <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                    {r.status === "waiting" ? <><TypingDots />상대 수락 대기 중</> : <><Mail className="size-4" />대화록 메일 발송됨</>}
                  </span>
                  <Button variant={r.status === "pending" ? "default" : "outline"} onClick={() => setOpenId(r.id)}>
                    {r.status === "pending" ? "보고서 결재하기" : "보고서 보기"}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState
            icon="i-letter"
            title={tab === "todo" ? "아직 올라온 보고서가 없습니다" : "처리한 보고서가 없습니다"}
            desc={`${secretary}를 마을로 보내 보세요. 두 비서가 모두 “잘 맞겠다”고 판단하면 여기에 서류가 올라옵니다.`}
            action={<Button asChild><Link to="/home">마을로 가기</Link></Button>}
          />
        )}

        <Card className="gap-4 p-6 lg:sticky lg:top-24">
          <span className="text-[16px] font-semibold">결재하면 이렇게 진행됩니다</span>
          <ol className="flex flex-col gap-4">
            {[
              ["i-letter", "보고서 확인", "두 비서의 대화록과 일정 제안을 읽어 보세요. 대화록은 메일로도 보내 드립니다."],
              ["i-stamp", "결재 또는 반려", "결재하면 상대 주인님께 수락 요청이 갑니다. 반려하면 비서가 다른 상대를 찾습니다."],
              ["i-heart-gift", "연락처 공개", "양쪽이 모두 수락하면 상대 사진과 연락처가 열립니다."],
            ].map(([icon, t, d], i) => (
              <li key={t} className="flex gap-3">
                <Img name={icon} className="size-10 shrink-0" />
                <div className="flex flex-col gap-0.5">
                  <span className="text-[14px] font-semibold">{i + 1}. {t}</span>
                  <span className="text-[13px] leading-relaxed text-muted-foreground">{d}</span>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <ReportDialog r={open} secretary={secretary} busy={busy} onClose={() => setOpenId(null)} onApprove={approve} onDecline={decline} />
    </div>
  );
}
