import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { cn } from "@/lib/utils";

function DropdownMenu(props) {
  return <DropdownMenuPrimitive.Root {...props} />;
}
function DropdownMenuTrigger(props) {
  return <DropdownMenuPrimitive.Trigger {...props} />;
}
function DropdownMenuContent({ className, sideOffset = 8, align = "end", ...props }) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        sideOffset={sideOffset}
        align={align}
        className={cn("pop-in z-50 min-w-56 rounded-xl border border-border bg-surface p-1.5 shadow-[0_12px_32px_-12px_rgba(25,31,40,0.22)]", className)}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}
function DropdownMenuItem({ className, destructive, ...props }) {
  return (
    <DropdownMenuPrimitive.Item
      className={cn(
        "flex h-10 cursor-default items-center gap-2.5 rounded-[8px] px-3 text-[14px] font-medium outline-none select-none data-[highlighted]:bg-muted [&_svg]:size-[18px] [&_svg]:text-muted-foreground",
        destructive && "text-destructive [&_svg]:text-destructive",
        className
      )}
      {...props}
    />
  );
}
function DropdownMenuLabel({ className, ...props }) {
  return <DropdownMenuPrimitive.Label className={cn("px-3 pt-2 pb-1.5", className)} {...props} />;
}
function DropdownMenuSeparator({ className, ...props }) {
  return <DropdownMenuPrimitive.Separator className={cn("-mx-1.5 my-1.5 h-px bg-border", className)} {...props} />;
}

export { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator };
