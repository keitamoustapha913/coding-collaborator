import { createRequire } from "node:module";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const { chromium } = createRequire(
  resolve(process.env.DELIBERATOR_ROOT, "package.json"),
)("playwright");
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome",
  headless: true,
});
try {
  const original = await browser.newPage();
  const current = await browser.newPage();
  for (const page of [original, current]) page.setDefaultTimeout(5000);
  const base = "http://127.0.0.1:39147";
  const all = ["Atlas", "Birch", "Coral"];
  const box = current.getByRole("checkbox", { name: "Available only" });
  const titles = (p) => p.locator("li").allTextContents();
  const visible = (p) => p.locator("li").nth(2).waitFor();
  const offline = async (page, act) => {
    const failed = page.waitForEvent("requestfailed", {
      predicate: (r) => r.url().includes("/api/books"),
    });
    const error = page.waitForEvent("pageerror");
    await page.route("**/api/books*", (r) => r.abort(), { times: 1 });
    await act();
    const request = await failed;
    console.log(request.url(), (await error).message);
  };
  await offline(original, () => original.goto("http://127.0.0.1:39148"));
  assert.deepEqual(await titles(original), []);
  assert.equal((await original.locator("body").innerText()).trim(), "Books");
  await original.reload();
  await visible(original);
  assert.deepEqual(await titles(original), all);
  await current.goto(base);
  await visible(current);
  const before = await current.locator("body").innerText();
  await offline(current, () => box.check());
  assert.deepEqual(await titles(current), all);
  assert.equal(await current.locator("body").innerText(), before);
  const restored = current.waitForResponse(base + "/api/books");
  await box.uncheck();
  await restored;
  await box.check();
  await current.waitForFunction(
    () => document.querySelectorAll("li").length === 2,
  );
  assert.deepEqual(await titles(current), ["Atlas", "Coral"]);
  await box.uncheck();
  await visible(current);
  let release;
  const pause = new Promise((r) => (release = r));
  const filtered = base + "/api/books?available=1";
  await current.route(
    filtered,
    async (route) => {
      const response = await route.fetch();
      await pause;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  const outstanding = current.waitForRequest(filtered);
  await box.check();
  await outstanding;
  const second = current.waitForResponse(base + "/api/books");
  await box.uncheck();
  await (await second).finished();
  const late = current.waitForResponse(filtered);
  release();
  await (await late).finished();
  await current.evaluate(
    () =>
      new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => r())),
      ),
  );
  assert.deepEqual(await titles(current), all);
  assert.equal(await box.isChecked(), false);
  console.log(
    "Original and checked fetch failure, recovery and reversed responses PASS",
  );
} finally {
  await browser.close();
}
