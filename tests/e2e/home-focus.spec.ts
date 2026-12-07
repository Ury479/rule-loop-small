import { test, expect, type Page } from "@playwright/test";
import { Pool } from "pg";
import { mkdir } from "node:fs/promises";

const shots = "docs/design/home-focus/screenshots";
const admin = new Pool({
  connectionString: process.env.MIGRATION_DATABASE_URL,
});
test.use({ actionTimeout: 10000 });
test.afterAll(async () => admin.end());

test("deadline precision, rescheduling, completion, archive and lifespan folding persist", async ({
  page,
  baseURL,
}) => {
  const userId = await account(page, baseURL!, "期限精度验收");
  try {
    await page.goto("/");
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(Date.now() + 80 * 60000));
    const part = (type: string) =>
      parts.find((value) => value.type === type)!.value;
    const futureDay = `${part("year")}-${part("month")}-${part("day")}`;
    await addDeadline(
      page,
      "提交实验报告",
      futureDay,
      `${part("hour")}:${part("minute")}`,
    );
    const hero = page.getByRole("region", { name: "最近 DDL", exact: true });
    await expect(hero.getByRole("timer")).toHaveText(/^\d{2}:\d{2}:\d{2}$/);
    await hero.getByRole("button", { name: "编辑日期", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "编辑 DDL", exact: true });
    const yesterday = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(Date.now() - 86400000));
    await dialog.getByLabel("截止日期", { exact: true }).fill(yesterday);
    await dialog.locator('input[type="time"]').fill("");
    await dialog.getByRole("button", { name: "保存", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(hero).toContainText("已到期 1 天");
    await page.reload();
    await expect(hero).toContainText("已到期 1 天");
    await page
      .getByRole("region", { name: "逾期事项", exact: true })
      .getByRole("button", { name: "完成", exact: true })
      .click();
    await expect(hero).toContainText("还没有待处理的 DDL");
    await page.getByRole("link", { name: "全部事项", exact: true }).click();
    await page.getByRole("button", { name: "已完成事项", exact: true }).click();
    await page.getByRole("button", { name: "恢复", exact: true }).click();
    await page
      .getByRole("region", { name: "逾期事项", exact: true })
      .getByRole("button", { name: "归档", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "提交实验报告", exact: true }),
    ).toHaveCount(0);
    expect(
      (
        await admin.query(
          'SELECT archived_at FROM important_dates WHERE "userId"=$1',
          [userId],
        )
      ).rows[0].archived_at,
    ).toBeTruthy();
    await page.goto("/");
    const life = page.locator('details[aria-label="寿命记录"]');
    await life.locator("summary").click();
    await page.getByLabel("出生日期", { exact: true }).fill("2000-01-01");
    await page.getByRole("button", { name: "开始倒计时", exact: true }).click();
    await expect(life.locator("summary")).toContainText("剩余天数");
    await page.reload();
    await expect(life).not.toHaveAttribute("open", "");
    await expect(life.locator("summary")).toContainText("剩余天数");
  } finally {
    await admin.query('DELETE FROM "user" WHERE id=$1', [userId]);
  }
});

async function account(page: Page, baseURL: string, name: string) {
  const url = new URL(process.env.MIGRATION_DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.endsWith("_test"))
    throw new Error("Isolated test database required");
  const email = `home-focus-${crypto.randomUUID()}@ruleloop.test`;
  const response = await page.request.post("/api/auth/sign-up/email", {
    data: { name, email, password: "Home-focus-test-only-2026!" },
    headers: { Origin: baseURL },
  });
  expect(response.ok()).toBe(true);
  const { user } = (await response.json()) as { user: { id: string } };
  return user.id;
}

async function fit(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()!.width,
  );
}

