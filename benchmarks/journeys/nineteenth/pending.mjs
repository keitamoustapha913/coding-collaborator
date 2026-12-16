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
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await p.route(
    "**/cancel",
    async (route) => {
      await held;
      await route.continue();
    },
    { times: 1 },
  );
  const started = p.waitForRequest((r) => r.url().endsWith("/cancel"));
  await cancel("Atlas").click();
  await started;
  await row("Atlas").getByRole("button", { disabled: true }).waitFor();
  console.log(
    "Birch Cancel enabled during Atlas request",
    await cancel("Birch").isEnabled(),
  );
  release();
  await row("Atlas").getByText("cancelled").waitFor();
  await row("Birch").getByRole("button", { disabled: false }).waitFor();
  console.log(
    "Birch Cancel enabled after Atlas request",
    await cancel("Birch").isEnabled(),
  );
} finally {
  await browser.close();
}
