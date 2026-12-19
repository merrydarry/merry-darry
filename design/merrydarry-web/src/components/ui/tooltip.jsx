import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { cn } from "@/lib/utils";

function TooltipProvider({ delayDuration = 300, ...props }) {
  return <TooltipPrimitive.Provider delayDuration={delayDuration} {...props} />;
}
function Tooltip(props) {
  return <TooltipPrimitive.Root {...props} />;
}
function TooltipTrigger(props) {
  return <TooltipPrimitive.Trigger {...props} />;
}
function TooltipContent({ className, sideOffset = 6, ...props }) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        sideOffset={sideOffset}
        className={cn("fade-in z-50 rounded-[8px] bg-navy px-2.5 py-1.5 text-[12px] font-semibold text-white", className)}
        {...props}
      />
    </TooltipPrimitive.Portal>
  );
}

export { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent };
