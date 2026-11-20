"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ArrowLeft, Plus } from "lucide-react";
import {
  archiveFocusTimer,
  getFocusDashboard,
  getFocusSession,
  saveFocusReview,
  saveFocusTimer,
} from "@/app/actions/focus";
import {
  createFocusAccess,
  getFocusAccess,
  revokeFocusAccess,
} from "@/app/actions/focus-access";
import type { FocusReview, FocusSession } from "@/db/schema";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFocus } from "@/components/focus-provider";
import { SoundPanel } from "@/components/focus-audio";
import { useTranslator } from "@/components/page-translator";
import {
  boundaryMinutes,
  focusClock,
  focusElapsed,
  type FocusMode,
} from "@/lib/focus-domain";
import styles from "./home-focus.module.css";

type Dashboard = Awaited<ReturnType<typeof getFocusDashboard>>;
type SessionDetail = NonNullable<Awaited<ReturnType<typeof getFocusSession>>>;

function TimerEditor({
  boundaryMs,
  onClose,
}: {
  boundaryMs: number | null;
  onClose: () => void;
}) {
  const focus = useFocus();
  const router = useRouter();
  const [id] = useState(() => crypto.randomUUID());
  const [sessionId] = useState(() => crypto.randomUUID());
  const [mode, setMode] = useState<FocusMode>("countdown");
  const [name, setName] = useState("");
  const [minutes, setMinutes] = useState(25);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const startAfterSave = useRef(false);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent className={styles.dialog}>
        <DialogTitle>新建计时器</DialogTitle>
        <DialogDescription>
          正计时测量注意力边界，倒计时进行专注训练。
        </DialogDescription>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (lock.current) return;
            lock.current = true;
            setError(null);
            startTransition(async () => {
              try {
                const result = await saveFocusTimer({
                  id,
                  name,
                  mode,
                  minutes,
                });
                if (!result.ok) {
                  setError(result.error);
                  return;
                }
                if (startAfterSave.current) {
                  const session = await focus.begin({
                    id: sessionId,
                    title: name,
                    mode,
                    minutes,
                    timerId: id,
                  });
                  if (!session) return;
                  router.push(`/pomodoro/timer?session=${session.id}`);
                }
                router.refresh();
                onClose();
              } catch {
                setError("暂时无法保存，请重试");
              } finally {
                lock.current = false;
              }
            });
          }}
        >
          <fieldset disabled={pending}>
            <label className={styles.field}>
              名称
              <input
                autoFocus
                required
                maxLength={200}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <div
              className={styles.modeChoice}
              role="radiogroup"
              aria-label="计时方式"
            >
              <label>
                <input
                  type="radio"
                  name="focus-mode"
                  value="countdown"
                  checked={mode === "countdown"}
                  onChange={() => setMode("countdown")}
                />
                倒计时
              </label>
              <label>
                <input
                  type="radio"
                  name="focus-mode"
                  value="stopwatch"
                  checked={mode === "stopwatch"}
                  onChange={() => setMode("stopwatch")}
                />
                正计时
              </label>
            </div>
            {mode === "countdown" && (
              <>
                <label className={styles.field}>
                  时长（分钟）
                  <input
                    type="number"
                    min="1"
                    max="180"
                    required
                    value={minutes}
                    onChange={(event) => setMinutes(Number(event.target.value))}
                  />
                </label>
                {boundaryMs !== null && (
                  <button
                    type="button"
                    className={`${styles.quiet} mt-2`}
                    onClick={() => setMinutes(boundaryMinutes(boundaryMs))}
                  >
                    使用最近注意力边界
                    <span data-no-translate>
                      {focusClock(boundaryMs / 1000)}
                    </span>
                  </button>
                )}
              </>
            )}
            {(error || focus.error) && (
              <p role="alert" className={styles.error}>
                {error ?? focus.error}
              </p>
            )}
            <div className={styles.actions}>
              <button type="button" className={styles.quiet} onClick={onClose}>
                取消
              </button>
              <button
                type="submit"
                className={styles.secondary}
                onClick={() => {
                  startAfterSave.current = false;
                }}
              >
                保存计时器
              </button>
              <button
                type="submit"
                className={styles.primary}
                onClick={() => {
                  startAfterSave.current = true;
                }}
              >
                保存并开始
              </button>
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function FocusReviewForm({
  session,
  review,
  onSaved,
}: {
  session: FocusSession;
  review: FocusReview | null;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const { acknowledge } = useFocus();
  const [outcome, setOutcome] = useState(review?.outcome ?? "");
  const [signal, setSignal] = useState(review?.signal ?? "");
  const [nextStep, setNextStep] = useState(review?.nextStep ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const lock = useRef(false);
  return (
    <section aria-label="轻复盘" className={styles.panel}>
      <h2>轻复盘</h2>
      <p className={`${styles.muted} mt-2`}>
        花 1–3 分钟，留下这次专注的线索。
      </p>
      <div className={`${styles.reviewSummary} mt-4`}>
        <strong data-no-translate>{session.title}</strong>
        <p>
          <span>实际专注</span>
          <span className="ml-3 font-mono" data-no-translate>
            {focusClock(session.elapsedMs / 1000)}
          </span>
        </p>
        <p>
          <span>注意力边界</span>
          <span
            className="ml-3 font-mono"
            data-no-translate={session.boundaryMs !== null ? "" : undefined}
          >
            {session.boundaryMs === null
              ? "未标记"
              : focusClock(session.boundaryMs / 1000)}
          </span>
        </p>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (lock.current) return;
          lock.current = true;
          setError(null);
          startTransition(async () => {
            try {
              const result = await saveFocusReview({
                sessionId: session.id,
                outcome,
                signal,
                nextStep,
              });
              if (!result.ok) {
                setError(result.error);
                return;
              }
              acknowledge(session.id);
              router.refresh();
              if (onSaved) onSaved();
              else router.push("/pomodoro");
            } catch {
              setError("暂时无法保存，请重试");
            } finally {
              lock.current = false;
            }
          });
        }}
      >
        <fieldset disabled={pending}>
          <label className={styles.field}>
            推进了什么
            <textarea
              maxLength={2000}
              value={outcome}
              onChange={(event) => setOutcome(event.target.value)}
            />
          </label>
          <label className={styles.field}>
            走神或打断信号
            <textarea
              maxLength={2000}
              value={signal}
              onChange={(event) => setSignal(event.target.value)}
            />
          </label>
          <label className={styles.field}>
            下次先做什么
            <textarea
              maxLength={2000}
              value={nextStep}
              onChange={(event) => setNextStep(event.target.value)}
            />
          </label>
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <div className={`${styles.actions} mt-5`}>
            <button type="submit" className={styles.primary}>
              {pending ? "保存中…" : "保存复盘"}
            </button>
            <Link
              href="/pomodoro"
              className={styles.quiet}
              onClick={() => {
                acknowledge(session.id);
                onSaved?.();
              }}
            >
              稍后补填
            </Link>
          </div>
        </fieldset>
      </form>
    </section>
  );
}

