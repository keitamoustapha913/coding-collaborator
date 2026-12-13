import test from "node:test";
import assert from "node:assert/strict";
import {
  expandLabels,
  schedule,
  splitScenarios,
} from "./delivery/scenarios.ts";
import {
  readyBrief,
  integrationKey,
  adapt,
  samples,
} from "./delivery/performance.ts";
import { task, type Project, invalidate, watched } from "./delivery/graph.ts";
import { signature } from "./delivery/workspace.ts";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { localRepair } from "./delivery/repairs.ts";
const step = { clicks: ["Open"], output: "ok" };
const groups = splitScenarios([
  step,
  { ...step, scenario: { name: "left", depends: ["L"] } },
  { ...step, scenario: { name: "right", depends: ["R"] } },
  step,
]);
test("batched clicks keep the exact order and reject unbounded repetitions", () => {
  assert.deepEqual(expandLabels(["A", "@repeat(3):B", "C"]), [
    "A",
    "B",
    "B",
    "B",
    "C",
  ]);
  assert.throws(() => expandLabels(["@repeat(999999):B"]));
  assert.equal(groups[2].steps.length, 2);
});
test("isolated scenarios run concurrently and reuse only approved unaffected evidence", async () => {
  const impact = { revision: 1, common: "a", parts: { L: "1", R: "1" } };
  let active = 0,
    peak = 0;
  const run = async () => {
    peak = Math.max(peak, ++active);
    await new Promise((resolve) => setTimeout(resolve, 10));
    active--;
    return { ok: true, exit: 0, output: "value" };
  };
  const first = await schedule(groups, impact, run, 2);
  assert.equal(peak, 2);
  const approved = first.scenarios;
  const second = await schedule(
    groups,
    { ...impact, revision: 2, approved, parts: { L: "2", R: "1" } },
    run,
  );
  assert.deepEqual(
    second.scenarios.map((x) => !!x.reused),
    [false, false, true],
  );
  const changed = await schedule(
    groups,
    { ...impact, common: "b", approved },
    run,
  );
  assert.ok(changed.scenarios.every((x) => !x.reused));
  const final = await schedule(groups, undefined, run);
  assert.ok(final.scenarios.every((x) => !x.reused));
  const failed = await schedule(groups, undefined, async (g) => ({
    ok: g.name !== "left",
    exit: g.name === "left" ? 1 : 0,
    output: "evidence",
  }));
  assert.equal(failed.ok, false);
});
test("knowledge requires matching file snapshots and verified upstream results", (t) => {
  const root = mkdtempSync(join(tmpdir(), "del-knowledge-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const a = task(
    { id: "A", title: "A", reads: [], writes: ["a.js"], depends: [] },
    "A",
    "read",
    "value",
  );
  const b = task(
    {
      id: "B",
      title: "B",
      reads: ["a.js"],
      writes: ["b.js"],
      depends: ["A"],
      instructions: "call A",
    },
    "B",
    "display",
    "value",
  );
  writeFileSync(join(root, "a.js"), "before");
  const p = { tasks: [a, b] } as Project;
  b.integration = {
    id: "B",
    interfaces: "a()",
    changes: "call",
    preserve: "output",
    combined: "run",
    quick: [],
  };
  b.planKey = integrationKey(root, b, p.tasks);
  invalidate(p, ["A"], () => {});
  assert.equal(readyBrief(root, p, b, "snap"), undefined);
  a.stage = "done";
  a.verdict = "verified";
  a.snapshot = signature(root, watched(a));
  a.lesson = {
    snapshot: a.snapshot,
    revision: a.revision,
    text: "returns value",
  };
  assert.equal(readyBrief(root, p, b, "snap")?.interfaces, "a()");
  writeFileSync(join(root, "a.js"), "changed");
  assert.equal(readyBrief(root, p, b, "snap"), undefined);
  writeFileSync(join(root, "a.js"), "before");
  writeFileSync(join(root, "b.js"), "changed");
  assert.equal(readyBrief(root, p, b, "snap"), undefined);
  b.stage = "edit";
  b.failures = 1;
  const r = {
    approved: false,
    correction: "fix",
    failure: "product",
    repair: {
      path: "b.js",
      complexity: "local",
      anchor: "changed",
      replacement: "fixed",
    },
  };
  assert.equal(localRepair(root, b, r)?.replacement, "fixed");
  assert.equal(localRepair(root, b, { ...r, uncertain: true }), undefined);
});
test("adaptive source budgets use only accepted successful handoffs", () => {
  const a = task(
    { id: "A", title: "A", reads: [], writes: ["a.js"], depends: [] },
    "A",
    "read",
    "value",
  );
  const rows = [
    {
      role: "implementer",
      task: "A",
      ok: true,
      bytes: 48000,
      tokens: { totalTokens: 15000 },
      ms: 10,
      start: 1,
      peak: 15000,
      compactions: 0,
    },
  ];
  assert.deepEqual(samples(rows, [a]), []);
  a.stage = "done";
  assert.equal(adapt(samples(rows, [a]), [], a).fullBytes, 24000);
  assert.equal(adapt([], rows.concat(rows), a).repeated, true);
});

test("failed browser handoffs summarize passing scenarios and preserve failure details", async () => {
  const { handoff } = await import("./delivery/agents.ts");
  const run = await schedule(groups, undefined, async (g) => ({
    ok: g.name !== "left",
    exit: g.name === "left" ? 1 : 0,
    output: g.name === "left" ? "visible mismatch" : "full passing log",
  }));
  const copy = handoff({
    diagnosisOnly: true,
    observation: { ...run, journey: groups.flatMap((g) => g.steps) },
  });
  assert.deepEqual(
    copy.plannedFailedScenarios.map((x: any) => x.name),
    ["left"],
  );
  assert.match(copy.observation.output, /visible mismatch/);
  assert.doesNotMatch(copy.observation.output, /full passing log/);
  assert.match(run.output, /full passing log/);
});
