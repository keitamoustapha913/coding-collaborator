import { chromium } from "playwright";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome",
});
const db = new DatabaseSync(process.env.LIBRARY_DB, { readOnly: true });
const rows = () => db.prepare("SELECT * FROM requests ORDER BY id").all();
const button = (p, name) => p.getByRole("button", { name, exact: true });
const book = (page, title) =>
  page.locator("article").filter({ hasText: title });
async function login(name) {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(process.env.TEST_SITE);
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Password").fill(process.env["DEMO_" + name]);
  await button(page, "Sign in").click();
  await button(page, "Sign out").waitFor();
  return page;
}
async function request(p, title) {
  const b = book(p, title);
  await button(b, "Request").click();
  await b.getByText("Reserved").waitFor();
}
async function reject(p, id, code, detail) {
  const before = rows();
  const response = await p.request.post(
    process.env.TEST_SITE + "/api/books/" + id + "/request",
  );
  assert.equal(response.status(), code);
  assert.equal((await response.json()).detail, detail);
  assert.deepEqual(rows(), before);
}
try {
  const ada = await login("Ada"),
    ben = await login("Ben"),
    liv = await login("Liv");
  assert.deepEqual(rows(), []);
  const scenario = process.env.SCENARIO;
  if (scenario === "unknown") {
    await reject(ada, 999999, 404, "Unknown book");
  } else {
    await request(ada, "Atlas");
    if (scenario === "history") {
      await request(ada, "Birch");
      for (const p of [ada, ben]) await button(p, "My requests").click();
      await book(ada, "Birch").getByText("pending").waitFor();
      await book(ada, "Atlas").getByText("pending").waitFor();
      assert.deepEqual(await ada.locator("article strong").allTextContents(), [
        "Birch",
        "Atlas",
      ]);
      await ben.getByText("No requests yet").waitFor();
      assert.equal(await ben.locator("article").count(), 0);
    } else {
      if (scenario === "queue") await request(ben, "Birch");
      if (scenario === "duplicate")
        await reject(ben, 1, 409, "Book already reserved");
      await liv.reload();
      await book(liv, "Atlas").getByText("Ada").waitFor();
      if (scenario === "queue") {
        await book(liv, "Birch").getByText("Ben").waitFor();
        assert.deepEqual(
          await liv.locator("article strong").allTextContents(),
          ["Atlas", "Birch"],
        );
      }
      await button(book(liv, "Atlas"), "Approve").click();
      await book(liv, "Atlas").waitFor({ state: "detached" });
      if (scenario === "queue") {
        await book(liv, "Birch").getByText("Ben").waitFor();
        assert.deepEqual(
          await liv.locator("article strong").allTextContents(),
          ["Birch"],
        );
      } else {
        assert.ok(["approved", "duplicate"].includes(scenario));
        await ada.reload();
        await button(ada, "My requests").click();
        await book(ada, "Atlas").getByText("approved").waitFor();
        assert.equal(await button(book(ada, "Atlas"), "Cancel").count(), 0);
        await ben.reload();
        await book(ben, "Atlas").getByText("Reserved").waitFor();
        assert.equal(await button(book(ben, "Atlas"), "Request").count(), 0);
        await reject(ben, 1, 409, "Book already reserved");
      }
    }
  }
  console.log("PASS", scenario);
} finally {
  db.close();
  await browser.close();
}