function FocusAccessPanel({
  initial,
}: {
  initial: Awaited<ReturnType<typeof getFocusAccess>>;
}) {
  const [access, setAccess] = useState(initial);
  const [token, setToken] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <details className={`${styles.panel} mt-7`}>
      <summary className="min-h-11 cursor-pointer font-semibold">
        Hermes 读取样本
      </summary>
      <p className={`${styles.muted} mt-3`}>
        允许读取本账户已保存的专注复盘。授权有效期 30 天，可随时撤销。
      </p>
      {access?.active && (
        <p className="mt-2">
          <span>有效期至</span>
          <time className="ml-2" dateTime={access.expiresAt} data-no-translate>
            {access.expiresAt.slice(0, 10)}
          </time>
        </p>
      )}
      {token && (
        <label className={styles.field}>
          只读凭据
          <textarea
            className={styles.accessToken}
            aria-label="只读凭据"
            aria-describedby="focus-token-hint"
            readOnly
            value={token}
            rows={4}
            onFocus={(event) => event.target.select()}
          />
          <span id="focus-token-hint" className={styles.muted}>
            请保存凭据，关闭页面后无法再次显示。
          </span>
        </label>
      )}
      <div className={`${styles.actions} mt-4`}>
        <button
          type="button"
          className={styles.secondary}
          disabled={pending}
          onClick={() => {
            setError(null);
            startTransition(async () => {
              try {
                const result = await createFocusAccess();
                setToken(result.token);
                setAccess({ expiresAt: result.expiresAt, active: true });
              } catch {
                setError("暂时无法创建授权，请重试");
              }
            });
          }}
        >
          {access?.active ? "重新生成只读凭据" : "创建只读凭据"}
        </button>
        {access?.active && (
          <button
            type="button"
            className={styles.quiet}
            disabled={pending}
            onClick={() => {
              startTransition(async () => {
                try {
                  await revokeFocusAccess();
                  setAccess(null);
                  setToken(null);
                } catch {
                  setError("暂时无法撤销，请重试");
                }
              });
            }}
          >
            撤销授权
          </button>
        )}
        <a
          className={styles.quiet}
          href="/api/pomodoro/samples"
          download="ruleloop-focus-samples.json"
        >
          导出 JSON
        </a>
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </details>
  );
}

