import { and, asc, desc, eq, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  focusReviews,
  focusSessions,
  focusTimers,
  habits,
  importantDates,
  treeTasks,
} from "@/db/schema";
import { getUserId } from "@/lib/user";
import { appTimeZone, calendarToday } from "@/lib/calendar";
import { focusElapsed } from "@/lib/focus-domain";

const sourceSchema = z.object({
  kind: z.enum(["task", "habit", "date"]),
  id: z.string().min(1).max(80),
});
export const startFocusSchema = z.object({
  id: z.uuid(),
  timerId: z.uuid().optional(),
  title: z.string().trim().min(1).max(200),
  mode: z.enum(["countdown", "stopwatch"]),
  minutes: z.number().int().min(1).max(180).default(25),
  source: sourceSchema.optional(),
});
export const focusCommandSchema = z.object({
  id: z.uuid(),
  revision: z.number().int().nonnegative(),
  type: z.enum(["pause", "resume", "finish", "boundary", "adjust"]),
  delta: z.union([z.literal(-60), z.literal(60)]).optional(),
});
export const timerSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(200),
  mode: z.enum(["countdown", "stopwatch"]),
  minutes: z.number().int().min(1).max(180).default(25),
});
export const reviewSchema = z
  .object({
    sessionId: z.uuid(),
    outcome: z.string().trim().max(2000),
    signal: z.string().trim().max(2000),
    nextStep: z.string().trim().max(2000),
  })
  .refine(
    (data) => data.outcome || data.signal || data.nextStep,
    "请至少留下一个线索",
  );

export async function readActiveFocus(now = new Date()) {
  const [session] = await db
    .select()
    .from(focusSessions)
    .where(isNull(focusSessions.endedAt));
  if (!session) return null;
  if (
    session.runningSince &&
    session.targetSeconds !== null &&
    focusElapsed(session, now.getTime()) >= session.targetSeconds * 1000
  ) {
    const endAt = new Date(
      session.runningSince.getTime() +
        Math.max(0, session.targetSeconds * 1000 - session.elapsedMs),
    );
    await db
      .update(focusSessions)
      .set({
        elapsedMs: session.targetSeconds * 1000,
        runningSince: null,
        endedAt: endAt,
        endReason: "elapsed",
        revision: session.revision + 1,
      })
      .where(eq(focusSessions.id, session.id));
    return null;
  }
  return session;
}

export async function startFocus(input: z.output<typeof startFocusSchema>) {
  const userId = await getUserId();
  const [prior] = await db
    .select()
    .from(focusSessions)
    .where(eq(focusSessions.id, input.id));
  if (prior) return { ok: true as const, session: prior };
  const active = await readActiveFocus();
  if (active)
    return { ok: true as const, session: active, resumedExisting: true };
  let title = input.title;
  let mode = input.mode;
  let targetSeconds = mode === "countdown" ? input.minutes * 60 : null;
  if (input.timerId) {
    const [timer] = await db
      .select()
      .from(focusTimers)
      .where(
        and(eq(focusTimers.id, input.timerId), isNull(focusTimers.archivedAt)),
      );
    if (!timer)
      return { ok: false as const, error: "计时器已归档，请重新选择" };
    title = timer.name;
    mode = timer.mode as typeof mode;
    targetSeconds = timer.targetSeconds;
  }
  const source = input.source;
  if (source) {
    let found = false;
    if (
      source.kind === "task" &&
      /^[1-9]\d*$/.test(source.id) &&
      Number(source.id) <= 2147483647
    )
      found =
        (
          await db
            .select({ id: treeTasks.id })
            .from(treeTasks)
            .where(eq(treeTasks.id, Number(source.id)))
        ).length > 0;
    if (z.uuid().safeParse(source.id).success) {
      if (source.kind === "habit")
        found =
          (
            await db
              .select({ id: habits.id })
              .from(habits)
              .where(
                and(
                  eq(habits.id, source.id),
                  isNull(habits.deletedAt),
                  sql`${habits.activeSlot} is not null`,
                ),
              )
          ).length > 0;
      if (source.kind === "date")
        found =
          (
            await db
              .select({ id: importantDates.id })
              .from(importantDates)
              .where(
                and(
                  eq(importantDates.id, source.id),
                  isNull(importantDates.archivedAt),
                ),
              )
          ).length > 0;
    }
    if (!found)
      return { ok: false as const, error: "来源事项已失效，请重新选择" };
  }
  const now = new Date();
  const [session] = await db
    .insert(focusSessions)
    .values({
      id: input.id,
      userId,
      timerId: input.timerId ?? null,
      title,
      mode,
      initialTargetSeconds: targetSeconds,
      targetSeconds,
      startedAt: now,
      runningSince: now,
      sourceTaskId: source?.kind === "task" ? Number(source.id) : null,
      sourceHabitId: source?.kind === "habit" ? source.id : null,
      sourceDateId: source?.kind === "date" ? source.id : null,
    })
    .returning();
  return { ok: true as const, session };
}

