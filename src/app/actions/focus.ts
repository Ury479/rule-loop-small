"use server";

import { eq, isNull, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { focusReviews, focusSessions, focusTimers } from "@/db/schema";
import { withAccount } from "@/lib/action";
import { getUserId } from "@/lib/user";
import {
  applyFocusCommand,
  focusCommandSchema,
  readActiveFocus,
  readFocusDashboard,
  reviewSchema,
  startFocus,
  startFocusSchema,
  timerSchema,
} from "@/lib/focus-store";

function refreshFocus() {
  revalidatePath("/pomodoro");
  revalidatePath("/");
}

export async function getFocusDashboard() {
  return withAccount(readFocusDashboard);
}

export async function getActiveFocus() {
  return withAccount(readActiveFocus);
}

export async function getFocusSession(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  return withAccount(async () => {
    await readActiveFocus();
    const [row] = await db
      .select({ session: focusSessions, review: focusReviews })
      .from(focusSessions)
      .leftJoin(focusReviews, eq(focusSessions.id, focusReviews.sessionId))
      .where(eq(focusSessions.id, id));
    return row ?? null;
  });
}

export async function beginFocus(input: z.input<typeof startFocusSchema>) {
  const parsed = startFocusSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false as const, error: "请检查名称和计时时长" };
  const result = await withAccount(() => startFocus(parsed.data));
  refreshFocus();
  return result;
}

export async function changeFocus(input: z.input<typeof focusCommandSchema>) {
  const parsed = focusCommandSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "计时操作无效" };
  const result = await withAccount(() => applyFocusCommand(parsed.data));
  refreshFocus();
  return result;
}

export async function saveFocusTimer(input: z.input<typeof timerSchema>) {
  const parsed = timerSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false as const, error: "请检查名称和计时时长" };
  return withAccount(async () => {
    const { id, name, mode, minutes } = parsed.data;
    const userId = await getUserId();
    const [prior] = await db
      .select()
      .from(focusTimers)
      .where(eq(focusTimers.id, id));
    if (prior)
      return prior.name === name &&
        prior.mode === mode &&
        prior.targetSeconds === (mode === "countdown" ? minutes * 60 : null)
        ? { ok: true as const, timer: prior }
        : { ok: false as const, error: "这次提交已处理，请重新打开表单" };
    const [timer] = await db
      .insert(focusTimers)
      .values({
        id,
        userId,
        name,
        mode,
        targetSeconds: mode === "countdown" ? minutes * 60 : null,
      })
      .returning();
    refreshFocus();
    return { ok: true as const, timer };
  });
}

export async function archiveFocusTimer(id: string) {
  if (!z.uuid().safeParse(id).success)
    return { ok: false, error: "计时器无效" };
  return withAccount(async () => {
    const [timer] = await db
      .update(focusTimers)
      .set({ archivedAt: new Date() })
      .where(and(eq(focusTimers.id, id), isNull(focusTimers.archivedAt)))
      .returning();
    refreshFocus();
    return { ok: !!timer };
  });
}

export async function saveFocusReview(input: z.input<typeof reviewSchema>) {
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "请检查复盘内容",
    };
  return withAccount(async () => {
    const { sessionId, outcome, signal, nextStep } = parsed.data;
    const [session] = await db
      .select()
      .from(focusSessions)
      .where(eq(focusSessions.id, sessionId));
    if (!session?.endedAt)
      return { ok: false as const, error: "请先结束这场专注" };
    await db
      .insert(focusReviews)
      .values({
        sessionId,
        userId: await getUserId(),
        outcome,
        signal,
        nextStep,
      })
      .onConflictDoUpdate({
        target: focusReviews.sessionId,
        set: { outcome, signal, nextStep, savedAt: new Date() },
      });
    refreshFocus();
    return { ok: true as const };
  });
}
