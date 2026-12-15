import type { Check } from "./workspace.ts";
import type { Task, Project } from "./graph.ts";
import { hash, signature } from "./workspace.ts";
import { watched } from "./graph.ts";
import { localSuite } from "./suite-runner.ts";
import { redact } from "./services.ts";

export type Procedure = {
  actors: string;
  setup: string;
  timing: string;
  supplement: string;
  repeatFrom?: string;
};

export function validateProcedure(p: Procedure, t: Task) {
  for (const key of ["actors", "setup", "timing", "supplement"] as const) {
    const value = p[key];
    if (
      typeof value !== "string" ||
      (key !== "supplement" && !value.trim()) ||
      value.length > 800
    )
      throw Error(
        "Give concrete verification " +
          key +
          " for " +
          t.id +
          " in at most 800 characters.",
      );
  }
  if (p.supplement.trim() && !t.suite)
    throw Error(
      "Only project command suites need a separate supplement. Put the full check in timing for " +
        t.id,
    );
  return { ...p, supplement: p.supplement.trim() };
}

// Compare the raw runtime input with the redactor's result. A script may
// itself print "[redacted]". Only unchanged content may be carried forward.
export function unchangedScript(p: Project, script: string) {
  const services = p.tasks.flatMap((x) => [
    ...(x.services ?? []),
    ...(x.readiness?.services ?? []),
  ]);
  return redact(script, services) === script;
}

// Cache only a reviewed supplemental procedure, never a pass or an output.
// An edit may change behavior, but cannot change the approved check contract.
function procedureStamp(p: Project, t: Task, check: Check) {
  return hash(
    JSON.stringify([
      p.contract,
      check,
      t.id,
      t.action,
      t.expected,
      t.instructions,
      t.clarification,
      t.acceptance,
      t.depends,
      t.reads,
      t.writes,
      t.suite,
      t.tools,
      t.services,
      t.permissions,
      t.approvedPermissions,
      t.readiness?.access?.profile,
      t.readiness?.pythonPath,
      t.runnerSettings,
    ]),
  );
}
export function rememberSupplement(p: Project, t: Task) {
  delete t.approvedSupplement;
  const check = t.supplement;
  if (
    !check ||
    !t.suite?.isolated ||
    !localSuite(t) ||
    t.stage !== "done" ||
    !t.verdict ||
    !t.observation?.ok ||
    t.observation.exit !== 0 ||
    !t.observation.output.trim() ||
    !t.readiness?.access?.authorized ||
    t.check?.script !== t.suite.check.script ||
    check.script.length > 24000 ||
    !unchangedScript(p, check.script)
  )
    return;
  // A marker in an old or edited record has no provenance. Only trust
  // one bound to the exact script captured before the current execution.
  if (check.script.includes("[redacted]")) {
    const e = p.evidence.findLast((row) => row.id === t.id);
    if (
      !e?.repairKey ||
      e.revision !== t.revision ||
      e.snapshot !== t.snapshot ||
      e.supplement?.script !== check.script ||
      e.repairKey !== procedureStamp(p, t, check)
    )
      return;
  }
  t.approvedSupplement = {
    key: procedureStamp(p, t, check),
    check: structuredClone(check),
  };
}
export function reusableSupplement(p: Project, t: Task) {
  const saved = t.approvedSupplement;
  if (
    !saved ||
    t.finding ||
    t.failures ||
    t.escalations ||
    !localSuite(t) ||
    !t.readiness?.access?.authorized ||
    t.readiness.access.pending?.length ||
    t.readiness.access.missing.length ||
    !unchangedScript(p, saved.check.script) ||
    saved.key !== procedureStamp(p, t, saved.check)
  )
    return;
  return structuredClone(saved.check);
}

// Short, non-executable references for other tasks. These never authorize execution or transfer an approval.
export function procedureHints(root: string, p: Project, t: Task) {
  const hints = [];
  let budget = 3200;
  const services = p.tasks.flatMap((x) => x.services ?? []);
  const seen = new Set<string>();
  for (const x of p.tasks) {
    if (
      !t.depends.includes(x.id) ||
      x.stage !== "done" ||
      !x.verdict ||
      !x.snapshot ||
      x.snapshot !== signature(root, watched(x))
    )
      continue;
    const e = p.evidence.findLast((r) => r.id === x.id);
    if (
      !e ||
      e.revision !== x.revision ||
      e.snapshot !== x.snapshot ||
      e.review !== x.verdict ||
      e.diagnosis ||
      !e.observation.ok ||
      e.observation.exit !== 0 ||
      !e.observation.output.trim()
    )
      continue;
    const c = e.supplement ?? e.check;
    if (!["python", "node"].includes(c.runtime) || seen.has(c.script)) continue;
    seen.add(c.script);
    const script = redact(c.script, services);
    const sample = script.slice(0, Math.min(1100, budget));
    hints.push({
      id: x.id,
      runtime: c.runtime,
      setup: sample,
      truncated: sample.length < script.length,
    });
    budget -= sample.length;
    if (budget < 100 || hints.length === 4) break;
  }
  return hints.length ? hints : undefined;
}

