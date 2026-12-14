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
    check.script.includes("[redacted]") ||
    redact(
      check.script,
      p.tasks.flatMap((x) => x.services ?? []),
    ) !== check.script
  )
    return;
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
