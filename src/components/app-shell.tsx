"use client";

import { usePathname } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { ActionFeedback } from "@/components/action-feedback";
import { TranslatorFallbackToggle } from "@/components/page-translator";
import { cn } from "@/lib/utils";
import { FocusBar, useFocus } from "@/components/focus-provider";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { active, finished } = useFocus();
  const habitsPage = pathname === "/habits";
  const spendingWorkspace = /^\/spending-review(?:\/(?:new|\d+))?$/.test(
    pathname,
  );
  if (pathname === "/sign-in" || pathname === "/sign-up") {
    return (
      <main className="flex min-h-dvh items-center justify-center px-5 py-10">
        {children}
      </main>
    );
  }

  return (
    <>
      <ActionFeedback />
      <AppNav />
      <div className="min-h-dvh lg:ml-[12.5rem]">
        <div
          className={cn(
            "mx-auto w-full max-w-[46rem] px-5 pt-4 lg:px-8 lg:py-10",
            active || finished
              ? "pb-[calc(12rem+env(safe-area-inset-bottom))]"
              : "pb-[calc(6rem+env(safe-area-inset-bottom))]",
            (pathname === "/" ||
              pathname === "/tasks" ||
              pathname === "/more" ||
              pathname.startsWith("/pomodoro") ||
              pathname === "/dashboard" ||
              habitsPage ||
              spendingWorkspace) &&
              "lg:max-w-[75rem]",
          )}
        >
          <TranslatorFallbackToggle />
          {children}
        </div>
      </div>
      <FocusBar />
    </>
  );
}
