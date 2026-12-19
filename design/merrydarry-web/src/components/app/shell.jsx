import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Bell, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Toaster } from "@/components/ui/sonner";
import { NAV, NOTIFICATIONS, ME } from "@/data";
import { asset, Img } from "./common";
import { cn } from "@/lib/utils";

function Notifications() {
  const navigate = useNavigate();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="press relative" aria-label={`알림 ${NOTIFICATIONS.length}건`}>
          <Bell className="size-5" />
          <span className="absolute top-2 right-2 grid size-4 place-items-center rounded-full bg-primary text-[10px] font-semibold text-white">
            {NOTIFICATIONS.length}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-2">
        <div className="px-3 pt-2 pb-1 text-sm font-semibold">알림</div>
        <ul className="flex flex-col">
          {NOTIFICATIONS.map((n) => (
            <li key={n.id}>
              <button
                onClick={() => navigate(n.to)}
                className="flex w-full items-start gap-3 rounded-xl p-3 text-left transition hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/30 focus-visible:outline-none"
              >
                <Img name={n.icon} className="size-10 shrink-0" />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold">{n.title}</span>
                  <span className="text-[13px] leading-relaxed text-muted-foreground">{n.body}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-black/[0.04] bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-4 px-4 md:px-6">
        <Link to="/" className="press flex items-center" aria-label="메리대리 소개 페이지로">
          <img src="/logo.png" alt="Merrydarry" width="110" height="28" className="h-7 w-auto" draggable={false} />
        </Link>
        <nav className="mx-auto hidden items-center gap-1 md:flex" aria-label="주요 메뉴">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                cn(
                  "press flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold text-muted-foreground transition hover:bg-secondary hover:text-foreground",
                  isActive && "bg-card text-foreground shadow-sm"
                )
              }
            >
              <Img name={n.icon} className="size-6" />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <Badge variant="red" className="mr-1 hidden lg:inline-flex">크리스마스까지 D-6</Badge>
          <Notifications />
          <Button asChild variant="ghost" className="press h-10 gap-2 rounded-full pr-3 pl-1">
            <Link to="/me" aria-label="내 루돌프">
              <Avatar className="size-8 bg-accent">
                <AvatarImage src={asset(ME.sprite)} alt="" />
                <AvatarFallback>사</AvatarFallback>
              </Avatar>
              <span className="hidden text-sm sm:inline">{ME.owner}</span>
            </Link>
          </Button>
          <Button asChild variant="ghost" size="icon" className="press hidden sm:inline-flex" aria-label="로그아웃">
            <Link to="/"><LogOut className="size-5 text-muted-foreground" /></Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

function MobileTabBar() {
  return (
    <nav aria-label="주요 메뉴" className="fixed inset-x-0 bottom-0 z-40 border-t border-black/[0.05] bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      <div className="grid grid-cols-4">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            className={({ isActive }) => cn("press flex min-h-14 flex-col items-center justify-center gap-1 text-[12px] font-semibold text-muted-foreground", isActive && "text-foreground")}
          >
            {({ isActive }) => (
              <>
                <Img name={n.icon} className={cn("size-7 transition", !isActive && "opacity-55 grayscale-[50%]")} />
                {n.label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export function AppShell() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="min-h-dvh">
      <Header />
      <main className="mx-auto max-w-[1200px] px-4 pb-28 md:px-6 md:pb-20">
        <Outlet />
      </main>
      <MobileTabBar />
      <Toaster />
    </div>
  );
}
