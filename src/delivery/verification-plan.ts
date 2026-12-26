import { linkedLimits } from "./procedures.ts";
import { exampleKeys, linkedSize, replayLimits } from "./acceptance.ts";
import type { Task, Project } from "./graph.ts";
import type { JourneyStep } from "./workspace.ts";

export type Integration = {
  id: string;
  interfaces: string;
  changes: string;
  preserve: string;
  combined: string;
  fitLabels?: boolean;
  quick: JourneyStep[];
};

// These are questions for the plan reviewer, never new product requirements.
// Only send task IDs. The full approved wording is already in the proposal.
export function interactionRisks(tasks: Task[]) {
  const overlap: string[] = [],
    stale: string[] = [];
  for (const t of tasks) {
    if (t.origin !== "planned") continue;
    const text = [t.title, t.action, t.expected, t.instructions].join(" ");
    if (
      /\b(?:concurrent\w*|simultaneous\w*|independent\w*|overlap\w*|in[ -]flight|while|delay(?:ed|s)?|double[ -]click|out[ -]of[ -]order|reverse[ -](?:completion|order)|both[ -](?:settlement|completion)[ -]orders|parallel)\b/i.test(
        text,
      )
    )
      overlap.push(t.id);
    if (
      /\b(?:stale|conflicts?|409|pending|version(?:ed)?|race|optimistic|already|changed? by|another (?:user|actor|session)|no longer)\b/i.test(
        text,
      )
    )
      stale.push(t.id);
  }
  return overlap.length || stale.length ? { overlap, stale } : undefined;
}

// Only the planner can combine edits. Keep every acceptance assignment.
export function sharedWriters(tasks: Task[]) {
  const paths = new Map<string, Set<string>>();
  for (const t of tasks) {
    if (t.origin !== "planned") continue;
    for (const path of t.writes) {
      const ids = paths.get(path) ?? new Set<string>();
      ids.add(t.id);
      paths.set(path, ids);
    }
  }
  const shared = Array.from(paths)
    .filter(([, ids]) => ids.size > 1)
    .slice(0, 12)
    .map(([path, ids]) => ({ path, writers: [...ids] }));
  return shared.length ? shared : undefined;
}

// A later edit to an earlier review's input can force a second review.
// This is planning advice only. Never rewrite a user-approved dependency.
export function recheckRisks(tasks: Task[]) {
  const writers = new Map(
    tasks
      .filter((t) => t.origin === "planned" && t.writes.length)
      .map((t) => [t.id, t]),
  );
  const risks = [];
  for (const writer of writers.values()) {
    for (const id of writer.depends) {
      const prerequisite = writers.get(id);
      if (
        !prerequisite ||
        prerequisite.writes.some((path) => writer.writes.includes(path))
      )
        continue;
      const path = writer.writes.find((path) =>
        prerequisite.reads.includes(path),
      );
      if (path) risks.push({ prerequisite: id, writer: writer.id, path });
      if (risks.length === 12) return risks;
    }
  }
  return risks.length ? risks : undefined;
}

export function linkedEdits(tasks: Task[]) {
  return tasks
    .filter((t) => t.writes.length && t.depends.length)
    .map((t) => t.id);
}

export function attachContracts(tasks: Task[], rows: Integration[]) {
  const ids = linkedEdits(tasks);
  if (!Array.isArray(rows) || rows.length !== ids.length)
    throw Error(
      "Provide one integration contract for each linked edit: " +
        ids.join(", "),
    );
  for (const id of ids) {
    const row = rows.find((x) => x.id === id);
    if (
      !row ||
      [row.interfaces, row.changes, row.preserve, row.combined].some(
        (x) => typeof x !== "string" || !x.trim(),
      )
    )
      throw Error("Incomplete integration contract for " + id);
    if (
      !Array.isArray(row.quick) ||
      row.quick.length > 12 ||
      row.quick.some(
        (s) =>
          typeof s.output !== "string" ||
          s.output.length > 500 ||
          !Array.isArray(s.clicks) ||
          !s.clicks.length ||
          s.clicks.some(
            (c) => typeof c !== "string" || !c.trim() || c.length > 100,
          ),
      ) ||
      row.quick.flatMap((s) => s.clicks).length > 64
    )
      throw Error("Supply a short combined check with exact labels for " + id);
    tasks.find((t) => t.id === id)!.integration = row;
  }
}

