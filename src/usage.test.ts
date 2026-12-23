import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  capacity,
  draftingCapacity,
  meter,
  readings,
  usage,
  usageFile,
  usageReport,
  usageSummary,
} from "./usage.ts";
import { handoff } from "./delivery/agents.ts";
import { replay } from "./delivery/browser-batch.ts";
import { validateVisuals, wireframe } from "./visuals.ts";

test("parallel agent usage is isolated, cumulative samples count once and raw messages stay private", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "usage-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  await Promise.all(
    ["A", "B", "C"].map(async (task) =>
      usage.run({ root, session: 2, task }, async () => {
        await Promise.resolve();
        const m = meter("verifier", "sensitive user content");
        if (task !== "C")
          for (const n of [10, 20]) {
            m.observe("thread/tokenUsage/updated", {
              tokenUsage: {
                total: {
                  totalTokens: n,
                  inputTokens: n - 2,
                  outputTokens: 2,
                  cachedInputTokens: 1,
                },
                last: { totalTokens: 10 },
                modelContextWindow: 100,
              },
            });
          }
        if (task === "A")
          m.observe("item/completed", { item: { type: "contextCompaction" } });
        m.finish(task !== "C");
      }),
    ),
  );
  const rows = readings(root, 2);
  assert.equal(rows.length, 3);
  assert.equal(rows.find((r) => r.task === "A")?.compactions, 1);
  assert.match(usageSummary(rows), /40 reported tokens · 2\/3 calls metered/);
  assert.match(usageReport(rows).join("\n"), /36 \| 2 \| 4 \| 40 \| 10.0%/);
  assert.doesNotMatch(readFileSync(usageFile(root, 2), "utf8"), /sensitive/);
  assert.equal(capacity(rows), 1);
  const small = rows.find((r) => r.task === "B")!;
  assert.equal(capacity([]), 2);
  const healthy = [small, small, small, small];
  assert.equal(draftingCapacity(healthy, 4), 6);
  assert.equal(draftingCapacity(healthy, 4, 4), 4);
  assert.equal(draftingCapacity(healthy, 2), 2);
  assert.equal(draftingCapacity(healthy.slice(1), 4), 4);
  for (const change of [
    { peak: 20 },
    { ok: false },
    { compactions: 1 },
    { tokens: undefined },
    { window: undefined },
  ])
    assert.equal(draftingCapacity([...healthy, { ...small, ...change }], 4), 4);
  const overdue = {
    ...small,
    ok: false,
    ms: 240004,
    role: "verifier",
    handoff: ["isolateScenarios"],
  };
  assert.equal(capacity([...healthy, overdue]), 2);
  assert.equal(capacity([...healthy, overdue, overdue]), 1);
  for (const change of [
    { compactions: 1 },
    { ms: 300 },
    { window: undefined },
    { role: "implementer" },
    { handoff: [] },
    { peak: 45 },
  ])
    assert.equal(capacity([...healthy, { ...overdue, ...change }]), 1);
  assert.equal(capacity([small, small]), 4);
  assert.equal(capacity([{ ...small, peak: 93 }]), 1);
  assert.equal(capacity([...rows, small, small, small, small]), 4);
});

test("handoff retains instructions, differences and evidence without duplicating whole files", () => {
  const context = {
    task: {
      expected: "works",
      action: "A",
      outcome: { action: "B", expected: "works" },
      analysis: "do this",
    },
    sources: [{ path: "a", content: "new text" }],
    latestEdits: [
      { path: "a", before: "a", after: "new text" },
      { path: "a", before: "b", after: "text" },
    ],
  };
  const data = handoff(context);
  assert.deepEqual(data.task.outcome, { action: "B" });
  assert.equal(data.task.expected, "works");
  assert.equal(data.task.analysis, "do this");
  assert.equal(data.latestEdits[0].afterInSources, true);
  assert.equal(data.latestEdits[1].after, "text");
  assert.equal(context.latestEdits[0].after, "new text");
});

