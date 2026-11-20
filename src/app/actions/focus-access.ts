"use server";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { userPreferences } from "@/db/schema";
import { withAccount } from "@/lib/action";
import { issueFocusAccess } from "@/lib/focus-access";
import { getUserId } from "@/lib/user";

export async function getFocusAccess() {
  return withAccount(async () => {
    const [row] = await db
      .select()
      .from(userPreferences)
      .where(
        and(
          eq(userPreferences.userId, await getUserId()),
          eq(userPreferences.prefKey, "focus_read_access"),
        ),
      );
    if (!row) return null;
    const value = JSON.parse(row.prefValue) as { expiresAt: string };
    return {
      expiresAt: value.expiresAt,
      active: Date.parse(value.expiresAt) > Date.now(),
    };
  });
}

export async function createFocusAccess() {
  return withAccount(async () => {
    const userId = await getUserId();
    const access = issueFocusAccess(userId);
    await db
      .insert(userPreferences)
      .values({
        userId,
        prefKey: "focus_read_access",
        prefValue: JSON.stringify({
          hash: access.hash,
          expiresAt: access.expiresAt,
        }),
      })
      .onConflictDoUpdate({
        target: [userPreferences.userId, userPreferences.prefKey],
        set: {
          prefValue: JSON.stringify({
            hash: access.hash,
            expiresAt: access.expiresAt,
          }),
          updatedAt: new Date(),
        },
      });
    return { token: access.token, expiresAt: access.expiresAt };
  });
}

export async function revokeFocusAccess() {
  return withAccount(async () => {
    await db
      .delete(userPreferences)
      .where(
        and(
          eq(userPreferences.userId, await getUserId()),
          eq(userPreferences.prefKey, "focus_read_access"),
        ),
      );
    return { ok: true };
  });
}