// A reviewer can explicitly request the same supplemental steps for FINAL.
// The referenced task must have passed on current sources and exactly the
// same isolated command, runtime configuration and grants must be available.
export function finalSupplement(root: string, p: Project, t: Task) {
  const procedure = t.acceptance?.procedure;
  if (
    t.origin !== "integration" ||
    !procedure?.repeatFrom ||
    t.finding ||
    t.failures ||
    t.escalations ||
    !t.suite?.isolated ||
    !localSuite(t) ||
    !t.readiness?.access?.authorized
  )
    return;
  const x = p.tasks.find((x) => x.id === procedure.repeatFrom);
  if (
    !x ||
    x.origin !== "planned" ||
    !t.depends.includes(x.id) ||
    x.stage !== "done" ||
    !x.verdict ||
    !x.snapshot ||
    x.snapshot !== signature(root, watched(x)) ||
    !x.supplement ||
    x.acceptance?.procedure?.supplement !== procedure.supplement
  )
    return;
  const key = (a: Task) =>
    JSON.stringify([
      a.suite?.check,
      a.tools,
      a.services,
      a.permissions,
      a.approvedPermissions,
      a.runnerSettings,
      a.readiness?.access?.profile,
      a.readiness?.pythonPath,
    ]);
  if (key(x) !== key(t)) return;
  const e = p.evidence.findLast((e) => e.id === x.id);
  if (
    !e ||
    e.diagnosis ||
    e.review !== x.verdict ||
    e.snapshot !== x.snapshot ||
    e.revision !== x.revision ||
    !e.observation.ok ||
    e.observation.exit !== 0 ||
    !e.observation.output.trim()
  )
    return;
  const saved = reusableSupplement(p, x);
  if (saved && JSON.stringify(saved) === JSON.stringify(e.supplement))
    return saved;
}

// A failed check is only an editing template. Bind it to the same scope as
// an approved replay, plus the exact source snapshot and review attempt.
export function repairStamp(p: Project, t: Task, check: Check) {
  if (
    !t.suite?.isolated ||
    !localSuite(t) ||
    !["node", "python"].includes(check.runtime) ||
    !t.readiness?.access?.authorized ||
    t.readiness.access.pending?.length ||
    t.readiness.access.missing.length ||
    check.script.length > 32000 ||
    !unchangedScript(p, check.script)
  )
    return;
  return procedureStamp(p, t, check);
}

export function repairTemplate(p: Project, t: Task, snapshot: string) {
  if (!t.verificationIssue || !t.finding) return;
  const last = p.evidence.findLast((e) => e.id === t.id);
  if (
    !last?.repairKey ||
    !last.diagnosis ||
    !last.supplement ||
    last.snapshot !== snapshot ||
    last.revision !== t.revision ||
    last.repairKey !== repairStamp(p, t, last.supplement)
  )
    return;
  return structuredClone(last.supplement);
}

export function directVerificationFix(
  p: Project,
  t: Task,
  snapshot: string,
  result: {
    approved?: boolean;
    uncertain?: boolean;
    reason?: string;
    correction?: string;
    failure?: string;
  },
) {
  if (
    result.approved !== false ||
    result.uncertain ||
    !result.reason?.trim() ||
    !result.correction?.trim() ||
    result.failure !== t.verificationIssue ||
    !repairTemplate(p, t, snapshot)
  )
    return false;
  const attempts = p.evidence.filter(
    (e) =>
      e.id === t.id && e.snapshot === snapshot && e.revision === t.revision,
  );
  const last = attempts.at(-1)!;
  const key = hash(result.correction.trim().replace(/\s+/g, " ").toLowerCase());
  if (
    attempts.filter((e) => e.directFix).length >= 3 ||
    attempts.some((e) => e.directFix === key)
  )
    return false;
  last.directFix = key;
  t.finding = last.diagnosis;
  t.stage = "verify";
  delete t.failedAt;
  return true;
}

// All anchors refer to the unmodified script. Never interpret replacement
// metacharacters, guess an occurrence or change runtime and permissions.
export function patchProcedure(
  base: Check,
  edits: { before: string; after: string }[],
): Check {
  if (!Array.isArray(edits) || !edits.length || edits.length > 16)
    throw Error("Supply one to sixteen exact verification edits.");
  const parts = edits
    .map(({ before, after }) => {
      const index = base.script.indexOf(before);
      if (
        !before?.trim() ||
        typeof after !== "string" ||
        before === after ||
        index < 0 ||
        index !== base.script.lastIndexOf(before)
      )
        throw Error("Verification edit needs one unique, changed anchor.");
      return { index, end: index + before.length, after };
    })
    .sort((a, b) => b.index - a.index);
  let script = base.script,
    limit = script.length;
  for (const { index, end, after } of parts) {
    if (end > limit) throw Error("Overlapping verification edits.");
    script = script.slice(0, index) + after + script.slice(end);
    limit = index;
  }
  if (!script.trim() || script === base.script || script.length > 32000)
    throw Error("Invalid repaired verification procedure.");
  return { ...base, script };
}
