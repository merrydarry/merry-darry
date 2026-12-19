import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Camera, Check, FileUp, Lock, Plus, Trash2, Wand2, X } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import type { Acc, Fur, Hat, Me, Nose, Profile, RudolphStyle, Scarf, Tone } from '../lib/api'
import { useAuth } from '../lib/auth'
import { shrinkImage } from '../lib/image'
import {
  ACC, AVAILABILITY_CHIPS, BUDGET_OPTIONS, DEFAULT_STYLE, FUR, HAT, HOBBY_CHIPS, MBTI_OPTIONS, NOSE,
  REGION_CHIPS, SCARF, TALK_STYLE_OPTIONS, TONE, VALUE_CHIPS,
} from '../lib/options'
import Modal from '../components/Modal'
import Portrait from '../components/Portrait'
import Rudolph from '../components/Rudolph'
import { Button, Chip, cx, ErrorNote, Field, Input, Pill, Textarea } from '../components/ui'

type Draft = {
  email: string
  nickname: string
  gender: Me['gender']
  seeking: Me['seeking']
  contact: string
  profile: Profile
  rudolphName: string
  style: RudolphStyle
  tone: Tone
}

const EMPTY_PROFILE: Profile = {
  job: '', mbti: '', age: null, region: '', intro: '', hobbies: [], values: [], ideal_type: '',
  dealbreakers: '', christmas_wish: '', availability: [], budget: '', talk_style: '',
}

const SAMPLE: Partial<Draft> = {
  gender: 'male',
  seeking: 'female',
  contact: '카카오톡 ID: rudolph_owner',
  profile: {
    job: 'AI 스타트업 백엔드 개발자',
    mbti: 'ENTP',
    age: 27,
    region: '서울',
    intro:
      '평일엔 카페에서 코딩하고 주말엔 힙합 공연을 보러 다닙니다. 새로운 걸 배우는 걸 좋아해서 요즘은 AI 에이전트에 빠져 있어요. 말이 좀 많은 편인데, 그만큼 잘 들어주려고 노력합니다.',
    hobbies: ['카공', '힙합', '영화', '맛집 탐방', '러닝'],
    values: ['솔직함', '유머', '자기계발', '대화가 잘 통함'],
    ideal_type: '자기 일을 좋아하고, 웃음 코드가 맞는 사람. 영화 보고 나서 한 시간씩 수다 떨 수 있으면 최고예요.',
    dealbreakers: '약속 시간에 연락 없이 늦는 것, 무례한 말투',
    christmas_wish: '크리스마스이브 저녁에 조용한 재즈바나 맛집에서 편하게 대화하고 싶어요.',
    availability: ['12/24 저녁', '12/25 낮', '12/26 저녁'],
    budget: '3~5만원',
    talk_style: '주도하는 편',
  },
}

const STEPS = [
  { key: 'account', label: '채용 공고', title: '먼저, 주인님이 누구신지', sub: '루돌프가 모실 분의 기본 정보입니다.' },
  { key: 'about', label: '주인님 소개', title: '루돌프가 자랑할 거리', sub: '많이 알려 줄수록 루돌프의 영업력이 올라갑니다.' },
  { key: 'wish', label: '이상형 · 조건', title: '누구를 찾아올까요', sub: '이상형과 크리스마스 일정·예산을 알려 주세요.' },
  { key: 'style', label: '출근 복장', title: '주인님의 얼굴이 될 루돌프', sub: '복장과 말투를 정해 주세요.' },
  { key: 'done', label: '채용 완료', title: '브리핑이 도착했습니다', sub: '루돌프가 주인님을 이렇게 파악했습니다.' },
] as const

const LOADING_LINES = ['주인님 자료를 정독하는 중…', '장점은 크게 포장하는 중…', '단점은 살짝 접어 두는 중…', '명함 인쇄 중…']

function draftFrom(me?: Me): Draft {
  return {
    email: me?.email ?? '',
    nickname: me?.nickname ?? '',
    gender: me?.gender ?? 'male',
    seeking: me?.seeking ?? 'female',
    contact: me?.contact ?? '',
    profile: { ...EMPTY_PROFILE, ...(me?.profile ?? {}) },
    rudolphName: me?.rudolph.name ?? '',
    style: { ...DEFAULT_STYLE, ...(me?.rudolph.style ?? {}) },
    tone: me?.rudolph.tone ?? 'formal',
  }
}

/**
 * 루돌프 채용(처음 설정) · 인사 기록 수정을 모달로 진행한다.
 * 단계마다 서버에 저장하므로 창을 닫아도 입력한 단계까지는 남는다.
 */
