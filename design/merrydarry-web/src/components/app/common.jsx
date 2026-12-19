import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export const asset = (name) => `/assets/${name}.webp`;

export function Img({ name, className, alt = "", ...props }) {
  return <img src={asset(name)} alt={alt} draggable={false} className={cn("pointer-events-none select-none object-contain", className)} {...props} />;
}

export const prefersReduced = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function CountUp({ to, duration = 1100 }) {
  const [v, setV] = useState(prefersReduced() ? to : 0);
  const ref = useRef(null);
  useEffect(() => {
    if (prefersReduced()) return;
    let raf, start;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const tick = (t) => {
        start ??= t;
        const p = Math.min(1, (t - start) / duration);
        setV(Math.round(to * (1 - Math.pow(1 - p, 4))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    io.observe(ref.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to, duration]);
  return <span ref={ref} className="tabular-nums">{v}</span>;
}

export function TypingDots({ className }) {
  return (
    <span className={cn("flex gap-1", className)} aria-label="입력 중">
      {[0, 1, 2].map((d) => (
        <span key={d} className="dot size-1.5 rounded-full bg-muted-foreground" style={{ animationDelay: `${d * 0.15}s` }} />
      ))}
    </span>
  );
}

export function PageHeader({ eyebrow, title, desc, action }) {
  return (
    <div className="flex flex-col gap-4 pt-8 pb-2 md:flex-row md:items-end md:justify-between md:pt-12">
      <div className="flex max-w-[680px] flex-col gap-3">
        {eyebrow && <span className="text-sm font-semibold text-[#c8282b]">{eyebrow}</span>}
        <h1 className="text-[28px] leading-[1.35] font-semibold md:text-[36px]">{title}</h1>
        {desc && <p className="text-base leading-relaxed text-muted-foreground">{desc}</p>}
      </div>
      {action}
    </div>
  );
}
