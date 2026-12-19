import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUp, Pencil, Paperclip, Send, Check, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Img, CountUp, TypingDots } from "@/components/app/common";
import { useAuth } from "@/lib/auth";
import { NOSES, OUTFITS } from "@/lib/api";
import { useClockIn } from "@/pages/Village";
import { cn } from "@/lib/utils";

const PROMPTS = ["지금까지 몇 명 탐색했어?", "이 서비스 어떻게 돌아가?", "예산을 5~10만원으로 바꿔줘", "코 색을 민트로 바꿔줘"];

function replyFor(q, user, secretary) {
  const s = user.state.stats;
  if (q.includes("몇 명")) {
    if (!user.state.working) return { text: `주인님, 아직 출근 전이라 탐색한 주민은 없습니다.\n마을에서 출근시켜 주시면 바로 궁합 계산을 시작하겠습니다.` };
    return { text: `주인님, 지금까지 마을 주민 ${s.explored}명과 궁합을 계산했습니다.\n다녀온 소개팅은 ${s.dates}회, 성사는 ${s.matched}건, 결재 대기는 ${s.pending}건입니다.\n그사이 주인님 관심사에 맞는 커뮤니티 모임 ${s.suggested}건을 제안해 드렸습니다.` };
  }
  if (q.includes("어떻게")) return { text: `제가 마을을 돌며 주인님과 잘 맞을 분의 비서를 찾고, 그 비서와 먼저 대화합니다.\n두 비서가 모두 ‘잘 맞겠다’고 판단하면 매칭함에 보고서를 올립니다.\n주인님이 결재하시고 상대분도 수락하시면 연락처가 열립니다.` };
  const budget = q.match(/예산을\s*(.+?)(으로|로)\s*바꿔/);
  if (budget) return { text: "말씀하신 대로 수정안을 올립니다. 승인해 주시면 반영하겠습니다.", propose: { field: "budget", label: "예산", from: user.budget || "미입력", to: budget[1].trim() } };
  const nose = NOSES.find((n) => q.includes(n.label));
  if (q.includes("코") && nose) return { text: "출근 복장 수정안입니다. 승인하시면 바로 바꿔 입겠습니다.", propose: { field: "nose", label: "코 색", from: NOSES.find((n) => n.id === user.outfit.nose)?.label, to: nose.label, value: nose.id } };
  const outfit = OUTFITS.find((o) => q.includes(o.label) || q.includes(o.label.split(" ").pop()));
  if (outfit) return { text: "출근 복장 수정안입니다. 승인하시면 바로 갈아입겠습니다.", propose: { field: "hat", label: "차림", from: OUTFITS.find((o) => o.id === user.outfit.hat)?.label, to: outfit.label, value: outfit.id } };
  return { text: `확인했습니다. 지금은 업무 현황, 서비스 안내, 예산, 코 색, 차림 변경을 도와드릴 수 있습니다. 아래 버튼으로 물어봐 주세요.` };
}

