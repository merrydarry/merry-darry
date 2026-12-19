import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, Check, Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Toaster } from "@/components/ui/sonner";
import { Img } from "@/components/app/common";
import { useAuth } from "@/lib/auth";
import { OUTFITS, NOSES, TONES, loadDraft, saveDraft } from "@/lib/api";
import { HOBBIES, VALUES, SCHEDULES, BUDGETS, MBTIS } from "@/data";
import { cn } from "@/lib/utils";

const STEP_TITLES = ["채용 공고", "주인님 소개", "이상형과 조건", "출근 복장"];

const EMPTY = {
  nickname: "", email: "", gender: "", seeking: "", contact: "",
  job: "", city: "", age: "", mbti: "", intro: "", hobbies: [], values: [], attachment: "",
  ideal: "", schedule: [], budget: "",
  outfit: { hat: "scarf", nose: "red", tone: "formal" },
};

const EXAMPLES = [
  { nickname: "동헌", email: "donghun@example.com", gender: "남성", seeking: "여성", contact: "@donghun.dev" },
  { job: "AI 스타트업 백엔드 개발자", city: "서울 마포", age: "27", mbti: "ENTP", intro: "평일엔 코드를, 주말엔 비트를 타는 백엔드 개발자", hobbies: ["카공", "힙합", "영화", "러닝"], values: ["솔직함", "유머", "대화가 잘 통함"] },
  { ideal: "자기 일을 좋아하고, 웃음 코드가 맞는 사람. 영화 보고 나서 한 시간씩 수다 떨 수 있으면 최고예요.", schedule: ["12/24 저녁", "12/25 낮"], budget: "3~5만원" },
  { outfit: { hat: "santa", nose: "red", tone: "formal" } },
];

const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

function validate(step, f) {
  const e = {};
  if (step === 0) {
    if (!f.nickname.trim()) e.nickname = "닉네임을 입력해 주세요.";
    if (!emailOk(f.email)) e.email = "결과 보고를 받을 이메일을 정확히 입력해 주세요.";
    if (!f.contact.trim()) e.contact = "연락처를 입력해 주세요. 양쪽이 모두 수락해야 공개됩니다.";
  }
  if (step === 1) {
    if (!f.job.trim()) e.job = "직업을 입력해 주세요.";
    if (!f.hobbies.length) e.hobbies = "취미를 하나 이상 골라 주세요.";
  }
  if (step === 2) {
    if (!f.ideal.trim()) e.ideal = "어떤 분을 만나고 싶은지 적어 주세요.";
    if (!f.schedule.length) e.schedule = "가능한 일정을 하나 이상 골라 주세요.";
  }
  return e;
}

function Choice({ selected, onClick, children, className }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "press h-10 rounded-[10px] border px-3.5 text-[14px] font-semibold transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/30 focus-visible:outline-none",
        selected ? "border-foreground bg-foreground text-white" : "border-input bg-surface text-foreground hover:bg-muted",
        className
      )}
    >
      {children}
    </button>
  );
}

