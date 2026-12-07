"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { ArrowRight, Plus } from "lucide-react";
import {
  finishImportantDate,
  readDeadlines,
  saveDeadline,
  setDeadlineTaskComplete,
} from "@/app/actions/deadlines";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFocus } from "@/components/focus-provider";
import { useTranslator } from "@/components/page-translator";
import { calendarDateTime, calendarToday } from "@/lib/calendar";
import {
  deadlineState,
  orderDeadlines,
  type DeadlineItem,
} from "@/lib/deadline-domain";
import { focusClock } from "@/lib/focus-domain";
import styles from "./home-focus.module.css";

type Data = Awaited<ReturnType<typeof readDeadlines>>;

function Remaining({
  item,
  now,
  timeZone,
  large = false,
}: {
  item: DeadlineItem;
  now: number;
  timeZone: string;
  large?: boolean;
}) {
  const { lang } = useTranslator();
  const state = deadlineState(item, now, timeZone);
  let value: string;
  if (!item.dueAt)
    value =
      state.days === 0
        ? lang === "en"
          ? "Today"
          : "今天"
        : state.overdue
          ? lang === "en"
            ? `${-state.days} days past`
            : `已到期 ${-state.days} 天`
          : lang === "en"
            ? `${state.days} days`
            : `${state.days} 天`;
  else if (state.overdue)
    value =
      lang === "en"
        ? `${Math.max(1, Math.floor(-state.remainingMs / 3_600_000))}h overdue`
        : `已逾期 ${Math.max(1, Math.floor(-state.remainingMs / 3_600_000))} 小时`;
  else if (state.urgent) value = focusClock(state.remainingMs / 1000);
  else {
    const days = Math.floor(state.remainingMs / 86_400_000);
    const hours = Math.floor(state.remainingMs / 3_600_000) % 24;
    value = lang === "en" ? `${days}d ${hours}h` : `${days} 天 ${hours} 小时`;
  }
  return (
    <span
      data-no-translate
      className={`${large ? styles.countdown : "font-mono text-sm"} ${state.overdue ? styles.overdue : state.near ? styles.near : ""}`}
    >
      {value}
    </span>
  );
}

