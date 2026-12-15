import type { Briefing } from "./briefing.ts";
import type { Service } from "./services.ts";
import type { Permission, Grant } from "./permissions.ts";
import type { Readiness } from "./environment.ts";
import type { Draft } from "../documents.ts";
import type { Note } from "../trace.ts";
import { safePath, type Check, type Observation } from "./workspace.ts";
export type Stage =
  "analyze" | "edit" | "verify" | "review" | "manager" | "blocked" | "done";
export type Assignment = {
  instructions?: string;
  standalone?: boolean;
  specialistReview?: boolean;
  repeatBrowserTask?: string;
  id: string;
  title: string;
  depends: string[];
  reads: string[];
  writes: string[];
  services?: Service[];
  tools?: string[];
  permissions?: Permission[];
};
export type Task = Assignment & {
  runnerSettings?: { setting: string; path: string; line: number }[];
  suite?: { isolated?: boolean; before?: Check; check: Check };
  walk?: import("./walkthrough.ts").Walk;
  previousDirections?: { revision: number; action: string; reason: string }[];
  retryAlert?: ReturnType<typeof import("./efficiency.ts").retryAlert>;
  rebindReason?: string;
  approvedSteps?: {
    scenarios?: import("./scenarios.ts").ScenarioResult[];
    key: string;
    steps: import("./workspace.ts").JourneyStep[];
  };
  planKey?: string;
  fromMap?: boolean;
  tickets?: {
    snapshot: string;
    revision: number;
    repair: NonNullable<ReturnType<typeof import("./repairs.ts").localRepair>>;
    status: "open" | "applied" | "superseded";
    verify: string;
  }[];
  integration?: import("./verification-plan.ts").Integration;
  regressions?: import("./acceptance.ts").Example[];
  replacements?: string[];
  acceptance?: import("./acceptance.ts").Acceptance;
  requirement: string;
  action: string;
  expected: string;
  stage: Stage;
  origin: "planned" | "prerequisite" | "integration";
  waitingManual?: boolean;
  manualBrowser?: boolean;
  previewEntry?: string;
  analysis?: string;
  direction?: { question: string; answer: string; snapshot: string };
  lesson?: { text: string; revision: number; snapshot: string };
  integrationBrief?: {
    snapshot: string;
    steps: { path: string; anchor: string; change: string }[];
    interfaces: string;
    preserve: string;
    checks: string;
  };
  originalLayout?: string;
  readiness?: Readiness;
  approvedPermissions?: Grant[];
  waitingForTools?: boolean;
  finding?: string;
  verificationIssue?: "evidence" | "verification";
  clarification?: string;
  reason?: string;
  failedAt?: Stage;
  previous?: Stage;
  retryKey?: string;
  failures: number;
  escalations: number;
  snapshot?: string;
  check?: Check;
  extraChecks?: Check[];
  supplement?: Check;
  approvedSupplement?: { key: string; check: Check };
  observation?: Observation;
  verdict?: string;
  changes?: string[];
  imported?: string[];
  patches?: { path: string; before: string; after: string }[];
  revision: number;
};
export type Mode = "supervised" | "milestone" | "autonomous";
export type Project = import("./corrections.ts").Corrections & {
  regressionDigest?: string;
  inventoryHash?: string;
  environmentPlan?: import("./records.ts").EnvironmentPlan;
  baseline?: Record<string, import("./baseline.ts").Baseline>;
  rules?: import("./knowledge.ts").Rule[];
  briefing?: Briefing;
  runnerSources?: Record<string, string>;
  planningFiles?: string[];
  planFeedback?: string[];
  responsiveCheck?: string;
  reviewIssue?: string;
  rejectedProposal?: object;
  repairScope?: import("./plan-repair.ts").PlanRepair;
  session: number;
  dir: string;
  contract: string;
  review: string;
  status: "proposed" | "running" | "paused" | "blocked" | "complete";
  mode: Mode;
  tasks: Task[];
  approved: string[];
  items: (Draft["items"][number] & {
    design?: string;
    test?: string;
    testExpected?: string;
  })[];
  features?: import("../features.ts").FeatureMemory;
  notes: Note[];
  events: string[];
  evidence: {
    id: string;
    revision: number;
    time: string;
    snapshot: string;
    profile?: string;
    permissions?: Grant[];
    check: Check;
    additional?: Check[];
    supplement?: Check;
    observation: Observation;
    review?: string;
    diagnosis?: string;
    repairKey?: string;
    directFix?: string;
    coverageGap?: boolean;
    missingChecks?: { key: string; observe: string }[];
    tools?: string[];
  }[];
};
export const task = (
  a: Assignment,
  requirement: string,
  action: string,
  expected: string,
  origin: Task["origin"] = "planned",
): Task => ({
  ...a,
  requirement,
  action,
  expected,
  origin,
  stage: origin === "integration" ? "verify" : "analyze",
  failures: 0,
  escalations: 0,
  revision: 0,
});
export const paths = (t: Assignment) => [...new Set([...t.reads, ...t.writes])];
export const watched = (t: Task) => [
  ...new Set([...paths(t), ...(t.imported ?? [])]),
];
export function validate(root: string, tasks: Assignment[], ids: string[]) {
  const map = new Map(tasks.map((t) => [t.id, t]));
  if (
    map.size !== tasks.length ||
    map.size !== ids.length ||
    ids.some((id) => !map.has(id))
  )
    throw Error("Task IDs must cover the exact requirement set.");
  const seen = new Set<string>(),
    active = new Set<string>();
  function visit(id: string) {
    if (active.has(id)) throw Error("Circular dependency at " + id);
    if (seen.has(id)) return;
    const t = map.get(id);
    if (
      !t ||
      !t.title?.trim() ||
      ![t.reads, t.writes, t.depends].every(Array.isArray)
    )
      throw Error("Missing or invalid task " + id);
    for (const p of paths(t)) safePath(root, p);
    if (
      t.writes.some((p) =>
        /(^|\/)(__tests__|tests?|specs?|fixtures)(\/|$)|\.(test|spec)\.|(^|\/)test_|\.md$/i.test(
          p,
        ),
      )
    )
      throw Error("Protected verification or document path on " + id);
    active.add(id);
    t.depends.forEach(visit);
    active.delete(id);
    seen.add(id);
  }
  ids.forEach(visit);
}
export function dependents(tasks: Task[], initial: string[]) {
  const result = new Set(initial);
  for (let n = -1; n !== result.size;) {
    n = result.size;
    for (const t of tasks)
      if (t.depends.some((id) => result.has(id))) result.add(t.id);
  }
  return result;
}
// An invalidated implementation is rechecked first. Do not edit it unless a check fails.
export function invalidate(
  p: Project,
  ids: string[],
  event: (msg: string) => void,
) {
  for (const id of dependents(p.tasks, ids)) {
    const t = p.tasks.find((t) => t.id === id)!;
    t.revision++;
    delete t.retryKey;
    delete t.observation;
    delete t.verificationIssue;
    delete t.verdict;
    delete t.lesson;
    delete t.snapshot;
    if (t.stage === "done" || t.stage === "review" || t.waitingManual) {
      delete t.waitingManual;
      event(id + " reopened for verification");
      t.stage = "verify";
    }
  }
  if (p.status === "complete") p.status = "running";
}
export function ready(tasks: Task[], active: Set<string>, lookAhead = false) {
  const done = new Set(
    tasks.filter((t) => t.stage === "done").map((t) => t.id),
  );
  // Idle workers may inspect one step ahead. Only an analysis can run
  // early, and edits still require every predecessor to be verified.
  const upcoming = (t: Task) =>
    lookAhead &&
    t.stage === "analyze" &&
    !(
      t.writes.length &&
      (t.depends.length >= 2 || t.tools?.includes("browser"))
    ) &&
    t.depends.some((id) => active.has(id)) &&
    t.depends.every((id) => done.has(id) || active.has(id));
  const order = tasks.filter(
    (t) =>
      !active.has(t.id) &&
      !["blocked", "done"].includes(t.stage) &&
      (t.depends.every((id) => done.has(id)) || upcoming(t)),
  );
  const weight = new Map(
    order.map((t) => [t.id, dependents(tasks, [t.id]).size]),
  );
  order.sort(
    (a, b) =>
      Number(upcoming(a)) - Number(upcoming(b)) ||
      weight.get(b.id)! - weight.get(a.id)!,
  );
  const busy = tasks.filter((t) => active.has(t.id));
  return order.filter(
    (t) =>
      !busy.some(
        (b) =>
          watched(t).some((p) => b.writes.includes(p)) ||
          t.writes.some((p) => watched(b).includes(p)),
      ),
  );
}
export function insert(
  p: Project,
  parent: Task,
  a: Assignment,
  action: string,
  expected: string,
  root: string,
) {
  if (
    !action?.trim() ||
    !expected?.trim() ||
    !a.writes.length ||
    !a.title.trim()
  )
    throw Error("Incomplete prerequisite");
  const count = p.tasks.filter((t) => t.origin === "prerequisite").length;
  if (
    count >= Math.max(4, p.items.length * 2) ||
    p.tasks.some((t) => t.title === a.title)
  )
    throw Error("Repeated or excessive prerequisite expansion");
  const id = "P-" + (count + 1);
  const added = task(
    { ...a, id },
    parent.requirement,
    action,
    expected,
    "prerequisite",
  );
  const candidate = p.tasks
    .map((t) => (t === parent ? { ...t, depends: [...t.depends, id] } : t))
    .concat(added);
  validate(
    root,
    candidate,
    candidate.map((t) => t.id),
  );
  parent.depends.push(id);
  parent.reads = [...new Set([...parent.reads, ...added.writes])];
  p.tasks.push(added);
  if (p.approved.includes(parent.id)) p.approved.push(id);
  return added;
}
