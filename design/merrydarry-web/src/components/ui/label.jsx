import * as LabelPrimitive from "@radix-ui/react-label";
import { cn } from "@/lib/utils";

function Label({ className, ...props }) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn("flex items-center gap-1 text-sm font-semibold select-none peer-disabled:opacity-50", className)}
      {...props}
    />
  );
}

export { Label };