async function addDeadline(
  page: Page,
  title: string,
  day: string,
  time = "",
  kind = "date",
) {
  await page
    .getByRole("button", { name: "新增 DDL", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog", { name: "新增 DDL", exact: true });
  await dialog.getByLabel("事项类型").selectOption(kind);
  await dialog.getByLabel("事项名称").fill(title);
  await dialog.getByLabel("截止日期").fill(day);
  if (time) await dialog.locator('input[type="time"]').fill(time);
  await dialog.getByRole("button", { name: "保存", exact: true }).click();
  await expect(dialog).toBeHidden();
}

test("home deadlines and habits lead into a persistent focus, review, audio and revocable samples", async ({
  page,
  baseURL,
  browser,
}) => {
  test.setTimeout(100000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const userId = await account(page, baseURL!, "首页专注验收");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "主导航", exact: true });
    await expect(nav.getByRole("link")).toHaveCount(5);
    expect(await nav.getByRole("link").allTextContents()).toEqual([
      "首页",
      "任务",
      "专注",
      "更多",
      "人生热力图",
    ]);
    await nav.getByRole("link", { name: "人生热力图" }).click();
    await expect(page).toHaveURL("/life-weeks");
    await expect(page.getByRole("heading", { level: 1, name: "人生热力图" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "人生热力图" })).toHaveAttribute("aria-current", "page");
    await nav.getByRole("link", { name: "首页" }).click();
    const life = page.locator('details[aria-label="寿命记录"]');
    await expect(life).not.toHaveAttribute("open", "");
    await expect(page.locator("#birth-date")).toBeHidden();

    const day = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    await addDeadline(page, "今天整理阅读笔记", day);
    const hero = page.getByRole("region", { name: "最近 DDL", exact: true });
    await expect(hero).toContainText("今天");
    await expect(
      hero.getByRole("heading", { name: "今天整理阅读笔记" }),
    ).toBeVisible();
    await addDeadline(
      page,
      "交付 RuleLoop 新界面",
      "2030-02-02",
      "12:30",
      "new-task",
    );
    const { rows: tasks } = await admin.query(
      'SELECT id, status, deadline FROM tree_tasks WHERE "userId"=$1',
      [userId],
    );
    expect(tasks).toHaveLength(1);
    expect(tasks[0].deadline.toISOString()).toBe("2030-02-02T05:30:00.000Z");
    const taskPath = `/tasks?task=${tasks[0].id}#task-${tasks[0].id}`;
    await page
      .getByRole("link", { name: "交付 RuleLoop 新界面", exact: true })
      .click();
    await expect(page).toHaveURL(taskPath);
    await expect(
      page.getByRole("checkbox", {
        name: "完成 交付 RuleLoop 新界面",
        exact: true,
      }),
    ).toBeFocused();
    await page.goto("/");

    await page.getByRole("button", { name: "管理习惯", exact: true }).click();
    const dialog = page.getByRole("dialog");
    for (const [name, kind] of [
      ["每日散步", "quick"],
      ["RuleLoop 开发", "project"],
    ]) {
      await dialog
        .getByRole("button", { name: "添加习惯", exact: true })
        .click();
      await dialog.getByLabel("习惯名称").fill(name);
      await dialog.getByLabel("记录方式").selectOption(kind);
      await dialog.getByRole("button", { name: "保存", exact: true }).click();
      await expect(
        dialog.getByRole("heading", { name: "管理习惯", exact: true }),
      ).toBeVisible();
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await page
      .getByRole("article", { name: "每日散步", exact: true })
      .getByRole("button", { name: "记一次打卡", exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (
            await admin.query(
              'SELECT count(*)::int n FROM habit_checkins WHERE "userId"=$1',
              [userId],
            )
          ).rows[0].n,
      )
      .toBe(1);
    await page
      .getByRole("article", { name: "RuleLoop 开发", exact: true })
      .getByRole("button", { name: "记录开发产出", exact: true })
      .click();
    await dialog
      .locator('textarea[name="progress"]')
      .fill("完成首页的 DDL 主区");
    await dialog.getByRole("button", { name: "保存", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("article", { name: "RuleLoop 开发", exact: true }),
    ).toContainText("完成首页的 DDL 主区");
    await expect(
      page.getByRole("region", { name: "打卡热力图", exact: true }),
    ).toBeVisible();
    await fit(page);
    await mkdir(shots, { recursive: true });
    await page.screenshot({
      path: `${shots}/home-desktop.png`,
      fullPage: true,
    });

    await hero.getByRole("button", { name: "开始专注", exact: true }).click();
    await expect(page).toHaveURL(/\/pomodoro\/timer\?session=/);
    const sessionId = new URL(page.url()).searchParams.get("session")!;
    await page.getByRole("button", { name: "增加一分钟", exact: true }).click();
    await expect
      .poll(
        async () =>
          (
            await admin.query(
              "SELECT target_seconds FROM focus_sessions WHERE id=$1",
              [sessionId],
            )
          ).rows[0].target_seconds,
      )
      .toBe(1560);
    await page.getByRole("button", { name: "减少一分钟", exact: true }).click();
    await page.getByRole("button", { name: "暂停", exact: true }).click();
    const timer = page.getByRole("timer", { name: /^专注计时 / });
    let pausedTime = await timer.textContent();
    await page.reload();
    await expect(timer).toHaveText(pausedTime!);
    await expect(
      page.getByRole("button", { name: "继续", exact: true }),
    ).toBeEnabled();
    const secondTab = await page.context().newPage();
    try {
      await secondTab.goto("/pomodoro");
      await expect(
        secondTab.locator(".focus-bar").getByRole("link"),
      ).toHaveAttribute("href", `/pomodoro/timer?session=${sessionId}`);
      await secondTab
        .getByRole("button", { name: "继续专注", exact: true })
        .click();
      await expect(
        secondTab.getByRole("button", { name: "暂停专注", exact: true }),
      ).toBeVisible();
      await page.bringToFront();
      await expect(
        page.getByRole("button", { name: "暂停", exact: true }),
      ).toBeVisible();
      await page.getByRole("button", { name: "暂停", exact: true }).click();
      await expect(
        page.getByRole("button", { name: "继续", exact: true }),
      ).toBeVisible();
      pausedTime = await timer.textContent();
    } finally {
      await secondTab.close();
    }
    const sound = page.getByRole("region", { name: "环境声", exact: true });
    await expect(sound.locator('[class*="soundGrid"] button')).toHaveCount(10);
    await sound.getByRole("button", { name: "窗上雨", exact: true }).click();
    await sound.getByRole("button", { name: "试听", exact: true }).click();
    await expect
      .poll(() =>
        page
          .locator("audio")
          .evaluate(
            (audio: HTMLAudioElement) => !audio.paused && audio.readyState >= 2,
          ),
      )
      .toBe(true);
    await sound.getByRole("button", { name: "大海", exact: true }).click();
    await sound.getByRole("button", { name: "海浪", exact: true }).click();
    await sound.getByRole("button", { name: "静音", exact: true }).click();
    await expect
      .poll(() =>
        page
          .locator("audio")
          .evaluate((audio: HTMLAudioElement) => audio.paused),
      )
      .toBe(true);
    await page.screenshot({
      path: `${shots}/focus-desktop.png`,
      fullPage: true,
    });
    await page.getByRole("link", { name: "返回列表", exact: true }).click();
    const bar = page.locator(".focus-bar");
    await bar.getByRole("link").click();
    await expect(page).toHaveURL(`/pomodoro/timer?session=${sessionId}`);
    await expect(timer).toHaveText(pausedTime!);
    await page.getByRole("button", { name: "继续", exact: true }).click();
    await page.getByRole("button", { name: "结束", exact: true }).click();
    const review = page.getByRole("region", { name: "轻复盘", exact: true });
    await review
      .getByLabel("推进了什么", { exact: true })
      .fill("整理三条阅读笔记，保留原始问题");
    await review
      .getByLabel("下次先做什么", { exact: true })
      .fill("继续核对实验结果");
    await review.getByRole("button", { name: "保存复盘", exact: true }).click();
    await expect(page).toHaveURL("/pomodoro");
    await expect(bar).toBeHidden();
    const dbSession = (
      await admin.query("SELECT * FROM focus_sessions WHERE id=$1", [sessionId])
    ).rows[0];
    expect(dbSession.source_date_id).toBeTruthy();
    expect(Number(dbSession.elapsed_ms)).toBeGreaterThan(0);
    expect(
      (
        await admin.query("SELECT status FROM tree_tasks WHERE id=$1", [
          tasks[0].id,
        ])
      ).rows[0].status,
    ).not.toBe("done");
    expect(
      (
        await admin.query(
          'SELECT count(*)::int n FROM habit_checkins WHERE "userId"=$1',
          [userId],
        )
      ).rows[0].n,
    ).toBe(2);

    await page.getByText("Hermes 读取样本", { exact: true }).click();
    await page
      .getByRole("button", { name: "创建只读凭据", exact: true })
      .click();
    const token = await page
      .getByLabel("只读凭据", { exact: true })
      .inputValue();
    const anonymous = await browser.newContext({ baseURL });
    try {
      const response = await anonymous.request.get("/api/pomodoro/samples", {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(response.status()).toBe(200);
      const samples = await response.json();
      expect(samples.samples).toMatchObject([
        {
          title: "今天整理阅读笔记",
          outcome: "整理三条阅读笔记，保留原始问题",
        },
      ]);
      expect(
        (await anonymous.request.get("/api/pomodoro/samples")).status(),
      ).toBe(401);
      await page.getByRole("button", { name: "撤销授权", exact: true }).click();
      await expect(page.getByLabel("只读凭据", { exact: true })).toHaveCount(0);
      expect(
        (
          await anonymous.request.get("/api/pomodoro/samples", {
            headers: { Authorization: `Bearer ${token}` },
          })
        ).status(),
      ).toBe(401);
    } finally {
      await anonymous.close();
    }
    await page.goto("/more");
    await expect(
      page.getByRole("link", { name: "设置", exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "寿命记录", exact: true }).click();
    await expect(page).toHaveURL("/lifespan");
    expect(errors).toEqual([]);
  } finally {
    await admin.query('DELETE FROM "user" WHERE id=$1', [userId]);
  }
});

test("mobile dark focus measures a boundary, backfills a review and finishes an unattended countdown", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(80000);
  const userId = await account(page, baseURL!, "手机专注验收");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page
      .context()
      .addCookies([{ name: "ruleloop-palette", value: "dark", url: baseURL! }]);
    await page.goto("/");
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      "rgb(10, 11, 14)",
    );
    await expect(
      page
        .getByRole("navigation", { name: "底部导航", exact: true })
        .getByRole("link"),
    ).toHaveCount(5);
    await addDeadline(page, "考试原文不翻译", "2030-02-02");
    await fit(page);
    await page.screenshot({
      path: `${shots}/home-mobile-dark.png`,
      fullPage: true,
    });
    await page.goto("/pomodoro");
    await page.getByRole("button", { name: "新建计时器", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("名称", { exact: true }).fill("测量注意力边界");
    await dialog.getByRole("radio", { name: "正计时", exact: true }).check();
    await dialog
      .getByRole("button", { name: "保存并开始", exact: true })
      .click();
    await expect(page).toHaveURL(/\/pomodoro\/timer\?session=/);
    const sessionId = new URL(page.url()).searchParams.get("session")!;
    await expect
      .poll(async () =>
        Number(
          (await page.getByRole("timer", { name: /^专注计时 / }).textContent())!
            .split(":")
            .at(-1),
        ),
      )
      .toBeGreaterThan(0);
    await page
      .getByRole("button", { name: "标记注意力边界", exact: true })
      .click();
    await expect(page.getByText("已标记边界", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "标记注意力边界", exact: true }),
    ).toBeDisabled();
    await page.getByRole("button", { name: "环境声", exact: true }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[class*="soundGrid"] button')).toHaveCount(10);
    await dialog
      .getByRole("button", { name: "白噪音", exact: true })
      .first()
      .click();
    await dialog.locator('[class*="soundGrid"] button').click();
    await fit(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: "暂停", exact: true }).click();
    await page.screenshot({
      path: `${shots}/focus-mobile-dark.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: "结束", exact: true }).click();
    await page.getByRole("link", { name: "稍后补填", exact: true }).click();
    await expect(page).toHaveURL("/pomodoro");
    expect((await page.request.get("/api/pomodoro/samples")).ok()).toBe(true);
    expect(
      (await (await page.request.get("/api/pomodoro/samples")).json()).samples,
    ).toHaveLength(0);
    await page.getByRole("link", { name: "补填复盘", exact: true }).click();
    await page
      .getByLabel("走神或打断信号", { exact: true })
      .fill("看到消息时注意力离开了任务");
    await page.getByRole("button", { name: "保存复盘", exact: true }).click();
    await expect(page).toHaveURL("/pomodoro");
    await expect(
      page.getByRole("link", { name: "查看复盘", exact: true }),
    ).toBeVisible();
    const samples = await (
      await page.request.get("/api/pomodoro/samples")
    ).json();
    expect(samples.samples[0].boundarySeconds).toBeGreaterThan(0);
    expect(samples.samples[0].id).toBe(sessionId);
    await page.getByRole("button", { name: "新建计时器", exact: true }).click();
    await dialog.getByLabel("名称", { exact: true }).fill("边界训练");
    await dialog.getByRole("button", { name: /^使用最近注意力边界/ }).click();
    await expect(
      dialog.getByLabel("时长（分钟）", { exact: true }),
    ).toHaveValue("1");
    await dialog
      .getByRole("button", { name: "保存并开始", exact: true })
      .click();
    await expect(page).toHaveURL(/\/pomodoro\/timer\?session=/);
    const countdownId = new URL(page.url()).searchParams.get("session")!;
    await admin.query(
      "UPDATE focus_sessions SET running_since=now()-interval '2 minutes' WHERE id=$1 AND \"userId\"=$2",
      [countdownId, userId],
    );
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "专注结束", exact: true }),
    ).toBeVisible();
    await page
      .getByLabel("推进了什么", { exact: true })
      .fill("完成一次边界训练");
    await page.getByRole("button", { name: "保存复盘", exact: true }).click();
    const ended = (
      await admin.query(
        "SELECT elapsed_ms, end_reason FROM focus_sessions WHERE id=$1",
        [countdownId],
      )
    ).rows[0];
    expect(ended).toMatchObject({ elapsed_ms: "60000", end_reason: "elapsed" });
    await page.goto("/");
    await page
      .getByRole("button", { name: "Switch interface to English", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Home", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Next deadline", exact: true }),
    ).toContainText("考试原文不翻译");
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Home", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("navigation", { name: "Bottom navigation", exact: true })
      .getByRole("link", { name: "Focus", exact: true })
      .click();
    await page.getByRole("button", { name: "New timer", exact: true }).click();
    await expect(
      dialog.getByLabel("Duration (minutes)", { exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await fit(page);
    expect(errors).toEqual([]);
  } finally {
    await admin.query('DELETE FROM "user" WHERE id=$1', [userId]);
  }
});
