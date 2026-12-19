import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUp, Pencil, Paperclip, Send, Check, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Img, CountUp, TypingDots } from "@/components/app/common";
import { ME, STATS_ME, SECRETARY_REPLIES } from "@/data";
import { cn } from "@/lib/utils";

const PROMPTS = Object.keys(SECRETARY_REPLIES);
const GREETING = `${ME.owner} 주인님, ${ME.secretary}입니다. 현재 마을 주민 9명의 궁합 계산을 마쳤고, 출근 지시만 기다리고 있습니다.\n업무 현황이나 서비스가 궁금하시면 편하게 물어보십시오. 프로필이나 제 차림새를 바꾸고 싶으실 때도 말씀만 하시면 됩니다. 수정안을 먼저 올리고, 승인하시기 전에는 손대지 않겠습니다.`;

const NOSE = { 레드: "#d93033", 민트: "#5cc8a0" };

function Bubble({ m, onDecide }) {
  const mine = m.from === "me";
  return (
    <div className={cn("bubble-in flex items-end gap-2", mine && "flex-row-reverse")}>
      {!mine && (
        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-accent">
          <Img name={ME.sprite} className="size-8" />
        </div>
      )}
      <div className={cn("max-w-[84%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed whitespace-pre-line", mine ? "rounded-br-sm bg-navy text-white" : "rounded-bl-sm bg-muted")}>
        {!mine && <div className="mb-1 text-xs font-semibold text-muted-foreground">{ME.secretary}</div>}
        {m.typing ? <TypingDots className="py-1.5" /> : m.text}
        {m.propose && (
          <div className="mt-3 flex flex-col gap-3 rounded-xl bg-card p-3">
            <div className="text-[13px] text-muted-foreground">수정안</div>
            <div className="text-sm">
              <span className="font-semibold">{m.propose.label}</span> {m.propose.from} → <span className="font-semibold text-primary">{m.propose.to}</span>
            </div>
            {m.decided ? (
              <span className={cn("text-[13px] font-semibold", m.decided === "ok" ? "text-[#1f7a58]" : "text-muted-foreground")}>
                {m.decided === "ok" ? "승인해 반영했습니다" : "취소했습니다"}
              </span>
            ) : (
              <div className="flex gap-2">
                <Button size="sm" className="press" onClick={() => onDecide(m, "ok")}><Check />승인하기</Button>
                <Button size="sm" variant="outline" className="press" onClick={() => onDecide(m, "no")}><X />취소</Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function SecretaryChat({ onApply }) {
  const [msgs, setMsgs] = useState([{ id: 0, from: "bot", text: GREETING }]);
  const [text, setText] = useState("");
  const listRef = useRef(null);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }); }, [msgs]);

  const ask = (q) => {
    if (!q.trim()) return;
    const id = Date.now();
    const reply = SECRETARY_REPLIES[q.trim()];
    setMsgs((p) => [...p, { id, from: "me", text: q.trim() }, { id: id + 1, from: "bot", typing: true }]);
    setText("");
    setTimeout(() => {
      setMsgs((p) =>
        p.map((m) => {
          if (m.id !== id + 1) return m;
          if (reply && typeof reply === "object") return { ...m, typing: false, text: `말씀하신 대로 수정안을 올립니다. 승인해 주시면 반영하겠습니다.`, propose: reply.propose };
          return { ...m, typing: false, text: reply || "확인했습니다. 지금은 예시 질문에만 답할 수 있습니다. 아래 버튼으로 물어봐 주세요." };
        })
      );
    }, 900);
  };

  const decide = (m, d) => {
    setMsgs((p) => p.map((x) => (x.id === m.id ? { ...x, decided: d } : x)));
    if (d === "ok") {
      onApply(m.propose);
      toast(`${m.propose.label}을 바꿨습니다`, { description: `${m.propose.from} → ${m.propose.to}` });
    }
  };

  return (
    <Card className="gap-0 py-0">
      <div ref={listRef} className="flex max-h-[520px] min-h-[360px] flex-col gap-4 overflow-y-auto p-6" aria-live="polite">
        {msgs.map((m) => <Bubble key={m.id} m={m} onDecide={decide} />)}
      </div>
      <div className="flex flex-col gap-3 border-t border-border p-4">
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] md:flex-wrap md:overflow-visible">
          {PROMPTS.map((p) => (
            <button key={p} onClick={() => ask(p)} className="press h-10 shrink-0 rounded-full border border-border bg-card px-4 text-sm font-semibold text-muted-foreground transition hover:text-foreground">
              {p}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); ask(text); }} className="flex gap-2">
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={`${ME.secretary}에게 말하기`} aria-label={`${ME.secretary}에게 보낼 메시지`} />
          <Button type="submit" size="icon" className="press size-12 shrink-0" aria-label="보내기" disabled={!text.trim()}><ArrowUp className="size-5" /></Button>
        </form>
      </div>
    </Card>
  );
}

function EditSheet({ open, onOpenChange, profile, onSave }) {
  const [f, setF] = useState(profile);
  useEffect(() => { if (open) setF(profile); }, [open, profile]);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>인사 기록 직접 수정</SheetTitle>
          <SheetDescription>저장하면 {ME.secretary}가 바뀐 내용을 다음 소개팅부터 반영합니다.</SheetDescription>
        </SheetHeader>
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); onSave(f); onOpenChange(false); }}>
          <div className="flex flex-col gap-2"><Label htmlFor="e-job">직업</Label><Input id="e-job" value={f.job} onChange={(e) => set("job", e.target.value)} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="e-hobby">취미</Label><Input id="e-hobby" value={f.hobbies} onChange={(e) => set("hobbies", e.target.value)} aria-describedby="e-hobby-h" /><p id="e-hobby-h" className="text-[13px] text-muted-foreground">쉼표로 구분해 주세요</p></div>
          <div className="flex flex-col gap-2"><Label htmlFor="e-values">가치관</Label><Input id="e-values" value={f.values} onChange={(e) => set("values", e.target.value)} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="e-ideal">이상형</Label><Textarea id="e-ideal" value={f.ideal} onChange={(e) => set("ideal", e.target.value)} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="e-sched">일정</Label><Input id="e-sched" value={f.schedule} onChange={(e) => set("schedule", e.target.value)} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="e-budget">예산</Label><Input id="e-budget" value={f.budget} onChange={(e) => set("budget", e.target.value)} /></div>
          <Button type="submit" size="lg" className="press mt-2">저장하기</Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export default function MePage() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState({
    job: ME.job, hobbies: ME.hobbies.join(", "), values: ME.values.join(", "), ideal: ME.ideal, schedule: ME.schedule.join(", "), budget: ME.budget,
  });
  const [nose, setNose] = useState("레드");
  const [editing, setEditing] = useState(false);
  const fileRef = useRef(null);

  const apply = (p) => {
    if (p.field === "budget") setProfile((x) => ({ ...x, budget: p.to }));
    if (p.field === "nose") setNose(p.to);
  };

  const rows = [
    ["취미", profile.hobbies],
    ["가치관", profile.values],
    ["이상형", profile.ideal],
    ["일정", profile.schedule],
    ["예산", profile.budget],
    ["첨부", "미입력"],
  ];

  return (
    <div className="flex flex-col gap-8 pt-8 md:pt-12">
      <section className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="relative grid size-20 place-items-center rounded-3xl bg-accent">
            <Img name={ME.sprite} className="size-16" />
            <span className="absolute -right-1 -bottom-1 size-5 rounded-full ring-4 ring-background" style={{ background: NOSE[nose] }} aria-label={`코 색 ${nose}`} />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <h1 className="text-[28px] leading-tight font-semibold">{ME.secretary}</h1>
              <Badge variant="mint">근무 중</Badge>
            </div>
            <p className="text-muted-foreground">{ME.owner} 주인님 전담 · 정석 비서</p>
          </div>
        </div>
        <p className="rounded-full bg-card px-4 py-2 text-[13px] text-muted-foreground shadow-sm">
          정보 수정은 루돌프가 먼저 확인을 받고, 승인하신 뒤에만 반영합니다
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
        <div className="flex min-w-0 flex-col gap-6">
          <SecretaryChat onApply={apply} />
          <section aria-labelledby="work-title" className="flex flex-col gap-3">
            <h2 id="work-title" className="text-lg font-semibold">업무 현황</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {STATS_ME.map((s) => (
                <Card key={s.label} className="gap-1 px-5 py-5">
                  <span className="text-[13px] text-muted-foreground">{s.label}</span>
                  <span className="text-2xl font-semibold">
                    <CountUp to={s.value} />
                    <span className="ml-1 text-base text-muted-foreground">{s.unit}</span>
                  </span>
                </Card>
              ))}
            </div>
          </section>
        </div>

        <aside className="flex flex-col gap-4">
          <Card className="gap-0 overflow-hidden py-0">
            <div className="flex items-center justify-between bg-navy px-6 py-3 text-white">
              <span className="text-xs font-semibold tracking-[0.12em]">인사 기록 · 주인님</span>
              <span className="text-[11px] font-semibold tracking-[0.12em] text-white/70">CONFIDENTIAL</span>
            </div>
            <CardHeader className="grid-cols-[1fr_auto] pt-6">
              <div className="flex flex-col gap-1">
                <CardTitle className="text-xl">{ME.owner}님</CardTitle>
                <p className="text-sm text-muted-foreground">{profile.job} · {ME.city} · {ME.age}세 · {ME.mbti}</p>
                <p className="text-[13px] text-muted-foreground">연락처 · {ME.contact}</p>
              </div>
              <Button size="sm" variant="outline" className="press" onClick={() => setEditing(true)}>바꾸기</Button>
            </CardHeader>
            <CardContent className="py-5">
              <dl className="flex flex-col divide-y divide-border">
                {rows.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[64px_1fr] gap-3 py-3 text-sm">
                    <dt className="font-semibold text-muted-foreground">{k}</dt>
                    <dd className={cn("leading-relaxed", v === "미입력" && "text-muted-foreground")}>{v}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
            <div className="flex gap-2 border-t border-border p-4">
              <Button variant="outline" className="press flex-1" onClick={() => setEditing(true)}><Pencil />직접 수정</Button>
              <Button variant="outline" className="press flex-1" onClick={() => fileRef.current?.click()}><Paperclip />사진 · 문서</Button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,.pdf"
                className="sr-only"
                onChange={(e) => e.target.files?.[0] && toast("첨부했습니다", { description: `${e.target.files[0].name} · ${ME.secretary}가 읽고 반영합니다.` })}
              />
            </div>
          </Card>
          <p className="px-1 text-[13px] text-muted-foreground">말로 시키셔도 됩니다. “예산을 5~10만원으로 바꿔줘”</p>
          <Card className="flex-row items-center gap-4 px-6 py-5">
            <Img name="i-search" className="size-12 shrink-0" />
            <div className="flex-1">
              <div className="font-semibold">소개팅 보내기</div>
              <div className="text-[13px] text-muted-foreground">마을에서 루돌프를 출근시킵니다</div>
            </div>
            <Button className="press" onClick={() => { navigate("/home"); toast(`${ME.secretary}가 출근했습니다`, { description: "마을을 돌며 잘 맞을 상대를 찾기 시작합니다." }); }}>
              <Send />보내기
            </Button>
          </Card>
        </aside>
      </div>

      <EditSheet open={editing} onOpenChange={setEditing} profile={profile} onSave={(f) => { setProfile(f); toast("인사 기록을 저장했습니다"); }} />
    </div>
  );
}