export default function OnboardingModal({
  mode = 'create',
  initialStep,
  onClose,
  onDone,
}: {
  mode?: 'create' | 'edit'
  initialStep?: number
  onClose: () => void
  /** 완료 화면의 마지막 버튼 */
  onDone: () => void
}) {
  const { me, token, signIn, setMe } = useAuth()
  const [step, setStep] = useState(() => initialStep ?? (mode === 'create' && me && !me.onboarded ? 1 : 0))
  const [draft, setDraft] = useState<Draft>(() => draftFrom(me))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loadingLine, setLoadingLine] = useState(0)
  const hydrated = useRef(!!me)
  const body = useRef<HTMLDivElement>(null)

  // 로그인된 사용자가 새로고침으로 들어온 경우 초안을 서버 값으로 채운다
  useEffect(() => {
    if (me && !hydrated.current) {
      hydrated.current = true
      setDraft(draftFrom(me))
      if (mode === 'create' && !me.onboarded) setStep(1)
    }
  }, [me, mode])

  useEffect(() => {
    body.current?.scrollTo({ top: 0 })
  }, [step])

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }))
  const setProfile = <K extends keyof Profile>(key: K, value: Profile[K]) =>
    setDraft((d) => ({ ...d, profile: { ...d.profile, [key]: value } }))
  const setStyle = <K extends keyof RudolphStyle>(key: K, value: RudolphStyle[K]) =>
    setDraft((d) => ({ ...d, style: { ...d.style, [key]: value } }))

  const rudolphName = draft.rudolphName.trim() || (draft.nickname.trim() ? `${draft.nickname.trim()} 비서` : '이름 없는 루돌프')

  const validate = (): string => {
    if (step === 0) {
      if (!draft.nickname.trim()) return '닉네임을 알려 주세요.'
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) return '이메일 형식을 확인해 주세요.'
      if (!draft.contact.trim()) return '연락처를 적어 주세요. 양쪽이 모두 수락했을 때만 공개됩니다.'
    }
    if (step === 1) {
      if (!me?.photo_url) return '프로필 사진을 올려 주세요. 루돌프가 성사시킨 상대에게만 공개됩니다.'
      if (!draft.profile.job.trim()) return '직업(하는 일)을 알려 주세요.'
      if (draft.profile.hobbies.length === 0 && !draft.profile.intro.trim()) return '취미를 하나 이상 고르거나 자기소개를 적어 주세요.'
    }
    if (step === 2) {
      if (!draft.profile.ideal_type.trim()) return '이상형을 한 줄이라도 적어 주세요.'
      if (draft.profile.availability.length === 0) return '가능한 일정을 하나 이상 골라 주세요.'
    }
    return ''
  }

  const next = async () => {
    const problem = validate()
    if (problem) return setError(problem)
    setError('')
    setBusy(true)
    let briefingStarted = false
    try {
      if (step === 0) {
        if (!token) {
          const res = await api.signup(draft.email.trim(), draft.nickname.trim())
          signIn(res.token, res.me)
          hydrated.current = true
        }
        setMe(await api.updateMe({
          nickname: draft.nickname.trim(), gender: draft.gender, seeking: draft.seeking, contact: draft.contact.trim(),
        }))
        setStep(1)
      } else if (step === 1 || step === 2) {
        setMe(await api.updateMe({ profile: draft.profile }))
        setStep(step + 1)
      } else if (step === 3) {
        setMe(await api.updateMe({ rudolph: { name: rudolphName, style: draft.style, tone: draft.tone } }))
        briefingStarted = true
        setStep(4)
        setLoadingLine(0)
        const ticker = window.setInterval(() => setLoadingLine((i) => (i + 1) % LOADING_LINES.length), 1400)
        try {
          const [updated] = await Promise.all([api.briefing(), new Promise((r) => setTimeout(r, 2600))])
          setMe(updated)
        } finally {
          window.clearInterval(ticker)
        }
      }
    } catch (e) {
      const message = e instanceof ApiError ? e.message : '저장에 실패했습니다. 다시 시도해 주세요.'
      setError(e instanceof ApiError && e.status === 409 ? `${message} 창을 닫고 ‘이미 채용했어요’로 로그인해 주세요.` : message)
      if (briefingStarted) setStep(3)
    } finally {
      setBusy(false)
    }
  }

  const fillSample = () => {
    setDraft((d) => ({
      ...d,
      ...SAMPLE,
      nickname: d.nickname || '동헌',
      profile: { ...(SAMPLE.profile as Profile) },
    }))
    setError('')
  }

  const current = STEPS[step]
  const briefing = me?.rudolph.briefing
  const finishing = step === 4
  const briefingReady = finishing && !!briefing && !busy
  const canSample = (step === 0 || step === 1) && mode === 'create'

  return (
    <Modal
      label={mode === 'edit' ? '내 루돌프 인사 기록 수정' : '루돌프 채용 절차'}
      onClose={onClose}
      align="full"
      dismissable={!busy}
      className="flex h-dvh flex-col sm:h-[min(90dvh,820px)] sm:max-w-[1020px] lg:flex-row"
    >
      {/* ── 좌측 무대: 미리보기 + 진행 단계 (넓은 화면) ───── */}
      <aside
        className="relative hidden w-[292px] shrink-0 flex-col border-r border-white/10 lg:flex"
        style={{ background: 'radial-gradient(280px 220px at 50% 26%, rgba(244,193,82,.2), transparent 70%), linear-gradient(180deg,#182c50,#0b1424)' }}
      >
        <div className="px-6 pt-6">
          <Pill tone="gold">{mode === 'edit' ? '인사 기록 수정' : '루돌프 채용 절차'}</Pill>
        </div>
        <div className="relative flex h-[214px] items-end justify-center">
          <span aria-hidden className="absolute bottom-2 h-5 w-40 rounded-[50%] bg-black/40 blur-md" />
          <div className="relative animate-float">
            <Rudolph style={draft.style} size={188} />
          </div>
        </div>
        <div className="mx-5 mt-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
          <p className="label-mono text-gold">사원증</p>
          <p className="mt-1 truncate text-[17px] font-bold text-snow">{rudolphName}</p>
          <p className="mt-0.5 truncate text-[12.5px] text-frost">
            {draft.nickname.trim() ? `${draft.nickname.trim()} 주인님 전담` : '담당 주인님 미정'} · {TONE[draft.tone].label}
          </p>
        </div>

        <ol className="mt-4 flex-1 space-y-1 px-3">
          {STEPS.slice(0, 4).map((s, i) => {
            const done = i < step || (mode === 'edit' && i !== step)
            const active = i === step
            const reachable = mode === 'edit' ? !finishing : i < step && !finishing
            return (
              <li key={s.key}>
                <button
                  type="button"
                  disabled={!reachable && !active}
                  onClick={() => reachable && (setError(''), setStep(i))}
                  className={cx(
                    'flex w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left transition-colors',
                    active ? 'border-gold/40 bg-gold/10' : 'border-transparent hover:bg-white/5 disabled:hover:bg-transparent',
                  )}
                >
                  <span
                    className={cx(
                      'flex size-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold',
                      active ? 'bg-gold text-ink' : done ? 'bg-pine text-white' : 'bg-white/10 text-frost-dim',
                    )}
                  >
                    {done && !active ? <Check className="size-3.5" /> : i + 1}
                  </span>
                  <span className={cx('whitespace-nowrap text-sm font-semibold', active ? 'text-snow' : done ? 'text-frost' : 'text-frost-dim')}>
                    {s.label}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
        <p className="px-6 pb-5 text-[11.5px] leading-relaxed text-frost-dim">창을 닫아도 입력한 단계까지는 저장됩니다.</p>
      </aside>

      {/* ── 우측: 단계별 폼 ─────────────────────────────── */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex items-start gap-3 px-5 pb-4 pt-5 sm:px-8 sm:pt-7">
          <span className="flex size-12 shrink-0 items-end justify-center overflow-hidden rounded-2xl bg-night-700 ring-1 ring-white/10 lg:hidden">
            <Rudolph style={draft.style} size={46} glow={false} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="label-mono text-gold">
              {finishing ? current.label : `Step ${step + 1} / 4 · ${current.label}`}
            </p>
            <h2 className="mt-1.5 text-[21px] font-bold leading-tight tracking-tight text-snow sm:text-[26px]">
              {finishing && !briefingReady ? `${rudolphName} 출근 준비 중` : current.title}
            </h2>
            <p className="mt-1 text-[13px] text-frost sm:text-sm">{finishing && !briefingReady ? '잠시만 기다려 주세요.' : current.sub}</p>
          </div>
          {canSample && (
            <Button variant="ghost" size="sm" icon={<Wand2 className="size-3.5" />} onClick={fillSample} className="shrink-0">
              <span className="hidden sm:inline">예시로 채우기</span>
              <span className="sm:hidden">예시</span>
            </Button>
          )}
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="닫기"
            className="flex size-9 shrink-0 items-center justify-center rounded-xl text-frost-dim transition-colors hover:bg-white/10 hover:text-snow disabled:opacity-40"
          >
            <X className="size-4.5" />
          </button>
        </header>

        {/* 진행 막대 (좁은 화면) */}
        <div className="flex gap-1.5 px-5 pb-1 sm:px-8 lg:hidden" aria-hidden>
          {STEPS.slice(0, 4).map((s, i) => (
            <span key={s.key} className={cx('h-1 flex-1 rounded-full transition-colors', i < step || finishing ? 'bg-pine-soft' : i === step ? 'bg-gold' : 'bg-white/10')} />
          ))}
        </div>

        <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-white/[0.07] px-5 py-6 sm:px-8">
          {finishing ? (
            <DoneBody me={me} ready={briefingReady} loadingText={LOADING_LINES[loadingLine]} rudolphName={rudolphName} />
          ) : (
            <div className="space-y-6">
              {step === 0 && <StepAccount draft={draft} set={set} locked={!!token} />}
              {step === 1 && <StepAbout draft={draft} setProfile={setProfile} me={me} onMe={setMe} />}
              {step === 2 && <StepWish draft={draft} setProfile={setProfile} />}
              {step === 3 && <StepStyle draft={draft} set={set} setStyle={setStyle} placeholder={rudolphName} />}
            </div>
          )}
        </div>

        <footer className="space-y-3 border-t border-white/[0.07] bg-night-950/50 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-8">
          <ErrorNote>{error}</ErrorNote>
          {finishing ? (
            <div className="flex items-center justify-between gap-3">
              <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => setStep(3)} disabled={!briefingReady}>
                복장 다시 고르기
              </Button>
              <Button size="lg" onClick={onDone} disabled={!briefingReady} className="min-w-44">
                {mode === 'edit' ? '저장 완료' : '마을로 출근시키기'}
                <ArrowRight className="size-4" />
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              {step > 0 ? (
                <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => (setError(''), setStep(step - 1))} disabled={busy}>
                  이전
                </Button>
              ) : (
                <span className="text-[12px] text-frost-dim">1분이면 끝납니다</span>
              )}
              <Button onClick={next} loading={busy} size="lg" className="min-w-36 sm:min-w-40">
                {step === 3 ? (mode === 'edit' ? '저장하고 브리핑 받기' : '채용 확정') : '다음'}
                {!busy && <ArrowRight className="size-4" />}
              </Button>
            </div>
          )}
        </footer>
      </div>
    </Modal>
  )
}

/* ── STEP 0 ─────────────────────────────────────────── */
function StepAccount({
  draft, set, locked,
}: {
  draft: Draft
  set: <K extends keyof Draft>(key: K, value: Draft[K]) => void
  locked: boolean
}) {
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="닉네임" required hint="상대에게 보이는 이름">
          <Input value={draft.nickname} onChange={(e) => set('nickname', e.target.value)} placeholder="동헌" maxLength={12} autoFocus />
        </Field>
        <Field label="이메일" required hint="소개팅 결과 보고가 갑니다">
          <Input
            type="email"
            value={draft.email}
            onChange={(e) => set('email', e.target.value)}
            placeholder="you@example.com"
            disabled={locked}
            autoComplete="email"
            className={locked ? 'opacity-60' : ''}
          />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Group label="나는">
          {(['male', 'female', 'other'] as const).map((g) => (
            <Chip key={g} active={draft.gender === g} onClick={() => set('gender', g)}>
              {{ male: '남성', female: '여성', other: '기타' }[g]}
            </Chip>
          ))}
        </Group>
        <Group label="만나고 싶은 분은">
          {(['female', 'male', 'any'] as const).map((g) => (
            <Chip key={g} active={draft.seeking === g} onClick={() => set('seeking', g)}>
              {{ male: '남성', female: '여성', any: '상관없음' }[g]}
            </Chip>
          ))}
        </Group>
      </div>
      <Field label="연락처" required hint="양쪽이 모두 수락해야 공개">
        <Input
          value={draft.contact}
          onChange={(e) => set('contact', e.target.value)}
          placeholder="카카오톡 ID, 인스타그램, 전화번호 중 편한 것"
          maxLength={80}
        />
      </Field>
    </>
  )
}

/* ── STEP 1 ─────────────────────────────────────────── */
function StepAbout({
  draft, setProfile, me, onMe,
}: {
  draft: Draft
  setProfile: <K extends keyof Profile>(key: K, value: Profile[K]) => void
  me?: Me
  onMe: (me: Me) => void
}) {
  const p = draft.profile
  return (
    <>
      <PhotoField me={me} onMe={onMe} />

      <div className="grid gap-5 sm:grid-cols-[1fr_120px]">
        <Field label="하는 일" required>
          <Input value={p.job} onChange={(e) => setProfile('job', e.target.value)} placeholder="AI 스타트업 백엔드 개발자" maxLength={60} />
        </Field>
        <Field label="나이">
          <Input
            type="number"
            inputMode="numeric"
            min={19}
            max={99}
            value={p.age ?? ''}
            onChange={(e) => setProfile('age', e.target.value ? Number(e.target.value) : null)}
            placeholder="27"
          />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Group label="사는 곳">
          {REGION_CHIPS.map((r) => (
            <Chip key={r} active={p.region === r} onClick={() => setProfile('region', p.region === r ? '' : r)}>
              {r}
            </Chip>
          ))}
        </Group>
        <Field label="MBTI" hint="몰라도 괜찮아요">
          <select
            value={p.mbti}
            onChange={(e) => setProfile('mbti', e.target.value)}
            className="h-12 w-full appearance-none rounded-2xl border border-white/10 bg-night-900/70 px-4 text-[15px] text-snow focus:border-gold/70 focus:outline-none focus:ring-4 focus:ring-gold/10"
          >
            <option value="">선택 안 함</option>
            {MBTI_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <ChipPicker label="취미 · 관심사" options={HOBBY_CHIPS} value={p.hobbies} onChange={(v) => setProfile('hobbies', v)} max={8} />
      <ChipPicker label="중요하게 생각하는 가치" options={VALUE_CHIPS} value={p.values} onChange={(v) => setProfile('values', v)} max={6} />

      <Field label="자기소개" hint="말투 그대로 편하게">
        <Textarea
          value={p.intro}
          onChange={(e) => setProfile('intro', e.target.value)}
          placeholder="평일엔 뭘 하고 주말엔 뭘 하는지, 요즘 빠져 있는 것, 친구들이 말하는 내 성격…"
          maxLength={1200}
        />
      </Field>

      <Documents me={me} onMe={onMe} />
    </>
  )
}

/* ── STEP 2 ─────────────────────────────────────────── */
function StepWish({
  draft, setProfile,
}: {
  draft: Draft
  setProfile: <K extends keyof Profile>(key: K, value: Profile[K]) => void
}) {
  const p = draft.profile
  const toggle = (v: string) =>
    setProfile('availability', p.availability.includes(v) ? p.availability.filter((x) => x !== v) : [...p.availability, v])
  return (
    <>
      <Field label="이상형" required hint="외모보다 ‘어떤 사람’인지">
        <Textarea
          value={p.ideal_type}
          onChange={(e) => setProfile('ideal_type', e.target.value)}
          placeholder="자기 일을 좋아하고 웃음 코드가 맞는 사람. 영화 보고 한 시간씩 수다 떨 수 있으면 최고."
          maxLength={600}
          className="min-h-24"
        />
      </Field>
      <Field label="이것만은 안 돼요" hint="루돌프가 미리 걸러 드립니다">
        <Input value={p.dealbreakers} onChange={(e) => setProfile('dealbreakers', e.target.value)} placeholder="연락 없이 늦는 것, 무례한 말투" maxLength={200} />
      </Field>
      <Field label="크리스마스에 하고 싶은 것">
        <Input
          value={p.christmas_wish}
          onChange={(e) => setProfile('christmas_wish', e.target.value)}
          placeholder="조용한 재즈바에서 편하게 대화하기"
          maxLength={200}
        />
      </Field>
      <Group label="가능한 일정" required>
        {AVAILABILITY_CHIPS.map((a) => (
          <Chip key={a.value} active={p.availability.includes(a.value)} onClick={() => toggle(a.value)}>
            {a.label}
          </Chip>
        ))}
      </Group>
      <div className="grid gap-5 sm:grid-cols-2">
        <Group label="1인 예산">
          {BUDGET_OPTIONS.map((b) => (
            <Chip key={b} active={p.budget === b} onClick={() => setProfile('budget', p.budget === b ? '' : b)}>
              {b}
            </Chip>
          ))}
        </Group>
        <Group label="대화 스타일">
          {TALK_STYLE_OPTIONS.map((t) => (
            <Chip key={t} active={p.talk_style === t} onClick={() => setProfile('talk_style', p.talk_style === t ? '' : t)}>
              {t}
            </Chip>
          ))}
        </Group>
      </div>
    </>
  )
}

/* ── STEP 3 ─────────────────────────────────────────── */
function StepStyle({
  draft, set, setStyle, placeholder,
}: {
  draft: Draft
  set: <K extends keyof Draft>(key: K, value: Draft[K]) => void
  setStyle: <K extends keyof RudolphStyle>(key: K, value: RudolphStyle[K]) => void
  placeholder: string
}) {
  const s = draft.style
  return (
    <>
      <Field label="루돌프 이름" hint="비워 두면 ‘닉네임 비서’">
        <Input value={draft.rudolphName} onChange={(e) => set('rudolphName', e.target.value)} placeholder={placeholder} maxLength={14} />
      </Field>

      <div className="grid gap-6 sm:grid-cols-2">
        <Group label="털 색">
          {(Object.keys(FUR) as Fur[]).map((k) => (
            <Swatch key={k} color={FUR[k].base} label={FUR[k].label} active={s.fur === k} onClick={() => setStyle('fur', k)} />
          ))}
        </Group>
        <Group label="코 색">
          {(Object.keys(NOSE) as Nose[]).map((k) => (
            <Swatch key={k} color={NOSE[k].color} label={NOSE[k].label} active={s.nose === k} onClick={() => setStyle('nose', k)} glow />
          ))}
        </Group>
      </div>

      <PartPicker label="모자" options={HAT} value={s.hat} base={s} part="hat" onChange={(v) => setStyle('hat', v as Hat)} />
      <PartPicker label="목도리 · 넥타이" options={SCARF} value={s.scarf} base={s} part="scarf" onChange={(v) => setStyle('scarf', v as Scarf)} />
      <PartPicker label="액세서리" options={ACC} value={s.acc} base={s} part="acc" onChange={(v) => setStyle('acc', v as Acc)} />

      <div>
        <p className="mb-2.5 text-sm font-semibold text-snow">말투</p>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {(Object.keys(TONE) as Tone[]).map((k) => {
            const active = draft.tone === k
            return (
              <button
                key={k}
                type="button"
                onClick={() => set('tone', k)}
                aria-pressed={active}
                className={cx(
                  'rounded-2xl border p-4 text-left transition-all',
                  active ? 'border-gold/60 bg-gold/10 shadow-[0_10px_30px_-18px_rgba(244,193,82,.9)]' : 'border-white/10 bg-white/[0.03] hover:border-white/25',
                )}
              >
                <span className="flex items-center justify-between">
                  <span className="text-[15px] font-bold text-snow">{TONE[k].label}</span>
                  <span className={cx('flex size-5 items-center justify-center rounded-full border', active ? 'border-gold bg-gold text-ink' : 'border-white/20')}>
                    {active && <Check className="size-3" />}
                  </span>
                </span>
                <span className="mt-1 block text-[13px] leading-relaxed text-frost">{TONE[k].desc}</span>
                <span className="mt-2 block font-serif text-[13px] text-gold/90">{TONE[k].sample}</span>
              </button>
            )
          })}
        </div>
      </div>
    </>
  )
}

/* ── 완료 화면 ──────────────────────────────────────── */
function DoneBody({ me, ready, loadingText, rudolphName }: { me?: Me; ready: boolean; loadingText: string; rudolphName: string }) {
  const b = me?.rudolph.briefing
  if (!ready || !b) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center text-center">
        <div className="animate-float">
          <Rudolph style={me?.rudolph.style} size={150} talking />
        </div>
        <p key={loadingText} className="mt-6 animate-rise text-sm text-frost">
          {loadingText}
        </p>
        <div className="skeleton mt-6 h-2 w-56" />
      </div>
    )
  }
  return (
    <div className="paper relative animate-rise overflow-hidden rounded-[24px] p-5 sm:p-7">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <div className="stamp animate-stamp flex size-[84px] flex-col items-center justify-center sm:size-24">
          <span className="text-[24px] leading-none sm:text-[26px]">채용</span>
          <span className="mt-1 font-mono text-[9px] tracking-widest">HIRED</span>
        </div>
      </div>
      <p className="label-mono text-nose">주인님 브리핑 · 대외비</p>
      <h3 className="mt-2 max-w-[72%] font-serif text-[21px] font-bold leading-snug text-ink sm:text-[26px]">“{b.one_liner}”</h3>
      <p className="mt-2 max-w-[72%] text-[13px] leading-relaxed text-ink-soft">
        {rudolphName}가 주인님이 입력한 내용만으로 정리했습니다. 적지 않은 내용은 지어내지 않습니다.
      </p>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <div>
          <p className="mb-2.5 text-[13px] font-bold text-pine">영업 포인트</p>
          <ul className="space-y-2">
            {b.selling_points.map((t, i) => (
              <li key={i} className="flex gap-2.5 text-[14px] leading-relaxed text-ink">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-pine text-[11px] font-bold text-white">{i + 1}</span>
                {t}
              </li>
            ))}
          </ul>
          {b.selling_points.length === 0 && (
            <p className="text-[13px] leading-relaxed text-ink-soft">아직 정리할 내용이 없습니다. 프로필에 직업·취미·가치관을 적으면 여기에 실립니다.</p>
          )}
        </div>
        <div>
          <p className="mb-2.5 text-[13px] font-bold text-nose">주의사항</p>
          <ul className="space-y-2">
            {b.cautions.map((t, i) => (
              <li key={i} className="flex gap-2.5 text-[14px] leading-relaxed text-ink">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-nose text-[11px] font-bold text-white">!</span>
                {t}
              </li>
            ))}
          </ul>
          {b.cautions.length === 0 && (
            <p className="text-[13px] leading-relaxed text-ink-soft">직접 알려 주신 주의사항이 없습니다. 딜브레이커나 대화 스타일을 적으면 여기에 실립니다.</p>
          )}
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-ink/10 bg-white/70 p-4">
        <p className="label-mono text-ink-soft">첫 멘트 초안</p>
        <p className="mt-2 font-serif text-[15px] leading-relaxed text-ink">{b.pitch}</p>
      </div>
    </div>
  )
}

