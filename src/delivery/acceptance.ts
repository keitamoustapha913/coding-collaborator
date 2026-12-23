import {
  replayLimits,
  linkedCheckLimit,
  validateProcedure,
  type Procedure,
} from "./procedures.ts";
import type { Project, Task } from "./graph.ts";

export { replayLimits };
export type Example = {
  action: string;
  expected: string;
  needsSupplement?: boolean;
  projectCheck?: boolean;
  scope?: "independent" | "shared";
};
export type Acceptance = {
  id: string;
  change: Example;
  edgeCases?: Example[];
  relatedEffect?: Example | null;
  preserve: (Example & {
    before?:
      | (Example & { requiredFields?: string[]; commandEvidence?: string })
      | null;
  })[];
  procedure?: Procedure;
  blueprint?: Example;
  regressions?: Example[];
  sharedCheck?: string;
  taskOnlyChecks?: string[];
  linkedCases?: (Example & { source: string })[];
};

// Keep the full named objects in the plan. Count the exact table sent
// to agents, preserving one-based row positions and every literal value.
type LinkedCases = NonNullable<Acceptance["linkedCases"]>;
export function linkedPacket(cases: LinkedCases) {
  const columns = ["source", "action", "expected", "needsSupplement"];
  if (
    cases.length < 8 ||
    !cases.every(
      (entry) =>
        entry &&
        typeof entry.source === "string" &&
        typeof entry.action === "string" &&
        typeof entry.expected === "string" &&
        (!Object.hasOwn(entry, "needsSupplement") ||
          typeof entry.needsSupplement === "boolean") &&
        Object.keys(entry).every((key) => columns.includes(key)),
    )
  )
    return cases;
  return {
    columns,
    rows: cases.map(({ source, action, expected, needsSupplement }) =>
      needsSupplement === undefined
        ? [source, action, expected]
        : [source, action, expected, needsSupplement],
    ),
  };
}
export function linkedSize(cases: LinkedCases) {
  return JSON.stringify(linkedPacket(cases)).length;
}

export function exampleKeys(a?: Acceptance) {
  return a
    ? [
        "change",
        ...a.preserve.map((_, i) => "preserve" + (i + 1)),
        ...(a.edgeCases ?? []).map((_, i) => "edge" + (i + 1)),
        ...(a.sharedCheck ? ["sharedCheck"] : []),
        ...(a.blueprint ? ["blueprint"] : []),
        ...(a.regressions ?? []).map((_, i) => "regression" + (i + 1)),
        ...(a.procedure?.checkpoints ?? []).map(
          (_, i) => "checkpoint" + (i + 1),
        ),
        ...(a.linkedCases ?? []).map((_, i) => "linked" + (i + 1)),
      ]
    : [];
}

export function attachRows(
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
    if (
      row.edgeCases !== undefined &&
      (!Array.isArray(row.edgeCases) || row.edgeCases.length > 8)
    )
      throw Error("Supply up to eight distinct edge cases for " + t.id);
    const related = row.relatedEffect;
    if (
      related &&
      (t.origin !== "planned" ||
        !["independent", "shared"].includes(related.scope ?? ""))
    )
      throw Error("Identify the agreed effect on a second target for " + t.id);
    // Keep the plan response intact for targeted repairs. The extra check
    // becomes a normal required edge with its own location and verdict.
    const edges = [...(row.edgeCases ?? []), ...(related ? [related] : [])];
    const seen = new Set<string>();
    for (const example of [row.change, ...row.preserve, ...edges]) {
      if (
        example.needsSupplement &&
        (!t.suite ||
          !(row.procedure?.supplement?.trim() || row.procedure?.repeatFrom))
      )
        throw Error(
          "Provide an executable supplement for the uncovered example on " +
            t.id,
        );
      if (example.needsSupplement === false) delete example.needsSupplement;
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
    if (edges.length) t.acceptance.edgeCases = edges;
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
}
export function attachExamples(
  tasks: Task[],
  examples: Acceptance[],
  existing: string[],
  outcomes: Project["items"] = [],
) {
  attachRows(tasks, examples, existing, outcomes);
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
    ...(a.edgeCases ?? []).map(
      (x) =>
        (x.scope
          ? "Effect on another target (" + x.scope + ") — "
          : "Boundary — ") +
        x.action +
        " → " +
        x.expected,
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

// Planning and execution use the very same expansion, including the
// approved regression examples and exact duplicate elimination.
export function linkFinalCases(tasks: Task[]) {
  for (const t of tasks) {
    if (t.origin !== "integration" || !t.acceptance) continue;
    delete t.acceptance.linkedCases;
    delete t.acceptance.taskOnlyChecks;
    const acceptance = t.acceptance;
    const procedure = acceptance.procedure;
    // Preserve replay order. Promote project regressions separately so
    // unrelated cases from their source do not consume the replay budget.
    const repeats = new Set(procedure?.repeatCases ?? []);
    const sources = new Set(repeats);
    for (const x of tasks)
      if (x.origin === "planned" && x.acceptance && t.depends.includes(x.id))
        sources.add(x.id);
    for (const id of sources) {
      const source = tasks.find((x) => x.id === id);
      const a = source?.acceptance;
      if (!a || source?.origin !== "planned" || !t.depends.includes(id))
        throw Error(
          "FINAL repeatCases must reference planned prerequisites: " + id,
        );
      const add = (
        key: string,
        { action, expected, needsSupplement, projectCheck }: Example,
      ) => {
        if (!repeats.has(id) && !projectCheck && !key.startsWith("regression"))
          return;
        const linked = (acceptance.linkedCases ??= []);
        const previous = linked.find(
          (x) => x.action === action && x.expected === expected,
        );
        if (previous) {
          if (needsSupplement) previous.needsSupplement = true;
          return;
        }
        const check = {
          source: id + "." + key,
          action,
          expected,
          ...(needsSupplement ? { needsSupplement } : {}),
        };
        // Explicit replays must fit in full. Additional project checks still
        // require reviewed task evidence when no second run fits in FINAL.
        if (
          !repeats.has(id) &&
          (linked.length >= replayLimits.maxChecks ||
            linkedSize([...linked, check]) > replayLimits.maxCharacters)
        ) {
          (acceptance.taskOnlyChecks ??= []).push(check.source);
          return;
        }
        linked.push(check);
      };
      add("change", a.change);
      a.preserve.forEach((v, i) => add("preserve" + (i + 1), v));
      a.edgeCases?.forEach((v, i) => add("edge" + (i + 1), v));
      if (a.blueprint) add("blueprint", a.blueprint);
      if (a.sharedCheck) add("sharedCheck", source);
      a.regressions?.forEach((v, i) => add("regression" + (i + 1), v));
    }
    const linked = acceptance.linkedCases ?? [];
    const size = linkedSize(linked);
    const limit = linkedCheckLimit(tasks);
    if (
      repeats.size > replayLimits.maxMixedMatrices &&
      limit !== replayLimits.maxReplayChecks
    )
      throw Error(
        "Narrow repeatCases. A fifth matrix requires full local replay eligibility for every selected group.",
      );
    if (linked.length > limit || size > replayLimits.maxCharacters)
      throw Error(
        "Narrow repeatCases to the required full matrices. Use checkpoints for individual examples. Expanded " +
          linked.length +
          "/" +
          limit +
          " examples and " +
          size +
          "/" +
          replayLimits.maxCharacters +
          " characters.",
      );
  }
}