test("button replay checks every observed output and refuses ambiguous controls", async () => {
  const button = { index: 2, label: "7", x: 20, y: 30, width: 40, height: 50 };
  const page = {
    url: "http://localhost/",
    buttons: [button],
    overflow: false,
    output: "0",
    viewport: [1280, 720],
  };
  const clicks = ["7"];
  const click = async (i: number) => {
    assert.equal(i, 2);
    return { ...page, output: "7" };
  };
  const missing = await replay(
    [
      { clicks, output: "7" },
      { clicks: ["Continue"], output: "8" },
    ],
    page,
    click,
  );
  assert.equal(missing?.ok, false);
  assert.match(
    missing!.output,
    /7 → .*\nNo visible button matched after step 1 — "Continue"/,
  );
  assert.match(missing!.output, /Visible buttons .*7/);
  assert.equal(
    (await replay([{ clicks, output: "7" }], page, click))?.ok,
    true,
  );
  assert.equal(
    (await replay([{ clicks, output: "8" }], page, click))?.ok,
    false,
  );
  assert.equal(
    await replay(
      [{ clicks, output: "7" }],
      { ...page, buttons: [button, button] },
      click,
    ),
    undefined,
  );
});

test("a keypad layout with five buttons per row keeps its columns aligned", () => {
  const region = {
    label: "key",
    exampleLines: ["[7]"],
    placement: "grid",
    behavior: "press",
    weight: 1,
    requirements: ["R-001"],
  };
  const page = {
    name: "More",
    entry: "open",
    rows: [Array(5).fill(region), [region]],
    responsive: "wrap",
    states: "open",
  };
  const edge = {
    from: "input",
    to: "output",
    flow: "press",
    requirements: ["R-001"],
  };
  validateVisuals(
    { kind: "ui", pages: [page], connections: [edge, edge] },
    new Set(["R-001"]),
  );
  assert.equal(
    new Set(
      wireframe(page)
        .split("\n")
        .map((line) => line.length),
    ).size,
    1,
  );
});

test("module handoffs isolate linked controls while UI handoffs retain full layouts", () => {
  const page = {
    rows: [
      [
        { requirements: ["R-002"], label: "B" },
        { requirements: ["R-001"], label: "A" },
      ],
    ],
  };
  const task = {
    pages: [page],
    outcome: { id: "R-001" },
    writes: ["a.js"],
    tools: ["node"],
  };
  const scoped = handoff({ task }).task.pages[0];
  assert.deepEqual(scoped.linkedRegions, [
    { label: "A", requirements: ["R-001"], row: 1, column: 2 },
  ]);
  assert.equal(scoped.rows, undefined);
  assert.deepEqual(
    handoff({ task: { ...task, tools: ["browser"] } }).task.pages,
    [page],
  );
});

test("planning sends repeated diagrams once while preserving differing design instructions", () => {
  const shared = "\n## Layout\n" + "same diagram ".repeat(25);
  const documents = [
    {
      name: "BLUEPRINT",
      markdown: "Build" + shared + "\n## R-001\nImplementation",
    },
    { name: "SPEC", markdown: "Agree" + shared + "\n## R-001\nRequirement" },
  ];
  const result = handoff({ documents }).documents;
  assert.match(result[0].markdown, /Identical to the same section in SPEC/);
  assert.match(result[0].markdown, /Implementation/);
  assert.equal(result[1].markdown, documents[1].markdown);
  assert.match(documents[0].markdown, /same diagram/);
});