function Bubble({ m, onDecide, sprite, secretary }) {
  const mine = m.from === "me";
  return (
    <div className={cn("bubble-in flex items-end gap-2", mine && "flex-row-reverse")}>
      {!mine && <div className="grid size-9 shrink-0 place-items-center rounded-full bg-cream"><Img name={sprite} className="size-7" /></div>}
      <div className={cn("max-w-[84%] rounded-xl px-4 py-3 text-[15px] leading-relaxed whitespace-pre-line", mine ? "rounded-br-[4px] bg-foreground text-white" : "rounded-bl-[4px] bg-muted")}>
        {!mine && <div className="mb-1 text-[12px] font-semibold text-muted-foreground">{secretary}</div>}
        {m.typing ? <TypingDots className="py-1.5" /> : m.text}
        {m.propose && (
          <div className="mt-3 flex flex-col gap-3 rounded-[10px] border border-border bg-surface p-3">
            <div className="text-[12px] font-semibold text-muted-foreground">수정안</div>
            <div className="text-[14px]"><span className="font-semibold">{m.propose.label}</span> {m.propose.from} → <span className="font-semibold text-brand-ink">{m.propose.to}</span></div>
            {m.decided ? (
              <span className={cn("text-[13px] font-semibold", m.decided === "ok" ? "text-success" : "text-muted-foreground")}>{m.decided === "ok" ? "승인해 반영했습니다" : "취소했습니다"}</span>
            ) : (
              <div className="flex gap-2">
                <Button size="sm" onClick={() => onDecide(m, "ok")}><Check />승인하기</Button>
                <Button size="sm" variant="outline" onClick={() => onDecide(m, "no")}><X />취소</Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function SecretaryChat() {
  const { user, secretary, sprite, update } = useAuth();
  const greet = `${user.nickname} 주인님, ${secretary}입니다. ${user.state.working ? `지금 마을을 돌며 상대를 찾고 있습니다.` : "출근 지시만 기다리고 있습니다."}\n업무 현황이나 서비스가 궁금하시면 편하게 물어보십시오. 프로필이나 제 차림새를 바꾸고 싶으실 때도 말씀만 하시면 됩니다. 수정안을 먼저 올리고, 승인하시기 전에는 손대지 않겠습니다.`;
  const [msgs, setMsgs] = useState([{ id: 0, from: "bot", text: greet }]);
  const [text, setText] = useState("");
  const listRef = useRef(null);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }); }, [msgs]);

  const ask = (q) => {
    if (!q.trim()) return;
    const id = Date.now();
    setMsgs((p) => [...p, { id, from: "me", text: q.trim() }, { id: id + 1, from: "bot", typing: true }]);
    setText("");
    setTimeout(() => setMsgs((p) => p.map((m) => (m.id === id + 1 ? { ...m, typing: false, ...replyFor(q, user, secretary) } : m))), 900);
  };

  const decide = (m, d) => {
    setMsgs((p) => p.map((x) => (x.id === m.id ? { ...x, decided: d } : x)));
    if (d !== "ok") return;
    const { field, to, value } = m.propose;
    update((u) => (field === "budget" ? { ...u, budget: to } : { ...u, outfit: { ...u.outfit, [field]: value } }));
    toast(`${m.propose.label}을 바꿨습니다`, { description: `${m.propose.from} → ${to}` });
  };

  return (
    <Card className="gap-0">
      <div ref={listRef} className="flex max-h-[480px] min-h-[320px] flex-col gap-4 overflow-y-auto p-6" aria-live="polite">
        {msgs.map((m) => <Bubble key={m.id} m={m} onDecide={decide} sprite={sprite} secretary={secretary} />)}
      </div>
      <div className="flex flex-col gap-3 border-t border-border p-4">
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] md:flex-wrap md:overflow-visible">
          {PROMPTS.map((p) => (
            <Button key={p} variant="outline" size="sm" className="shrink-0 text-muted-foreground" onClick={() => ask(p)}>{p}</Button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); ask(text); }} className="flex gap-2">
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={`${secretary}에게 말하기`} aria-label={`${secretary}에게 보낼 메시지`} />
          <Button type="submit" size="icon" className="size-12 shrink-0" aria-label="보내기" disabled={!text.trim()}><ArrowUp className="size-5" /></Button>
        </form>
      </div>
    </Card>
  );
}

function EditSheet({ open, onOpenChange }) {
  const { user, update } = useAuth();
  const toForm = (u) => ({ job: u.job || "", city: u.city || "", hobbies: (u.hobbies || []).join(", "), values: (u.values || []).join(", "), ideal: u.ideal || "", schedule: (u.schedule || []).join(", "), budget: u.budget || "", contact: u.contact || "" });
  const [f, setF] = useState(toForm(user));
  useEffect(() => { if (open) setF(toForm(user)); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const split = (v) => v.split(",").map((x) => x.trim()).filter(Boolean);
  const save = (e) => {
    e.preventDefault();
    update((u) => ({ ...u, job: f.job, city: f.city, hobbies: split(f.hobbies), values: split(f.values), ideal: f.ideal, schedule: split(f.schedule), budget: f.budget, contact: f.contact }));
    onOpenChange(false);
    toast("인사 기록을 저장했습니다", { description: "다음 소개팅부터 반영합니다." });
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>인사 기록 직접 수정</SheetTitle>
          <SheetDescription>저장하면 루돌프가 다음 소개팅부터 반영합니다.</SheetDescription>
        </SheetHeader>
        <form className="flex flex-col gap-4" onSubmit={save}>
          {[["job", "직업"], ["city", "사는 곳"], ["contact", "연락처"], ["hobbies", "취미", "쉼표로 구분해 주세요"], ["values", "가치관", "쉼표로 구분해 주세요"], ["schedule", "가능 일정", "쉼표로 구분해 주세요"], ["budget", "예산"]].map(([k, label, hint]) => (
            <div key={k} className="flex flex-col gap-2">
              <Label htmlFor={`e-${k}`}>{label}</Label>
              <Input id={`e-${k}`} value={f[k]} onChange={(e) => set(k, e.target.value)} aria-describedby={hint ? `e-${k}-h` : undefined} />
              {hint && <p id={`e-${k}-h`} className="text-[13px] text-muted-foreground">{hint}</p>}
            </div>
          ))}
          <div className="flex flex-col gap-2">
            <Label htmlFor="e-ideal">이상형</Label>
            <Textarea id="e-ideal" value={f.ideal} onChange={(e) => set("ideal", e.target.value)} />
          </div>
          <Button type="submit" size="lg" className="mt-2">저장하기</Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export default function MePage() {
  const { user, secretary, sprite, tone, update } = useAuth();
  const navigate = useNavigate();
  const { busy, clockIn } = useClockIn();
  const [editing, setEditing] = useState(false);
  const fileRef = useRef(null);
  const nose = NOSES.find((n) => n.id === user.outfit?.nose) || NOSES[0];
  const s = user.state.stats;
  const stats = [
    ["탐색한 주민", s.explored, "명"], ["다녀온 소개팅", s.dates, "회"], ["성사", s.matched, "건"],
    ["결재 대기", s.pending, "건"], ["연락처 교환", s.contacts, "건"], ["모임 제안", s.suggested, "건"],
  ];
  const rows = [
    ["취미", user.hobbies?.join(", ")], ["가치관", user.values?.join(", ")], ["이상형", user.ideal],
    ["일정", user.schedule?.join(", ")], ["예산", user.budget], ["첨부", user.attachment],
  ];
  const meta = [user.job, user.city, user.age && `${user.age}세`, user.mbti].filter(Boolean).join(", ");

  return (
    <div className="flex flex-col gap-8 pt-8 md:pt-12">
      <section className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="relative grid size-20 place-items-center rounded-2xl bg-cream">
            <Img key={sprite} name={sprite} className="cheer size-16" />
            <span className="absolute right-1.5 bottom-1.5 size-4 rounded-full ring-2 ring-background" style={{ background: nose.color }} aria-label={`코 색 ${nose.label}`} />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <h1 className="text-[28px] font-semibold">{secretary}</h1>
              <Badge variant={user.state.working ? "success" : "neutral"}>{user.state.working ? "근무 중" : "출근 대기"}</Badge>
            </div>
            <p className="text-[15px] text-muted-foreground">{user.nickname} 주인님 전담, {tone.label}</p>
          </div>
        </div>
        <p className="text-[13px] text-muted-foreground">정보 수정은 루돌프가 먼저 확인을 받고, 승인하신 뒤에만 반영합니다</p>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
        <div className="flex min-w-0 flex-col gap-6">
          <SecretaryChat />
          <section aria-labelledby="work-title" className="flex flex-col gap-3">
            <h2 id="work-title" className="text-[20px] font-semibold">업무 현황</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {stats.map(([label, value, unit]) => (
                <Card key={label} className="gap-1 p-5">
                  <span className="text-[13px] text-muted-foreground">{label}</span>
                  <span className="text-[24px] font-semibold tabular-nums"><CountUp to={value} /><span className="ml-1 text-[14px] text-muted-foreground">{unit}</span></span>
                </Card>
              ))}
            </div>
          </section>
        </div>

        <aside className="flex flex-col gap-4">
          <Card className="gap-0 overflow-hidden">
            <div className="flex items-center justify-between bg-foreground px-6 py-3 text-white">
              <span className="text-[12px] font-semibold tracking-[0.08em]">주인님 인사 기록</span>
              <span className="text-[11px] font-semibold tracking-[0.08em] text-white/70">CONFIDENTIAL</span>
            </div>
            <div className="flex items-start justify-between gap-3 px-6 pt-6">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-[20px] font-semibold">{user.nickname}님</span>
                {meta && <span className="text-[14px] text-muted-foreground">{meta}</span>}
                <span className="text-[13px] text-muted-foreground">연락처 {user.contact}</span>
              </div>
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>바꾸기</Button>
            </div>
            <dl className="flex flex-col divide-y divide-border px-6 py-4">
              {rows.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[64px_1fr] gap-3 py-3 text-[14px]">
                  <dt className="font-semibold text-muted-foreground">{k}</dt>
                  <dd className={cn("leading-relaxed", !v && "text-muted-foreground")}>{v || "미입력"}</dd>
                </div>
              ))}
            </dl>
            <div className="flex gap-2 border-t border-border p-4">
              <Button variant="outline" className="flex-1" onClick={() => setEditing(true)}><Pencil />직접 수정</Button>
              <Button variant="outline" className="flex-1" onClick={() => fileRef.current?.click()}><Paperclip />사진과 문서</Button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,.pdf"
                className="sr-only"
                tabIndex={-1}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  update({ attachment: file.name });
                  toast("첨부했습니다", { description: `${file.name}을 ${secretary}가 읽고 반영합니다.` });
                }}
              />
            </div>
          </Card>
          <p className="px-1 text-[13px] text-muted-foreground">말로 시키셔도 됩니다. “예산을 5~10만원으로 바꿔줘”</p>
          <Card className="flex-row items-center gap-4 p-5">
            <Img name="i-search" className="size-11 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold">소개팅 보내기</div>
              <div className="text-[13px] text-muted-foreground">{user.state.working ? "지금 마을에서 근무 중입니다" : "마을에서 루돌프를 출근시킵니다"}</div>
            </div>
            {user.state.working ? (
              <Button variant="outline" onClick={() => navigate("/home")}>마을 보기</Button>
            ) : (
              <Button loading={busy} onClick={clockIn}>{!busy && <Send />}보내기</Button>
            )}
          </Card>
        </aside>
      </div>
      <EditSheet open={editing} onOpenChange={setEditing} />
    </div>
  );
}