function Field({ id, label, required, hint, error, children }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}{required && <span className="text-primary" aria-hidden>*</span>}</Label>
      {children}
      {error ? (
        <p id={`${id}-err`} role="alert" className="text-[13px] text-destructive">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function ChoiceGroup({ legend, hint, error, children, required }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold">{legend}{required && <span className="text-primary" aria-hidden>*</span>}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
      {error ? <p role="alert" className="text-[13px] text-destructive">{error}</p> : hint ? <p className="text-[13px] text-muted-foreground">{hint}</p> : null}
    </fieldset>
  );
}

/* 왼쪽: 입력할 때마다 갱신되는 사원증 */
function IdPreview({ f, step }) {
  const sprite = OUTFITS.find((o) => o.id === f.outfit.hat)?.sprite;
  const nose = NOSES.find((n) => n.id === f.outfit.nose);
  const tone = TONES.find((t) => t.id === f.outfit.tone);
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface">
      <div className="flex items-center justify-between bg-primary px-5 py-2.5 text-[12px] font-semibold tracking-[0.08em] text-white">
        <span>MERRYDARRY INC. 사원증</span>
        <span className="opacity-80">STEP {step + 1}/4</span>
      </div>
      <div className="flex items-center gap-4 p-5">
        <div className="relative grid size-20 shrink-0 place-items-center rounded-2xl bg-cream">
          <Img key={sprite} name={sprite} className="cheer size-16" />
          <span className="absolute right-1 bottom-1 size-4 rounded-full ring-2 ring-surface" style={{ background: nose?.color }} aria-hidden />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="truncate text-[18px] font-semibold">{f.nickname ? `${f.nickname} 비서` : "이름 없는 루돌프"}</span>
          <span className="text-[13px] text-muted-foreground">
            {f.nickname ? `${f.nickname} 주인님 전담` : "담당 주인님 미정"}, {tone?.label}
          </span>
          {f.job && <span className="truncate text-[13px] text-muted-foreground">{f.job}</span>}
        </div>
      </div>
      {(f.hobbies.length > 0 || f.schedule.length > 0) && (
        <div className="flex flex-wrap gap-1.5 border-t border-border px-5 py-4">
          {f.hobbies.map((h) => <Badge key={h}>{h}</Badge>)}
          {f.schedule.map((s) => <Badge key={s} variant="brand">{s}</Badge>)}
        </div>
      )}
    </div>
  );
}

function Done({ user, secretary, sprite }) {
  const navigate = useNavigate();
  return (
    <div className="mx-auto flex max-w-[440px] flex-col items-center gap-5 py-16 text-center">
      <div className="grid size-40 place-items-center rounded-full bg-cream">
        <Img name={sprite} className="cheer size-32" />
      </div>
      <Badge variant="success"><Check />채용 완료</Badge>
      <h1 className="text-[28px] font-semibold">{secretary}가 출근 준비를 마쳤습니다</h1>
      <p className="text-[15px] leading-relaxed text-muted-foreground">
        {user.nickname} 주인님의 취향과 일정을 모두 챙겼습니다. 마을에서 출근시키면 잘 맞을 상대를 찾기 시작합니다. 결과는 {user.email}로 보고드립니다.
      </p>
      <Button size="xl" className="mt-2 w-full" onClick={() => navigate("/home")}>마을로 가기</Button>
    </div>
  );
}

