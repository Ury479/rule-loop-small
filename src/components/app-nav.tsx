"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Archive,
  FileText,
  Folder,
  Home,
  Grid2X2,
  Infinity,
  Landmark,
  ListTodo,
  Moon,
  RotateCcw,
  Sunrise,
  Timer,
  Zap,
  Ellipsis,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const moduleLinks = [
  { href: "/archive", label: "档案", icon: Landmark },
  { href: "/rules", label: "规则", icon: FileText },
  { href: "/event-library", label: "事件", icon: Zap },
  { href: "/spending-review", label: "复盘", icon: RotateCcw },
  { href: "/ash-memos", label: "证据", icon: Folder },
  { href: "/weakness", label: "洞察", icon: Archive },
  { href: "/morning-routine", label: "晨间", icon: Sunrise },
  { href: "/night-ritual", label: "夜间", icon: Moon },
];

export function orderModuleLinks(navOrder: string[] | null) {
  if (!navOrder) return moduleLinks;
  return [...moduleLinks].sort((a, b) => {
    const ia = navOrder.indexOf(a.href);
    const ib = navOrder.indexOf(b.href);
    return (
      (ia === -1 ? Number.MAX_SAFE_INTEGER : ia) -
      (ib === -1 ? Number.MAX_SAFE_INTEGER : ib)
    );
  });
}

export const primaryNavigation = [
  { href: "/", label: "首页", icon: Home },
  { href: "/tasks", label: "任务", icon: ListTodo },
  { href: "/pomodoro", label: "专注", icon: Timer },
  { href: "/more", label: "更多", icon: Ellipsis },
  { href: "/life-weeks", label: "人生热力图", icon: Grid2X2 },
];

export function navigationSection(pathname: string) {
  if (
    pathname === "/" ||
    pathname.startsWith("/habits") ||
    pathname === "/lifespan"
  )
    return "/";
  if (pathname === "/life-weeks") return pathname;
  if (pathname.startsWith("/tasks")) return "/tasks";
  if (pathname.startsWith("/pomodoro")) return "/pomodoro";
  return "/more";
}

export function AppNav() {
  const selected = navigationSection(usePathname());
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[12.5rem] flex-col border-r border-border bg-card px-4 py-7 lg:flex">
        <Link
          href="/"
          className="mb-10 flex min-h-11 items-center gap-2 px-2"
          aria-label="RuleLoop 首页"
        >
          <Infinity size={32} aria-hidden="true" />
          <span className="text-xl font-semibold tracking-tight">RuleLoop</span>
        </Link>
        <nav aria-label="主导航" className="flex flex-1 flex-col gap-2">
          {primaryNavigation.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={selected === href ? "page" : undefined}
              className={cn(
                href === "/life-weeks" && "mt-auto border-t border-border",
                "flex min-h-12 items-center gap-3 rounded-lg px-3 text-sm transition-colors hover:bg-muted",
                selected === href
                  ? "bg-muted font-semibold"
                  : "text-muted-foreground",
              )}
            >
              <Icon size={20} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
      </aside>
      <nav
        aria-label="底部导航"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="mx-auto grid h-16 max-w-xl grid-cols-5">
          {primaryNavigation.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={selected === href ? "page" : undefined}
              className={cn(
                "flex min-h-11 flex-col items-center justify-center gap-1 text-xs",
                selected === href
                  ? "font-semibold text-foreground"
                  : "text-muted-foreground",
              )}
            >
              <Icon size={20} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
