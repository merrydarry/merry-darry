import * as SheetPrimitive from "@radix-ui/react-dialog";
import { XIcon } from "lucide-react";
import { cn } from "@/lib/utils";

function Sheet(props) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}
function SheetTrigger(props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}
function SheetClose(props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

/* 모바일은 바텀시트, 데스크톱은 오른쪽 패널 */
function SheetContent({ className, children, ...props }) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="fade-in fixed inset-0 z-50 bg-[rgba(25,31,40,0.48)]" />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          "sheet-in fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col gap-4 overflow-y-auto rounded-t-2xl bg-surface p-6 pb-[calc(24px+env(safe-area-inset-bottom))] shadow-[0_-16px_40px_-20px_rgba(25,31,40,0.3)] outline-none",
          "md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:w-[480px] md:rounded-none md:border-l md:border-border md:shadow-none md:pb-6",
          className
        )}
        {...props}
      >
        <div aria-hidden className="mx-auto -mt-2 mb-1 h-1 w-10 shrink-0 rounded-full bg-border md:hidden" />
        {children}
        <SheetPrimitive.Close className="absolute top-4 right-4 grid size-10 place-items-center rounded-[10px] text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
          <XIcon className="size-5" />
          <span className="sr-only">닫기</span>
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}
function SheetHeader({ className, ...props }) {
  return <div data-slot="sheet-header" className={cn("flex flex-col gap-2 pr-10", className)} {...props} />;
}
function SheetTitle({ className, ...props }) {
  return <SheetPrimitive.Title data-slot="sheet-title" className={cn("text-xl leading-snug font-semibold", className)} {...props} />;
}
function SheetDescription({ className, ...props }) {
  return <SheetPrimitive.Description data-slot="sheet-description" className={cn("text-sm leading-relaxed text-muted-foreground", className)} {...props} />;
}

export { Sheet, SheetTrigger, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetDescription };
