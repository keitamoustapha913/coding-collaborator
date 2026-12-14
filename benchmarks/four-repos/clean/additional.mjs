import { createRequire } from "node:module";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const { chromium } = createRequire(
  resolve(process.env.DELIBERATOR_ROOT, "package.json"),
)("playwright");
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome",
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const base = "http://127.0.0.1:39147/";
  const full = base + "api/books",
    filtered = full + "?available=1";
  const box = page.getByRole("checkbox", { name: "Available only" });
  const titles = page.locator("li");
  async function expect(names, checked) {
    await page.waitForFunction(
      (n) => document.querySelectorAll("li").length === n,
      names.length,
    );
    assert.deepEqual(await titles.allTextContents(), names);
    assert.equal(await box.isChecked(), checked);
  }
  const all = ["Atlas", "Birch", "Coral"],
    subset = ["Atlas", "Coral"];
  async function abort(act) {
    await page.route(full, (r) => r.abort(), { times: 1 });
    const fail = page.waitForEvent("requestfailed", {
      predicate: (r) => r.url() === full,
    });
    const error = page.waitForEvent("pageerror");
    await act();
    await fail;
    await error;
  }
  await abort(() => page.goto(base));
  await expect([], false);
  assert.equal(
    (await page.locator("body").innerText()).replace(/\s+/g, " ").trim(),
    "Books Available only",
  );
  await page.reload();
  await expect(all, false);
  await box.check();
  await expect(subset, true);
  const before = await page.locator("body").innerText();
  await abort(() => box.uncheck());
  await expect(subset, false);
  assert.equal(await page.locator("body").innerText(), before);
  await box.check();
  await expect(subset, true);
  let release;
  const hold = new Promise((r) => (release = r));
  await page.route(
    full,
    async (route) => {
      const response = await route.fetch();
      await hold;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  const outstanding = page.waitForRequest(full);
  await box.uncheck();
  await outstanding;
  const latest = page.waitForResponse(filtered);
  await box.check();
  await (await latest).finished();
  const late = page.waitForResponse(full);
  release();
  await (await late).finished();
  await page.evaluate(
    () =>
      new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => r())),
      ),
  );
  await expect(subset, true);
  await box.uncheck();
  await expect(all, false);
  console.log(
    "Revised first-load failure, unchecked failure, late default response and recovery PASS",
  );
} finally {
  await browser.close();
}
