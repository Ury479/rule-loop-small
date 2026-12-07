import type { FocusSession } from "@/db/schema";

export type FocusMode = "countdown" | "stopwatch";
export type FocusSource = { kind: "task" | "habit" | "date"; id: string };

export function focusElapsed(
  session: Pick<FocusSession, "elapsedMs" | "runningSince" | "targetSeconds">,
  now = Date.now(),
) {
  const elapsed =
    session.elapsedMs +
    (session.runningSince
      ? Math.max(0, now - new Date(session.runningSince).getTime())
      : 0);
  return session.targetSeconds === null
    ? elapsed
    : Math.min(elapsed, session.targetSeconds * 1000);
}

export function focusClock(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const suffix = `${String(minutes % 60).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  return minutes >= 60
    ? `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${suffix}`
    : `${String(minutes).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function boundaryMinutes(milliseconds: number) {
  return Math.min(180, Math.max(1, Math.ceil(milliseconds / 60_000)));
}
