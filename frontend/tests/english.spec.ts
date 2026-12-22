import { test, expect, type Page } from "@playwright/test";
test.use({ storageState: { cookies: [], origins: [] } });
async function check(page: Page) {
  expect(
    (await page.locator("body").innerText()).replaceAll("简体中文", ""),
  ).not.toMatch(/[一-龥]/);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
}
test("English by default and persistent language preference", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("Start assessment")).toBeVisible();
  await page.screenshot({
    animations: "disabled",
    path: test.info().outputPath("home-en.png"),
  });
  await check(page);
  await page.getByLabel("Language").selectOption("zh");
  await expect(page.getByText("开始居家评估")).toBeVisible();
  await page.reload();
  await page.getByLabel("语言").selectOption("en");
  await page.getByText("Try a bathroom example").click();
  await page.getByText("Next", { exact: true }).click();
  await expect(page.getByLabel("Home budget (USD)")).toBeVisible();
  await check(page);
});
test("English review to household budget", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  for (const name of [
    "Start assessment",
    "Uses a cane",
    "Choose a room",
    "View photo guide",
    "Continue without a photo",
  ]) {
    await check(page);
    await page.getByRole("button", { name, exact: true }).click();
  }
  await page
    .getByLabel("Family notes")
    .fill("No grab bar by the toilet, clutter on the floor.");
  await page.getByText("Review notes").click();
  for (const s of ["No toilet grab bar", "Path blocked"])
    await page.getByRole("button", { name: "Use this · " + s }).click();
  await page.getByText("View assessment").click();
  await expect(page.locator("[data-rule=W02]").first()).toBeVisible();
  await check(page);
  await page
    .getByLabel("Daily use · Toilet support", { exact: true })
    .selectOption({ index: 1 });
  await expect(page.locator("[data-rule=W02] h2")).toHaveText("Add a grab bar");
  await page
    .getByText("Add activity details", { exact: true })
    .filter({ hasNot: page.locator("option") })
    .last()
    .click();
  await page.locator(".assessment details summary").first().click();
  await check(page);
  await page.getByText("Next", { exact: true }).click();
  await page.getByText("Edit quotes").click();
  await page.getByLabel("Home budget (USD)").fill("300");
  const row = page.locator(".quote-item").filter({ hasText: "Add a grab bar" });
  await row.getByLabel("Quote (USD)").fill("180");
  await expect(page.locator(".selected-jobs")).toContainText("Add a grab bar");
  await page.getByText("What if prices change by ±30%?").click();
  await page.screenshot({
    animations: "disabled",
    path: test.info().outputPath("budget-en.png"),
    fullPage: true,
  });
  await check(page);
});

test("English and Chinese keep the same quotes and priorities", async ({
  page,
}) => {
  for (const chinese of [false, true]) {
    await page.goto("/");
    if (chinese) await page.getByLabel("Language").selectOption("zh");
    const click = (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    await click(chinese ? "先看浴室示例" : "Try a bathroom example");
    await click(chinese ? "按家人情况评估" : "Personalize report");
    await click(chinese ? "下一步" : "Next");
    if (!chinese) await page.getByLabel("Currency").selectOption("CNY");
    await page
      .getByLabel(chinese ? "全屋预算（元）" : "Home budget (CNY)")
      .fill("300");
    await page.getByText(chinese ? "填写或修改报价" : "Edit quotes").click();
    const path = chinese ? "清通道" : "Clear the path";
    const light = chinese ? "装夜灯" : "Add a night light";
    await page
      .locator(".quote-item")
      .filter({ hasText: path })
      .getByLabel(chinese ? "报价（元）" : "Quote (CNY)")
      .fill("180");
    const chosen = page.locator(".selected-jobs");
    await expect(chosen).toContainText(path);
    await expect(chosen).not.toContainText(light);
    await expect(chosen).toContainText("¥180");
    await page
      .getByLabel(chinese ? "全屋预算（元）" : "Home budget (CNY)")
      .fill("380");
    await expect(chosen).toContainText(light);
  }
});
