import { test } from "node:test";
import assert from "node:assert/strict";
import { profile, supported } from "./routing.ts";

test("routing matches role, complexity and approved reasoning bands", () => {
  const simple = JSON.stringify({
    task: { writes: ["a.js"], prerequisites: [] },
  });
  const integrated = JSON.stringify({ task: { origin: "integration" } });
  const corrected = JSON.stringify({
    task: { correction: "Restore previous output" },
  });
  for (const [role, input, model, effort] of [
    ["readback", "{}", "gpt-6-luna", "medium"],
    ["Discussing", "{}", "gpt-6.3-astra", "low"],
    ["planner", "{}", "gpt-6.3-astra", "medium"],
    ["Writing BLUEPRINT", "{}", "gpt-6.3-astra", "medium"],
    ["analyst", "{}", "gpt-6-luna", "medium"],
    ["implementer", simple, "gpt-6-luna", "medium"],
    ["implementer", corrected, "gpt-6-luna", "high"],
    [
      "implementer",
      JSON.stringify({ task: { prerequisites: [{ id: "A" }] } }),
      "gpt-6-luna",
      "high",
    ],
    ["verifier", simple, "gpt-6-luna", "medium"],
    ["reviewer", simple, "gpt-6-luna", "medium"],
    ["reviewer", integrated, "gpt-6.3-astra", "medium"],
    ["browserVerifier", integrated, "gpt-6-luna", "high"],
    ["manager", corrected, "gpt-6.3-astra", "medium"],
  ]) {
    assert.equal(profile(role, input).model, model);
    assert.equal(profile(role, input).effort, effort);
  }
});
test("unsupported model or effort leaves the configured Codex selection intact", () => {
  const route = profile("manager", "{}");
  assert.equal(supported([], route), false);
  assert.equal(
    supported(
      [
        {
          model: route.model,
          supportedReasoningEfforts: [{ reasoningEffort: "low" }],
        },
      ],
      route,
    ),
    false,
  );
  assert.equal(
    supported(
      [
        {
          model: route.model,
          supportedReasoningEfforts: [{ reasoningEffort: "medium" }],
        },
      ],
      route,
    ),
    true,
  );
});

