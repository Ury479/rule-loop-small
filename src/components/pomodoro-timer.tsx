"use client";

import Link from "next/link";
import { Play } from "lucide-react";
import { useFocus } from "@/components/focus-provider";
import { useTranslator } from "@/components/page-translator";
import { focusClock, focusElapsed } from "@/lib/focus-domain";

export function PomodoroTimer({
  taskTitle,
  taskId,
}: {
  taskTitle?: string | null;
  taskId?: number;
}) {
  const focus = useFocus();
  const { lang } = useTranslator();
  const session = focus.active;
  if (session)
    return (
      <div className="flex flex-col items-center gap-4">
        <p
          className="font-mono text-5xl tabular-nums text-signal"
          data-no-translate
        >
          {focusClock(
            session.targetSeconds === null
              ? focusElapsed(session, focus.now) / 1000
              : session.targetSeconds - focusElapsed(session, focus.now) / 1000,
          )}
        </p>
        <Link
          href={`/pomodoro/timer?session=${session.id}`}
          className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground"
        >
          回到专注计时
        </Link>
      </div>
    );
  return (
    <div className="flex flex-col items-center gap-4">
      <p className="font-mono text-5xl tabular-nums" data-no-translate>
        25:00
      </p>
      <button
        type="button"
        disabled={focus.busy}
        onClick={() =>
          void focus.open({
            title: taskTitle || (lang === "en" ? "Morning focus" : "晨间专注"),
            source: taskId ? { kind: "task", id: String(taskId) } : undefined,
          })
        }
        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground"
      >
        <Play size={17} />
        开始专注
      </button>
      {focus.error && (
        <p role="alert" className="text-sm text-destructive">
          {focus.error}
        </p>
      )}
    </div>
  );
}
