import type { Task } from "./graph.ts";
import { localSuite } from "./suite-runner.ts";

// Only first-pass, read-only siblings using the same isolated runner.
// A replacement script, correction, missing approval or FINAL stays separate.
export function suitePeers(a: Task, b: Task) {
  const clean = (t: Task) =>
    t.origin === "planned" &&
    !t.writes.length &&
    t.suite?.isolated &&
    localSuite(t) &&
    !t.finding &&
    !t.failedAt &&
    !t.retryKey &&
    !t.failures &&
    !t.escalations &&
    !t.clarification &&
    !t.specialistReview &&
    !t.extraChecks?.length &&
    !t.tickets?.length &&
    !!t.acceptance;
  const key = (t: Task) =>
    JSON.stringify([
      t.revision,
      t.depends,
      t.tools,
      t.permissions,
      t.services,
      t.approvedPermissions,
    ]);
  return clean(a) && clean(b) && key(a) === key(b);
}
export function suiteReview(t: Task) {
  return (
    t.stage === "review" &&
    t.check?.runtime === "command" &&
    t.suite?.check.script === t.check.script &&
    t.observation?.ok &&
    t.observation.exit === 0 &&
    !!t.observation.output.trim() &&
    t.readiness?.access?.authorized &&
    !t.readiness.access.pending?.length &&
    !t.readiness.access.missing.length &&
    !t.readiness.missing.length
  );
}

// Pool identical values only inside one outgoing review. Neither the persisted
// observations nor the outcome-specific approval and coverage fields change.
export function shareReviewData(data: any) {
  const jobs = data.jobs ?? [data];
  if (
    !jobs.every(
      (j: any) =>
        j.task &&
        j.observation?.ok &&
        !j.diagnosisOnly &&
        !j.incremental &&
        !j.proof,
    )
  )
    return;
  const pool = new Map<string, { obj: any; key: string }[]>();
  function note(obj: any, key: string) {
    if (obj?.[key] == null) return;
    const body = JSON.stringify(obj[key]);
    if (body.length < 240) return;
    const list = pool.get(body) ?? [];
    list.push({ obj, key });
    pool.set(body, list);
  }
  for (const job of jobs) {
    for (const src of job.sources ?? []) note(src, "content");
    for (const e of job.task.linkedEvidence ?? []) note(e, "output");
    for (const e of job.task.preEdit?.observed ?? []) note(e, "result");
    note(job.originalBehaviour, "evidence");
    note(job.observation, "output");
    for (const field of [
      "planningHashes",
      "planningInventory",
      "originalSources",
      "scopeDelta",
    ])
      note(job.task.preEdit, field);
    for (const field of ["prerequisites", "verification", "knowledge"])
      note(job.task, field);
  }
  const shared: Record<string, unknown> = {};
  let index = 0;
  for (const refs of pool.values()) {
    if (refs.length < 2) continue;
    const id = "D" + ++index;
    shared[id] = refs[0].obj[refs[0].key];
    for (const { obj, key } of refs) obj[key] = { reviewRef: id };
  }
  if (index) data.sharedReviewData = shared;
}
