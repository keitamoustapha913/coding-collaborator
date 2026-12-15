import { specialistReview } from "../routing.ts";
import { hash } from "./workspace.ts";
import { localSuite } from "./suite-runner.ts";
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
    t.observation.reuse ||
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
  if (omitted.reduce((n, x) => n + (x.content?.length ?? 0), 0) < 2400) return;
  return {
    sources: keep,
    specialistReview: true,
    priorSourceReview: {
      unchanged: omitted.map((x) => x.path),
      finding: previous.diagnosis,
      missing: previous.missingChecks,
    },
  };
}
