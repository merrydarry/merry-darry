import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cx } from './ui'

/** 열려 있는 모달 (나중에 열린 것이 뒤): 겹쳐 열렸을 때 ESC는 맨 위 모달만 닫음 */
const stack: symbol[] = []

/**
 * - 모달 틀: 배경 흐림, ESC·배경 클릭으로 닫기, 뒤 화면 스크롤 잠금, 열릴 때 포커스 이동
 * - 패널 모양은 `className`으로 호출하는 쪽이 결정 (좁은 화면에서는 아래에서 올라오는 시트)
 * - 모달 위에 모달을 열 수 있음 (예: 소개서 고르기 → 새 소개서 만들기)
 */
export default function Modal({
  label,
  onClose,
  children,
  className,
  dismissable = true,
  align = 'sheet',
}: {
  label: string
  onClose: () => void
  children: ReactNode
  className?: string
  /** false면 ESC·배경 클릭으로 닫히지 않음 (진행 중인 작업 보호) */
  dismissable?: boolean
  /** sheet: 모바일에서 하단 시트 / full: 모바일에서 화면 전체 */
  align?: 'sheet' | 'full'
}) {
  const panel = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const dismissRef = useRef(dismissable)
  dismissRef.current = dismissable

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    panel.current?.focus({ preventScroll: true })
    const id = Symbol('modal')
    stack.push(id)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || stack[stack.length - 1] !== id) return
      // 같은 키 입력이 아래에 깔린 모달까지 닫지 않도록 차단
      e.stopImmediatePropagation()
      if (dismissRef.current) closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      stack.splice(stack.indexOf(id), 1)
      document.body.style.overflow = overflow
      previous?.focus?.({ preventScroll: true })
    }
  }, [])

  return createPortal(
    <div
      className={cx(
        'fixed inset-0 z-[70] flex justify-center bg-night-950/75 backdrop-blur-md sm:items-center sm:p-6',
        align === 'full' ? 'items-stretch' : 'items-end',
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && dismissable) onClose()
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={cx(
          'relative w-full animate-pop overflow-hidden border-white/10 shadow-[0_40px_120px_-30px_rgba(0,0,0,.9)] outline-none sm:rounded-[30px] sm:border',
          align === 'full' ? '' : 'rounded-t-[28px] border-t',
          className,
        )}
        style={{ background: 'linear-gradient(180deg,#15243f 0%,#0d182b 100%)' }}
      >
        {children}
      </div>
    </div>,
    document.body,
  )
}
