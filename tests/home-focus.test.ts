import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { pool, withAccountDatabase } from "@/db";
import { identity } from "./identity";
import {
  saveDeadline,
  readDeadlines,
  setDeadlineTaskComplete,
} from "@/app/actions/deadlines";
import {
  createTreeTask,
  deleteTreeTask,
  updateTreeTask,
} from "@/app/actions/tree-tasks";
import {
  beginFocus,
  changeFocus,
  getActiveFocus,
  getFocusSession,
  saveFocusReview,
  saveFocusTimer,
} from "@/app/actions/focus";
import {
  createFocusAccess,
  revokeFocusAccess,
} from "@/app/actions/focus-access";
import { GET } from "@/app/api/pomodoro/samples/route";
import {
  deadlineState,
  orderDeadlines,
  type DeadlineItem,
} from "@/lib/deadline-domain";
import { boundaryMinutes } from "@/lib/focus-domain";
import { focusTokenHash, verifyFocusAccess } from "@/lib/focus-access";
import { readFocusSamples } from "@/lib/focus-store";

const admin = new Pool({
  connectionString: process.env.MIGRATION_DATABASE_URL,
});
const owner = "home-focus-test-owner";
const other = "home-focus-test-other";
const instant = Date.parse("2030-01-01T03:00:00Z");

beforeAll(async () => {
  if (!new URL(process.env.DATABASE_URL!).pathname.endsWith("_test"))
    throw new Error("Dedicated test database required");
  await admin.query('DELETE FROM "user" WHERE id = ANY($1)', [[owner, other]]);
  for (const id of [owner, other])
    await admin.query(
      'INSERT INTO "user" (id, name, email) VALUES ($1,$1,$2)',
      [id, id + "@ruleloop.test"],
    );
});
beforeEach(async () => {
  identity.userId = owner;
  for (const table of [
    "focus_reviews",
    "focus_sessions",
    "focus_timers",
    "important_dates",
    "tree_tasks",
    "user_preferences",
  ])
    await admin.query(`DELETE FROM "${table}" WHERE "userId" = ANY($1)`, [
      [owner, other],
    ]);
});
afterEach(() => vi.useRealTimers());
afterAll(async () => {
  await admin.query('DELETE FROM "user" WHERE id = ANY($1)', [[owner, other]]);
  await admin.end();
  await pool.end();
});

function freeze(timestamp = instant) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(timestamp);
}
function advance(milliseconds: number) {
  vi.setSystemTime(Date.now() + milliseconds);
}

describe("deadline precision and existing task integration", () => {
  it("keeps date-only entries active through Bangkok midnight and selects upcoming before overdue", () => {
    const item: DeadlineItem = {
      id: "1",
      kind: "date",
      title: "Exam",
      day: "2030-01-01",
      dueAt: null,
      completed: false,
      revision: 0,
      hasChildren: false,
    };
    expect(
      deadlineState(item, Date.parse("2030-01-01T16:59:59Z"), "Asia/Bangkok"),
    ).toMatchObject({ overdue: false, days: 0 });
    expect(
      deadlineState(item, Date.parse("2030-01-01T17:00:00Z"), "Asia/Bangkok"),
    ).toMatchObject({ overdue: true, days: -1 });
    const next = { ...item, id: "2", day: "2030-01-05" };
    expect(
      orderDeadlines(
        [item, next],
        Date.parse("2030-01-02T03:00:00Z"),
        "Asia/Bangkok",
      ).primary,
    ).toBe(next);
  });

  it("creates one task and its deadline atomically across a retried request", async () => {
    const input = {
      id: randomUUID(),
      kind: "new-task" as const,
      title: "Focus delivery",
      day: "2030-01-02",
      time: "09:30",
    };
    expect(await saveDeadline(input)).toMatchObject({ ok: true });
    expect(await saveDeadline(input)).toMatchObject({ ok: true });
    const data = await readDeadlines();
    expect(data.items).toHaveLength(1);
    expect(data.items[0].dueAt).toBe("2030-01-02T02:30:00.000Z");
    expect(
      await saveDeadline({ ...input, title: "Changed retry" }),
    ).toMatchObject({ ok: false });
    expect(
      await saveDeadline({ ...input, id: randomUUID(), day: "2030-02-30" }),
    ).toMatchObject({ ok: false });
    expect((await readDeadlines()).items).toHaveLength(1);
  });

  it("uses child progress for a parent deadline and completion requests are idempotent", async () => {
    const parent = await createTreeTask({ title: "Parent deadline" });
    if (!parent.id) throw new Error("Task creation failed");
    const child = await createTreeTask({ title: "Child", parentId: parent.id });
    if (!child.id) throw new Error("Task creation failed");
    await updateTreeTask({
      id: parent.id,
      timing: {
        expected: { priority: "P1", deadline: null },
        deadlineLocal: "2030-01-02T12:00",
      },
    });
    expect(await setDeadlineTaskComplete(parent.id, true)).toMatchObject({
      ok: false,
    });
    await setDeadlineTaskComplete(child.id, true);
    await setDeadlineTaskComplete(child.id, true);
    expect((await readDeadlines()).items[0]).toMatchObject({
      hasChildren: true,
      completed: true,
    });
  });
});