export function FocusWorkspace({
  data,
  detail,
  access,
}: {
  data: Dashboard;
  detail: SessionDetail | null;
  access: Awaited<ReturnType<typeof getFocusAccess>>;
}) {
  const focus = useFocus();
  const router = useRouter();
  const { lang } = useTranslator();
  const [editor, setEditor] = useState(false);
  const [archiving, startTransition] = useTransition();
  const format = new Intl.DateTimeFormat(lang === "en" ? "en" : "zh-CN", {
    timeZone: data.timeZone,
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <main className={styles.workspace}>
      <header className={styles.header}>
        <div>
          <h1>专注</h1>
          <p>正计时测边界，倒计时练专注。</p>
        </div>
        <button
          type="button"
          className={styles.primary}
          onClick={() => setEditor(true)}
        >
          <Plus size={18} aria-hidden="true" />
          新建计时器
        </button>
      </header>
      {detail?.session.endedAt && (
        <div className="mb-7">
          <FocusReviewForm
            key={detail.session.id}
            session={detail.session}
            review={detail.review}
            onSaved={() => router.push("/pomodoro")}
          />
        </div>
      )}
      <section className={styles.panel} aria-label="我的计时器">
        <h2>我的计时器</h2>
        {data.timers.length ? (
          data.timers.map((timer) => (
            <div className={styles.row} key={timer.id}>
              <div className={styles.rowContent}>
                <h3 data-no-translate>{timer.name}</h3>
                <p className={styles.muted}>
                  <span>
                    {timer.mode === "countdown" ? "倒计时" : "正计时"}
                  </span>
                  {timer.targetSeconds !== null && (
                    <span className="ml-2" data-no-translate>
                      {timer.targetSeconds / 60} min
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                disabled={focus.busy}
                className={styles.secondary}
                onClick={() =>
                  void focus.open({ title: timer.name, timerId: timer.id })
                }
              >
                开始
              </button>
              <button
                type="button"
                className={styles.quiet}
                disabled={archiving}
                onClick={() =>
                  startTransition(async () => {
                    await archiveFocusTimer(timer.id);
                    router.refresh();
                  })
                }
              >
                归档
              </button>
            </div>
          ))
        ) : (
          <div className={styles.empty}>
            <p>添加一个计时器，开始第一轮专注。</p>
            <button
              type="button"
              className={`${styles.secondary} mt-3`}
              onClick={() =>
                void focus.open({ title: lang === "en" ? "Focus" : "专注" })
              }
            >
              开始 25 分钟
            </button>
          </div>
        )}
        {focus.error && (
          <p role="alert" className={styles.error}>
            {focus.error}
          </p>
        )}
      </section>
      <section className={styles.stats} aria-label="专注统计">
        <div>
          <strong className="font-mono" data-no-translate>
            {focusClock(data.totals.todayMs / 1000)}
          </strong>
          <p>今日专注</p>
        </div>
        <div>
          <strong className="font-mono" data-no-translate>
            {focusClock(data.totals.elapsedMs / 1000)}
          </strong>
          <p>累计专注</p>
        </div>
        <div>
          <strong className="font-mono" data-no-translate>
            {data.boundaryMs === null
              ? "—"
              : focusClock(data.boundaryMs / 1000)}
          </strong>
          <p>最近注意力边界</p>
        </div>
      </section>
      <section aria-label="专注记录">
        <div className={styles.sectionHead}>
          <h2>专注记录</h2>
          <a
            className={styles.quiet}
            href="/api/pomodoro/samples"
            download="ruleloop-focus-samples.json"
          >
            导出 JSON
          </a>
        </div>
        {data.recent.length ? (
          data.recent.map(({ session, review }) => (
            <div className={styles.row} key={session.id}>
              <div className={styles.rowContent}>
                <h3 data-no-translate>{session.title}</h3>
                <p className={styles.muted} data-no-translate>
                  {format.format(session.startedAt)} ·{" "}
                  {focusClock(session.elapsedMs / 1000)}
                </p>
              </div>
              <Link
                className={styles.secondary}
                href={`/pomodoro?review=${session.id}`}
              >
                {review ? "查看复盘" : "补填复盘"}
              </Link>
            </div>
          ))
        ) : (
          <p className={styles.empty}>结束专注后，记录会出现在这里。</p>
        )}
      </section>
      <FocusAccessPanel initial={access} />
      {editor && (
        <TimerEditor
          boundaryMs={data.boundaryMs}
          onClose={() => setEditor(false)}
        />
      )}
    </main>
  );
}

export function FocusTimerView({ initial }: { initial: SessionDetail }) {
  const focus = useFocus();
  const { sync } = focus;
  const [sounds, setSounds] = useState(false);
  const session =
    focus.active?.id === initial.session.id
      ? focus.active
      : focus.finished?.id === initial.session.id
        ? focus.finished
        : initial.session;
  const elapsed = focusElapsed(session, focus.now);
  const shown =
    session.targetSeconds === null
      ? elapsed / 1000
      : session.targetSeconds - elapsed / 1000;
  const progress =
    session.targetSeconds === null
      ? (elapsed % 60_000) / 60_000
      : elapsed / (session.targetSeconds * 1000);
  const { lang } = useTranslator();

  useEffect(() => {
    void sync();
  }, [sync]);

  if (session.endedAt)
    return (
      <main className={styles.workspace}>
        <header className={styles.header}>
          <h1>专注结束</h1>
          <Link className={styles.quiet} href="/pomodoro">
            返回专注
          </Link>
        </header>
        <FocusReviewForm session={session} review={initial.review} />
      </main>
    );
  return (
    <main className={styles.workspace}>
      <header className={styles.header}>
        <div>
          <h1 data-no-translate>{session.title}</h1>
          <p>{session.mode === "countdown" ? "倒计时训练" : "正计时测量"}</p>
        </div>
        <Link className={styles.quiet} href="/pomodoro">
          <ArrowLeft size={16} />
          返回列表
        </Link>
      </header>
      <div className={styles.focusGrid}>
        <section className={styles.timer} aria-label="专注计时">
          <div className={styles.ring}>
            <div className={styles.ticks} aria-hidden="true">
              {Array.from({ length: 100 }, (_, index) => (
                <i
                  key={index}
                  className={`${styles.tick} ${index < progress * 100 ? styles.tickActive : ""}`}
                  style={
                    {
                      "--tick-angle": `${index * 3.6}deg`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
            <div className={styles.timerContent}>
              <p className={styles.muted}>
                {session.runningSince ? "正在专注" : "已暂停"}
              </p>
              <p
                className={`${styles.time} text-signal`}
                role="timer"
                aria-live="off"
                aria-label={
                  lang === "en"
                    ? `Focus timer ${focusClock(shown)}`
                    : `专注计时 ${focusClock(shown)}`
                }
                data-no-translate
              >
                {focusClock(shown)}
              </p>
              <p className={styles.muted}>
                {session.mode === "countdown" ? "本轮目标" : "有效专注时间"}
                <span className="ml-2" data-no-translate>
                  {session.targetSeconds === null
                    ? ""
                    : focusClock(session.targetSeconds)}
                </span>
              </p>
            </div>
          </div>
          <div className={styles.actions}>
            {session.targetSeconds !== null && (
              <button
                type="button"
                className={styles.secondary}
                aria-label="减少一分钟"
                disabled={focus.busy || shown <= 60}
                onClick={() => void focus.command("adjust", -60)}
              >
                − 1 min
              </button>
            )}
            <button
              type="button"
              className={styles.primary}
              disabled={focus.busy}
              onClick={() =>
                void focus.command(session.runningSince ? "pause" : "resume")
              }
            >
              {session.runningSince ? "暂停" : "继续"}
            </button>
            <button
              type="button"
              className={styles.secondary}
              disabled={focus.busy}
              onClick={() => void focus.command("finish")}
            >
              结束
            </button>
            {session.targetSeconds !== null && (
              <button
                type="button"
                className={styles.secondary}
                aria-label="增加一分钟"
                disabled={focus.busy || session.targetSeconds >= 10800}
                onClick={() => void focus.command("adjust", 60)}
              >
                + 1 min
              </button>
            )}
          </div>
          {session.mode === "stopwatch" && (
            <button
              type="button"
              className={`${styles.secondary} mt-5`}
              disabled={focus.busy || session.boundaryMs !== null}
              onClick={() => void focus.command("boundary")}
            >
              标记注意力边界
            </button>
          )}
          {session.boundaryMs !== null && (
            <p className={`${styles.muted} mt-4`}>
              <span>已标记边界</span>
              <span className="ml-2 font-mono" data-no-translate>
                {focusClock(session.boundaryMs / 1000)}
              </span>
            </p>
          )}
          {focus.error && (
            <p role="alert" className={styles.error}>
              {focus.error}
            </p>
          )}
          <div className={styles.mobileSound}>
            <button
              type="button"
              className={styles.secondary}
              onClick={() => setSounds(true)}
            >
              环境声
            </button>
          </div>
        </section>
        <div className={styles.desktopSound}>
          <SoundPanel />
        </div>
      </div>
      <Dialog open={sounds} onOpenChange={setSounds}>
        <DialogContent className={styles.dialog}>
          <DialogTitle>环境声</DialogTitle>
          <DialogDescription>选择声音和音量。</DialogDescription>
          <SoundPanel />
        </DialogContent>
      </Dialog>
    </main>
  );
}