/* ── 프로필 사진 (필수) ─────────────────────────────── */
export function PhotoField({ me, onMe }: { me?: Me; onMe: (me: Me) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)

  const upload = async (file?: File | null) => {
    if (!file) return
    setError('')
    if (!file.type.startsWith('image/')) return setError('사진 파일만 올릴 수 있습니다.')
    if (file.size > 15 * 1024 * 1024) return setError('15MB 이하 사진만 올릴 수 있습니다.')
    setBusy(true)
    try {
      const blob = await shrinkImage(file)
      onMe(await api.uploadPhoto(blob))
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : '사진을 올리지 못했습니다.')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const has = !!me?.photo_url
  return (
    <div>
      <p className="mb-2.5 text-sm font-semibold text-snow">
        프로필 사진<span className="ml-1 text-nose-soft">*</span>
      </p>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          upload(e.dataTransfer.files?.[0])
        }}
        className={cx(
          'flex items-center gap-4 rounded-2xl border p-3.5 transition-colors sm:gap-5 sm:p-4',
          over ? 'border-gold bg-gold/10' : has ? 'border-white/10 bg-white/[0.03]' : 'border-dashed border-gold/50 bg-gold/[0.06]',
        )}
      >
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          aria-label={has ? '사진 바꾸기' : '사진 올리기'}
          className="group relative flex h-[116px] w-[92px] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-night-700 ring-1 ring-white/15"
        >
          {has ? (
            <Portrait url={me?.photo_url} seed={me?.id ?? 'me'} name={me?.nickname} />
          ) : (
            !busy && <Camera className="size-7 text-gold" />
          )}
          <span
            className={cx(
              'absolute inset-0 flex items-center justify-center bg-night-950/60 text-[12px] font-semibold text-snow transition-opacity',
              busy ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
            )}
          >
            {busy ? '올리는 중…' : has ? '바꾸기' : '올리기'}
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[14.5px] font-semibold text-snow">{has ? '사진이 등록되었습니다' : '얼굴이 보이는 사진 한 장을 올려 주세요'}</p>
          <p className="mt-1 flex items-start gap-1.5 text-[12.5px] leading-relaxed text-frost">
            <Lock className="mt-0.5 size-3.5 shrink-0 text-gold" />
            마을에는 루돌프만 보입니다. 사진은 두 루돌프가 성사시킨 상대에게만 공개됩니다.
          </p>
          <div className="mt-3">
            <Button size="sm" variant={has ? 'ghost' : 'gold'} icon={<Camera className="size-3.5" />} onClick={() => input.current?.click()} loading={busy}>
              {has ? '사진 바꾸기' : '사진 올리기'}
            </Button>
          </div>
        </div>
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden data-testid="photo-input" onChange={(e) => upload(e.target.files?.[0])} />
      {error && (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </div>
  )
}

/* ── 작은 부품들 ────────────────────────────────────── */
function Group({ label, children, required }: { label: string; children: ReactNode; required?: boolean }) {
  return (
    <div>
      <p className="mb-2.5 text-sm font-semibold text-snow">
        {label}
        {required && <span className="ml-1 text-nose-soft">*</span>}
      </p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}

function ChipPicker({
  label, options, value, onChange, max,
}: {
  label: string
  options: string[]
  value: string[]
  onChange: (v: string[]) => void
  max: number
}) {
  const [custom, setCustom] = useState('')
  const all = useMemo(() => [...options, ...value.filter((v) => !options.includes(v))], [options, value])
  const toggle = (v: string) => {
    if (value.includes(v)) onChange(value.filter((x) => x !== v))
    else if (value.length < max) onChange([...value, v])
  }
  const add = () => {
    const v = custom.trim()
    if (!v) return
    if (!value.includes(v) && value.length < max) onChange([...value, v])
    setCustom('')
  }
  return (
    <div>
      <p className="mb-2.5 flex items-baseline justify-between text-sm font-semibold text-snow">
        {label}
        <span className="text-xs font-normal text-frost-dim">
          {value.length} / {max}
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        {all.map((o) => (
          <Chip key={o} active={value.includes(o)} onClick={() => toggle(o)}>
            {o}
          </Chip>
        ))}
        <span className="inline-flex h-9 items-center rounded-full border border-dashed border-white/20 pl-3 pr-1">
          <input
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add()
              }
            }}
            placeholder="직접 입력"
            maxLength={14}
            className="w-20 bg-transparent text-[13px] text-snow placeholder:text-frost-dim focus:outline-none"
          />
          <button type="button" onClick={add} aria-label="추가" className="flex size-7 items-center justify-center rounded-full text-frost hover:bg-white/10">
            <Plus className="size-3.5" />
          </button>
        </span>
      </div>
    </div>
  )
}