test("MCP checkpoints include every expansion transition and preserve long operands", async () => {
  const b = { index: 1, label: "do", x: 1, y: 2, width: 3, height: 4 };
  const initial = {
    buttons: [b],
    url: "http://localhost",
    output: "0." + "0".repeat(55) + "1",
    overflow: false,
    viewport: [800, 600],
    panels: ["toggle expanded=false visible=false"],
  };
  const observed = await replay(
    [{ clicks: ["do"], output: "Error" }],
    initial,
    async () => ({
      ...initial,
      panels: ["toggle expanded=true visible=true"],
      output: "Error",
    }),
  );
  assert.ok(observed?.ok);
  assert.match(observed.output, /expanded=false.*\n.*expanded=true/);
  assert.ok(observed.output.includes(initial.output));
});
test("reuse runs the worked example before the other checks and rejects missing actions", async () => {
  const { prepareJourney } = await import("./delivery/browser-batch.ts");
  const checks = [{ clicks: ["Stop"], exactOutputText: "Ready" }];
  assert.equal(prepareJourney({ checks }, true), undefined);
  assert.equal(
    prepareJourney(
      { checks, workedExample: [{ clicks: [], exactOutputText: "0" }] },
      true,
    ),
    undefined,
  );
  assert.deepEqual(
    prepareJourney(
      {
        checks,
        workedExample: [{ clicks: ["Start"], exactOutputText: "Running" }],
      },
      true,
    ),
    [
      { clicks: ["Start"], output: "Running" },
      { clicks: ["Stop"], output: "Ready" },
    ],
  );
});
test("shared plan review profiles keep separate permissions and original records", () => {
  const data = {
    project: {},
    verificationPlan: [
      { id: "A", readiness: { available: ["node"] } },
      { id: "B", readiness: { available: ["node"] } },
      { id: "C", readiness: { available: [], missing: ["node"] } },
    ],
  };
  const compact = handoff(data);
  assert.equal(Object.keys(compact.readinessProfiles).length, 2);
  for (const [i, t] of compact.verificationPlan.entries())
    assert.deepEqual(
      compact.readinessProfiles[t.readiness],
      data.verificationPlan[i].readiness,
    );
  assert.deepEqual(data.verificationPlan[0].readiness.available, ["node"]);
});

test("grouped handoffs send each shared decision once and keep verified facts with their task", () => {
  const rule = {
    decision: "Use UTC",
    reason: "Keep dates consistent",
    tasks: ["R-001", "R-002"],
  };
  const facts = [
    { from: "R-000", revision: 1, fact: "The clock is available." },
  ];
  const jobs = rule.tasks.map((id, i) => ({
    task: { id, knowledge: { decisions: [rule], facts: i === 0 ? facts : [] } },
  }));
  const packet = handoff({ jobs });
  assert.deepEqual(packet.sharedDecisions, [rule]);
  assert.deepEqual(packet.jobs[0].task.knowledge, { facts });
  assert.equal(packet.jobs[1].task.knowledge, undefined);
  assert.deepEqual(jobs[1].task.knowledge.decisions, [rule]);
});

test("scripted browser checks cannot silently restart as interactive runs", async () => {
  const { scriptedCheck } = await import("./delivery/browser-batch.ts");
  const controller = new AbortController();
  const unsupported = async () => {
    throw Error("Unsupported page");
  };
  assert.equal(await scriptedCheck(unsupported, controller.signal), undefined);
  const replayBlocked = await scriptedCheck(
    unsupported,
    controller.signal,
    true,
  );
  assert.equal(replayBlocked?.exit, null);
  const incomplete = await scriptedCheck(async (started) => {
    started();
    return undefined;
  }, controller.signal);
  assert.equal(incomplete?.exit, 1);
  assert.equal(incomplete?.ok, false);
  const failed = await scriptedCheck(async (started) => {
    started();
    throw Error("Browser tool failed");
  }, controller.signal);
  assert.equal(failed?.exit, null);
  assert.match(failed!.output, /Browser tool failed/);
  const observed = { ok: true, exit: 0, output: "Verified" };
  assert.equal(
    await scriptedCheck(async (started) => {
      started();
      return observed;
    }, controller.signal),
    observed,
  );
  controller.abort();
  await assert.rejects(scriptedCheck(unsupported, controller.signal), {
    name: "AbortError",
  });
});

test("ambiguous labels after a successful click keep the earlier browser evidence", async () => {
  const button = { label: "Next", index: 0, x: 0, y: 0, width: 40, height: 30 };
  const page = {
    url: "http://localhost/",
    buttons: [button],
    overflow: false,
    output: "0",
    viewport: [1280, 720],
  };
  const result = await replay(
    [
      { clicks: ["Next"], output: "1" },
      { clicks: ["Next"], output: "2" },
    ],
    page,
    async () => ({ ...page, output: "1", buttons: [button, button] }),
  );
  assert.equal(result?.ok, false);
  assert.match(
    result!.output,
    /Next → .*\nMultiple buttons matched after step 1/,
  );
});
