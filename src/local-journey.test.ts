import { briefIssue } from "./delivery/plan.ts";
import { verifierFlags } from "./server.ts";
import { flagsFor } from "./delivery/permissions.ts";

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  canUpgrade,
  LocalJourneys,
  planLocalChecks,
  playCase,
} from "./delivery/local-journey.ts";
import { chrome, fileCapability } from "./delivery/direct-file.ts";
import { VerificationEnvironment } from "./delivery/verification-environment.ts";
import { browserOutput } from "./delivery/environment.ts";
import type { Project, Task } from "./delivery/graph.ts";
const base = {
  id: "A",
  writes: ["index.html", "ui.js"],
  reads: [],
  previewEntry: "index.html",
  tools: ["browser"],
  readiness: { browser: "deliberator_browser" },
  directFile: ["open directly"],
} as unknown as Task;
test("local driver requires confirmed direct path, provider and browser-only scope", () => {
  const tasks = [
    { ...base },
    { ...base, manualBrowser: true },
    { ...base, tools: ["browser", "mcp:other/foo"] },
    { ...base, previewEntry: "else.html", directFile: undefined },
    { ...base, readiness: { ...base.readiness!, browser: "external" } },
  ];
  planLocalChecks(tasks);
  assert.deepEqual(
    tasks.map((t) => !!t.localJourney),
    [true, false, false, false, false],
  );
  assert.ok(existsSync(browserOutput()));
  assert.ok(!browserOutput().startsWith(process.cwd() + "/"));
});
test("real local checks recover a broken case only, replay FINAL, reject outbound traffic and invalidate changed inputs", async (t) => {
  const s = AbortSignal.timeout(45000);
  if (!(await fileCapability(s))) return t.skip("Chrome not available");
  const root = mkdtempSync(join(tmpdir(), "del-local-"));
  const pool = new VerificationEnvironment(s);
  t.after(async () => {
    await pool.close();
    rmSync(root, { recursive: true, force: true });
  });
  writeFileSync(
    join(root, "index.html"),
    '<script src="ui.js" defer></script><button>Start</button>',
  );
  writeFileSync(
    join(root, "ui.js"),
    'document.querySelector("button").onclick=e=>e.target.textContent="Changed"',
  );
  const run = new LocalJourneys(pool),
    p = { contract: "a", tasks: [base] } as Project;
  const good = {
    name: "click",
    body: "document.querySelector('button').click();await record('clicked')",
  };
  let calls = 0;
  const design = async (input: string) => {
    calls++;
    return {
      cases: JSON.parse(input).repair
        ? [good]
        : [
            { name: "first", body: "await record('start')" },
            calls === 1
              ? { ...good, body: "throw Error('wrong selector')" }
              : good,
          ],
    };
  };
  const events: string[] = [];
  const check = async (id: string, tree: string) =>
    JSON.parse(
      (
        await run.run(
          root,
          p,
          { ...base, id },
          s,
          (x) => events.push(x),
          tree,
          design,
        )
      ).output,
    );
  const result = await check("A", "one");
  assert.equal(result.checks[1].result.trace[0][1], "Changed");
  assert.equal(events.length, 1);
  assert.ok((await check("A", "one")).checks.every((x: any) => x.reused));
  assert.equal(calls, 2);
  assert.ok((await check("A", "two")).checks.every((x: any) => !x.reused));
  const repair = await run.run(
    root,
    p,
    {
      ...base,
      finding: "L".repeat(9000) + "check again",
      verificationRepair: {
        count: 1,
        direction: {
          category: "coverage",
          target: "button",
          why: "missing",
          expected: "Changed",
          observed: "Start",
          fix: "capture click",
          preserve: "first case",
          confirm: "inspect button",
        },
      },
    },
    s,
    () => {},
    "two",
    async (input: string) => {
      const data = JSON.parse(input);
      assert.equal(data.reviewDirection.fix, "capture click");
      assert.ok(data.latestCorrection.endsWith("check again"));
      assert.equal(data.existingCases.length, 2);
      return { cases: [{ ...good, name: "extra" }] };
    },
  );
  assert.deepEqual(
    JSON.parse(repair.output).checks.map((c: any) => c.reused),
    [true, true, false],
  );
  let formats = 0;
  const regenerated = await run.run(
    root,
    p,
    { ...base, id: "FINAL" },
    s,
    (x) => events.push(x),
    "oversize",
    async (input: string) => {
      const data = JSON.parse(input);
      if (!formats++) return { cases: [{ ...good, body: "x".repeat(32001) }] };
      assert.match(data.formatCorrection, /Case 1 has 32001/);
      return { cases: [good] };
    },
  );
  assert.equal(formats, 2);
  assert.ok(regenerated.ok);
  assert.match(events.at(-1)!, /repairing browser test format/);
  await check("FINAL", "two");
  assert.ok((await check("FINAL", "two")).checks.every((x: any) => !x.reused));
  const narrow = await playCase(
    await pool.browser(chrome()),
    root,
    "index.html",
    {
      name: "resize",
      width: 650,
      height: 710,
      body: "await record('size',[innerWidth,innerHeight,matchMedia('(max-width: 650px)').matches])",
    },
    s,
  );
  assert.deepEqual(narrow.trace![0][3], [650, 710, true]);
  const long = await playCase(
    await pool.browser(chrome()),
    root,
    "index.html",
    {
      name: "extended sequence",
      body: "for(let i=0;i<80;i++)await record(i,{value:'x'.repeat(900)})",
    },
    s,
  );
  assert.equal(long.trace?.length, 80);
  assert.equal(long.copies?.length, 79);
  for (const [row, col, source] of long.copies!)
    long.trace![row][col] = long.trace![source][col];
  assert.equal(long.trace![79][3].value, "x".repeat(900));
  assert.equal(long.trace![79][0], 79);
  await assert.rejects(
    playCase(
      await pool.browser(chrome()),
      root,
      "index.html",
      {
        name: "bad",
        body: "await fetch('https://example.invalid/test').catch(()=>{});await record('attempt')",
      },
      s,
    ),
  );
});

