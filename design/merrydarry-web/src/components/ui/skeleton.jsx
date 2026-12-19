import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }) {
  return <div data-slot="skeleton" aria-hidden className={cn("skeleton rounded-[10px]", className)} {...props} />;
}

export { Skeleton };
