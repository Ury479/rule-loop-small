import { expect, test, type Page } from "@playwright/test";

test.use({ storageState: ".local/browser-state.json" });

const LIGHT_PAGE = "rgb(243, 244, 246)";
const DARK_PAGE = "rgb(10, 11, 14)";

async function expectThemeColors(page: Page, light: string, dark: string) {
  await expect(
    page.locator(
      'meta[name="theme-color"][media="(prefers-color-scheme: light)"]',
    ),
  ).toHaveAttribute("content", light);
  await expect(
    page.locator(
      'meta[name="theme-color"][media="(prefers-color-scheme: dark)"]',
    ),
  ).toHaveAttribute("content", dark);
}

test("keeps the chosen appearance across navigation, refresh, and sign-in", async ({
  page,
  browser,
  baseURL,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/settings");
  const body = page.locator("body");
  const theme = page.getByRole("group", { name: "界面主题" });
  const system = theme.getByRole("button", { name: "跟随系统" });
  const light = theme.getByRole("button", { name: "浅色" });
  const dark = theme.getByRole("button", { name: "深色" });
  await expect(theme.getByRole("button")).toHaveText([
    "跟随系统",
    "浅色",
    "深色",
  ]);

  // 默认跟随系统：系统明暗变化时页面随之变化
  await expect(system).toHaveAttribute("aria-pressed", "true");
  await expect(body).toHaveCSS("background-color", DARK_PAGE);
  await expectThemeColors(page, "#F3F4F6", "#0A0B0E");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(body).toHaveCSS("background-color", LIGHT_PAGE);

  const draft = page.locator("#entropy-model-tree");
  await draft.fill("https://example.test/appearance-draft");
  await dark.focus();
  await page.keyboard.press("Space");
  await expect(dark).toBeFocused();
  await expect(dark).toHaveCSS("outline-width", "2px");
  await expect(dark).toHaveAttribute("aria-pressed", "true");
  await expect(draft).toHaveValue("https://example.test/appearance-draft");
  // 显式选择深色后不再受系统浅色影响
  await expect(body).toHaveCSS("background-color", DARK_PAGE);
  await expectThemeColors(page, "#0A0B0E", "#0A0B0E");

  await page
    .getByRole("button", { name: "Switch interface to English" })
    .click();
  await expect(page.getByRole("heading", { name: "Appearance" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Dark", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Match system" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "切换界面为中文" }).click();

  const document = await page.request.get("/settings");
  expect(await document.text()).toMatch(
    /<html[^>]*data-ruleloop-palette="dark"/,
  );
  await page.reload();
  await expect(dark).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("navigation", { name: "底部导航" })
    .getByRole("link", { name: "首页", exact: true })
    .click();
  await page.getByRole("link", { name: "继续上次", exact: true }).click();
  await expect(page).toHaveURL("/habits");
  await expect(body).toHaveCSS("background-color", DARK_PAGE);
  await expectThemeColors(page, "#0A0B0E", "#0A0B0E");
  await expect(
    page.getByRole("navigation", { name: "底部导航" }),
  ).toBeVisible();
  const manage = page.getByRole("button", { name: "管理习惯" });
  await manage.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveCSS("background-color", "rgb(20, 22, 27)");
  await dialog.getByRole("button", { name: "添加习惯" }).click();
  await expect(dialog.getByLabel("习惯名称")).toHaveCSS(
    "border-top-color",
    "rgb(111, 119, 133)",
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(manage).toBeFocused();

  await page.goto("/rules/appearance-missing-record");
  await expect(page.getByRole("heading", { name: "页面未找到" })).toBeVisible();
  await expect(body).toHaveCSS("background-color", DARK_PAGE);

  const cookies = await page.context().cookies();
  const signedOut = await browser.newContext({
    baseURL,
    storageState: {
      cookies: cookies.filter(({ name }) => name === "ruleloop-palette"),
      origins: [],
    },
  });
  try {
    const auth = await signedOut.newPage();
    for (const route of ["/sign-in", "/sign-up"]) {
      await auth.goto(route);
      await expect(auth.locator("body")).toHaveCSS(
        "background-color",
        DARK_PAGE,
      );
      await expect(auth.locator('button[type="submit"]')).toHaveCSS(
        "background-color",
        "rgb(241, 242, 244)",
      );
    }
  } finally {
    await signedOut.close();
  }

  await page.goto("/settings");
  await light.click();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(light).toHaveAttribute("aria-pressed", "true");
  // 显式选择浅色后不再受系统深色影响
  await expect(body).toHaveCSS("background-color", LIGHT_PAGE);
  await expectThemeColors(page, "#F3F4F6", "#F3F4F6");

  // 旧版保存的石白、靛夜沿用原来的明暗
  for (const [legacy, button, background] of [
    ["indigo", dark, DARK_PAGE],
    ["stone", light, LIGHT_PAGE],
  ] as const) {
    await page
      .context()
      .addCookies([{ name: "ruleloop-palette", value: legacy, url: baseURL! }]);
    await page.goto("/settings");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(body).toHaveCSS("background-color", background);
  }

  // 无效值回到跟随系统
  await page
    .context()
    .addCookies([
      { name: "ruleloop-palette", value: "invalid", url: baseURL! },
    ]);
  await page.goto("/settings");
  await expect(system).toHaveAttribute("aria-pressed", "true");
  await expect(body).toHaveCSS("background-color", DARK_PAGE);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(body).toHaveCSS("background-color", LIGHT_PAGE);
});
