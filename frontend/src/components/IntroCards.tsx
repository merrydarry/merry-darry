import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Camera, Check, FilePlus2, FileText, FileUp, Lightbulb, PencilLine, Plus, RotateCcw, Sparkles, Trash2, X } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import type { DocumentInfo, IntroCard, Me } from '../lib/api'
import { useAuth } from '../lib/auth'
import { shrinkImage } from '../lib/image'
import {
  CARD_TITLE_EXAMPLES, HOBBY_EXAMPLES, HOBBY_PLACEHOLDER, INTRO_EXAMPLES, MAX_CARD_DOCUMENTS, MAX_CARDS, MAX_DOCUMENTS,
  VALUE_EXAMPLES, VALUE_PLACEHOLDER,
} from '../lib/options'
import Modal from './Modal'
import Portrait from './Portrait'
import { TagInput } from './ProfileInputs'
import { Button, cx, ErrorNote, Field, Input, Textarea } from './ui'

const messageOf = (e: unknown, fallback: string) => (e instanceof ApiError || e instanceof Error ? e.message : fallback)

/** 소개서 이름 뒤에 붙이는 말 ('러닝 모임용' → '러닝 모임용 소개서') */
export const cardLabel = (title: string) => (title.endsWith('소개서') ? title : `${title} 소개서`)

/* ── 소개서 한 장의 요약 줄 ─────────────────────────── */

function CardSummary({ card, me, tone }: { card: IntroCard; me: Me; tone: 'dark' | 'paper' }) {
  const paper = tone === 'paper'
  const points = [...card.hobbies, ...card.values]
  // 기본 소개서는 프로필과 같은 소개서라 공통 자료가 곧 이 소개서의 자료
  const attached = card.is_default ? me.documents.length : card.documents.length
  return (
    <>
      <span className={cx('h-[68px] w-[54px] shrink-0 overflow-hidden rounded-xl ring-1', paper ? 'bg-cream ring-border' : 'bg-cream ring-border')}>
        <Portrait url={card.photo_url} seed={`${me.id}-${card.id}`} gender={me.gender} name={me.nickname} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className={cx('truncate text-[14.5px] font-bold', paper ? 'text-foreground' : 'text-foreground')}>{card.title}</span>
          {card.is_default && (
            <span className={cx('shrink-0 rounded-full px-1.5 py-px text-[10.5px] font-bold', paper ? 'bg-muted text-muted-foreground' : 'bg-muted text-muted-foreground')}>
              기본
            </span>
          )}
        </span>
        <span className={cx('mt-0.5 line-clamp-2 text-[12.5px] leading-snug', paper ? 'text-muted-foreground' : 'text-muted-foreground')}>
          {card.intro || '소개 문구 없음'}
        </span>
        {points.length > 0 && (
          <span className={cx('mt-1 block truncate text-[11.5px]', paper ? 'text-subtle' : 'text-subtle')}>
            {points.slice(0, 4).map((p) => `#${p}`).join(' ')}
            {points.length > 4 && ` +${points.length - 4}`}
          </span>
        )}
        {attached > 0 && (
          <span className={cx('mt-1 flex items-center gap-1 text-[11.5px]', paper ? 'text-subtle' : 'text-subtle')}>
            <FileText className="size-3 shrink-0" />
            {card.is_default ? '공통 자료' : '자료'} {attached}건
          </span>
        )}
      </span>
    </>
  )
}

/* ── 목록 (내 루돌프 화면) ──────────────────────────── */

