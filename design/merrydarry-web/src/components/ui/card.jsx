import { cn } from "@/lib/utils";

/* 기본은 테두리만. 그림자는 쓰지 않는다 */
function Card({ className, ...props }) {
  return <div data-slot="card" className={cn("flex flex-col gap-4 rounded-2xl border border-border bg-surface", className)} {...props} />;
}
function CardHeader({ className, ...props }) {
  return <div data-slot="card-header" className={cn("grid auto-rows-min items-start gap-1.5 px-6 pt-6", className)} {...props} />;
}
function CardTitle({ className, ...props }) {
  return <div data-slot="card-title" className={cn("text-[18px] leading-snug font-semibold", className)} {...props} />;
}
function CardDescription({ className, ...props }) {
  return <div data-slot="card-description" className={cn("text-[14px] leading-relaxed text-muted-foreground", className)} {...props} />;
}
function CardContent({ className, ...props }) {
  return <div data-slot="card-content" className={cn("px-6", className)} {...props} />;
}
function CardFooter({ className, ...props }) {
  return <div data-slot="card-footer" className={cn("flex items-center px-6 pb-6", className)} {...props} />;
}

export { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter };
