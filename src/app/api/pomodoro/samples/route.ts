import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, withAccountDatabase } from "@/db";
import { userPreferences } from "@/db/schema";
import { withApiAccount } from "@/lib/action";
import { focusTokenHash, verifyFocusAccess } from "@/lib/focus-access";
import { readFocusSamples } from "@/lib/focus-store";

const cursorSchema = z.object({ savedAt: z.iso.datetime(), id: z.uuid() });

export async function GET(request: Request) {
  const headers = {
    "Cache-Control": "private, no-store",
    Vary: "Authorization, Cookie",
  };
  const url = new URL(request.url);
  const limit = Number(url.searchParams.get("limit") ?? 50);
  let cursor: z.infer<typeof cursorSchema> | undefined;
  try {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100)
      throw new Error("limit");
    const raw = url.searchParams.get("cursor");
    if (raw) {
      if (raw.length > 500) throw new Error("cursor");
      cursor = cursorSchema.parse(
        JSON.parse(Buffer.from(raw, "base64url").toString()),
      );
    }
  } catch {
    return Response.json({ error: "分页参数无效" }, { status: 400, headers });
  }
  const authorization = request.headers.get("Authorization");
  if (!authorization)
    return withApiAccount(async () =>
      Response.json(await readFocusSamples(limit, cursor), { headers }),
    );
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";
  const access = verifyFocusAccess(token);
  if (!access)
    return Response.json(
      { error: "读取授权无效或已过期" },
      { status: 401, headers },
    );
  return withAccountDatabase(access.sub, async () => {
    const [row] = await db
      .select()
      .from(userPreferences)
      .where(
        and(
          eq(userPreferences.userId, access.sub),
          eq(userPreferences.prefKey, "focus_read_access"),
        ),
      );
    const value = row
      ? (JSON.parse(row.prefValue) as { hash: string; expiresAt: string })
      : null;
    if (
      !value ||
      value.hash !== focusTokenHash(token) ||
      Date.parse(value.expiresAt) <= Date.now()
    )
      return Response.json(
        { error: "读取授权已失效" },
        { status: 401, headers },
      );
    return Response.json(await readFocusSamples(limit, cursor), { headers });
  });
}
