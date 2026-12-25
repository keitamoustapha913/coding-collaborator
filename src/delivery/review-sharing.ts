import { repeatedBlocks } from "./evidence.ts";
import { riskInOutcome, specialistReview } from "../routing.ts";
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
  const designing =
    jobs.length === 2 &&
    jobs[0].task?.feature &&
    jobs.every(
      (j: any) =>
        j.task?.feature === jobs[0].task.feature &&
        j.supplementFor &&
        !j.observation &&
        !j.repairTemplate &&
        !j.specialistRepair,
    );
  if (
    !designing &&
    !jobs.every(
      (j: any) =>
        j.task &&
        ((j.observation?.ok && !j.diagnosisOnly) ||
          (j.observation && j.supplement && j.diagnosisOnly)) &&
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
    for (const e of job.task.preEdit?.observed ?? []) {
      note(e, "result");
      if (designing) note(e, "originals");
    }
    if (designing) {
      // Share immutable inputs only. The output schema and permission
      // checks still depend on each task's own tools and acceptance.
      note(job, "supplementFor");
      for (const field of [
        "originalSources",
        "planningInventory",
        "scopeDelta",
        "planningHashes",
      ])
        note(job.task.preEdit, field);
      note(job.task, "verification");
      continue;
    }
    note(job.originalBehaviour, "evidence");
    note(job.task.partialEvidence, "output");
    for (const entry of job.task.partialEvidence?.earlier ?? [])
      note(entry, "output");
    for (const field of [
      "script",
      "supplement",
      "additionalChecks",
      "originalLayouts",
    ])
      note(job, field);
    for (const field of [
      "action",
      "expected",
      "instructions",
      "design",
      "outcomes",
    ])
      note(job.task, field);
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
  // Routing runs after compaction. References can hide the prerequisite
  // count or sensitive instructions that required a specialist.
  const senior = jobs.filter(
    (job: any) => specialistReview(job.task) || riskInOutcome(job.task),
  );
  const shared: Record<string, unknown> = {};
  let index = 0;
  for (const refs of pool.values()) {
    if (refs.length < 2) continue;
    const id = "D" + ++index;
    shared[id] = refs[0].obj[refs[0].key];
    for (const { obj, key } of refs) obj[key] = { reviewRef: id };
  }
  if (index) {
    data.sharedReviewData = shared;
    for (const job of senior)
      if (!specialistReview(job.task) && !riskInOutcome(job.task))
        job.task.specialistReview = true;
  }
}

// Keep every line, its position and its evidence owner. A table saves space
// when several procedures log the same events but have different endings.
export function shareReportLines(data: any) {
  const fields: { obj: any; key: string; lines: string[] }[] = [];
  const counts = new Map<string, number>();
  const add = (obj: any, key = "output") => {
    if (typeof obj?.[key] !== "string") return;
    const lines = obj[key].split("\n");
    fields.push({ obj, key, lines });
    for (const line of lines)
      if (line.length >= 40) counts.set(line, (counts.get(line) ?? 0) + 1);
  };
  for (const job of data.jobs ?? [data]) {
    if (!job.observation || job.proof) continue;
    add(job.observation);
    add(job.originalBehaviour, "evidence");
    add(job.task?.partialEvidence);
    for (const x of job.task?.partialEvidence?.earlier ?? []) add(x);
    for (const x of job.task?.linkedEvidence ?? []) add(x);
    for (const x of job.task?.preEdit?.observed ?? []) add(x, "result");
  }
  const lines = [...counts].filter(([, n]) => n > 1).map(([line]) => line);
  if (!lines.length) return;
  const ids = new Map(lines.map((line, i) => [line, i]));
  let saving = 0;
  const updates = [];
  for (const f of fields) {
    const encoded = {
      reportLines: f.lines.map((line) => ids.get(line) ?? line),
    };
    const delta =
      JSON.stringify(f.obj[f.key]).length - JSON.stringify(encoded).length;
    if (delta > 0) {
      updates.push({ ...f, encoded });
      saving += delta;
    }
  }
  if (saving <= JSON.stringify(lines).length + 180) return;
  data.reportDictionary = lines;
  for (const { obj, key, encoded } of updates) obj[key] = encoded;
}

// Replace only complete controller-formatted command transcripts. The full
// expected stdout and argv remain in script and the audit log stays intact.
export function commandProof(job: any) {
  const o = job.observation;
  if (
    job.script?.runtime !== "command" ||
    !o?.ok ||
    o.exit !== 0 ||
    typeof o.output !== "string" ||
    job.diagnosisOnly ||
    job.proof ||
    job.script.script?.includes("[redacted]")
  )
    return;
  let commands;
  try {
    commands = JSON.parse(job.script.script);
  } catch {
    return;
  }
  if (!Array.isArray(commands)) commands = [commands];
  if (!commands.length) return;
  let offset = 0;
  for (const [index, c] of commands.entries()) {
    if (!Array.isArray(c?.argv) || typeof c.stdout !== "string") return;
    const owner = o.reuse?.commands?.find((x: any) => x.index === index)?.owner;
    const stdout = JSON.stringify(c.stdout);
    const exact =
      (index ? "\n" : "") +
      (owner ? "Shared observation from " + owner + "\n" : "") +
      "Ran " +
      JSON.stringify(c.argv) +
      " · exit " +
      (c.exit ?? 0) +
      "\nObserved output · " +
      stdout +
      "\nExpected output · " +
      stdout;
    if (!o.output.startsWith(exact, offset)) return;
    offset += exact.length;
  }
  const suffix = o.output.slice(offset);
  if (suffix && !suffix.startsWith("\n")) return;
  return { commands, offset, suffix };
}
export function compactCommandProof(job: any) {
  const proof = commandProof(job);
  if (!proof) return;
  const { commands, offset, suffix } = proof;
  const o = job.observation;
  const summary =
    "Runner matched all " +
    commands.length +
    " commands in script in order, including exact stdout and exit (default 0). See reuse for shared observations.";
  if (summary.length + 80 < offset) {
    const prior = job.task?.partialEvidence;
    const prefix = o.output.slice(0, offset);
    if (
      job.task?.verificationIssue === "evidence" &&
      prior?.approved === false &&
      !prior.truncated &&
      typeof prior.output === "string" &&
      prior.output.startsWith(prefix + "\nSupplemental observations:\n")
    ) {
      prior.output = summary + prior.output.slice(offset);
    }
    o.output = summary + suffix;
  }
  // A prerequisite or baseline can contain the very same command among
  // other readings. Only replace exact complete records, keeping every
  // owner, order, suffix and mismatch in the outgoing copy.
  const replace = (obj: any, key = "output") => {
    if (typeof obj?.[key] !== "string") return;
    const lines = obj[key].split("\n");
    for (let i = 0; i < lines.length - 2; i++) {
      if (!lines[i].startsWith("Ran ")) continue;
      const index = commands.findIndex((c: any) => {
        const stdout = JSON.stringify(c.stdout);
        return (
          lines[i] ===
            "Ran " + JSON.stringify(c.argv) + " · exit " + (c.exit ?? 0) &&
          lines[i + 1] === "Observed output · " + stdout &&
          lines[i + 2] === "Expected output · " + stdout
        );
      });
      if (index < 0) continue;
      const ref =
        "Same argv, exit and exact observed/expected stdout as script command #" +
        (index + 1);
      if (
        lines[i].length + lines[i + 1].length + lines[i + 2].length >
        ref.length + 40
      )
        lines.splice(i, 3, ref);
    }
    obj[key] = lines.join("\n");
  };
  replace(job.originalBehaviour, "evidence");
  replace(job.task?.partialEvidence);
  for (const entry of job.task?.partialEvidence?.earlier ?? []) replace(entry);
  for (const entry of job.task?.linkedEvidence ?? []) replace(entry);
  for (const entry of job.task?.preEdit?.observed ?? [])
    replace(entry, "result");
}

// Keep fresh readings verbatim. Encode a superseded reading relative to
// this task's own output only. Exact line ranges retain order, duplicates,
// removed readings and failure details, even for sensitive reviews.
export function correctionDelta(data: any) {
  const prior = data.task?.partialEvidence;
  const fresh = data.observation;
  if (
    data.task?.verificationIssue !== "evidence" ||
    // FINAL may reference identical lines of its own rejected attempt only.
    // The full fresh report and all current review obligations stay intact.
    (data.task?.origin !== "planned" &&
      !(
        data.task?.origin === "integration" &&
        prior?.snapshot &&
        Number.isInteger(prior.revision) &&
        (!data.priorSourceReview || data.priorSourceReview.confirmed) &&
        !fresh?.reuse
      )) ||
    !fresh?.ok ||
    fresh.exit !== 0 ||
    !data.supplement ||
    data.diagnosisOnly ||
    data.openIssue ||
    data.proof ||
    data.incremental ||
    prior?.approved !== false ||
    prior.truncated ||
    typeof prior.output !== "string" ||
    typeof fresh.output !== "string" ||
    prior.output === fresh.output ||
    prior.output.length < 640
  )
    return;
  const old = prior.output.split("\n"),
    current = fresh.output.split("\n");
  let head = 0,
    tail = 0;
  const n = Math.min(old.length, current.length);
  while (head < n && old[head] === current[head]) head++;
  while (head + tail < n && old.at(-1 - tail) === current.at(-1 - tail)) tail++;
  if (!head && !tail) return;
  const delta = {
    sameOpeningLines: head,
    previousMiddle: old.slice(head, old.length - tail),
    sameClosingLines: tail,
    freshMiddleCount: current.length - head - tail,
  };
  if (JSON.stringify(delta).length + 320 >= JSON.stringify(prior.output).length)
    return;
  prior.output = delta;
  data.correctionDelta = true;
}

// Outgoing copy only. Keep the primary line dictionary references and
// their order. A block never refers to another block or a different case.
export function reviewOutput(data: any) {
  const obs = data.observation;
  if (
    !obs ||
    data.jobs ||
    data.proof ||
    data.correctionDelta ||
    obs.outputBlocks
  )
    return data;
  const lines = obs.output?.reportLines;
  const raw =
    typeof obs.output === "string"
      ? obs.output
      : Array.isArray(lines) &&
          lines.every(
            (x: unknown) => typeof x === "string" || Number.isInteger(x),
          )
        ? lines.map((x: unknown) => (typeof x === "string" ? x : "")).join("\n")
        : undefined;
  if (!raw) return data;
  const packed = repeatedBlocks(raw);
  if (!packed || packed.size + 1200 >= raw.length) return data;
  const mapped = packed.body.split("\n");
  if (lines && lines.length !== mapped.length) return data;
  const output = lines
    ? {
        reportLines: lines.map((x: unknown, i: number) =>
          typeof x === "string" ? mapped[i] : x,
        ),
      }
    : packed.body;
  return {
    ...data,
    observation: { ...obs, output, outputBlocks: packed.outputBlocks },
  };
}
