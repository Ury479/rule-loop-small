"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Pause, Play, Timer } from "lucide-react";
import {
  beginFocus,
  changeFocus,
  getActiveFocus,
  getFocusSession,
} from "@/app/actions/focus";
import type { FocusSession } from "@/db/schema";
import {
  focusClock,
  focusElapsed,
  type FocusMode,
  type FocusSource,
} from "@/lib/focus-domain";

type BeginInput = {
  id?: string;
  title: string;
  mode?: FocusMode;
  minutes?: number;
  timerId?: string;
  source?: FocusSource;
};
type Command = "pause" | "resume" | "finish" | "boundary" | "adjust";
type FocusContextValue = {
  active: FocusSession | null;
  finished: FocusSession | null;
  now: number;
  busy: boolean;
  error: string | null;
  sync: () => Promise<void>;
  begin: (input: BeginInput) => Promise<FocusSession | null>;
  command: (type: Command, delta?: -60 | 60) => Promise<FocusSession | null>;
  open: (input: BeginInput) => Promise<void>;
  acknowledge: (id: string) => void;
};

const FocusContext = createContext<FocusContextValue | null>(null);

export function useFocus() {
  const value = useContext(FocusContext);
  if (!value) throw new Error("FocusProvider is required");
  return value;
}

export function FocusProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [active, setActive] = useState<FocusSession | null>(null);
  const [finished, setFinished] = useState<FocusSession | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeRef = useRef(active);
  const generation = useRef(0);
  const locked = useRef(false);
  const checking = useRef(false);
  const signedInPage = pathname !== "/sign-in" && pathname !== "/sign-up";
  const acknowledge = useCallback(
    (id: string) =>
      setFinished((current) => (current?.id === id ? null : current)),
    [],
  );

  const sync = useCallback(async () => {
    if (checking.current || locked.current) return;
    checking.current = true;
    const version = generation.current;
    try {
      const session = await getActiveFocus();
      if (version !== generation.current) return;
      const previous = activeRef.current;
      if (!session && previous) {
        const ended = await getFocusSession(previous.id);
        if (version !== generation.current) return;
        if (ended?.session.endedAt) setFinished(ended.session);
      }
      activeRef.current = session;
      setActive(session);
    } catch {
      // Keep the last timestamp so a temporary connection failure does not reset time.
    } finally {
      checking.current = false;
    }
  }, []);

  useEffect(() => {
    if (!signedInPage) {
      return;
    }
    void sync();
    const interval = window.setInterval(() => {
      setNow(Date.now());
      const session = activeRef.current;
      if (
        !document.hidden &&
        session?.runningSince &&
        session.targetSeconds !== null &&
        focusElapsed(session) >= session.targetSeconds * 1000
      )
        void sync();
    }, 1000);
    const poll = window.setInterval(() => {
      if (!document.hidden) void sync();
    }, 10000);
    const onVisible = () => {
      if (!document.hidden) {
        setNow(Date.now());
        void sync();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearInterval(interval);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [signedInPage, sync]);

  async function begin(input: BeginInput) {
    if (locked.current) return null;
    locked.current = true;
    generation.current++;
    setBusy(true);
    setError(null);
    try {
      const result = await beginFocus({
        ...input,
        id: input.id ?? crypto.randomUUID(),
        mode: input.mode ?? "countdown",
        minutes: input.minutes ?? 25,
      });
      if (!result.ok) {
        setError(result.error);
        return null;
      }
      if (result.session.endedAt) {
        setFinished(result.session);
        return result.session;
      }
      activeRef.current = result.session;
      setActive(result.session);
      setFinished(null);
      setNow(Date.now());
      return result.session;
    } catch {
      setError("暂时无法启动计时，请重试");
      return null;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function command(type: Command, delta?: -60 | 60) {
    const current = activeRef.current;
    if (!current || locked.current) return null;
    locked.current = true;
    generation.current++;
    setBusy(true);
    setError(null);
    try {
      const result = await changeFocus({
        id: current.id,
        revision: current.revision,
        type,
        delta,
      });
      if (!result.ok) {
        setError(result.error);
        return null;
      }
      const next = result.session;
      activeRef.current = next.endedAt ? null : next;
      setActive(activeRef.current);
      setNow(Date.now());
      if (next.endedAt) setFinished(next);
      return next;
    } catch {
      setError("暂时无法保存计时状态，请重试");
      return null;
    } finally {
      locked.current = false;
      setBusy(false);
      void sync();
    }
  }

  async function open(input: BeginInput) {
    const session = await begin(input);
    if (session)
      router.push(
        session.endedAt
          ? `/pomodoro?review=${session.id}`
          : `/pomodoro/timer?session=${session.id}`,
      );
  }

  return (
    <FocusContext.Provider
      value={{
        active,
        finished,
        now,
        busy,
        error,
        sync,
        begin,
        command,
        open,
        acknowledge,
      }}
    >
      {children}
    </FocusContext.Provider>
  );
}

export function FocusBar() {
  const { active, finished, now, busy, command, error } = useFocus();
  const pathname = usePathname();
  if (pathname === "/sign-in" || pathname === "/sign-up") return null;
  const session = active ?? finished;
  if (!session) return null;
  const seconds = focusElapsed(session, now) / 1000;
  const remaining =
    session.targetSeconds === null ? seconds : session.targetSeconds - seconds;
  return (
    <div className="focus-bar" aria-label="当前专注">
      <Link
        href={
          active
            ? `/pomodoro/timer?session=${session.id}`
            : `/pomodoro?review=${session.id}`
        }
        className="focus-bar-link"
      >
        <Timer size={20} aria-hidden="true" />
        <span className="min-w-0">
          <span className="block truncate text-sm" data-no-translate>
            {session.title}
          </span>
          <span
            className="font-mono text-xl tabular-nums text-signal"
            data-no-translate
          >
            {active ? focusClock(remaining) : "✓"}
          </span>
          <span className="ml-3 text-xs text-muted-foreground">
            {active
              ? session.runningSince
                ? "正在专注"
                : "已暂停"
              : "专注结束，写下复盘"}
          </span>
        </span>
      </Link>
      {active && (
        <button
          type="button"
          disabled={busy}
          aria-label={session.runningSince ? "暂停专注" : "继续专注"}
          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-border"
          onClick={() =>
            void command(session.runningSince ? "pause" : "resume")
          }
        >
          {session.runningSince ? <Pause size={18} /> : <Play size={18} />}
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