/** 자기소개서 관리: 목록에서 한 장을 눌러 고치고, '추가'로 목적별 소개서를 더 만듦 */
export function IntroCardsPanel({ footer }: { footer?: ReactNode }) {
  const { me } = useAuth()
  const [editing, setEditing] = useState<IntroCard | 'new' | null>(null)
  if (!me) return null
  const cards = me.cards
  const full = cards.length >= MAX_CARDS

  return (
    <div className="paper overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between bg-foreground px-5 py-2.5">
        <p className="label-mono text-white">자기소개서 · {cards.length}장</p>
        <span className="tabular-nums text-[10px] text-white">
          {cards.length} / {MAX_CARDS}
        </span>
      </div>
      <div className="p-5">
        <p className="text-[12.5px] leading-relaxed text-muted-foreground">
          목적에 따라 소개서를 여러 장 만들어 두고, 출근이나 모임 참여 때 한 장을 골라 들려 보냅니다. 이름·나이·직업은 모든 소개서가 함께 씁니다.
        </p>

        {cards.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-border px-4 py-5 text-center text-[13px] leading-relaxed text-muted-foreground">
            루돌프 채용을 마치면 온보딩 답변으로 첫 소개서가 만들어집니다.
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {cards.map((card) => (
              <li key={card.id}>
                <button
                  type="button"
                  onClick={() => setEditing(card)}
                  aria-label={`${cardLabel(card.title)} 고치기`}
                  className="group flex w-full items-center gap-3 rounded-2xl border border-border bg-muted p-2.5 text-left transition-colors hover:border-border hover:bg-white"
                >
                  <CardSummary card={card} me={me} tone="paper" />
                  <PencilLine className="size-4 shrink-0 text-subtle transition-colors group-hover:text-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            variant="paper"
            size="sm"
            icon={<FilePlus2 className="size-3.5" />}
            onClick={() => setEditing('new')}
            disabled={full || !me.onboarded}
          >
            자기소개서 추가
          </Button>
          {full && <span className="text-[11.5px] text-muted-foreground">최대 {MAX_CARDS}장까지 만들 수 있어요</span>}
        </div>
        <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">말로 시키셔도 됩니다. “러닝 모임용 소개서 만들어줘”</p>
        {footer}
      </div>

      {editing && <CardEditor card={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

/* ── 만들기 · 고치기 ────────────────────────────────── */

/**
 * - card가 없으면 새 소개서
 * - 새 소개서의 사진은 저장할 때 함께 올림, 기존 소개서의 사진은 고르는 즉시 교체
 * - 사진을 따로 올리지 않은 소개서는 기본(프로필) 사진 사용
 */
export function CardEditor({
  card: initial, onClose, onSaved,
}: {
  card?: IntroCard
  onClose: () => void
  /** 저장이 끝난 뒤 (만들었거나 고친 소개서의 id) */
  onSaved?: (cardId: string) => void
}) {
  const { me, setMe } = useAuth()
  // 새 소개서를 만들었지만 자료 일부를 올리지 못한 경우: 창을 닫지 않고 방금 만든 소개서를 이어서 고침
  const [created, setCreated] = useState<IntroCard>()
  const card = initial ?? created
  /** 새 소개서에 함께 올릴 자료 (소개서를 만든 직후 올림) */
  const [staged, setStaged] = useState<File[]>([])
  const [title, setTitle] = useState(card?.title ?? '')
  const [intro, setIntro] = useState(card?.intro ?? '')
  const [hobbies, setHobbies] = useState<string[]>(card?.hobbies ?? [])
  const [values, setValues] = useState<string[]>(card?.values ?? [])
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [busy, setBusy] = useState<'' | 'save' | 'photo' | 'delete' | 'doc'>('')
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo])
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  // 사진을 바꾸면 me가 갱신되므로, 화면에 보일 사진은 항상 최신 me에서 찾음
  const live = card ? me?.cards.find((c) => c.id === card.id) ?? card : undefined
  const photoUrl = preview ?? live?.photo_url ?? me?.photo_url ?? null
  const usesBase = !live?.is_default && !preview && !(live?.own_photo ?? false)
  const isNew = !card

  const pickPhoto = async (file?: File | null) => {
    if (!file) return
    setError('')
    if (!file.type.startsWith('image/')) return setError('사진 파일만 올릴 수 있습니다.')
    if (file.size > 15 * 1024 * 1024) return setError('15MB 이하 사진만 올릴 수 있습니다.')
    setBusy('photo')
    try {
      const blob = await shrinkImage(file)
      if (card) setMe(await api.uploadCardPhoto(card.id, blob))
      else setPhoto(blob)
    } catch (e) {
      setError(messageOf(e, '사진을 올리지 못했습니다.'))
    } finally {
      setBusy('')
      if (input.current) input.current.value = ''
    }
  }

  const resetPhoto = async () => {
    setError('')
    if (!card) return setPhoto(null)
    setBusy('photo')
    try {
      setMe(await api.deleteCardPhoto(card.id))
    } catch (e) {
      setError(messageOf(e, '사진을 되돌리지 못했습니다.'))
    } finally {
      setBusy('')
    }
  }

  const docs: DocumentInfo[] = live ? (live.is_default ? me?.documents ?? [] : live.documents) : []
  const docLimit = live?.is_default ? MAX_DOCUMENTS : MAX_CARD_DOCUMENTS

  const addDocument = async (file?: File | null) => {
    if (!file) return
    setError('')
    if (!/\.(pdf|txt|md|markdown)$/i.test(file.name)) return setError('PDF, TXT, MD 파일만 올릴 수 있습니다.')
    if (file.size > 4 * 1024 * 1024) return setError('4MB 이하 파일만 올릴 수 있습니다.')
    if (docs.length + staged.length >= docLimit) return setError(`자료는 최대 ${docLimit}개까지 올릴 수 있습니다.`)
    if (!card) return setStaged((files) => [...files, file])
    setBusy('doc')
    try {
      setMe(await api.uploadCardDocument(card.id, file))
    } catch (e) {
      setError(messageOf(e, '자료를 올리지 못했습니다.'))
    } finally {
      setBusy('')
    }
  }

  const removeDocument = async (id: string) => {
    setError('')
    setBusy('doc')
    try {
      setMe(await api.deleteDocument(id))
    } catch (e) {
      setError(messageOf(e, '자료를 지우지 못했습니다.'))
    } finally {
      setBusy('')
    }
  }

  const save = async () => {
    const name = title.trim()
    if (!name) return setError('소개서 이름을 적어 주세요. 예: 러닝 모임용')
    if (!intro.trim() && hobbies.length === 0) return setError('소개 문구를 적거나, 강조할 취미를 하나 이상 넣어 주세요.')
    setError('')
    setBusy('save')
    try {
      const body = { title: name, intro: intro.trim(), hobbies, values }
      let next = card ? await api.updateCard(card.id, body) : await api.createCard(body)
      const saved = card ? next.cards.find((c) => c.id === card.id) : next.cards.find((c) => c.title === name)
      if (!card && saved && photo) {
        try {
          next = await api.uploadCardPhoto(saved.id, photo)
        } catch {
          /* 소개서는 만들어졌으므로 사진만 나중에 다시 올리면 됨 */
        }
      }
      // 새 소개서에 골라 둔 자료를 차례로 올림 (실패한 파일은 남겨 두고 이유를 안내)
      const failed: File[] = []
      let reason = ''
      if (!card && saved) {
        for (const file of staged) {
          try {
            next = await api.uploadCardDocument(saved.id, file)
          } catch (e) {
            failed.push(file)
            reason = messageOf(e, '자료를 올리지 못했습니다.')
          }
        }
      }
      setMe(next)
      if (saved) onSaved?.(saved.id)
      if (failed.length && saved) {
        setCreated(next.cards.find((c) => c.id === saved.id) ?? saved)
        setStaged([])
        setPhoto(null)
        setError(`소개서는 만들었습니다. 다만 ‘${failed.map((f) => f.name).join(', ')}’은(는) 올리지 못했습니다. ${reason}`)
        setBusy('')
        return
      }
      onClose()
    } catch (e) {
      setError(messageOf(e, '저장하지 못했습니다.'))
      setBusy('')
    }
  }

  const remove = async () => {
    if (!card) return
    setError('')
    setBusy('delete')
    try {
      setMe(await api.deleteCard(card.id))
      onClose()
    } catch (e) {
      setError(messageOf(e, '지우지 못했습니다.'))
      setBusy('')
    }
  }

  return (
    <Modal label={isNew ? '자기소개서 추가' : '자기소개서 고치기'} onClose={onClose} dismissable={!busy} className="flex max-h-[94dvh] flex-col sm:max-w-[600px]">
      <header className="flex items-start gap-3 px-5 pb-4 pt-5 sm:px-7 sm:pt-6">
        <div className="min-w-0 flex-1">
          <p className="label-mono text-brand-ink">{isNew ? '자기소개서 추가' : live?.is_default ? '기본 소개서' : '자기소개서'}</p>
          <h2 className="mt-1.5 text-[21px] font-bold leading-tight tracking-tight text-foreground">
            {isNew ? '어떤 자리에 쓸 소개서인가요' : cardLabel(card.title)}
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
            {live?.is_default
              ? '온보딩 답변으로 만든 첫 소개서입니다. 여기서 고치면 프로필의 자기소개·취미·가치관도 함께 바뀝니다.'
              : '소개 문구, 강조할 점, 사진만 이 소개서에 담깁니다. 이름·나이·직업은 그대로 함께 씁니다.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={!!busy}
          aria-label="닫기"
          className="flex size-9 shrink-0 items-center justify-center rounded-xl text-subtle transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          <X className="size-4.5" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain border-t border-border px-5 py-6 sm:px-7">
        <div>
          <Field label="소개서 이름" required hint="나만 보는 이름이에요">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="러닝 모임용" maxLength={20} />
          </Field>
          {isNew && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="mr-0.5 text-[12px] font-semibold text-subtle">예시</span>
              {CARD_TITLE_EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => setTitle(example)}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-border px-2.5 text-[12.5px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-brand-ink"
                >
                  <Plus className="size-3" />
                  {example}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <p className="mb-2.5 text-sm font-semibold text-foreground">사진</p>
          <div className="flex items-center gap-4 rounded-2xl border border-border bg-muted p-3.5">
            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={!!busy}
              aria-label="소개서 사진 바꾸기"
              className="group relative h-[104px] w-[82px] shrink-0 overflow-hidden rounded-2xl bg-cream ring-1 ring-border"
            >
              <Portrait url={photoUrl} seed={me?.id ?? 'me'} gender={me?.gender} name={me?.nickname} />
              <span
                className={cx(
                  'absolute inset-0 flex items-center justify-center bg-muted text-[12px] font-semibold text-foreground transition-opacity',
                  busy === 'photo' ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
                )}
              >
                {busy === 'photo' ? '올리는 중…' : '바꾸기'}
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-semibold text-foreground">
                {live?.is_default ? '프로필 사진과 같은 사진입니다' : usesBase ? '지금은 기본 사진을 쓰고 있어요' : '이 소개서만의 사진'}
              </p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                {live?.is_default
                  ? '바꾸면 프로필 사진이 바뀝니다.'
                  : '이 소개서를 들고 간 자리에서는 이 사진이 보입니다. 러닝 모임이라면 달리는 사진처럼요.'}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Button size="sm" variant="ghost" icon={<Camera className="size-3.5" />} onClick={() => input.current?.click()} loading={busy === 'photo'} disabled={!!busy}>
                  사진 {usesBase ? '따로 올리기' : '바꾸기'}
                </Button>
                {!live?.is_default && !usesBase && (
                  <Button size="sm" variant="ghost" icon={<RotateCcw className="size-3.5" />} onClick={resetPhoto} disabled={!!busy}>
                    기본 사진으로
                  </Button>
                )}
              </div>
            </div>
          </div>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pickPhoto(e.target.files?.[0])} />
        </div>

        <div>
          <Field label="소개 문구" hint="이 자리에서 나를 소개하는 말">
            <Textarea
              value={intro}
              onChange={(e) => setIntro(e.target.value)}
              placeholder={`예) ${INTRO_EXAMPLES[0]}`}
              maxLength={1200}
            />
          </Field>
          <p className="mt-2 flex items-start gap-1.5 text-[12.5px] leading-relaxed text-subtle">
            <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-brand-ink" />
            이 소개서를 들고 간 자리에서는 루돌프가 여기 적힌 내용으로만 주인님을 소개합니다.
          </p>
        </div>

        <TagInput
          label="강조할 취미 · 관심사"
          value={hobbies}
          onChange={setHobbies}
          max={8}
          placeholder={HOBBY_PLACEHOLDER}
          examples={[...(me?.profile.hobbies ?? []), ...HOBBY_EXAMPLES].filter((x, i, all) => all.indexOf(x) === i).slice(0, 10)}
          hint="이 자리에서 앞세우고 싶은 것만 골라 적어 주세요."
        />
        <TagInput
          label="강조할 가치관"
          value={values}
          onChange={setValues}
          max={6}
          placeholder={VALUE_PLACEHOLDER}
          examples={[...(me?.profile.values ?? []), ...VALUE_EXAMPLES].filter((x, i, all) => all.indexOf(x) === i).slice(0, 8)}
          hint="비워 두어도 괜찮아요."
        />

        <CardDocuments
          isDefault={!!live?.is_default}
          shared={live?.is_default ? 0 : me?.documents.length ?? 0}
          docs={docs}
          staged={staged}
          limit={docLimit}
          busy={busy === 'doc'}
          disabled={!!busy}
          onAdd={addDocument}
          onRemove={removeDocument}
          onUnstage={(index) => setStaged((files) => files.filter((_, i) => i !== index))}
        />
      </div>

      <footer className="space-y-3 border-t border-border bg-muted px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-7">
        <ErrorNote>{error}</ErrorNote>
        {confirmDelete ? (
          <div className="flex items-center justify-between gap-3">
            <p className="text-[13px] text-muted-foreground">이 소개서를 지울까요? 되돌릴 수 없습니다.</p>
            <div className="flex shrink-0 gap-2">
              <Button variant="ghost" onClick={() => setConfirmDelete(false)} disabled={!!busy}>
                취소
              </Button>
              <Button onClick={remove} loading={busy === 'delete'} disabled={!!busy}>
                지우기
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            {card && !card.is_default ? (
              <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)} disabled={!!busy}>
                지우기
              </Button>
            ) : (
              <span className="text-[12px] text-subtle">{isNew ? '저장한 뒤에도 언제든 고칠 수 있어요' : '기본 소개서는 지울 수 없어요'}</span>
            )}
            <Button onClick={save} loading={busy === 'save'} disabled={!!busy} size="lg" className="min-w-36">
              {isNew ? '소개서 만들기' : '저장'}
            </Button>
          </div>
        )}
      </footer>
    </Modal>
  )
}

/* ── 소개서에 붙이는 자료 ───────────────────────────── */

/**
 * - 기본 소개서: 공통 자료 (모든 소개서가 함께 참고)
 * - 그 밖의 소개서: 이 소개서를 들고 간 자리에서만 루돌프가 꺼내 쓰는 자료
 * - staged: 아직 만들지 않은 소개서에 골라 둔 파일 (소개서를 만들 때 함께 올림)
 */
function CardDocuments({
  isDefault, shared, docs, staged, limit, busy, disabled, onAdd, onRemove, onUnstage,
}: {
  isDefault: boolean
  /** 함께 참고하는 공통 자료 수 (기본 소개서가 아닐 때만 안내) */
  shared: number
  docs: DocumentInfo[]
  staged: File[]
  limit: number
  busy: boolean
  disabled: boolean
  onAdd: (file?: File | null) => void
  onRemove: (id: string) => void
  onUnstage: (index: number) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const full = docs.length + staged.length >= limit
  const pick = (file?: File | null) => {
    onAdd(file)
    if (input.current) input.current.value = ''
  }

  return (
    <div>
      <p className="mb-1 flex items-baseline justify-between text-sm font-semibold text-foreground">
        참고 자료 <span className="text-xs font-normal text-subtle">선택 · PDF, TXT, MD · 최대 4MB · {limit}개까지</span>
      </p>
      <p className="mb-2.5 text-[12.5px] leading-relaxed text-subtle">
        {isDefault
          ? '포트폴리오나 자기소개 글을 올려 주세요. 기본 소개서의 자료는 모든 소개서가 함께 참고합니다.'
          : '이 자리에 맞는 자료를 올려 주세요. 러닝 모임이라면 대회 기록, 스터디라면 포트폴리오처럼요. 이 소개서를 들고 간 자리에서만 루돌프가 꺼내 씁니다.'}
        {!isDefault && shared > 0 && ` 공통 자료 ${shared}건도 함께 참고합니다.`}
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
          pick(e.dataTransfer.files?.[0])
        }}
        disabled={disabled || full}
        className={cx(
          'flex w-full items-center gap-3.5 rounded-2xl border border-dashed px-4 py-3.5 text-left transition-colors disabled:opacity-50',
          over ? 'border-foreground bg-brand-tint' : 'border-border bg-muted hover:border-border',
        )}
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-brand-ink">
          <FileUp className={cx('size-5', busy && 'animate-bounce')} />
        </span>
        <span>
          <span className="block text-sm font-semibold text-foreground">
            {busy ? '루돌프가 읽는 중…' : full ? `자료는 ${limit}개까지 올릴 수 있어요` : '파일을 끌어다 놓거나 눌러서 올리기'}
          </span>
          <span className="mt-0.5 block text-[12.5px] text-subtle">루돌프만 읽고, 파일이 상대에게 전달되지는 않습니다.</span>
        </span>
      </button>
      <input ref={input} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown" hidden onChange={(e) => pick(e.target.files?.[0])} />

      {(docs.length > 0 || staged.length > 0) && (
        <ul className="mt-3 space-y-2">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted px-3.5 py-2.5">
              <span className="min-w-0">
                <span className="block truncate text-[13.5px] font-semibold text-foreground">{d.filename}</span>
                <span className="text-[12px] text-subtle">
                  기억 조각 {d.chunks}개 · {d.chars.toLocaleString()}자
                </span>
              </span>
              <button type="button" onClick={() => onRemove(d.id)} disabled={disabled} aria-label={`${d.filename} 삭제`} className="rounded-lg p-2 text-subtle hover:bg-muted hover:text-brand-ink disabled:opacity-40">
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
          {staged.map((file, index) => (
            <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-primary/40 bg-brand-tint px-3.5 py-2.5">
              <span className="min-w-0">
                <span className="block truncate text-[13.5px] font-semibold text-foreground">{file.name}</span>
                <span className="text-[12px] text-subtle">소개서를 만들 때 함께 올립니다</span>
              </span>
              <button type="button" onClick={() => onUnstage(index)} disabled={disabled} aria-label={`${file.name} 빼기`} className="rounded-lg p-2 text-subtle hover:bg-muted hover:text-brand-ink disabled:opacity-40">
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* ── 골라 보내기 (출근 · 모임 참여) ─────────────────── */

/**
 * - 소개팅 출근·모임 참여 직전에 어떤 소개서를 들려 보낼지 고르는 창
 * - recommended: 루돌프가 먼저 권하는 소개서와 그 이유
 */
export function CardPicker({
  label, title, description, confirmLabel, initialId, recommended, busy, error, onConfirm, onClose,
}: {
  label: string
  title: string
  description: string
  confirmLabel: string
  /** 처음에 골라 둘 소개서 (없으면 추천, 그것도 없으면 기본 소개서) */
  initialId?: string | null
  recommended?: { card_id: string; reason: string } | null
  busy?: boolean
  error?: string
  onConfirm: (cardId: string) => void
  onClose: () => void
}) {
  const { me } = useAuth()
  const cards = me?.cards ?? []
  const fallback = initialId ?? recommended?.card_id ?? cards[0]?.id ?? ''
  const [selected, setSelected] = useState(fallback)
  const [adding, setAdding] = useState(false)
  const current = cards.some((c) => c.id === selected) ? selected : cards[0]?.id ?? ''
  if (!me) return null

  return (
    <Modal label={label} onClose={onClose} dismissable={!busy} className="flex max-h-[92dvh] flex-col sm:max-w-[520px]">
      <header className="flex items-start gap-3 px-5 pb-4 pt-5 sm:px-7 sm:pt-6">
        <div className="min-w-0 flex-1">
          <p className="label-mono text-brand-ink">{label}</p>
          <h2 className="mt-1.5 text-[21px] font-bold leading-tight tracking-tight text-foreground">{title}</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{description}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="닫기"
          className="flex size-9 shrink-0 items-center justify-center rounded-xl text-subtle transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          <X className="size-4.5" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-border px-5 py-5 sm:px-7">
        {recommended?.reason && (
          <p className="mb-3 flex items-start gap-2 rounded-2xl border border-primary/40 bg-brand-tint px-3.5 py-3 text-[13px] leading-relaxed text-foreground">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-brand-ink" />
            <span>
              <span className="font-semibold text-brand-ink">{me.rudolph.name}</span> “{recommended.reason}”
            </span>
          </p>
        )}
        <ul className="space-y-2" role="radiogroup" aria-label="자기소개서 고르기">
          {cards.map((card) => {
            const active = card.id === current
            return (
              <li key={card.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelected(card.id)}
                  className={cx(
                    'flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition-colors',
                    active ? 'border-primary/40 bg-brand-tint' : 'border-border bg-muted hover:border-border',
                  )}
                >
                  <CardSummary card={card} me={me} tone="dark" />
                  <span className="flex shrink-0 flex-col items-end gap-1.5">
                    {recommended?.card_id === card.id && recommended.reason && (
                      <span className="rounded-full bg-brand-tint px-2 py-0.5 text-[10.5px] font-bold text-brand-ink">루돌프 추천</span>
                    )}
                    <span className={cx('flex size-5 items-center justify-center rounded-full border-2', active ? 'border-foreground bg-foreground text-white' : 'border-border')}>
                      {active && <Check className="size-3" strokeWidth={3} />}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        {cards.length < MAX_CARDS && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            disabled={busy}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border py-3 text-[13px] font-semibold text-muted-foreground transition-colors hover:border-primary/40 hover:text-brand-ink disabled:opacity-50"
          >
            <FilePlus2 className="size-4" />
            이 자리에 맞는 소개서 새로 만들기
          </button>
        )}
      </div>

      <footer className="space-y-3 border-t border-border bg-muted px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-7">
        <ErrorNote>{error}</ErrorNote>
        <div className="flex items-center justify-between gap-3">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            취소
          </Button>
          <Button size="lg" onClick={() => current && onConfirm(current)} loading={busy} disabled={!current} className="min-w-40">
            {confirmLabel}
          </Button>
        </div>
      </footer>

      {adding && <CardEditor onClose={() => setAdding(false)} onSaved={(id) => setSelected(id)} />}
    </Modal>
  )
}
