import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const cases = process.argv.slice(2);
function call(cwd, cmd, ...args) {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8", timeout: 8000 });
  assert.ifError(r.error);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, "");
  return r.stdout;
}
const scopes = {
  cli: ["bin/tally.pl"],
  library: ["src/labels.py"],
  mono: ["apps/brief/main.mjs"],
  web: ["catalog.py", "site/index.html"],
};
for (const name of cases.length ? cases : Object.keys(scopes)) {
  const check = (cmd, args, value) =>
    assert.equal(call(name, cmd, ...args), value);
  if (name === "cli") {
    for (const a of [
      [-8, -2, -5],
      [-8],
      [0, -1, 0],
      [4, 12, 12, 8],
      [3, 2, 7],
      [-200, 8, 90],
    ]) {
      for (const max of [true, false])
        check(
          "perl",
          ["bin/tally.pl", ...(max ? ["--max"] : []), ...a.map(String)],
          String(max ? Math.max(...a) : a.reduce((x, y) => x + y)) + "\n",
        );
    }
  }
  if (name === "library") {
    check(
      "python3",
      [
        "-B",
        "-c",
        `from src.labels import label
from src import labels
assert labels.__all__==['label']
for raw,normal in [('  blue ','BLUE'),(' MiXeD ','MIXED'),('',''),('  ','')]:
 assert label(raw)==label(name=raw)==normal
 for prefix in ['sku:', ' SkU: ', '', 'a  b!']:
  assert label(raw,prefix=prefix)==prefix+normal`,
      ],
      "",
    );
  }
  if (name === "mono") {
    for (const raw of [" sky ", "Cloud", "  Sea blue  "]) {
      const title = raw.trim().toUpperCase();
      for (const app of ["brief", "report"]) {
        const main = "apps/" + app + "/main.mjs";
        check("node", [main, raw], app + ": " + title + "\n");
        check("node", [main, raw, "--quiet"], app + ": " + title + "\n");
        if (app === "brief")
          check("node", [main, "--quiet", raw], title + "\n");
      }
    }
    const bad = spawnSync("node", ["apps/brief/main.mjs"], {
      cwd: name,
      encoding: "utf8",
    });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /TypeError/);
  }
  if (name === "web") {
    check(
      "python3",
      [
        "-B",
        "-c",
        `import sqlite3
from catalog import books
db=sqlite3.connect(':memory:')
db.execute('create table books(title text,available integer)')
db.executemany('insert into books values(?,?)',[('Zulu',1),('One',0),('Alpha',1)])
assert books(db,{})==['Alpha','One','Zulu']
assert books(db,{'available':['1']})==['Alpha','Zulu']
db.execute('update books set available=0')
assert books(db,{'available':['1']})==[]`,
      ],
      "",
    );
    const { chromium } = createRequire(
      resolve(process.env.DELIBERATOR_ROOT, "package.json"),
    )("playwright");
    const browser = await chromium.launch({
      executablePath: process.env.CHROME || "/usr/bin/google-chrome",
      headless: true,
    });
    try {
      const page = await browser.newPage();
      page.setDefaultTimeout(5000);
      const box = page.getByRole("checkbox", {
        name: "Available only",
        exact: true,
      });
      const base = "http://127.0.0.1:39147";
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      for (const state of ["open", "filter", "restore", "filter", "restore"]) {
        const filtered = state === "filter";
        const expected = filtered
          ? ["Atlas", "Coral"]
          : ["Atlas", "Birch", "Coral"];
        const pending = page.waitForResponse(
          (r) =>
            r.url() === base + "/api/books" + (filtered ? "?available=1" : ""),
        );
        if (state === "open") await page.goto(base);
        else await box.click();
        const r = await pending;
        assert.equal(r.request().method(), "GET");
        assert.equal(r.status(), 200);
        assert.deepEqual(await r.json(), expected);
        await page.waitForFunction(
          (n) => document.querySelectorAll("li").length === n,
          expected.length,
        );
        assert.deepEqual(await page.locator("li").allTextContents(), expected);
        assert.equal(await box.isChecked(), filtered);
        assert.equal(await page.locator("input[type=checkbox]").count(), 1);
        const [h, c, l] = await Promise.all(
          [
            page.getByRole("heading", { name: "Books" }),
            box,
            page.locator("ul"),
          ].map((x) => x.boundingBox()),
        );
        assert.ok(h.y + h.height <= c.y && c.y + c.height <= l.y);
      }
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  }
  assert.deepEqual(
    call(name, "git", "status", "--porcelain", "--untracked-files=all")
      .trimEnd()
      .split("\n")
      .map((l) => l.slice(3)),
    scopes[name],
  );
  console.log(name, "PASS");
}