describe("persistent focus lifecycle", () => {
  it("measures effective attention, excludes pauses, saves one review and preserves history after source deletion", async () => {
    freeze();
    const task = await createTreeTask({ title: "Source task" });
    if (!task.id) throw new Error("Task creation failed");
    const started = await beginFocus({
      id: randomUUID(),
      title: "Measured work",
      mode: "stopwatch",
      source: { kind: "task", id: String(task.id) },
    });
    if (!started.ok) throw new Error(started.error);
    advance(1_104_000);
    const marked = await changeFocus({
      id: started.session.id,
      revision: 0,
      type: "boundary",
    });
    if (!marked.ok) throw new Error(marked.error);
    expect(marked.session.boundaryMs).toBe(1_104_000);
    advance(60_000);
    const paused = await changeFocus({
      id: started.session.id,
      revision: marked.session.revision,
      type: "pause",
    });
    if (!paused.ok) throw new Error(paused.error);
    advance(600_000);
    const resumed = await changeFocus({
      id: started.session.id,
      revision: paused.session.revision,
      type: "resume",
    });
    if (!resumed.ok) throw new Error(resumed.error);
    advance(120_000);
    const ended = await changeFocus({
      id: started.session.id,
      revision: resumed.session.revision,
      type: "finish",
    });
    expect(ended).toMatchObject({
      ok: true,
      session: { elapsedMs: 1_284_000, boundaryMs: 1_104_000 },
    });
    expect(boundaryMinutes(1_104_000)).toBe(19);
    const review = {
      sessionId: started.session.id,
      outcome: "Implemented the main flow",
      signal: "First distraction at 18:24",
      nextStep: "Try nineteen minutes",
    };
    await saveFocusReview(review);
    await saveFocusReview(review);
    const samples = await withAccountDatabase(owner, () =>
      readFocusSamples(10),
    );
    expect(samples.samples).toHaveLength(1);
    expect(samples.samples[0]).toMatchObject({
      elapsedSeconds: 1284,
      boundarySeconds: 1104,
    });
    await deleteTreeTask(task.id);
    expect((await getFocusSession(started.session.id))?.session).toMatchObject({
      title: "Measured work",
      sourceTaskId: null,
    });
    expect(await getActiveFocus()).toBeNull();
  });

  it("serializes concurrent starts and rejects other-account sources and forged references", async () => {
    const task = await createTreeTask({ title: "Owned task" });
    const starts = await Promise.all(
      [1, 2].map(() =>
        beginFocus({
          id: randomUUID(),
          title: "Concurrent",
          mode: "stopwatch",
        }),
      ),
    );
    expect(starts.every((result) => result.ok)).toBe(true);
    expect(
      new Set(
        starts.filter((result) => result.ok).map((result) => result.session.id),
      ).size,
    ).toBe(1);
    const active = await getActiveFocus();
    identity.userId = other;
    expect(await getFocusSession(active!.id)).toBeNull();
    expect(
      await beginFocus({
        id: randomUUID(),
        title: "Forged",
        mode: "stopwatch",
        source: { kind: "task", id: String(task.id) },
      }),
    ).toMatchObject({ ok: false });
    expect(
      await beginFocus({
        id: randomUUID(),
        title: "Invalid task",
        mode: "stopwatch",
        source: { kind: "task", id: "999999999999999999999" },
      }),
    ).toMatchObject({ ok: false });
  });

  it("automatically ends a countdown at its target even after the page was closed", async () => {
    freeze();
    const id = randomUUID();
    const timer = await saveFocusTimer({
      id: randomUUID(),
      name: "One minute",
      mode: "countdown",
      minutes: 1,
    });
    if (!timer.ok) throw new Error(timer.error);
    const start = await beginFocus({
      id,
      title: "Ignored preset override",
      mode: "stopwatch",
      timerId: timer.timer.id,
    });
    if (!start.ok) throw new Error(start.error);
    advance(120_000);
    expect(await getActiveFocus()).toBeNull();
    const detail = await getFocusSession(id);
    expect(detail?.session).toMatchObject({
      title: "One minute",
      elapsedMs: 60_000,
      endReason: "elapsed",
    });
    expect(detail?.session.endedAt?.getTime()).toBe(instant + 60_000);
    expect(
      await beginFocus({ id, title: "Retry", mode: "countdown", minutes: 1 }),
    ).toMatchObject({ ok: true, session: { id, endReason: "elapsed" } });
    expect(
      (await withAccountDatabase(owner, () => readFocusSamples(10))).samples,
    ).toHaveLength(0);
  });

  it("adjusts only the current target and a stale retry cannot add time twice", async () => {
    freeze();
    const timer = await saveFocusTimer({
      id: randomUUID(),
      name: "Training",
      mode: "countdown",
      minutes: 25,
    });
    if (!timer.ok) throw new Error(timer.error);
    const start = await beginFocus({
      id: randomUUID(),
      timerId: timer.timer.id,
      title: "Training",
      mode: "countdown",
    });
    if (!start.ok) throw new Error(start.error);
    const input = {
      id: start.session.id,
      revision: 0,
      type: "adjust" as const,
      delta: 60 as const,
    };
    expect(await changeFocus(input)).toMatchObject({
      ok: true,
      session: { initialTargetSeconds: 1500, targetSeconds: 1560 },
    });
    expect(await changeFocus(input)).toMatchObject({ ok: false });
    expect(
      (await getFocusSession(start.session.id))?.session.targetSeconds,
    ).toBe(1560);
  });
});

