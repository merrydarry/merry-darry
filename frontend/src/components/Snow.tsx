import { useEffect, useRef } from 'react'

type Flake = { x: number; y: number; r: number; vy: number; vx: number; phase: number; alpha: number }

/** 화면 전체에 깔리는 눈 (캔버스 한 장으로 가볍게 렌더링) */
export default function Snow({ density = 1 }: { density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let width = 0
    let height = 0
    let flakes: Flake[] = []
    let raf = 0
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    const spawn = (anywhere: boolean): Flake => {
      const depth = Math.random()
      return {
        x: Math.random() * width,
        y: anywhere ? Math.random() * height : -10,
        r: 0.7 + depth * 2.4,
        vy: 0.25 + depth * 0.9,
        vx: -0.15 + Math.random() * 0.3,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.25 + depth * 0.6,
      }
    }

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = width * dpr
      canvas.height = height * dpr
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const count = Math.round(Math.min(160, (width * height) / 14000) * density)
      flakes = Array.from({ length: count }, () => spawn(true))
    }

    const draw = (time: number) => {
      ctx.clearRect(0, 0, width, height)
      for (const f of flakes) {
        f.y += f.vy
        f.x += f.vx + Math.sin(time / 1400 + f.phase) * 0.25
        if (f.y > height + 10) Object.assign(f, spawn(false))
        if (f.x < -10) f.x = width + 10
        if (f.x > width + 10) f.x = -10
        ctx.beginPath()
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(255,255,255,${f.alpha})`
        ctx.fill()
      }
      raf = requestAnimationFrame(draw)
    }

    resize()
    window.addEventListener('resize', resize)
    if (reduced) draw(0)
    else raf = requestAnimationFrame(draw)
    if (reduced) cancelAnimationFrame(raf)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [density])

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-0" />
}