export default function HirePage() {
  const { user, signup, secretary, sprite } = useAuth();
  const draft = useMemo(() => loadDraft(), []);
  const [f, setF] = useState(draft?.form ? { ...EMPTY, ...draft.form } : EMPTY);
  const [step, setStep] = useState(draft?.step || 0);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState(null);
  const [done, setDone] = useState(false);
  const headingRef = useRef(null);
  const fileRef = useRef(null);
  const finishing = useRef(false);

  useEffect(() => { if (!done) saveDraft({ form: f, step }); }, [f, step, done]);
  useEffect(() => { headingRef.current?.focus(); }, [step]);

  if (user && !done && !finishing.current) return <Navigate to="/home" replace />;
  if ((done || finishing.current) && user) return (<><Done user={user} secretary={secretary} sprite={sprite} /><Toaster /></>);

  const set = (k, v) => { setF((p) => ({ ...p, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const toggle = (k, v, max) =>
    setF((p) => {
      const has = p[k].includes(v);
      if (!has && max && p[k].length >= max) return p;
      setErrors((e) => ({ ...e, [k]: undefined }));
      return { ...p, [k]: has ? p[k].filter((x) => x !== v) : [...p[k], v] };
    });
  const setOutfit = (k, v) => setF((p) => ({ ...p, outfit: { ...p.outfit, [k]: v } }));

  const next = async () => {
    const e = validate(step, f);
    setErrors(e);
    if (Object.keys(e).length) return;
    if (step < 3) return setStep(step + 1);
    setSubmitting(true);
    setServerError(null);
    finishing.current = true;
    try {
      await signup({ ...f, age: f.age ? Number(f.age) : null, schedule: f.schedule, intro: f.intro.trim() });
      setDone(true);
    } catch (err) {
      finishing.current = false;
      setServerError(err);
      if (err.code === "EMAIL_TAKEN") { setStep(0); setErrors({ email: err.message }); }
    } finally {
      setSubmitting(false);
    }
  };

  const e = errors;
  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-[1080px] items-center justify-between px-4 md:px-6">
          <Link to="/" aria-label="메리대리 소개 페이지"><img src="/logo.png" alt="Merry Darry" className="h-7 w-auto" /></Link>
          <Button asChild variant="ghost" size="sm"><Link to="/?login=1">이미 채용했어요</Link></Button>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1080px] gap-8 px-4 pt-8 pb-32 md:grid-cols-[360px_1fr] md:gap-12 md:px-6 md:pt-12 md:pb-16">
        <aside className="flex flex-col gap-4 md:sticky md:top-28 md:self-start">
          <IdPreview f={f} step={step} />
          <ol className="hidden flex-col gap-1 md:flex" aria-label="채용 단계">
            {STEP_TITLES.map((t, i) => (
              <li key={t}>
                <button
                  type="button"
                  disabled={i > step}
                  onClick={() => setStep(i)}
                  aria-current={i === step ? "step" : undefined}
                  className={cn("flex h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[14px] font-semibold transition-colors disabled:cursor-not-allowed", i === step ? "bg-surface text-foreground" : i < step ? "text-foreground hover:bg-surface" : "text-muted-foreground")}
                >
                  <span className={cn("grid size-6 place-items-center rounded-full text-[12px]", i < step ? "bg-success text-white" : i === step ? "bg-foreground text-white" : "bg-muted text-muted-foreground")}>
                    {i < step ? <Check className="size-3.5" /> : i + 1}
                  </span>
                  {t}
                </button>
              </li>
            ))}
          </ol>
          <p className="hidden text-[13px] text-muted-foreground md:block">창을 닫아도 입력한 단계까지는 저장됩니다.</p>
        </aside>

        <section className="flex flex-col gap-8" aria-labelledby="step-title">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <span className="text-[13px] font-semibold text-brand-ink">STEP {step + 1}/4 {STEP_TITLES[step]}</span>
              <div className="flex flex-1 gap-1" aria-hidden>
                {STEP_TITLES.map((_, i) => <span key={i} className={cn("h-1 flex-1 rounded-full", i <= step ? "bg-primary" : "bg-border")} />)}
              </div>
            </div>
            <h1 id="step-title" ref={headingRef} tabIndex={-1} className="text-[28px] font-semibold outline-none md:text-[32px]">
              {["먼저, 주인님이 누구신지", "어떤 분이신지 알려 주세요", "어떤 분을 만나고 싶으세요?", "루돌프 출근 복장을 정해 주세요"][step]}
            </h1>
            <p className="text-[15px] text-muted-foreground">
              {["루돌프가 모실 분의 기본 정보입니다.", "루돌프가 상대 비서에게 주인님을 소개할 때 쓰는 내용입니다.", "루돌프는 이 조건으로 마을에서 상대를 찾습니다.", "주인님을 대신할 얼굴이니 신중하게 꾸며 주세요."][step]}
            </p>
            <Button type="button" variant="secondary" size="sm" className="w-fit" onClick={() => setF((p) => ({ ...p, ...EXAMPLES[step] }))}>
              예시로 채우기
            </Button>
          </div>

          <form className="flex flex-col gap-6" noValidate onSubmit={(ev) => { ev.preventDefault(); next(); }}>
            {step === 0 && (
              <>
                <Field id="nickname" label="닉네임" required hint="상대에게 보이는 이름" error={e.nickname}>
                  <Input id="nickname" value={f.nickname} onChange={(ev) => set("nickname", ev.target.value)} placeholder="동헌" maxLength={12} autoComplete="nickname" aria-invalid={!!e.nickname} aria-describedby={e.nickname ? "nickname-err" : "nickname-hint"} />
                </Field>
                <Field id="email" label="이메일" required hint="소개팅 결과 보고가 갑니다" error={e.email}>
                  <Input id="email" type="email" inputMode="email" value={f.email} onChange={(ev) => set("email", ev.target.value)} placeholder="you@example.com" autoComplete="email" aria-invalid={!!e.email} aria-describedby={e.email ? "email-err" : "email-hint"} />
                </Field>
                <ChoiceGroup legend="나는">
                  {["남성", "여성", "기타"].map((g) => <Choice key={g} selected={f.gender === g} onClick={() => set("gender", f.gender === g ? "" : g)}>{g}</Choice>)}
                </ChoiceGroup>
                <ChoiceGroup legend="만나고 싶은 분은">
                  {["여성", "남성", "상관없음"].map((g) => <Choice key={g} selected={f.seeking === g} onClick={() => set("seeking", f.seeking === g ? "" : g)}>{g}</Choice>)}
                </ChoiceGroup>
                <Field id="contact" label="연락처" required hint="양쪽이 모두 수락해야 공개" error={e.contact}>
                  <Input id="contact" value={f.contact} onChange={(ev) => set("contact", ev.target.value)} placeholder="카카오톡 ID, 인스타그램, 전화번호 중 편한 것" aria-invalid={!!e.contact} aria-describedby={e.contact ? "contact-err" : "contact-hint"} />
                </Field>
              </>
            )}

            {step === 1 && (
              <>
                <Field id="job" label="직업" required error={e.job}>
                  <Input id="job" value={f.job} onChange={(ev) => set("job", ev.target.value)} placeholder="AI 스타트업 백엔드 개발자" aria-invalid={!!e.job} aria-describedby={e.job ? "job-err" : undefined} />
                </Field>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field id="city" label="사는 곳"><Input id="city" value={f.city} onChange={(ev) => set("city", ev.target.value)} placeholder="서울 마포" /></Field>
                  <Field id="age" label="나이"><Input id="age" type="number" inputMode="numeric" min="19" max="99" value={f.age} onChange={(ev) => set("age", ev.target.value)} placeholder="27" /></Field>
                  <Field id="mbti" label="MBTI">
                    <select id="mbti" value={f.mbti} onChange={(ev) => set("mbti", ev.target.value)} className="h-12 w-full rounded-[10px] border border-input bg-surface px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/15">
                      <option value="">선택 안 함</option>
                      {MBTIS.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </Field>
                </div>
                <Field id="intro" label="한 줄 소개" hint="상대 비서가 가장 먼저 듣는 문장입니다">
                  <Input id="intro" value={f.intro} onChange={(ev) => set("intro", ev.target.value)} placeholder="평일엔 코드를, 주말엔 비트를 타는 개발자" maxLength={40} aria-describedby="intro-hint" />
                </Field>
                <ChoiceGroup legend="취미" required hint={`최대 5개 (${f.hobbies.length}/5)`} error={e.hobbies}>
                  {HOBBIES.map((h) => <Choice key={h} selected={f.hobbies.includes(h)} onClick={() => toggle("hobbies", h, 5)}>{h}</Choice>)}
                </ChoiceGroup>
                <ChoiceGroup legend="가치관" hint={`최대 3개 (${f.values.length}/3)`}>
                  {VALUES.map((v) => <Choice key={v} selected={f.values.includes(v)} onClick={() => toggle("values", v, 3)}>{v}</Choice>)}
                </ChoiceGroup>
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-semibold">사진과 자기소개 문서 <span className="font-normal text-muted-foreground">(선택)</span></span>
                  <div className="flex flex-wrap items-center gap-3">
                    <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}><Paperclip />파일 첨부</Button>
                    {f.attachment && (
                      <span className="flex items-center gap-1.5 text-[14px]">
                        {f.attachment}
                        <button type="button" aria-label="첨부 삭제" onClick={() => set("attachment", "")} className="grid size-8 place-items-center rounded-[8px] hover:bg-muted"><X className="size-4" /></button>
                      </span>
                    )}
                  </div>
                  <input ref={fileRef} type="file" accept="image/*,.pdf" className="sr-only" tabIndex={-1} onChange={(ev) => ev.target.files?.[0] && set("attachment", ev.target.files[0].name)} />
                  <p className="text-[13px] text-muted-foreground">포트폴리오나 자기소개 PDF를 주면 루돌프가 통째로 읽고 갑니다.</p>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <Field id="ideal" label="이상형" required error={e.ideal} hint="구체적일수록 루돌프가 상대를 잘 고릅니다">
                  <Textarea id="ideal" value={f.ideal} onChange={(ev) => set("ideal", ev.target.value)} placeholder="자기 일을 좋아하고, 웃음 코드가 맞는 사람" rows={4} aria-invalid={!!e.ideal} aria-describedby={e.ideal ? "ideal-err" : "ideal-hint"} />
                </Field>
                <ChoiceGroup legend="가능한 일정" required error={e.schedule}>
                  {SCHEDULES.map((s) => <Choice key={s} selected={f.schedule.includes(s)} onClick={() => toggle("schedule", s)}>{s}</Choice>)}
                </ChoiceGroup>
                <ChoiceGroup legend="첫 만남 예산 (1인)">
                  {BUDGETS.map((b) => <Choice key={b} selected={f.budget === b} onClick={() => set("budget", f.budget === b ? "" : b)}>{b}</Choice>)}
                </ChoiceGroup>
              </>
            )}

            {step === 3 && (
              <>
                <fieldset className="flex flex-col gap-3">
                  <legend className="mb-1 text-sm font-semibold">차림</legend>
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                    {OUTFITS.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        aria-pressed={f.outfit.hat === o.id}
                        onClick={() => setOutfit("hat", o.id)}
                        className={cn("press flex flex-col items-center gap-2 rounded-2xl border bg-surface p-3 text-[13px] font-semibold transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/30 focus-visible:outline-none", f.outfit.hat === o.id ? "border-foreground" : "border-border hover:bg-muted")}
                      >
                        <span className="grid size-16 place-items-center rounded-xl bg-cream"><Img name={o.sprite} className="size-14" /></span>
                        {o.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <ChoiceGroup legend="코 색">
                  {NOSES.map((n) => (
                    <Choice key={n.id} selected={f.outfit.nose === n.id} onClick={() => setOutfit("nose", n.id)} className="flex items-center gap-2">
                      <span className="size-3.5 rounded-full ring-1 ring-black/10" style={{ background: n.color }} aria-hidden />{n.label}
                    </Choice>
                  ))}
                </ChoiceGroup>
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 text-sm font-semibold">말투</legend>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {TONES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        aria-pressed={f.outfit.tone === t.id}
                        onClick={() => setOutfit("tone", t.id)}
                        className={cn("press flex flex-col items-start gap-1 rounded-[10px] border bg-surface p-3.5 text-left transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/30 focus-visible:outline-none", f.outfit.tone === t.id ? "border-foreground" : "border-border hover:bg-muted")}
                      >
                        <span className="text-[14px] font-semibold">{t.label}</span>
                        <span className="text-[13px] leading-relaxed text-muted-foreground">“{t.sample}”</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
              </>
            )}

            {serverError && serverError.code !== "EMAIL_TAKEN" && (
              <p role="alert" className="rounded-[10px] bg-destructive-tint px-4 py-3 text-[14px] text-destructive">
                채용을 마치지 못했습니다. 잠시 뒤 다시 시도해 주세요.
              </p>
            )}
            {e.email && serverError?.code === "EMAIL_TAKEN" && (
              <p className="text-[14px]">
                <Link to="/?login=1" className="font-semibold text-brand-ink underline underline-offset-4">이 이메일로 로그인하기</Link>
              </p>
            )}

            {/* 하단 고정 액션바(모바일) / 인라인(데스크톱) */}
            <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-border bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] md:static md:border-0 md:bg-transparent md:p-0">
              {step > 0 && (
                <Button type="button" variant="outline" size="lg" onClick={() => setStep(step - 1)} className="shrink-0"><ArrowLeft />이전</Button>
              )}
              <Button type="submit" size="lg" loading={submitting} className="flex-1 md:flex-none md:px-8">
                {step < 3 ? "다음" : submitting ? "채용하는 중" : "채용 완료하기"}
              </Button>
            </div>
          </form>
        </section>
      </div>
      <Toaster />
    </div>
  );
}