function DeadlineEditor({
  data,
  item,
  onClose,
}: {
  data: Data;
  item: DeadlineItem | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [requestId] = useState(() =>
    item?.kind === "date" ? item.id : crypto.randomUUID(),
  );
  const [kind, setKind] = useState<"date" | "new-task" | "task">(
    item?.kind ?? "date",
  );
  const [taskId, setTaskId] = useState(
    item?.kind === "task" ? Number(item.id) : (data.tasks[0]?.id ?? 0),
  );
  const [title, setTitle] = useState(item?.title ?? "");
  const [day, setDay] = useState(item?.day ?? calendarToday());
  const [time, setTime] = useState(
    item?.dueAt
      ? calendarDateTime(new Date(item.dueAt), data.timeZone).slice(11)
      : "",
  );
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const selectedTask = data.tasks.find((task) => task.id === taskId);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent className={styles.dialog}>
        <DialogTitle>{item ? "编辑 DDL" : "新增 DDL"}</DialogTitle>
        <DialogDescription>{data.timeZone}</DialogDescription>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (lock.current) return;
            lock.current = true;
            setError(null);
            startTransition(async () => {
              try {
                const result = await saveDeadline({
                  id: requestId,
                  kind,
                  taskId: kind === "task" ? taskId : undefined,
                  title: kind === "task" ? (selectedTask?.title ?? "") : title,
                  day,
                  time,
                  revision: item?.revision,
                  expectedDeadline:
                    item?.kind === "task"
                      ? item.dueAt
                      : (selectedTask?.deadline ?? null),
                });
                if (!result.ok) {
                  setError(result.error);
                  return;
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
            {!item && (
              <label className={styles.field}>
                事项类型
                <select
                  value={kind}
                  onChange={(event) =>
                    setKind(event.target.value as typeof kind)
                  }
                >
                  <option value="date">重要日期</option>
                  <option value="new-task">新建带期限任务</option>
                  <option value="task">关联已有任务</option>
                </select>
              </label>
            )}
            {kind === "task" ? (
              <label className={styles.field}>
                关联任务
                <select
                  value={taskId}
                  onChange={(event) => setTaskId(Number(event.target.value))}
                  disabled={!!item}
                >
                  {data.tasks.map((task) => (
                    <option key={task.id} value={task.id} data-no-translate>
                      {task.title}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className={styles.field}>
                事项名称
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  required
                  maxLength={200}
                />
              </label>
            )}
            <div className={styles.fieldGrid}>
              <label className={styles.field}>
                截止日期
                <input
                  type="date"
                  value={day}
                  onChange={(event) => setDay(event.target.value)}
                  required
                />
              </label>
              <label className={styles.field}>
                {kind === "date" ? "具体时刻（选填）" : "具体时刻"}
                <input
                  type="time"
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                  required={kind !== "date"}
                />
              </label>
            </div>
            {kind === "date" && (
              <p className={`${styles.muted} mt-3`}>
                只填日期时，当天显示「今天」，次日显示「已到期」。
              </p>
            )}
            {error && (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            )}
            <div className={styles.actions}>
              <button type="button" className={styles.quiet} onClick={onClose}>
                取消
              </button>
              <button className={styles.primary} type="submit">
                {pending ? "保存中…" : "保存"}
              </button>
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeadlineWorkspace({
  data,
  home = false,
  children,
}: {
  data: Data;
  home?: boolean;
  children?: ReactNode;
}) {
  const focus = useFocus();
  const router = useRouter();
  const { lang } = useTranslator();
  const [editor, setEditor] = useState<{ item: DeadlineItem | null } | null>(
    null,
  );
  const [showCompleted, setShowCompleted] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const ordered = orderDeadlines(data.items, now, data.timeZone);
  const dateFormat = new Intl.DateTimeFormat(lang === "en" ? "en" : "zh-CN", {
    timeZone: data.timeZone,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  function openFocus(item: DeadlineItem) {
    void focus.open({
      title: item.title,
      source: { kind: item.kind, id: item.id },
    });
  }
  function complete(item: DeadlineItem, archive = false) {
    if (lock.current) return;
    lock.current = true;
    setError(null);
    startTransition(async () => {
      try {
        const result =
          item.kind === "date"
            ? await finishImportantDate(item.id, item.revision, archive)
            : await setDeadlineTaskComplete(Number(item.id), !item.completed);
        if ("error" in result && result.error) {
          setError(result.error);
          return;
        }
        router.refresh();
      } catch {
        setError("暂时无法保存，请重试");
      } finally {
        lock.current = false;
      }
    });
  }
  const dueLabel = (item: DeadlineItem) =>
    item.dueAt ? dateFormat.format(new Date(item.dueAt)) : item.day;
  function row(item: DeadlineItem) {
    return (
      <li key={`${item.kind}-${item.id}`} className={styles.row}>
        <div className={styles.rowContent}>
          {item.kind === "task" ? (
            <Link
              className={styles.rowTitle}
              href={`/tasks?task=${item.id}#task-${item.id}`}
              data-no-translate
            >
              {item.title}
            </Link>
          ) : (
            <button
              type="button"
              className={styles.rowTitle}
              onClick={() => setEditor({ item })}
              data-no-translate
            >
              {item.title}
            </button>
          )}
          <p className={styles.muted}>
            <span>{item.kind === "task" ? "任务截止" : "重要日期"}</span>
            <span data-no-translate> · {dueLabel(item)}</span>
          </p>
        </div>
        <div className={styles.rowActions}>
          {item.completed ? (
            <span className={styles.muted}>已完成</span>
          ) : (
            <Remaining item={item} now={now} timeZone={data.timeZone} />
          )}
          <button
            type="button"
            className={styles.quiet}
            onClick={() => setEditor({ item })}
          >
            改期
          </button>
          {!item.completed && (
            <button
              type="button"
              className={styles.quiet}
              disabled={focus.busy}
              onClick={() => openFocus(item)}
            >
              专注
            </button>
          )}
          {!item.hasChildren && (
            <button
              type="button"
              className={styles.quiet}
              disabled={pending}
              onClick={() => complete(item)}
            >
              {item.completed ? "恢复" : "完成"}
            </button>
          )}
          {item.kind === "date" && (
            <button
              type="button"
              className={styles.quiet}
              disabled={pending}
              onClick={() => complete(item, true)}
            >
              归档
            </button>
          )}
        </div>
      </li>
    );
  }

  const primary = ordered.primary;
  return (
    <div className={styles.workspace}>
      {!home && (
        <div className={styles.sectionHead}>
          <h2>DDL 清单</h2>
          <button
            className={styles.primary}
            type="button"
            onClick={() => setEditor({ item: null })}
          >
            <Plus size={17} />
            新增 DDL
          </button>
        </div>
      )}
      <div className={home ? styles.homeGrid : ""}>
        <div className={home ? styles.primaryColumn : ""}>
          {home && (
            <section className={styles.hero} aria-label="最近 DDL">
              <div className={styles.sectionHead}>
                <span className={styles.muted}>最近 DDL</span>
                <button
                  type="button"
                  className={styles.quiet}
                  onClick={() => setEditor({ item: null })}
                >
                  <Plus size={16} />
                  新增 DDL
                </button>
              </div>
              {primary ? (
                <>
                  <div className="my-6" role="timer" aria-live="off">
                    <Remaining
                      item={primary}
                      now={now}
                      timeZone={data.timeZone}
                      large
                    />
                  </div>
                  <h2 data-no-translate>{primary.title}</h2>
                  <p className={styles.muted} data-no-translate>
                    {dueLabel(primary)}
                  </p>
                  <div className={styles.actions}>
                    <button
                      className={styles.primary}
                      type="button"
                      disabled={focus.busy}
                      onClick={() => openFocus(primary)}
                    >
                      开始专注
                      <ArrowRight size={17} />
                    </button>
                    {primary.kind === "task" ? (
                      <Link
                        className={styles.quiet}
                        href={`/tasks?task=${primary.id}#task-${primary.id}`}
                      >
                        查看任务
                      </Link>
                    ) : (
                      <button
                        className={styles.quiet}
                        type="button"
                        onClick={() => setEditor({ item: primary })}
                      >
                        编辑日期
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className={styles.empty}>
                  <h2>还没有待处理的 DDL</h2>
                  <p className="mt-2">添加下一件有期限的事。</p>
                  <button
                    type="button"
                    className={`${styles.primary} mt-4`}
                    onClick={() => setEditor({ item: null })}
                  >
                    新增 DDL
                  </button>
                </div>
              )}
              {(error || focus.error) && (
                <p role="alert" className={styles.error}>
                  {error ?? focus.error}
                </p>
              )}
            </section>
          )}
          <div className={home ? styles.upcoming : ""}>
            {ordered.overdue.length > 0 && (
              <section className={styles.list} aria-label="逾期事项">
                <div className={styles.sectionHead}>
                  <h2>逾期事项</h2>
                  <span className={styles.overdue} data-no-translate>
                    {ordered.overdue.length}
                  </span>
                </div>
                <ul>
                  {(home ? ordered.overdue.slice(0, 3) : ordered.overdue).map(
                    row,
                  )}
                </ul>
              </section>
            )}
            <section className={styles.list} aria-label="接下来">
              <div className={styles.sectionHead}>
                <h2>接下来</h2>
                {home && (
                  <Link href="/tasks?view=deadlines" className={styles.quiet}>
                    全部事项
                    <ArrowRight size={15} />
                  </Link>
                )}
              </div>
              <ul>
                {(home
                  ? ordered.upcoming
                      .filter((item) => item !== primary)
                      .slice(0, 3)
                  : ordered.upcoming
                ).map(row)}
              </ul>
              {ordered.upcoming.length === 0 && (
                <p className={styles.empty}>暂无未到期的事项。</p>
              )}
            </section>
            {!home && (
              <>
                <button
                  className={styles.quiet}
                  type="button"
                  aria-expanded={showCompleted}
                  onClick={() => setShowCompleted(!showCompleted)}
                >
                  已完成事项
                </button>
                {showCompleted && (
                  <ul>
                    {data.items.filter((item) => item.completed).map(row)}
                  </ul>
                )}
                {error && (
                  <p role="alert" className={styles.error}>
                    {error}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
        {home && <div className={styles.habitColumn}>{children}</div>}
      </div>
      {editor && (
        <DeadlineEditor
          data={data}
          item={editor.item}
          onClose={() => setEditor(null)}
        />
      )}
    </div>
  );
}
