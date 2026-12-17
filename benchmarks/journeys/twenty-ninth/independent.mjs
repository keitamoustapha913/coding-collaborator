import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome",
});
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(5000);
  const button = (name, root = p) =>
    root.getByRole("button", { name, exact: true });
  const row = (title) => p.locator("article").filter({ hasText: title });
  const cancel = (title) => button("Cancel", row(title));
  await p.goto(process.env.TEST_SITE);
  await p.getByLabel("Name").fill("Ada");
  await p.getByLabel("Password").fill(process.env.DEMO_Ada);
  await button("Sign in").click();
  for (const title of ["Atlas", "Birch"]) {
    await button("Request", row(title)).click();
    await row(title).getByText("Reserved").waitFor();
  }
  await button("My requests").click();
  await cancel("Birch").waitFor();
  assert(await cancel("Birch").isEnabled());
  // Delay one response at the browser boundary. The other request is real.
  const committed = process.env.CONCURRENT === "2";
  let signal;
  const saved = new Promise((resolve) => (signal = resolve));
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await p.route(
    "**/cancel",
    async (route) => {
      if (committed) {
        const response = await route.fetch();
        signal(response.ok());
        await held;
        return route.fulfill({ response });
      }
      await held;
      await route.fulfill({
        status: 409,
        json: { detail: "Request unavailable" },
      });
    },
    { times: 1 },
  );
  const first = p.waitForRequest("**/cancel");
  await cancel("Atlas").click();
  const url = (await first).url();
  const ready = (name) =>
    row(name)
      .getByRole("button", { name: "Cancel", disabled: false })
      .waitFor();
  await row("Atlas").getByRole("button", { disabled: true }).waitFor();
  assert(await cancel("Birch").isEnabled());
  const concurrent = committed || process.env.CONCURRENT === "1";
  if (committed) assert(await saved);
  async function cancelBirch() {
    const response = p.waitForResponse(
      (r) => r.url().endsWith("/cancel") && r.url() !== url,
    );
    await cancel("Birch").click();
    assert((await response).ok());
    await row("Birch").getByText("cancelled", { exact: true }).waitFor();
  }
  if (concurrent) await cancelBirch();
  const result = p.waitForResponse(
    (r) => r.url() === url && (committed ? r.ok() : r.status() === 409),
  );
  release();
  await result;
  const checkAtlas = () =>
    committed
      ? row("Atlas").getByText("cancelled", { exact: true }).waitFor()
      : ready("Atlas");
  await checkAtlas();
  if (!concurrent) {
    await ready("Birch");
    await cancelBirch();
  }
  await row("Birch").getByText("cancelled", { exact: true }).waitFor();
  await p.reload();
  await button("My requests").click();
  await checkAtlas();
  await row("Birch").getByText("cancelled", { exact: true }).waitFor();
  console.log(
    "Birch cancelled",
    concurrent ? "during Atlas delay" : "after Atlas failure",
    committed
      ? "and both cancellations persisted after reload."
      : "and persisted after reload. Atlas still actionable.",
  );
} finally {
  await browser.close();
}
