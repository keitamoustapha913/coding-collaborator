import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import {
  play,
  playWalk,
  eligible,
  validateSteps,
  driver,
  attachWalks,
  type Step,
} from "./delivery/walkthrough.ts";
import {
  setupGaps,
  recordedActivity,
  capabilities,
  environmentPlan,
  fixtureEvidence,
} from "./delivery/records.ts";
import { handoff } from "./delivery/agents.ts";
import { profile } from "./routing.ts";
import { promptFor } from "./delivery/briefing.ts";
import type { Task, Project } from "./delivery/graph.ts";
test("audit handoffs include actions without exposing command content or claiming completeness", () => {
  const task = {
    id: "A",
    action: "Audit inventory",
    changes: ["index.html"],
  } as Task;
  const check = {
    id: "A",
    check: { runtime: "codex", script: "private details" },
    permissions: ["browser"],
  } as Project["evidence"][number];
  const p = { tasks: [task], evidence: [check, check] };
  const log = recordedActivity(p, task)!;
  assert.deepEqual(log.checks, [["A codex browser", 2]]);
  assert.deepEqual(log.edits, [{ id: "A", paths: ["index.html"] }]);
  assert.ok(!JSON.stringify(log).includes("private details"));
  assert.equal(
    recordedActivity(p, { ...task, action: "Open page" }),
    undefined,
  );
});
const open: Step = { op: "open", target: "" };
const base = "http://127.0.0.1:39999/";
test("planning binds checks to the configured site, detects missing fault support and copies FINAL actions", () => {
  for (const steps of [
    [open, { op: "get", target: "//example.org" }],
    [open, { op: "release", target: "" }],
    [open, { op: "hold", target: "/api" }],
  ])
    assert.throws(() => validateSteps(steps as Step[], base));
  const a = {
    id: "A",
    tools: ["browser", "env:DELIBERATOR_PREVIEW_URL"],
    readiness: { browser: "deliberator_browser" },
    action: "while the request is pending",
  } as Task;
  const b = {
    ...a,
    id: "FINAL",
    repeatBrowserTask: "A",
    action: "database failure",
  } as Task;
  assert.equal(setupGaps([a, b], []).length, 2);
  const steps: Step[] = [
    open,
    { op: "hold", target: "/list" },
    { op: "click", target: "Next" },
    { op: "release", target: "" },
  ];
  attachWalks([a, b], [{ id: "A", steps, before: [open] }], base);
  assert.deepEqual(b.walk?.steps, steps);
  assert.ok(eligible(a));
  for (const other of ["mcp:other/tool", "env:OTHER"])
    assert.ok(!eligible({ ...a, tools: [...a.tools!, other] }));
  a.readiness = {
    ...a.readiness,
    missing: [],
    available: ["browser"],
    access: {
      requested: ["browser"],
      missing: [],
      available: [],
      approval: [],
      unconfirmed: [],
    },
  };
  const project = { tasks: [a] } as Project;
  assert.match(promptFor(project), /Playwright/);

  assert.notEqual(b.walk?.steps, steps);
  assert.deepEqual(
    setupGaps([a, b], []).map((x) => x.tasks),
    [["FINAL"]],
  );
});
test("fixture fingerprints compare contents without disclosing paths or values", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "fixtures-"));
  const path = join(dir, "original");
  t.after(() => {
    delete process.env.DELIBERATOR_EVIDENCE_FILES;
    rmSync(dir, { recursive: true });
  });
  process.env.DELIBERATOR_EVIDENCE_FILES = JSON.stringify([path]);
  assert.throws(() => capabilities(), /fixture-1/);
  writeFileSync(path, "retained data");
  const plan = environmentPlan(capabilities(), []);
  assert.ok(
    !JSON.stringify(plan).includes(dir) &&
      !JSON.stringify(plan).includes("retained data"),
  );
  assert.ok(fixtureEvidence(plan)?.[0].unchanged);
  writeFileSync(path, "other");
  assert.equal(fixtureEvidence(plan)?.[0].unchanged, false);
});
test("Playwright repeats actual GETs on fresh pages, holds and aborts responses under browser approval", async (t) => {
  const server = createServer((req, res) => {
    if (req.url?.startsWith("/v")) {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(req.url));
      return;
    }
    res.setHeader("Content-Type", "text/html");
    res.end(
      `<label><input type=checkbox>Filter</label><p>start</p><script>if(location.pathname==="/test")fetch("/v0").catch(()=>document.querySelector("p").innerText="empty");const box=document.querySelector('input');let version=0;box.onchange=async()=>{const v=++version;try{const result=await (await fetch('/v'+Number(box.checked))).json();if(version===v)document.querySelector("p").innerText=result}catch{}}</script>`,
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    delete process.env.DELIBERATOR_PREVIEW_URL;
  });
  process.env.DELIBERATOR_PREVIEW_URL =
    "http://127.0.0.1:" + (server.address() as any).port + "/";
  if (!driver()) return t.skip("No local Playwright");
  const signal = new AbortController().signal;
  await assert.rejects(
    play([open], { available: [], missing: [] }, signal),
    /approval/,
  );
  const check: Step = { op: "check", target: "Filter" },
    uncheck: Step = { op: "uncheck", target: "Filter" };
  const r = {
    available: [],
    missing: [],
    access: {
      authorized: true,
      requested: ["browser" as const],
      missing: [],
      approval: [],
      available: [],
      unconfirmed: [],
    },
  };
  const steps: Step[] = [
    open,
    { op: "abort", target: "/v1" },
    check,
    uncheck,
    { op: "hold", target: "/v1" },
    check,
    uncheck,
    { op: "release", target: "" },
  ];
  const before: Step[] = [
    open,
    { op: "abort", target: "/v0" },
    { op: "open", target: "/test" },
    open,
  ];
  const fault = await play(
    [
      { op: "abort", target: "/v0" },
      { op: "open", target: "/test" },
      { op: "open", target: "/test" },
    ],
    r,
    signal,
  );
  assert.ok(fault.ok, fault.output);
  assert.match(fault.output, /aborted GET .*empty.*GET \/v0 200/s);
  const kept = await playWalk({ steps, before }, r, signal);
  assert.ok(kept.ok, kept.output);
  assert.match(
    kept.output,
    /holding GET .*Preservation on a separate fresh page.*aborted GET .*empty.*start/s,
  );
  for (let i = 0; i < 2; i++) {
    const result = await play(steps, r, signal);
    assert.ok(result.ok, result.output);
    assert.match(
      result.output,
      /start.*aborted GET \/v1.*holding GET \/v1.*GET \/v0 200.*release.*GET \/v1 200.*"text":"Filter.*\/v0/s,
    );
  }
});

