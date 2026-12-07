"use server";

import { and, asc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { importantDates, treeTasks, userPreferences } from "@/db/schema";
import { withAccount } from "@/lib/action";
import { getUserId } from "@/lib/user";
import {
  appTimeZone,
  calendarToday,
  isCalendarDate,
  parseCalendarDateTime,
} from "@/lib/calendar";
import type { DeadlineItem } from "@/lib/deadline-domain";
import {
  createTreeTask,
  updateTreeTask,
  toggleTaskStatus,
} from "@/app/actions/tree-tasks";

const saveSchema = z.object({
  id: z.uuid(),
  kind: z.enum(["date", "new-task", "task"]),
  taskId: z.number().int().positive().optional(),
  title: z.string().trim().min(1, "请填写事项名称").max(200),
  day: z.string().refine(isCalendarDate, "请选择有效日期"),
  time: z
    .string()
    .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
    .or(z.literal("")),
  revision: z.number().int().nonnegative().optional(),
  expectedDeadline: z.iso.datetime().nullable().optional(),
});

function refreshDeadlines() {
  for (const path of [
    "/",
    "/tasks",
    "/dashboard",
    "/morning-routine",
    "/lifespan",
  ])
    revalidatePath(path);
}

export async function readDeadlines() {
  return withAccount(async () => {
    const userId = await getUserId();
    const timeZone = appTimeZone();
    const [tasks, dates] = await Promise.all([
      db
        .select()
        .from(treeTasks)
        .where(eq(treeTasks.userId, userId))
        .orderBy(asc(treeTasks.id)),
      db
        .select()
        .from(importantDates)
        .where(
          and(
            eq(importantDates.userId, userId),
            isNull(importantDates.archivedAt),
          ),
        ),
    ]);
    const parentIds = new Set(tasks.map((task) => task.parentId));
    const items: DeadlineItem[] = tasks
      .filter((task) => task.deadline)
      .map((task) => ({
        id: String(task.id),
        kind: "task",
        title: task.title,
        day: calendarToday(task.deadline!, timeZone),
        dueAt: task.deadline!.toISOString(),
        completed: parentIds.has(task.id)
          ? task.progress === 100
          : task.status === "done",
        revision: 0,
        hasChildren: parentIds.has(task.id),
      }));
    items.push(
      ...dates.map(
        (date): DeadlineItem => ({
          id: date.id,
          kind: "date",
          title: date.title,
          day: date.day,
          dueAt: date.dueAt?.toISOString() ?? null,
          completed: date.completedAt !== null,
          revision: date.revision,
          hasChildren: false,
        }),
      ),
    );
    return {
      items,
      timeZone,
      tasks: tasks.map(({ id, title, deadline, priority }) => ({
        id,
        title,
        deadline: deadline?.toISOString() ?? null,
        priority,
      })),
    };
  });
}

export async function saveDeadline(input: z.input<typeof saveSchema>) {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "请检查日期",
    };
  return withAccount(async () => {
    const data = parsed.data;
    const userId = await getUserId();
    const dueAt = data.time
      ? parseCalendarDateTime(`${data.day}T${data.time}`)
      : null;
    if (data.time && !dueAt)
      return { ok: false as const, error: "该时刻在应用时区内无效" };
    if (data.kind !== "date") {
      // Tasks keep their existing minute-precision contract. Date-only entries
      // use important_dates, where no exact time is implied.
      if (!dueAt)
        return { ok: false as const, error: "任务截止请填写具体时刻" };
      let taskId = data.taskId;
      if (data.kind === "new-task") {
        const signature = JSON.stringify([data.title, data.day, data.time]);
        const key = "ddl-create:" + data.id;
        const [prior] = await db
          .select()
          .from(userPreferences)
          .where(
            and(
              eq(userPreferences.userId, userId),
              eq(userPreferences.prefKey, key),
            ),
          );
        if (prior)
          return prior.prefValue === signature
            ? { ok: true as const }
            : { ok: false as const, error: "这次提交已处理，请重新打开表单" };
        const created = await createTreeTask({ title: data.title });
        if (created.error) return { ok: false as const, error: created.error };
        taskId = created.id;
      }
      const [task] = await db
        .select()
        .from(treeTasks)
        .where(
          and(eq(treeTasks.id, taskId ?? 0), eq(treeTasks.userId, userId)),
        );
      if (!task) return { ok: false as const, error: "任务不存在" };
      const result = await updateTreeTask({
        id: task.id,
        timing: {
          expected: {
            priority: task.priority,
            deadline:
              data.kind === "new-task" ? null : (data.expectedDeadline ?? null),
          },
          deadlineLocal: `${data.day}T${data.time}`,
        },
      });
      if (result.error) return { ok: false as const, error: result.error };
      if (data.kind === "new-task")
        await db
          .insert(userPreferences)
          .values({
            userId,
            prefKey: "ddl-create:" + data.id,
            prefValue: JSON.stringify([data.title, data.day, data.time]),
          });
    } else {
      const [current] = await db
        .select()
        .from(importantDates)
        .where(eq(importantDates.id, data.id));
      if (current) {
        if (
          data.revision === undefined &&
          current.title === data.title &&
          current.day === data.day &&
          current.dueAt?.toISOString() === dueAt?.toISOString()
        )
          return { ok: true as const };
        if (data.revision !== current.revision)
          return {
            ok: false as const,
            error: "日期已在别处更新，请重新打开核对",
          };
        await db
          .update(importantDates)
          .set({
            title: data.title,
            day: data.day,
            dueAt,
            revision: current.revision + 1,
          })
          .where(eq(importantDates.id, current.id));
      } else {
        await db
          .insert(importantDates)
          .values({
            id: data.id,
            userId,
            title: data.title,
            day: data.day,
            dueAt,
          });
      }
    }
    refreshDeadlines();
    return { ok: true as const };
  });
}

export async function finishImportantDate(
  id: string,
  revision: number,
  archive = false,
) {
  if (!z.uuid().safeParse(id).success || !Number.isInteger(revision))
    return { ok: false, error: "日期无效" };
  return withAccount(async () => {
    const [current] = await db
      .select()
      .from(importantDates)
      .where(eq(importantDates.id, id));
    if (!current) return { ok: false, error: "日期不存在" };
    if (current.revision !== revision)
      return { ok: false, error: "日期已在别处更新，请重新打开核对" };
    await db
      .update(importantDates)
      .set({
        ...(archive
          ? { archivedAt: new Date() }
          : { completedAt: current.completedAt ? null : new Date() }),
        revision: current.revision + 1,
      })
      .where(eq(importantDates.id, id));
    refreshDeadlines();
    return { ok: true };
  });
}

export async function setDeadlineTaskComplete(id: number, completed: boolean) {
  if (!Number.isSafeInteger(id) || id <= 0 || typeof completed !== "boolean")
    return { ok: false, error: "任务无效" };
  return withAccount(async () => {
    const [task] = await db
      .select()
      .from(treeTasks)
      .where(eq(treeTasks.id, id));
    if (!task) return { ok: false, error: "任务不存在" };
    const [child] = await db
      .select({ id: treeTasks.id })
      .from(treeTasks)
      .where(eq(treeTasks.parentId, id))
      .limit(1);
    if (child) return { ok: false, error: "请在任务树中完成子任务" };
    if ((task.status === "done") !== completed) {
      const result = await toggleTaskStatus(id);
      if (result.error) return { ok: false, error: result.error };
    }
    refreshDeadlines();
    return { ok: true };
  });
}