test("planning repair includes every script writer waiting for the verdict of the page that needs it", async () => {
  const { assignmentGaps } = await import("./delivery/plan-repair.ts");
  const tasks = [
    { ...base, depends: [], verifyAfter: ["B", "C"] },
    ...["B", "C"].map((id) => ({
      ...base,
      id,
      writes: [id + ".js"],
      depends: ["A"],
    })),
  ];
  const gap = assignmentGaps(tasks, ["A", "B", "C"])!;
  assert.deepEqual(gap.scope?.ids, ["A", "B", "C"]);
  assert.match(gap.reason, /B depends on the verdict of A/);
  assert.equal(
    assignmentGaps(
      tasks.map((t) => ({
        ...t,
        depends: [],
        verifyAfter: t.id === "A" ? ["B", "C"] : ["A"],
      })),
      ["A", "B", "C"],
    ),
    undefined,
  );
});

test("a verification-only local task immediately routes a product defect to the manager", async () => {
  const { classifyFailure } = await import("./delivery/engine.ts");
  const task: Task = {
    ...base,
    writes: [],
    localJourney: true,
    failures: 0,
    stage: "review",
  };
  classifyFailure(task, "product", "The approved view is missing");
  assert.equal(task.stage, "manager");
  assert.equal(task.failedAt, "review");
  assert.deepEqual(task.writes, []);
});

test("legacy local recovery honors saved approvals, completed work and pinned checks", () => {
  const approved = {
    ...base,
    approvedPermissions: ["browser"],
    stage: "verify",
    readiness: {
      ...base.readiness,
      access: {
        authorized: false,
        pending: [],
        available: [],
        approval: [],
        missing: [],
        unconfirmed: [],
      },
    },
  } as Task;
  const p = { tasks: [approved] } as Project;
  const snapshot = JSON.stringify(p);
  assert.ok(canUpgrade(p, approved));
  assert.ok(canUpgrade(p, { ...approved, id: "FINAL", directFile: undefined }));
  for (const change of [
    { stage: "done" },
    { approvedPermissions: [] },
    { localJourney: true },
    { manualBrowser: true },
    { waitingManual: true },
    { approvedSteps: {} },
    { repeatBrowserTask: "A" },
    { walk: {} },
    { tools: ["browser", "mcp:other/foo"] },
    { readiness: { browser: "custom" } },
    {
      readiness: {
        browser: "deliberator_browser",
        access: { pending: ["browser"] },
      },
    },
  ])
    assert.ok(!canUpgrade(p, { ...approved, ...change } as Task));
  assert.equal(JSON.stringify(p), snapshot);
  assert.ok(
    !canUpgrade(
      { ...p, tasks: [{ ...approved, directFile: undefined }] },
      approved,
    ),
  );
  assert.ok(
    !canUpgrade(
      {
        ...p,
        briefing: {
          manual: [{ kind: "later", tasks: ["A"] }],
        } as Project["briefing"],
      },
      approved,
    ),
  );
});
test("browser model gets a single read-only profile even under full access", () => {
  const mcp = ["-c", "mcp_servers.test.enabled=true"];
  for (const profile of [
    "full",
    "workspace",
    "workspace-network",
    "read",
  ] as const) {
    const flags = verifierFlags([...flagsFor({ profile }), ...mcp]);
    assert.deepEqual(
      flags.filter((x) => x.startsWith("default_permissions=")),
      ['default_permissions=":read-only"'],
    );
    assert.ok(flags.includes(mcp[1]));
  }
});
test("long browser output surfaces the blocker and evidence path", () => {
  const msg = briefIssue(
    { dir: "/reports" } as Project,
    "Observed: " +
      "passed ".repeat(120) +
      "Blocked: cannot open file.\n### Snapshot\nsecret details",
  );
  assert.equal(
    msg,
    "Blocked: cannot open file.\nDetails in /reports/VERIFICATION.md",
  );
});
