import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  for (const [i, profile] of [
    "Walks independently",
    "Uses a cane",
    "Uses a walker",
    "Uses a wheelchair",
    "使用拐杖",
  ].entries()) {
    const zh = i === 4;
    const page = await browser.newPage({
      viewport: { width: i === 0 ? 320 : 390, height: 844 },
      offline: true,
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(3200);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.goto(new URL("./site/index.html", import.meta.url).href);
    const step = async () => {
      const b = page.locator(".primary").last();
      await b.waitFor();
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await b.click();
    };
    if (zh) {
      await page.locator("select").selectOption("zh");
      await page.getByText("直接看评估报告").waitFor();
    }
    if (i === 1) {
      await step();
      await page.locator(".photoLink").waitFor();
      assert.equal(await page.locator(".tabs button").count(), 5);
      await page.locator(".photoLink").click();
      await page.locator(".annotated").waitFor();
      await page.reload();
    }
    await page.locator(".home .link").click();
    const opt = page.getByRole("button", { name: profile, exact: true });
    if ((await opt.getAttribute("aria-pressed")) !== "true") await opt.click();
    await step();
    await page.locator(".tiles").waitFor();
    if (i === 1) await page.screenshot({ path: "demo/private/rooms.png" });
    assert.equal(
      await page
        .locator(".tiles img")
        .evaluateAll((a) => a.filter((x) => x.naturalWidth).length),
      5,
    );
    assert.equal(await page.locator(".tiles button").count(), 5);
    assert.equal(await page.locator(".tiles [aria-pressed=true]").count(), 5);
    await step();
    for (const b of await page.locator(".tabs button").all()) {
      await b.click();
      await page.locator(".preview").evaluate((x) => x.decode());
    }
    await page.locator(".tabs button").first().click();
    await page.locator(".annotated button").nth(1).click();
    if (i === 1) await page.screenshot({ path: "demo/private/photo.png" });
    assert.equal(await page.locator(".track .on").count(), 3);
    await step();
    assert.equal(await page.locator(".track .on").count(), 4);
    await step();
    assert.equal(await page.locator(".track .on").count(), 5);
    await page.locator("nav button").first().click();
    assert.equal(await page.locator(".track .on").count(), 4);
    await page.locator(".tabs button").first().click();
    await page.locator(".question select").first().selectOption({ index: 2 });
    await step();
    await page.locator(".finding").first().waitFor();
    assert(
      !(await page.locator(".finding").allTextContents())
        .join("")
        .includes(zh ? "装扶手" : "Add a grab bar"),
    );
    await page.locator("nav button").first().click();
    await page.locator(".question select").first().selectOption({ index: 0 });
    await step();
    assert(
      (await page.locator(".finding").allTextContents())
        .join("")
        .includes(zh ? "装扶手" : "Add a grab bar"),
    );
    if (i === 1) await page.screenshot({ path: "demo/private/report.png" });
    for (const b of await page.locator(".tabs button").all()) {
      await b.click();
      assert((await page.locator(".finding").count()) > 0);
      assert.equal(await page.locator(".photoLink").count(), 1);
    }
    await step();
    const currency = page.getByLabel(zh ? "币种" : "Currency");
    assert.equal(await currency.inputValue(), zh ? "CNY" : "USD");
    const limit = page.locator(".amount input").first();
    if (!zh) {
      if (i === 1) {
        await page.locator(".compare summary").click();
        const selected = page.locator(".selected-jobs");
        const prior = await selected.innerText();
        for (const label of [
          "Need support to stand or transfer",
          "Hard to see the floor, steps or worktop",
        ])
          await page.getByLabel(label).check();
        assert.match(await selected.innerText(), /Add a grab bar/);
        assert.match(await selected.innerText(), /Add a night light/);
        assert.doesNotMatch(await selected.innerText(), /Clear the path/);
        assert.notEqual(await selected.innerText(), prior);
        for (const label of [
          "Need support to stand or transfer",
          "Hard to see the floor, steps or worktop",
        ])
          await page.getByLabel(label).uncheck();
        await page.locator(".compare summary").click();
      }
      await limit.fill("147");
      await currency.selectOption("CNY");
      assert.equal(await limit.inputValue(), "800");
      await currency.selectOption("USD");
      assert.equal(await limit.inputValue(), "147");
      await currency.selectOption("CNY");
    }
    if (!zh) {
      const grab = page
        .locator(".allocation-line")
        .filter({ hasText: "Add a grab bar" });
      const button = grab.locator(".prefer");
      await page.locator(".compare summary").click();
      const needs = [
        "Need support to stand or transfer",
        "Need more room to pass or turn",
        "Hard to see the floor, steps or worktop",
      ];
      for (const label of needs) await page.getByLabel(label).check();
      const spent = async () =>
        (await page.locator("h2[aria-live]").innerText()).split("¥")[1];
      assert.equal(await spent(), "580");
      await button.click();
      assert.equal(await spent(), "800");
      assert.match(
        await page.locator(".selected-jobs").innerText(),
        /Add a grab bar/,
      );
      await limit.fill("500");
      assert.equal(await spent(), "0");
      assert.match(await page.locator(".urgent-reserve").innerText(), /¥100/);
      await limit.fill("800");
      await button.click();
      assert.equal(await spent(), "580");
      for (const label of needs) await page.getByLabel(label).uncheck();
      await page.locator(".compare summary").click();
    }
    for (const cap of [0, 300, 600, 800, 1000, 20000]) {
      await limit.fill(String(cap));
      const total = Number(
        (await page.locator("h2[aria-live]").innerText()).split("¥")[1],
      );
      assert(total <= cap);
      if (cap === 800)
        console.log(
          profile,
          total,
          await page
            .locator(".selected-jobs .allocation-line span")
            .allTextContents(),
        );
    }
    await page.getByText(zh ? "填写或修改报价" : "Edit quotes").click();
    if (i === 1) {
      await limit.fill("800");
      await page.locator(".compare summary").click();
      for (const label of ["Walks independently", "Reduced vision"])
        await page.getByRole("button", { name: label, exact: true }).click();
      assert(
        (await page.locator(".selected-jobs").innerText()).includes(
          "night light",
        ),
      );
      assert(
        !(await page.locator(".selected-jobs").innerText()).includes(
          "Clear the path",
        ),
      );
      assert((await page.locator("h2[aria-live]").innerText()).includes("800"));
      await page.locator(".compare summary").click();
      const download = page.waitForEvent("download");
      await page.getByText("Save decision record (.json)").click();
      const file = await download;
      assert.equal(file.suggestedFilename(), "sample-plan.json");
      const record = JSON.parse(await readFile(await file.path(), "utf8"));
      assert.equal(record.decision.currency, "CNY");
      assert(record.decision.ledger.some((j) => j.quoteSource === "sample"));
      assert(!JSON.stringify(record).includes("data:image"));
      await limit.fill("20000");
    }
    const quote = page.locator(".quote-item input").first();
    await quote.fill("21000");
    assert(
      Number((await page.locator("h2[aria-live]").innerText()).split("¥")[1]) <
        20000,
    );
    await page
      .getByText(zh ? "报价 ±30% 试算" : "What if prices change by ±30%?")
      .click();
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
