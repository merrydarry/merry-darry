import { useEffect } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Bell, LogOut, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { useAuth } from "@/lib/auth";
import { NAV } from "@/data";
import { Img } from "./common";
import { cn } from "@/lib/utils";

function useNotifications() {
  const { user, secretary } = useAuth();
  const list = [];
  const pending = user.state.reports.filter((r) => r.status === "pending");
  if (pending.length) list.push({ id: "rep", icon: "i-stamp", title: "보고서 도착", body: `${secretary}가 결재할 보고서 ${pending.length}건을 올렸습니다.`, to: "/matches" });
  if (!user.state.working) list.push({ id: "work", icon: "i-search", title: "출근 대기 중", body: `${secretary}가 출근 지시를 기다리고 있습니다. 마을에서 출근시켜 주세요.`, to: "/home" });
  list.push({ id: "meet", icon: "i-tent", title: "새 모임 제안", body: "호스트 서윤님이 연말 재즈바 번개(6명)를 열었습니다", to: "/community?event=m3" });
  return list;
}

function Notifications() {
  const navigate = useNavigate();
  const list = useNotifications();
  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" className="relative" aria-label={`알림 ${list.length}건`}>
              <Bell className="size-5" />
              <span className="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] leading-4 font-semibold text-white">{list.length}</span>
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>알림</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className="w-[min(360px,calc(100vw-32px))] p-1.5">
        <div className="px-3 pt-2 pb-1 text-[13px] font-semibold text-muted-foreground">알림</div>
        <ul>
          {list.map((n) => (
            <li key={n.id}>
              <button onClick={() => navigate(n.to)} className="flex w-full items-start gap-3 rounded-[10px] p-3 text-left transition hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
                <Img name={n.icon} className="size-9 shrink-0" />
                <span className="flex flex-col gap-0.5">
                  <span className="text-[14px] font-semibold">{n.title}</span>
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

function AccountMenu() {
  const { user, sprite, secretary } = useAuth();
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-10 gap-2 pr-2 pl-1.5" aria-label="계정 메뉴">
          <span className="grid size-8 place-items-center rounded-full bg-cream"><Img name={sprite} className="size-7" /></span>
          <span className="hidden max-w-[96px] truncate text-[14px] sm:inline">{user.nickname}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>
          <div className="text-[14px] font-semibold">{user.nickname} 주인님</div>
          <div className="text-[12px] text-muted-foreground">{user.email}, {secretary} 담당</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate("/me")}><UserRound />내 루돌프</DropdownMenuItem>
        <DropdownMenuItem destructive onSelect={() => navigate("/?logout=1", { replace: true })}><LogOut />로그아웃</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-4 md:px-6">
        <Link to="/" className="press flex shrink-0 items-center" aria-label="메리대리 소개 페이지">
          <img src="/logo.png" alt="Merry Darry" width="110" height="28" className="h-7 w-auto" draggable={false} />
        </Link>
        <nav className="hidden h-full items-stretch gap-6 md:flex" aria-label="주요 메뉴">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2 border-b-2 text-[15px] font-semibold transition-colors outline-none focus-visible:text-foreground",
                  isActive ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Img name={n.icon} className={cn("size-6 transition", !isActive && "opacity-60 grayscale-[40%]")} />
                  {n.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <span className="mr-2 hidden text-[13px] font-semibold text-brand-ink lg:inline">크리스마스까지 D-6</span>
          <Notifications />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}

function MobileTabBar() {
  return (
    <nav aria-label="주요 메뉴" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="grid grid-cols-4">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            className={({ isActive }) => cn("press flex min-h-14 flex-col items-center justify-center gap-1 text-[12px] font-semibold", isActive ? "text-foreground" : "text-muted-foreground")}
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
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[10px] focus:bg-surface focus:px-4 focus:py-2">본문으로 건너뛰기</a>
      <Header />
      <main id="main" className="mx-auto max-w-[1200px] px-4 pb-28 md:px-6 md:pb-24">
        <Outlet />
      </main>
      <MobileTabBar />
      <Toaster />
    </div>
  );
}