export async function applyFocusCommand(
  input: z.output<typeof focusCommandSchema>,
) {
  await readActiveFocus();
  const [session] = await db
    .select()
    .from(focusSessions)
    .where(eq(focusSessions.id, input.id));
  if (!session) return { ok: false as const, error: "专注记录不存在" };
  if (session.endedAt) return { ok: true as const, session };
  if (
    (input.type === "pause" && !session.runningSince) ||
    (input.type === "resume" && session.runningSince) ||
    (input.type === "boundary" && session.boundaryMs !== null)
  )
    return { ok: true as const, session };
  if (input.revision !== session.revision)
    return { ok: false as const, error: "计时已在别处更新，请重试" };
  const now = new Date();
  const elapsedMs = focusElapsed(session, now.getTime());
  const patch: Partial<typeof focusSessions.$inferInsert> = {
    elapsedMs,
    runningSince: session.runningSince ? now : null,
    revision: session.revision + 1,
  };
  switch (input.type) {
    case "pause":
      patch.runningSince = null;
      break;
    case "resume":
      patch.runningSince = now;
      break;
    case "finish":
      patch.runningSince = null;
      patch.endedAt = now;
      patch.endReason = "manual";
      break;
    case "boundary":
      if (session.mode !== "stopwatch")
        return { ok: false as const, error: "请在正计时中标记注意力边界" };
      patch.boundaryMs = session.boundaryMs ?? elapsedMs;
      break;
    case "adjust": {
      if (session.targetSeconds === null || input.delta === undefined)
        return { ok: false as const, error: "请在倒计时中调整时长" };
      const target = session.targetSeconds + input.delta;
      if (target > 10800 || target * 1000 <= elapsedMs || target < 1)
        return { ok: false as const, error: "本轮时长已到调整边界" };
      patch.targetSeconds = target;
      break;
    }
  }
  const [updated] = await db
    .update(focusSessions)
    .set(patch)
    .where(eq(focusSessions.id, session.id))
    .returning();
  return { ok: true as const, session: updated };
}

export async function readFocusDashboard() {
  const active = await readActiveFocus();
  const [timers, recent, totals] = await Promise.all([
    db
      .select()
      .from(focusTimers)
      .where(isNull(focusTimers.archivedAt))
      .orderBy(asc(focusTimers.createdAt)),
    db
      .select({ session: focusSessions, review: focusReviews })
      .from(focusSessions)
      .leftJoin(focusReviews, eq(focusReviews.sessionId, focusSessions.id))
      .where(sql`${focusSessions.endedAt} is not null`)
      .orderBy(desc(focusSessions.endedAt), desc(focusSessions.id))
      .limit(40),
    db
      .select({
        elapsedMs: sql<number>`coalesce(sum(${focusSessions.elapsedMs}), 0)::float8`,
        count: sql<number>`count(*)::int`,
        todayMs: sql<number>`coalesce(sum(${focusSessions.elapsedMs}) filter (where (${focusSessions.endedAt} at time zone ${appTimeZone()})::date = ${calendarToday()}::date), 0)::float8`,
      })
      .from(focusSessions)
      .where(sql`${focusSessions.endedAt} is not null`),
  ]);
  const [boundary] = await db
    .select({ milliseconds: focusSessions.boundaryMs })
    .from(focusSessions)
    .innerJoin(focusReviews, eq(focusReviews.sessionId, focusSessions.id))
    .where(
      and(
        eq(focusSessions.mode, "stopwatch"),
        sql`${focusSessions.boundaryMs} > 0`,
      ),
    )
    .orderBy(desc(focusReviews.savedAt))
    .limit(1);
  return {
    active,
    timers,
    recent,
    totals: totals[0],
    boundaryMs: boundary?.milliseconds ?? null,
    timeZone: appTimeZone(),
  };
}

export async function readFocusSamples(
  limit: number,
  cursor?: { savedAt: string; id: string },
) {
  const rows = await db
    .select({ session: focusSessions, review: focusReviews })
    .from(focusReviews)
    .innerJoin(focusSessions, eq(focusSessions.id, focusReviews.sessionId))
    .where(
      cursor
        ? or(
            lt(focusReviews.savedAt, new Date(cursor.savedAt)),
            and(
              eq(focusReviews.savedAt, new Date(cursor.savedAt)),
              lt(focusReviews.sessionId, cursor.id),
            ),
          )
        : undefined,
    )
    .orderBy(desc(focusReviews.savedAt), desc(focusReviews.sessionId))
    .limit(limit + 1);
  const visible = rows.slice(0, limit);
  const last = visible.at(-1);
  return {
    schemaVersion: 1,
    samples: visible.map(({ session, review }) => ({
      id: session.id,
      title: session.title,
      mode: session.mode,
      startedAt: session.startedAt.toISOString(),
      endedAt: session.endedAt?.toISOString(),
      elapsedSeconds: Math.floor(session.elapsedMs / 1000),
      initialTargetSeconds: session.initialTargetSeconds,
      targetSeconds: session.targetSeconds,
      boundarySeconds:
        session.boundaryMs === null
          ? null
          : Math.floor(session.boundaryMs / 1000),
      endReason: session.endReason,
      outcome: review.outcome,
      signal: review.signal,
      nextStep: review.nextStep,
      savedAt: review.savedAt.toISOString(),
    })),
    nextCursor:
      rows.length > limit && last
        ? Buffer.from(
            JSON.stringify({
              savedAt: last.review.savedAt.toISOString(),
              id: last.review.sessionId,
            }),
          ).toString("base64url")
        : null,
  };
}
