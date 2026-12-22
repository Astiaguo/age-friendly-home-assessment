// Only the bundled fixtures are used here. No private photo paths or model calls.
import { test, expect } from "@playwright/test";
import { resolve } from "node:path";

test.use({ storageState: { cookies: [], origins: [] } });

test("public walkthrough with synthetic observations", async ({
  page,
}, info) => {
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      animations: "disabled",
      path:
        process.env.AFH_LOCAL_GALLERY === "1"
          ? resolve("test-results/local-gallery", name + ".png")
          : info.outputPath(name + ".png"),
    });
  };
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("/");
  await expect(page.getByText("Start assessment")).toBeVisible();
  await shot("start");
  await click("Start assessment");
  await click("Uses a cane");
  await click("Choose a room");
  await page.getByText("Bathroom", { exact: true }).click();
  await click("View photo guide");
  await expect(page.locator(".viewfinder")).toBeVisible();
  await shot("guide");
  await click("Try the Bathroom example");
  await click("View assessment");
  await expect(page.locator("article").first()).toBeVisible();
  await expect(page.locator("h1")).toHaveText("Bathroom report");
  await shot("report");
  await click("Next");
  await page.getByLabel("Currency").selectOption("CNY");
  await page.getByText("Edit quotes").click();
  await page
    .locator(".quote-item")
    .filter({ hasText: "Clear the path" })
    .getByLabel("Quote (CNY)")
    .fill("180");
  await page.getByText("Edit quotes").click();
  await page.getByLabel("Home budget (CNY)").fill("300");
  await expect(page.locator(".selected-jobs")).toContainText("Clear the path");
  await expect(page.locator(".deferred-jobs")).toContainText(
    "Add a night light",
  );
  await page.getByLabel("Home budget (CNY)").blur();
  await expect(page.locator(".balance")).toHaveText("Left ¥120");
  await shot("budget");
  await click("Back to report");
  await click("Edit profile");
  await click("Walks independently");
  await click("Reduced vision");
  await click("Save and view report");
  await expect(page.locator("article h2").first()).toHaveText(
    "Add a night light",
  );
  await click("Next");
  await expect(page.getByLabel("Home budget (CNY)")).toHaveValue("300");
  await expect(page.locator(".selected-jobs")).toContainText(
    "Add a night light",
  );
  await expect(page.locator(".deferred-jobs")).toContainText("Clear the path");
  await expect(page.locator(".balance")).toHaveText("Left ¥100");
  await shot("vision");
});
