import { specialistReview } from "../routing.ts";
import { hash } from "./workspace.ts";
import { currentReuse, localSuite } from "./suite-runner.ts";
import { repairStamp } from "./procedures.ts";
import type { Project, Task } from "./graph.ts";

type ReviewTask = {
  notes?: unknown;
  knowledge?: unknown;
  outcome?: unknown;
  linkedEvidence?: unknown;
};
// This is only a routing decision. Never adjust effective grants or remove
// access details from the reviewer's packet.
export function localFirst(t: Task, task: ReviewTask) {
  const r = t.readiness;
  if (
    t.origin !== "planned" ||
    !t.suite?.isolated ||
    !localSuite(t) ||
    !t.permissions?.length ||
    !t.permissions.every(
      (k) => k === "workspace-write" || k === "local-server",
    ) ||
    !r?.access?.authorized ||
    r.missing.length ||
    r.access.missing.length ||
    r.access.pending?.length ||
    t.check?.runtime !== "command" ||
    t.check.script !== t.suite.check.script ||
    !t.observation?.ok ||
    t.observation.exit !== 0 ||
    !t.observation.output.trim() ||
    !t.acceptance ||
    t.finding ||
    t.clarification ||
    t.failures ||
    t.escalations ||
    t.depends.length ||
    t.verifyAfter?.length ||
    t.extraChecks?.length ||
    t.runnerSettings?.length ||
    t.acceptance.regressions?.length ||
    t.acceptance.linkedCases?.length ||
    (t.supplement && !t.observation.comparisonsChecked)
  )
    return false;
  return (
    !specialistReview({ ...task, permissions: [] }) && !sensitiveScope(t, task)
  );
}
function sensitiveScope(t: Task, task: ReviewTask) {
  return /\b(?:auth(?:entication|orization)?|login|sign[ -]?in|signed[ -]?out|session|access control|permissions?|roles?|credentials?|tokens?|passwords?|secrets?|privacy|personal data|payments?|billing|financial|security|medical|safety|delet(?:e|ion)|migration|concurrent|race condition|transaction|business rules?)\b/i.test(
    JSON.stringify([
      t.title,
      t.instructions,
      t.action,
      t.writes,
      t.reads,
      t.acceptance,
      t.expected,
      task.notes,
      task.knowledge,
      task.outcome,
    ]),
  );
}

type Entry = Project["evidence"][number];
export function sourceKey(
  p: Project,
  t: Task,
  snapshot: string,
  task: ReviewTask,
  root?: string,
) {
  if (
    t.origin !== "planned" ||
    !t.supplement ||
    !t.suite?.isolated ||
    !localSuite(t) ||
    t.escalations ||
    t.extraChecks?.length ||
    t.check?.script !== t.suite.check.script ||
    t.snapshot !== snapshot ||
    !t.observation?.ok ||
    t.observation.exit !== 0 ||
    (t.observation.reuse && (!root || !currentReuse(root, t))) ||
    sensitiveScope(t, task)
  )
    return;
  const stamp = repairStamp(p, t, {
    ...t.supplement,
    script: "",
    caseIds: undefined,
  });
  // Bind everything except the supplemental program under correction.
  if (stamp)
    return hash(
      JSON.stringify([
        stamp,
        t.revision,
        snapshot,
        t.readiness,
        t.check,
        t.observation.reuse,
        primaryOutput(t.observation.output),
        p.baseline?.[t.id],
        t.changes,
        t.patches,
        p.notes,
        p.items,
        task.linkedEvidence,
        task.knowledge,
      ]),
    );
}
export function focusedSources(
  previous: Entry | undefined,
  key: string | undefined,
  t: Task,
  sources: { path: string; content: string | null }[],
) {
  if (
    !key ||
    !previous ||
    previous.sourceReviewKey !== key ||
    previous.id !== t.id ||
    JSON.stringify(previous.check) !== JSON.stringify(t.check) ||
    !previous.review ||
    !previous.diagnosis ||
    !previous.coverageGap ||
    !previous.missingChecks?.length ||
    previous.revision !== t.revision ||
    previous.snapshot !== t.snapshot ||
    !previous.observation.ok ||
    previous.observation.exit !== 0 ||
    !previous.supplement ||
    !t.supplement ||
    previous.supplement.runtime !== t.supplement.runtime ||
    previous.supplement.script === t.supplement.script ||
    t.verificationIssue !== "evidence"
  )
    return;
  // Retain every product edit and every source explicitly named in the gap.
  const issue = JSON.stringify([previous.diagnosis, previous.missingChecks]);
  const keep = sources.filter(
    (x) =>
      t.writes.includes(x.path) || issue.includes(x.path.split("/").at(-1)!),
  );
  const omitted = sources.filter((x) => !keep.includes(x));
  const primary = primaryOutput(t.observation?.output);
  const confirmed =
    primary && primary === primaryOutput(previous.observation.output)
      ? previous.primaryCoverage
      : undefined;
  if (
    !confirmed &&
    omitted.reduce((n, x) => n + (x.content?.length ?? 0), 0) < 2400
  )
    return;
  return {
    sources: keep,
    specialistReview: true,
    priorSourceReview: {
      confirmed,
      unchanged: omitted.map((x) => x.path),
      finding: previous.diagnosis,
      missing: previous.missingChecks,
    },
  };
}

// Only explicit reviewer approvals based entirely on identical primary
// output may survive a supplemental repair. A changed example is never
// inferred from the absence of a gap.
function primaryOutput(output?: string) {
  const pieces = output?.split("\nSupplemental observations:\n");
  return pieces?.length === 2 && pieces[0].trim() ? pieces[0] : undefined;
}
export function primaryCoverage(
  keys: string[],
  missing: { key: string }[],
  result: { confirmedPrimary?: unknown; coverage?: unknown },
) {
  if (
    !Array.isArray(result.confirmedPrimary) ||
    !Array.isArray(result.coverage) ||
    result.coverage.length !== keys.length ||
    !missing.length
  )
    return;
  const rows: Record<string, string> = {};
  for (const key of result.confirmedPrimary) {
    const i = keys.indexOf(key);
    const value = result.coverage[i];
    if (
      i < 0 ||
      missing.some((m) => m.key === key) ||
      !/^preserve\d+$|^sharedCheck$/.test(key) ||
      typeof value !== "string" ||
      !value.trim() ||
      value.length > 480
    )
      continue;
    rows[key] = value;
  }
  if (Object.keys(rows).length) return rows;
}