test("local handoffs preserve event order, original logs and distinct states", () => {
  const view = JSON.stringify({ text: "a".repeat(165) });
  const raw = {
    task: {
      preEdit: {
        observed: [
          { id: "A", result: view },
          { id: "B", result: view },
        ],
      },
    },
    script: { script: "Local Playwright · []" },
    observation: {
      ok: true,
      output: [view, "GET /v", view, view.replace("aa", "bb")].join("\n"),
    },
  };
  const packet = handoff(raw);
  assert.match(
    packet.observation.output,
    /View 1 .*GET \/v.*Same visible state and geometry as view 1.*View 4 .*bb/s,
  );
  assert.match(packet.task.preEdit.observed[1].result, /as A/);
  assert.equal(raw.task.preEdit.observed[1].result, view);
  assert.ok(!raw.observation.output.includes("View 1"));
  const rerun = (extra: object) =>
    profile(
      "browserVerifier",
      JSON.stringify({
        task: {
          id: "A",
          failures: 1,
          correction: "inspect",
          freshLocalObservations: view,
          ...extra,
        },
      }),
    ).model;
  assert.equal(rerun({}), "gpt-6-luna");
  for (const args of [
    { escalations: 1 },
    { failures: 2 },
    { id: "FINAL" },
    { freshLocalObservations: "" },
  ])
    assert.equal(rerun(args), "gpt-6.3-astra");
});