function Swatch({ color, label, active, onClick, glow }: { color: string; label: string; active: boolean; onClick: () => void; glow?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      title={label}
      className={cx(
        'relative flex size-11 items-center justify-center rounded-full border-2 transition-transform active:scale-95',
        active ? 'scale-105 border-gold' : 'border-transparent hover:border-white/30',
      )}
    >
      <span
        className="size-8 rounded-full ring-1 ring-black/20"
        style={{ background: color, boxShadow: glow && active ? `0 0 16px 2px ${color}` : undefined }}
      />
    </button>
  )
}

function PartPicker<T extends string>({
  label, options, value, onChange, base, part,
}: {
  label: string
  options: Record<T, string>
  value: T
  onChange: (v: T) => void
  base: RudolphStyle
  part: 'hat' | 'scarf' | 'acc'
}) {
  return (
    <div>
      <p className="mb-2.5 text-sm font-semibold text-snow">{label}</p>
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {(Object.keys(options) as T[]).map((k) => {
          const active = value === k
          return (
            <button
              key={k}
              type="button"
              onClick={() => onChange(k)}
              aria-pressed={active}
              className={cx(
                'flex w-[84px] shrink-0 flex-col items-center gap-1 rounded-2xl border px-1 pb-2 pt-1.5 transition-all',
                active ? 'border-gold/60 bg-gold/10' : 'border-white/10 bg-white/[0.03] hover:border-white/25',
              )}
            >
              <Rudolph style={{ ...base, [part]: k }} size={62} glow={false} />
              <span className={cx('text-[11.5px] font-semibold', active ? 'text-gold' : 'text-frost')}>{options[k]}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Documents({ me, onMe }: { me?: Me; onMe: (me: Me) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)

  const upload = async (file?: File | null) => {
    if (!file) return
    setError('')
    if (file.size > 4 * 1024 * 1024) return setError('4MB 이하 파일만 올릴 수 있습니다.')
    setBusy(true)
    try {
      onMe(await api.uploadDocument(file))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '업로드에 실패했습니다.')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }
  const remove = async (id: string) => {
    try {
      onMe(await api.deleteDocument(id))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '삭제에 실패했습니다.')
    }
  }

  return (
    <div>
      <p className="mb-2.5 flex items-baseline justify-between text-sm font-semibold text-snow">
        참고 자료 <span className="text-xs font-normal text-frost-dim">포트폴리오 · 자기소개서 · 블로그 글 (PDF, TXT, MD)</span>
      </p>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          upload(e.dataTransfer.files?.[0])
        }}
        disabled={busy}
        className={cx(
          'flex w-full items-center gap-4 rounded-2xl border border-dashed px-4 py-4 text-left transition-colors',
          over ? 'border-gold bg-gold/10' : 'border-white/20 bg-white/[0.03] hover:border-white/40',
        )}
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/[0.07] text-gold">
          <FileUp className={cx('size-5', busy && 'animate-bounce')} />
        </span>
        <span>
          <span className="block text-sm font-semibold text-snow">{busy ? '루돌프가 읽는 중…' : '파일을 끌어다 놓거나 눌러서 올리기'}</span>
          <span className="mt-0.5 block text-[12.5px] text-frost-dim">문서를 잘게 나눠 벡터로 기억해 두고, 소개팅 중 필요한 대목을 꺼내 씁니다.</span>
        </span>
      </button>
      <input ref={input} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown" hidden onChange={(e) => upload(e.target.files?.[0])} />

      {!!me?.documents.length && (
        <ul className="mt-3 space-y-2">
          {me.documents.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5">
              <span className="min-w-0">
                <span className="block truncate text-[13.5px] font-semibold text-snow">{d.filename}</span>
                <span className="text-[12px] text-frost-dim">
                  기억 조각 {d.chunks}개 · {d.chars.toLocaleString()}자
                </span>
              </span>
              <button type="button" onClick={() => remove(d.id)} aria-label={`${d.filename} 삭제`} className="rounded-lg p-2 text-frost-dim hover:bg-white/10 hover:text-nose-soft">
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </div>
  )
}
