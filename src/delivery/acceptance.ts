import { validateProcedure, type Procedure } from "./procedures.ts";
import type { Project, Task } from "./graph.ts";

export type Example = { action: string; expected: string };
export type Acceptance = {
  id: string;
  change: Example;
  preserve: (Example & { before?: Example | null })[];
  procedure?: Procedure;
  blueprint?: Example;
  regressions?: Example[];
  sharedCheck?: string;
};

export function exampleKeys(a?: Acceptance) {
  return a
    ? [
        "change",
        ...a.preserve.map((_, i) => "preserve" + (i + 1)),
        ...(a.sharedCheck ? ["sharedCheck"] : []),
        ...(a.blueprint ? ["blueprint"] : []),
        ...(a.regressions ?? []).map((_, i) => "regression" + (i + 1)),
      ]
    : [];
}

export function attachExamples(
  tasks: Task[],
  examples: Acceptance[],
  existing: string[],
  outcomes: Project["items"] = [],
) {
  if (!Array.isArray(examples) || examples.length !== tasks.length)
    throw Error(
      "Provide one independent acceptance entry per task including FINAL.",
    );
  for (const t of tasks) {
    const row = examples.find((x) => x.id === t.id);
    if (!row || !Array.isArray(row.preserve) || !row.change)
      throw Error("Missing acceptance examples for " + t.id);
    if (
      t.writes.some((path) => existing.includes(path)) &&
      !row.preserve.length
    )
      throw Error(
        "Show what must stay unchanged in " +
          t.id +
          " using an existing behavior.",
      );
    const seen = new Set<string>();
    for (const example of [row.change, ...row.preserve]) {
      const key = example.action?.trim().replace(/\s+/g, " ").toLowerCase();
      if (!key || !example.expected?.trim() || seen.has(key))
        throw Error(
          "Supply distinct actions and observable results for " + t.id,
        );
      seen.add(key);
    }
    for (const e of row.preserve) {
      if (
        e.before != null &&
        (!e.before.action?.trim() || !e.before.expected?.trim())
      )
        throw Error("Provide an observable original behavior for " + t.id);
    }
    if (
      row.procedure &&
      t.writes.some((path) => existing.includes(path)) &&
      !row.preserve.some((e) => e.before !== null)
    )
      throw Error(
        "Include an observable original behavior for existing edits in " + t.id,
      );
    // Only the approved documents can add this check. Reuse an independent
    // example when both its action and its expected result match exactly.
    const outcome = outcomes.find((i) => i.id === t.requirement);
    t.acceptance = { id: row.id, change: row.change, preserve: row.preserve };
    if (row.procedure)
      t.acceptance.procedure = validateProcedure(row.procedure, t);
    if (
      outcome?.specCheck &&
      ![row.change, ...row.preserve].some(
        (e) => e.action === outcome.action && e.expected === outcome.expected,
      )
    )
      t.acceptance.sharedCheck = outcome.specCheck;
    if (outcome && (outcome.test || outcome.testExpected)) {
      const action = outcome.test ?? outcome.action;
      const expected = outcome.testExpected ?? outcome.expected;
      if (
        ![row.change, ...row.preserve].some(
          (e) => e.action === action && e.expected === expected,
        )
      )
        t.acceptance.blueprint = { action, expected };
    }
  }
  for (const t of tasks) {
    const procedure = t.acceptance?.procedure;
    if (!procedure?.repeatFrom) continue;
    const source = tasks.find((x) => x.id === procedure.repeatFrom);
    if (
      t.origin !== "integration" ||
      procedure.supplement ||
      !t.suite?.isolated ||
      source?.origin !== "planned" ||
      !t.depends.includes(source.id) ||
      !source.suite?.isolated ||
      !source.acceptance?.procedure?.supplement ||
      source.suite.check.script !== t.suite.check.script
    )
      throw Error(
        "repeatFrom requires FINAL and a prerequisite with identical isolated commands and a planned supplement. Otherwise supply separate instructions.",
      );
    procedure.supplement = source.acceptance.procedure.supplement;
  }
}
export function describeExamples(a?: Acceptance) {
  if (!a) return [];
  return [
    ...(a.sharedCheck
      ? ["Shared specification and blueprint check · " + a.sharedCheck]
      : []),
    "Required change — " + a.change.action + " → " + a.change.expected,
    ...(a.regressions ?? []).map(
      (x) => "Required regression — " + x.action + " → " + x.expected,
    ),
    ...a.preserve.map((x) => "Keep working — " + x.action + " → " + x.expected),
    ...(a.blueprint
      ? [
          "Blueprint check · " +
            a.blueprint.action +
            " → " +
            a.blueprint.expected,
        ]
      : []),
  ];
}
