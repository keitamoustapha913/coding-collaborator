import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome",
});
const button = (p, name) => p.getByRole("button", { name, exact: true });
const row = (p, title) =>
  p.locator("article").filter({ hasText: title }).first();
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
async function press(p, title, action) {
  const res = p.waitForResponse((r) => r.request().method() === "POST");
  await button(row(p, title), action).click();
  return (await res).status();
}
try {
  const ada = await login("Ada"),
    liv = await login("Liv"),
    ben = await login("Ben");
  const empty = ada.waitForResponse((r) => r.url().endsWith("/api/mine"));
  await button(ada, "My requests").click();
  assert.deepEqual(await (await empty).json(), []);
  await ada.getByRole("heading", { name: "My requests" }).waitFor();
  await ada.getByText("No requests yet").waitFor();
  console.log("PASS empty history after GET /api/mine returned []");
  await button(ada, "Catalogue").click();
  assert.equal(await press(ada, "Atlas", "Request"), 200);
  await row(ada, "Atlas").getByText("Reserved").waitFor();
  await liv.reload();
  assert.equal(await press(liv, "Atlas", "Approve"), 200);
  await button(ada, "My requests").click();
  await row(ada, "Atlas").getByText("approved").waitFor();
  assert.equal(await button(row(ada, "Atlas"), "Cancel").count(), 0);
  console.log("PASS ordinary Atlas approval and no Cancel");
  await button(ada, "Catalogue").click();
  for (const title of ["Coral", "Delta"]) {
    assert.equal(await press(ada, title, "Request"), 200);
    await row(ada, title).getByText("Reserved").waitFor();
  }
  await button(ada, "My requests").click();
  await button(row(ada, "Coral"), "Cancel").waitFor();
  await liv.reload();
  assert.equal(await press(liv, "Coral", "Approve"), 200);
  await row(liv, "Coral").waitFor({ state: "hidden" });
  assert.equal(await press(ada, "Coral", "Cancel"), 409);
  await ada.getByRole("alert").waitFor();
  assert.equal(
    await row(ada, "Coral").getByText("cancelled", { exact: true }).count(),
    0,
  );
  await ada.reload();
  await button(ada, "My requests").click();
  await row(ada, "Coral").getByText("approved").waitFor();
  assert.equal(await button(row(ada, "Coral"), "Cancel").count(), 0);
  await row(ada, "Delta").getByText("pending").waitFor();
  await ada.route("**/cancel", (r) => r.abort(), { times: 1 });
  await button(row(ada, "Delta"), "Cancel").click();
  await ada.getByRole("alert").waitFor();
  await row(ada, "Delta").getByText("pending").waitFor();
  let release;
  const hold = new Promise((r) => (release = r));
  await ada.route(
    "**/cancel",
    async (r) => {
      await hold;
      await r.continue();
    },
    { times: 1 },
  );
  const outstanding = ada.waitForRequest((r) => r.url().endsWith("/cancel"));
  const retry = press(ada, "Delta", "Cancel");
  await outstanding;
  await row(ada, "Delta").getByText("pending").waitFor();
  assert.equal(await row(ada, "Delta").getByRole("button").isEnabled(), false);
  release();
  assert.equal(await retry, 200);
  console.log(
    "PASS interrupted request, pending while waiting and confirmed retry",
  );
  await row(ada, "Delta").getByText("cancelled").waitFor();
  assert.equal(await press(liv, "Delta", "Approve"), 409);
  await liv.getByText("Queue empty").waitFor();
  await ben.reload();
  await row(ben, "Coral").getByText("Reserved").waitFor();
  assert.equal(await press(ben, "Delta", "Request"), 200);
  await button(ben, "My requests").click();
  await row(ben, "Delta").getByText("pending").waitFor();
  assert.equal(await ben.locator("article").count(), 1);
  await ada.reload();
  await button(ada, "My requests").click();
  await row(ada, "Delta").getByText("cancelled").waitFor();
  await row(ada, "Coral").getByText("approved").waitFor();
  console.log(
    "PASS concurrent views, both stale decisions, independent histories and rebooking",
  );
} finally {
  await browser.close();
}
