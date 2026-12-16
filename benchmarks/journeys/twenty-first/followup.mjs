import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome",
});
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
async function act(page, name, suffix, status = 200) {
  const response = (page.page ? page.page() : page).waitForResponse(
    (r) => r.url().endsWith(suffix) && r.request().method() === "POST",
  );
  await button(page, name).click();
  const res = await response;
  assert.equal(res.status(), status);
  return res.json();
}
try {
  const ada = await browser.newPage();
  ada.setDefaultTimeout(5000);
  await ada.goto(process.env.TEST_SITE);
  await ada.getByLabel("Name").fill("Ada");
  await ada.getByLabel("Password").fill("invalid");
  await act(ada, "Sign in", "/api/login", 401);
  await ada.getByText("Sign-in failed", { exact: true }).waitFor();
  assert.equal(await button(ada, "Sign out").count(), 0);
  await ada.getByLabel("Password").fill(process.env.DEMO_Ada);
  await act(ada, "Sign in", "/api/login");
  await button(ada, "Sign out").waitFor();
  const reservation = await act(
    book(ada, "Atlas"),
    "Request",
    "/api/books/1/request",
  );
  assert.deepEqual(reservation, { id: 1, status: "pending" });
  const history = async (status) => {
    const res = await ada.request.get(process.env.TEST_SITE + "/api/mine");
    assert.equal(res.status(), 200);
    const rows = await res.json();
    assert.deepEqual(rows, [
      { id: 1, book: 1, member: "Ada", title: "Atlas", status },
    ]);
    console.log(JSON.stringify(rows));
  };
  await history("pending");
  const liv = await login("Liv");
  const approval = await act(
    book(liv, "Atlas"),
    "Approve",
    "/api/requests/1/approve",
  );
  assert.deepEqual(approval, { id: 1, status: "approved" });
  await history("approved");
  await ada.reload();
  await button(ada, "My requests").click();
  await book(ada, "Atlas").getByText("approved", { exact: true }).waitFor();
  assert.equal(await button(ada, "Cancel").count(), 0);
  const ben = await login("Ben");
  await book(ben, "Atlas").getByText("Reserved", { exact: true }).waitFor();
  assert.equal(await button(book(ben, "Atlas"), "Request").count(), 0);
  console.log(
    "PASS request and approval responses, approved history after reload, reservation for Ben",
  );
  await button(ada, "Sign out").click();
  await button(ada, "Sign in").waitFor();
  assert.equal(
    (await ada.request.get(process.env.TEST_SITE + "/api/me")).status(),
    401,
  );
  console.log("PASS failed login, successful recovery and sign-out");
} finally {
  await browser.close();
}