export function describeContract(t: Task) {
  const c = t.integration;
  return c
    ? [
        "Integration contract · " + c.interfaces,
        "Changes · " + c.changes,
        "Keep · " + c.preserve,
        "Combined check · " + c.combined,
        ...(c.fitLabels
          ? ["Check that visible button labels fit their controls."]
          : []),
        ...c.quick.map(
          (x, i) =>
            t.id +
            "-Q" +
            (i + 1) +
            " · " +
            JSON.stringify(x.clicks) +
            " → " +
            JSON.stringify(x.output),
        ),
      ]
    : [];
}
export function verificationPlan(p: Project) {
  return [
    "# Verification plan",
    "Checks are grouped by task. Each group depends on its listed inputs and prerequisite groups. FINAL runs on a fresh result.",
    ...p.tasks.flatMap((t) => {
      const a = t.acceptance;
      const rows = a
        ? [
            a.change,
            ...a.preserve,
            ...(a.edgeCases ?? []),
            ...(a.sharedCheck ? [t] : []),
            ...(a.blueprint ? [a.blueprint] : []),
            ...(a.regressions ?? []),
          ]
        : [t];
      const keys = exampleKeys(a);
      const steps = t.observation?.journey;
      return [
        "## " + t.id + " · " + t.title,
        ...(t.feature ? ["Feature · " + t.feature] : []),
        "Prerequisites · " + (t.depends.join(", ") || "none"),
        ...(t.origin === "integration" && a
          ? [
              ...(a.taskOnlyChecks?.length
                ? [
                    "Reviewed on the owning task only (final replay limit) · " +
                      a.taskOnlyChecks.join(", "),
                  ]
                : []),
              "Final replay · " +
                (a.linkedCases?.length ?? 0) +
                "/" +
                linkedLimits(p.tasks).maxChecks +
                " linked examples · " +
                linkedSize(a.linkedCases ?? []) +
                "/" +
                linkedLimits(p.tasks).maxCharacters +
                " characters · " +
                (a.procedure?.checkpoints?.length ?? 0) +
                "/" +
                replayLimits.maxCheckpoints +
                " checkpoints",
            ]
          : []),
        ...(t.baselineInputs?.length
          ? ["Observe before edits · " + t.baselineInputs.join(", ")]
          : []),
        ...(t.verifyAfter?.length
          ? ["Verify after edits · " + t.verifyAfter.join(", ")]
          : []),
        ...(t.journeys ?? []).map(
          (j) =>
            "Shared journey " +
            j.id +
            " · command " +
            j.command +
            " · also used by " +
            j.peers.join(", "),
        ),
        ...(t.suite?.sharedAfter ?? []).map(
          (x) =>
            "Post-edit preservation · " +
            JSON.stringify(x.argv) +
            " · share when current with " +
            x.peer,
        ),
        "Files · " +
          [...new Set([...t.reads, ...t.writes, ...(t.imported ?? [])])].join(
            ", ",
          ),
        "Notes · " +
          p.items
            .filter((i) => i.id === t.requirement)
            .flatMap((i) => i.notes)
            .join(", "),
        ...(p.rules ?? [])
          .filter((r) => r.tasks.includes(t.id))
          .map((r) => "Decision · " + r.decision),
        ...describeContract(t),
        ...(a?.procedure
          ? [
              "Who · " + a.procedure.actors,
              ...(a.procedure.repeatCases?.length
                ? [
                    "After primary commands, replay in order · " +
                      a.procedure.repeatCases.join(" → "),
                    t.origin === "planned"
                      ? "Run each approved script afresh. If its inputs change, recheck its source before continuing."
                      : "At the first unavailable script, generate the remaining checks together in that order.",
                  ]
                : []),
              ...(a.procedure.replayScripts ?? []).map(
                (id) =>
                  "Run independently in " +
                  t.id +
                  " · " +
                  id +
                  (t.origin === "planned"
                    ? " · replay reviewed local script with original access"
                    : " · replay reviewed local script with original access if current, otherwise regenerate"),
              ),
              "Starting state · " + a.procedure.setup,
              "When to check · " + a.procedure.timing,
              ...(a.procedure.setupCalls ?? []).map(
                (v) => "Required setup call · " + v,
              ),
              ...(a.procedure.checkpoints ?? []).map(
                (v, i) => "checkpoint" + (i + 1) + " · " + v,
              ),
              ...(a.linkedCases ?? []).map(
                (v, i) =>
                  "linked" +
                  (i + 1) +
                  " · " +
                  v.source +
                  " · " +
                  v.action +
                  " → " +
                  v.expected,
              ),
              ...(a.procedure.repeatFrom
                ? [
                    "Repeat supplemental steps afresh from " +
                      a.procedure.repeatFrom,
                  ]
                : []),
              ...(a.procedure.supplement
                ? [
                    "Additional observations before review · " +
                      a.procedure.supplement,
                  ]
                : []),
            ]
          : []),
        ...(t.rebindReason
          ? [
              "Original quick procedure superseded. Full check must cover the combined example. " +
                t.rebindReason,
            ]
          : []),
        ...(a?.preserve ?? []).flatMap((r, i) =>
          r.before?.commandEvidence
            ? [
                t.id +
                  ".preserve" +
                  (i + 1) +
                  " · Original command must show · " +
                  JSON.stringify(r.before.commandEvidence),
              ]
            : r.before?.requiredFields?.length
              ? [
                  t.id +
                    ".preserve" +
                    (i + 1) +
                    " · Record before editing · " +
                    r.before.requiredFields.join(", "),
                ]
              : [],
        ),
        ...rows.map(
          (r, i) =>
            t.id +
            "-V" +
            (i + 1) +
            " · " +
            r.action +
            " → " +
            r.expected +
            ("scope" in r && r.scope ? " · Second target · " + r.scope : "") +
            ("needsSupplement" in r && r.needsSupplement
              ? " · supplemental evidence required"
              : "") +
            (keys[i] ? " [" + t.id + "." + keys[i] + "]" : ""),
        ),
        "Status · " + t.stage + " · revision " + t.revision,
        ...(steps?.length
          ? [
              "### Bound browser steps",
              ...steps.map(
                (s, i) =>
                  t.id +
                  (s.scenario
                    ? " · Fresh scenario " +
                      s.scenario.name +
                      " · depends on " +
                      (s.scenario.depends.join(", ") || "all") +
                      " · "
                    : "") +
                  "-B" +
                  (i + 1) +
                  " · " +
                  JSON.stringify(s.clicks) +
                  " → " +
                  JSON.stringify(s.output),
              ),
            ]
          : []),
        ...(t.check && ["node", "python", "command"].includes(t.check.runtime)
          ? ["~~~~" + t.check.runtime + "\n" + t.check.script + "\n~~~~"]
          : []),
      ];
    }),
  ];
}

// An approved procedure can outlive a file edit. A verdict cannot.
export function reusableSteps(t: Task) {
  if (
    t.origin !== "planned" ||
    t.manualBrowser ||
    t.finding ||
    t.escalations ||
    t.failures ||
    !t.approvedSteps
  )
    return;
  if (t.approvedSteps.key !== procedureKey(t)) return;
  return t.approvedSteps.steps;
}
export function procedureKey(t: Task) {
  return JSON.stringify([
    t.id,
    t.depends,
    t.previewEntry,
    t.action,
    t.expected,
    t.acceptance,
    t.integration,
    t.tools,
    t.clarification,
  ]);
}