test("short clarifications, ambiguity and escalation use separate profiles", () => {
  assert.equal(
    profile("Discussing", JSON.stringify({ prompt: "Use green." })).model,
    "gpt-6-luna",
  );
  assert.equal(
    profile("Discussing", JSON.stringify({ prompt: "Green or blue?" })).model,
    "gpt-6.3-astra",
  );
  assert.equal(
    profile(
      "implementer",
      JSON.stringify({ task: { correction: "again", failures: 2 } }),
    ).model,
    "gpt-6-luna",
  );
});
test("pricing needs full rate coverage and excludes repeated cached input", async () => {
  const { estimate } = await import("./usage.ts");
  const rates = JSON.stringify({ model: { input: 2, cached: 1, output: 4 } });
  const tokens = {
    inputTokens: 1000,
    cachedInputTokens: 300,
    outputTokens: 100,
  };
  assert.equal(estimate("model", tokens, rates), 0.0021);
  assert.equal(estimate("other", tokens, rates), undefined);
  assert.equal(
    estimate("model", tokens, '{"model":{"input":2,"output":4}}'),
    undefined,
  );
});
test("Luna investigates linked modules before a separate edit", () => {
  for (const task of [
    { origin: "integration" },
    { prerequisites: [{}, {}] },
    { prerequisites: [{}], tools: ["browser"] },
  ]) {
    const input = JSON.stringify({ task });
    assert.equal(profile("implementer", input).model, "gpt-6-luna");
    assert.equal(profile("implementer", input).effort, "medium");
    assert.equal(profile("analyst", input).model, "gpt-6-luna");
    assert.equal(profile("analyst", input).effort, "high");
  }
  assert.equal(
    profile("implementer", JSON.stringify({ jobs: [{}, {}] })).model,
    "gpt-6-luna",
  );
});
test("official short-context rates distinguish Luna from Astra, with cached input", async () => {
  const { estimate, standardPrices } = await import("./usage.ts");
  const rates = JSON.stringify(standardPrices);
  const sample = {
    inputTokens: 1000,
    outputTokens: 100,
    cachedInputTokens: 300,
  };
  assert.equal(estimate("gpt-6.3-astra", sample, rates), 0.00972);
  assert.equal(estimate("gpt-6-luna", sample, rates), 0.000123);
  assert.equal(
    estimate("gpt-6-luna", { ...sample, inputTokens: 272000 }, rates),
    undefined,
  );
  assert.equal(
    estimate("gpt-6-luna", { ...sample, inputTokens: 300000 }, rates, 258400),
    0.030023,
  );
  assert.equal(
    estimate("gpt-6-luna", { ...sample, cacheWriteInputTokens: 3 }, rates),
    undefined,
  );
});
test("review routing protects sensitive, uncertain, linked and final checks", () => {
  const simple = { title: "Render greeting", writes: ["greet.js"] };
  for (const task of [
    { ...simple, permissions: ["workspace-write"] },
    { ...simple, specialistReview: true },
    { ...simple, services: [{}] },
    { ...simple, title: "Change payment processing" },
    { ...simple, tools: ["browser"] },
    { ...simple, origin: "integration" },
  ]) {
    assert.equal(
      profile("reviewer", JSON.stringify({ task })).model,
      "gpt-6.3-astra",
    );
    assert.equal(
      profile(
        "reviewer",
        JSON.stringify({ jobs: [{ task: simple }, { task }] }),
      ).model,
      "gpt-6.3-astra",
    );
  }
  assert.equal(
    profile(
      "reviewer",
      JSON.stringify({ task: simple, specialistReview: true }),
    ).model,
    "gpt-6.3-astra",
  );
  assert.equal(
    profile("reviewer", JSON.stringify({ jobs: [{ task: simple }] })).model,
    "gpt-6-luna",
  );
  assert.equal(profile("architect", "{}").model, "gpt-6.3-astra");
  assert.equal(
    profile(
      "browserVerifier",
      JSON.stringify({
        task: {
          task: { includeForReplay: { action: "confirm across screens" } },
        },
      }),
    ).model,
    "gpt-6.3-astra",
  );
  assert.equal(
    profile(
      "browserVerifier",
      JSON.stringify({ task: { task: { correction: "retry" } } }),
    ).model,
    "gpt-6-luna",
  );
});

test("only focused verification edits get the short correction profile", () => {
  const data = {
    task: { id: "FINAL", origin: "integration", correction: "adjust wait" },
    repairTemplate: { script: "example" },
  };
  assert.equal(profile("verifier", JSON.stringify(data)).effort, "high");
  const focused = JSON.stringify({ ...data, focusedRepair: true });
  assert.equal(profile("verifier", focused).effort, "medium");
  assert.equal(profile("verifier", focused).model, "gpt-6-luna");
  assert.equal(profile("reviewer", focused).model, "gpt-6.3-astra");
});

test("pooling shared prerequisites keeps the same specialist review requirement", async () => {
  const { handoff } = await import("./delivery/agents.ts");
  const jobs = ["A", "B"].map((id) => ({
    task: {
      id,
      origin: "planned",
      prerequisites: [{ id: "X", title: "work ".repeat(80) }, { id: "Y" }],
    },
    observation: { ok: true, output: "observed " + id },
  }));
  const pooled = handoff({ jobs });
  assert.ok(pooled.jobs[0].task.prerequisites.reviewRef);
  assert.equal(
    profile("reviewer", JSON.stringify(pooled)).model,
    "gpt-6.3-astra",
  );
});

test("only first isolated planned checks with a supplied runner and locations take the shorter authoring route", () => {
  const task = { origin: "planned", writes: ["one", "two"] };
  const data = {
    task,
    isolateScenarios: true,
    supplementFor: { runtime: "command" },
    runnerBindings: { setup: "init" },
    requiredChecks: ["change"],
  };
  const route = (change: object) =>
    profile("verifier", JSON.stringify({ ...data, ...change }));
  assert.equal(route({}).effort, "medium");
  for (const change of [
    { task: { ...task, origin: "integration" } },
    { task: { ...task, failures: 1 } },
    { task: { ...task, permissions: ["external-network"] } },
    { repairTemplate: {} },
    { runnerBindings: undefined },
    { requiredChecks: [] },
    { isolateScenarios: false },
  ])
    assert.equal(route(change).effort, "high");
});