describe("Hermes read access", () => {
  it("exports saved samples through a scoped revocable token without broadening other routes", async () => {
    const start = await beginFocus({
      id: randomUUID(),
      title: "Private sample",
      mode: "stopwatch",
    });
    if (!start.ok) throw new Error(start.error);
    await changeFocus({ id: start.session.id, revision: 0, type: "finish" });
    await saveFocusReview({
      sessionId: start.session.id,
      outcome: "Owner evidence",
      signal: "",
      nextStep: "",
    });
    const access = await createFocusAccess();
    expect(verifyFocusAccess(access.token)?.sub).toBe(owner);
    const stored = await admin.query(
      'SELECT pref_value FROM user_preferences WHERE "userId"=$1 AND pref_key=$2',
      [owner, "focus_read_access"],
    );
    expect(stored.rows[0].pref_value).not.toContain(access.token);
    expect(JSON.parse(stored.rows[0].pref_value).hash).toBe(
      focusTokenHash(access.token),
    );
    identity.userId = null;
    const request = () =>
      GET(
        new Request("http://localhost/api/pomodoro/samples?limit=1", {
          headers: { Authorization: `Bearer ${access.token}` },
        }),
      );
    const response = await request();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect((await response.json()).samples).toMatchObject([
      { title: "Private sample" },
    ]);
    expect(
      (await GET(new Request("http://localhost/api/pomodoro/samples"))).status,
    ).toBe(401);
    identity.userId = owner;
    await revokeFocusAccess();
    expect((await request()).status).toBe(401);
    expect(
      verifyFocusAccess(access.token, Date.parse(access.expiresAt) + 1),
    ).toBeNull();
    expect(
      (
        await GET(
          new Request("http://localhost/api/pomodoro/samples?limit=1000"),
        )
      ).status,
    ).toBe(400);
  });
});
