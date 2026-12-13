import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { task, type Project } from "./delivery/graph.ts";
import { signature } from "./delivery/workspace.ts";
import { restoredRepair, lineProposal } from "./delivery/repairs.ts";
import { beginCorrection, replayProof } from "./delivery/corrections.ts";
import { procedureKey } from "./delivery/verification-plan.ts";
import { localScenarios, schedule } from "./delivery/scenarios.ts";
import { preview } from "./delivery/preview.ts";
import { profile } from "./routing.ts";
function example() {
  return task(
    {
      id: "R-001",
      title: "Show message",
      writes: ["one.js"],
      reads: [],
      depends: [],
    },
    "R-001",
    "Press Open",
    "Ready",
  );
}
test("a known repair requires the exact prior state, a unique anchor and the complete approved fingerprint", (t) => {
  const root = mkdtempSync(join(tmpdir(), "repair-source-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const x = example(),
    path = x.writes[0],
    file = join(root, path);
  const paths = [path, "shared.js"];
  writeFileSync(file, "before");
  const start = signature(root, paths);
  writeFileSync(file, "after");
  const approved = signature(root, paths);
  writeFileSync(file, "before");
  x.tickets = [
    {
      status: "applied",
      snapshot: start,
      revision: 0,
      verify: x.action,
      repair: {
        anchor: "before",
        replacement: "after",
        path,
        correction: "restore",
      },
    },
  ];
  assert.ok(restoredRepair(root, paths, x, start, approved));
  assert.equal(restoredRepair(root, paths, x, "unknown", approved), undefined);
  writeFileSync(join(root, "shared.js"), "changed");
  assert.equal(restoredRepair(root, paths, x, start, approved), undefined);
  x.standalone = true;
  x.patches = [{ path, before: "", after: "after" }];
  assert.equal(lineProposal(root, paths, x, approved), undefined);
  assert.equal(
    lineProposal(
      root,
      [path],
      x,
      signature(root, [path], { path, content: "after" }),
    )?.anchor,
    "before",
  );
  writeFileSync(file, "before\nbefore");
  assert.equal(lineProposal(root, [path], x, approved), undefined);
  assert.equal(restoredRepair(root, paths, x, start, approved), undefined);
});
test("fresh replay compares resource status, preserves script order and rejects stale evidence", () => {
  const x = example(),
    steps = [{ clicks: ["Open"], output: "Ready" }];
  const log = (resources: string) =>
    'Open → "Ready" expected "Ready"\nComputed styles, label overflow, scripts and resources [{"scripts":["a","b"],"resources":' +
    resources +
    "}]";
  const output = log('[["a",200],["b",200]]');
  const observation = {
    ok: true,
    exit: 0,
    output,
    journey: steps,
    scenarios: [
      {
        name: "Main journey",
        key: "",
        revision: 0,
        checkpoints: 1,
        output,
        passed: true,
      },
    ],
  };
  x.stage = "done";
  x.snapshot = "s";
  x.verdict = "approved";
  x.observation = observation;
  x.approvedSteps = { steps, key: procedureKey(x) };
  x.check = { runtime: "codex", script: "Check" };
  const p = {
    contract: "v",
    items: [],
    tasks: [x],
    evidence: [
      { id: x.id, snapshot: "s", review: x.verdict, revision: 0, observation },
    ],
  } as unknown as Project;
  beginCorrection(p, x, "Check");
  x.revision++;
  x.observation = structuredClone(observation);
  const now = x.observation!,
    s = now.scenarios![0];
  s.revision = x.revision;
  now.output = s.output = log('[["b",200],["a",200]]');
  assert.ok(replayProof(p, x, "s"));
  assert.equal(replayProof(p, x, "different"), undefined);
  s.reused = true;
  assert.equal(replayProof(p, x, "s"), undefined);
  s.reused = false;
  for (const altered of [
    output.replace("200", "404"),
    output.replace('"a","b"', '"b","a"'),
    output.replace("Ready", "Waiting"),
  ]) {
    now.output = s.output = altered;
    assert.equal(replayProof(p, x, "s"), undefined);
  }
});
test("long workloads start first without moving their evidence", async () => {
  const groups = [1, 4, 2].map((n) => ({
    name: String(n),
    depends: [],
    steps: [{ clicks: Array<string>(n).fill("a"), output: "ok" }],
  }));
  const order: string[] = [];
  const result = await schedule(
    groups,
    undefined,
    async (g) => {
      order.push(g.name);
      return { ok: true, exit: 0, output: g.name };
    },
    1,
  );
  assert.deepEqual(order, ["4", "2", "1"]);
  assert.deepEqual(
    result.scenarios.map((x) => x.name),
    ["1", "4", "2"],
  );
  assert.match(
    profile(
      "reviewer",
      JSON.stringify({
        linkedBrowser: true,
        incremental: true,
        diagnosisOnly: true,
        task: { origin: "planned" },
      }),
    ).model,
    /astra/,
  );
  assert.match(profile("isolatedDiagnosis", "{}").model, /luna/);
});
test("browser smoke test stops on failure, then isolated pages receive real repeated clicks", async (t) => {
  const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(
    existsSync,
  );
  if (!chrome || process.env.DELIBERATOR_PREVIEW_URL)
    return t.skip("Requires local Chromium and the built-in preview");
  const root = mkdtempSync(join(tmpdir(), "repair-browser-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(
    join(root, "index.html"),
    "<button onclick=\"if(event.isTrusted)document.querySelector('output').textContent++\">Add</button><output>0</output>",
  );
  const site = (await preview(root))!;
  t.after(() => site.close());
  const run = (output: string) =>
    localScenarios(
      site.url,
      chrome,
      new AbortController().signal,
      [
        { clicks: ["Add", "Add", "Add"], output: "3" },
        {
          scenario: { name: "Independent", depends: [] },
          clicks: ["Add"],
          output: "1",
        },
      ],
      undefined,
      { quick: [{ clicks: ["Add"], output }], fitLabels: true },
    );
  const failure = await run("2");
  assert.equal(failure.combinedFailure, true);
  assert.equal(failure.scenarios, undefined);
  const success = await run("1");
  assert.equal(success.ok, true);
  assert.equal(success.scenarios?.length, 2);
});

test("review rows separate button presses from results and reject missing or changed readings", async () => {
  const { replayReadings, handoff } = await import("./delivery/agents.ts");
  const sequence = [
    { clicks: ["Open"], output: "Ready" },
    { clicks: ["Continue"], output: "Continue" },
    {
      clicks: ["A", "A", "A", "A", "A", "A"],
      output: "six",
      scenario: { name: "Other", depends: [] },
    },
  ];
  const log = sequence
    .map(
      ({ clicks, output }) =>
        clicks.join(" ") +
        " → " +
        JSON.stringify(output) +
        " expected " +
        JSON.stringify(output),
    )
    .join("\n");
  const outcome = { id: "R-001", action: "Open", testExpected: "Ready" };
  for (const task of [
    { outcome },
    { origin: "integration", outcomes: [outcome] },
  ]) {
    const packet = handoff({
      task,
      proof: { revision: 1 },
      comparison: { identicalFiles: true },
      observation: { ok: true, output: log, journey: sequence },
    });
    assert.deepEqual(packet.task.blueprintChecks, [
      { id: "R-001", action: "Open", expected: "Ready" },
    ]);
  }
  assert.deepEqual(replayReadings(log, sequence), [
    [null, ["Open"], "Ready"],
    ["Ready", ["Continue"], "Continue"],
    { freshPage: "Other" },
    [null, [{ button: "A", repeat: 6 }], "six"],
  ]);
  assert.equal(
    replayReadings(log.replace("Ready", "Waiting"), sequence),
    undefined,
  );
  assert.equal(
    replayReadings(log.replace("Open", "Close"), sequence),
    undefined,
  );
  assert.equal(replayReadings(log, sequence.slice(1)), undefined);
});

test("linked replays go directly to Astra and retain specialist and final gates", () => {
  const data = {
    task: { origin: "planned" },
    incremental: true,
    proof: { revision: 1 },
    comparison: { reviewedPrerequisite: { id: "R-001" } },
  };
  const assigned = profile("reviewer", JSON.stringify(data));
  assert.match(assigned.model, /astra/);
  assert.equal(assigned.effort, "low");
  assert.match(
    profile("reviewer", JSON.stringify({ ...data, specialistReview: true }))
      .model,
    /astra/,
  );
  assert.match(
    profile(
      "reviewer",
      JSON.stringify({ ...data, task: { origin: "integration" } }),
    ).model,
    /astra/,
  );
});

test("execution keeps distinct blueprint checks and sends exact repeats once", async () => {
  const { handoff } = await import("./delivery/agents.ts");
  const task = {
    outcome: {
      design: "Save locally",
      test: "Export",
      testExpected: "Exact punctuation",
    },
    design:
      "Save locally\n**Test** — Export\n**Expected result** — Exact punctuation and spacing",
  };
  assert.deepEqual(handoff({ task }).task.outcome, {
    testExpected: "Exact punctuation",
  });
  assert.deepEqual(
    handoff({ task, incremental: true, diagnosisOnly: true }).task.outcome,
    task.outcome,
  );
});

test("review compacts exact layout values and long clicks without changing unique evidence", async () => {
  const { handoff } = await import("./delivery/agents.ts");
  const clicks = Array(90).fill("Next");
  const marker = "Computed styles, label overflow, scripts and resources ";
  const common = {
    buttons: [["font and background ".repeat(20), ["Next", "Back"]]],
    overflowingLabels: [] as string[],
  };
  const rows = [common, { ...common, overflowingLabels: ["Back"] }];
  const output =
    clicks.join(" ") +
    ' → "Ready" expected "Ready" (preceding display "Starting")\n' +
    marker +
    JSON.stringify(rows);
  const observation = {
    ok: true,
    journey: [{ clicks, output: "Ready" }],
    output,
  };
  const packet = handoff({ task: {}, observation }).observation;
  assert.ok(JSON.stringify(packet).length < output.length);
  assert.match(packet.output, /"button":"Next","repeat":90/);
  assert.match(packet.output, /preceding display "Starting"/);
  const actual = JSON.parse(packet.output.split(marker)[1], (_key, v) =>
    v?.layoutRef ? packet.repeatedLayoutValues[v.layoutRef] : v,
  );
  assert.deepEqual(actual, rows);
  assert.equal(observation.output, output);
  assert.equal(
    handoff({ observation: { ...observation, ok: false } }).observation.output,
    output,
  );
  assert.match(
    handoff({ observation, specialistReview: true }).observation.output,
    /Next Next Next/,
  );
  const mismatch = output.replace('expected "Ready"', 'expected "Changed"');
  assert.match(
    handoff({ observation: { ...observation, output: mismatch } }).observation
      .output,
    /Next Next Next → "Ready" expected "Changed"/,
  );
});

test("task handoffs remove only complete matching test pairs and retain local guidance", async () => {
  const { handoff } = await import("./delivery/agents.ts");
  const task = {
    outcome: { text: "Store changes" },
    action: "Save",
    expected: "Saved",
    design:
      "**Required behavior** — Store changes\n\nUse atomic writes\n\n**Test** — Save\n\n**Expected result** — Saved",
  };
  const data = handoff({ task });
  assert.equal(data.task.design, "Use atomic writes");
  assert.equal(data.task.outcome.text, "Store changes");
  assert.match(
    handoff({ task: { ...task, expected: "Changed" } }).task.design,
    /Save.*Saved/s,
  );
  assert.ok(task.design.startsWith("**Required"));
});

test("counted input and real desktop scroll evidence survive a browser replay", async (t) => {
  const { plannedCheckpoint } = await import("./delivery/browser-batch.ts");
  const step = plannedCheckpoint({
    clicks: ["@repeat(50):A"],
    exactOutputText: "@repeatedInput",
  });
  assert.equal(step.output, "A".repeat(50));
  assert.throws(() =>
    plannedCheckpoint({ clicks: ["A"], exactOutputText: "@repeatedInput" }),
  );
  const chrome = "/usr/bin/google-chrome";
  if (!existsSync(chrome) || process.env.DELIBERATOR_PREVIEW_URL)
    return t.skip();
  const root = mkdtempSync(join(tmpdir(), "scroll-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(
    join(root, "index.html"),
    `<output style="display:block;width:60px;overflow:auto;white-space:nowrap"></output><button aria-expanded="true" onclick="let o=document.querySelector('output');o.innerText+='A';o.scrollLeft=o.scrollWidth">A</button><div style="height:920px"></div><button>Bottom</button>`,
  );
  const site = (await preview(root))!;
  t.after(() => site.close());
  const observed = await localScenarios(
    site.url,
    chrome,
    new AbortController().signal,
    [step],
    undefined,
  );
  assert.ok(observed.ok);
  assert.match(
    observed.output,
    /Widest output clientWidth,scrollWidth,scrollLeft \[60,\d+,[1-9]/,
  );
  assert.match(observed.output, /"down":\{"scrollY":[1-9]/);
  assert.match(observed.output, /"bottomControls":\[\["Bottom"/);
  assert.match(observed.output, /"up":\{"scrollY":0/);
});
