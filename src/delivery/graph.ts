import { localSuite } from "./suite-runner.ts";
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
  feature?: string;
  instructions?: string;
  standalone?: boolean;
  specialistReview?: boolean;
  repeatBrowserTask?: string;
  id: string;
  title: string;
  depends: string[];
  verifyAfter?: string[];
  baselineInputs?: string[];
  reads: string[];
  writes: string[];
  services?: Service[];
  tools?: string[];
  permissions?: Permission[];
};
export type Task = Assignment & {
  journeys?: { id: string; command: number; peers: string[] }[];
  rebuildRevision?: number;
  repairStrategy?: { key: string; failures: number; approach?: string };
  verificationAttempts?: string[];
  verificationRepair?: {
    count: number;
    direction: import("./verification-contract.ts").Direction;
  };
  runnerSettings?: { setting: string; path: string; line: number }[];
  suite?: {
    isolated?: boolean;
    before?: Check;
    check: Check;
    sharedAfter?: { argv: string[]; peer: string }[];
  };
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
  directFile?: string[];
  localJourney?: boolean;
  directManual?: string[];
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
  componentStamp?: string;
  observation?: Observation;
  verdict?: string;
  changes?: string[];
  imported?: string[];
  patches?: { path: string; before: string; after: string }[];
  revision: number;
};
export type Mode = "supervised" | "milestone" | "autonomous";
export type Project = import("./corrections.ts").Corrections & {
  behaviour?: import("./behaviour.ts").BehaviourMap;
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
  reviewedProposal?: object;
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
    components?: {
      id: string;
      revision: number;
      digest: string;
      executed: boolean;
      storage?: Observation["storage"];
    }[];
    observation: Observation;
    review?: string;
    coverageDigest?: string;
    diagnosis?: string;
    direction?: import("./verification-contract.ts").Direction;
    caseRedirects?: { key: string; id: string }[];
    bindingRepair?: import("./repair-capability.ts").BindingRepair;
    repairKey?: string;
    runnerRetry?: boolean;
    setupRepair?: "local" | "specialist";
    primaryKey?: string;
    deferredKey?: string;
    directFix?: string;
    coverageGap?: boolean;
    isolatedReviewGap?: boolean;
    serialCases?: string[];
    orderOnly?: boolean;
    supporting?: { index: number; stamp: string }[];
    sourceReviewKey?: string;
    primaryCoverage?: Record<string, string>;
    isolatedCoverage?: Record<string, string>;
    missingChecks?: { key: string; observe: string; editCases?: string[] }[];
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
    if (
      t.feature !== undefined &&
      (typeof t.feature !== "string" ||
        !t.feature.trim() ||
        t.feature.length > 80 ||
        /[\x00-\x1f\x7f]/.test(t.feature))
    )
      throw Error("Use a short feature name on " + id);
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
  validateVerification(tasks);
}

// A check waits for its own edit and the edits it exercises. Each edit
// waits for the full verdicts in depends. Two checks can need both edits.
export function dependencyIssues(
  tasks: Assignment[],
  expected = tasks.map((t) => t.id),
) {
  const map = new Map(tasks.map((t) => [t.id, t]));
  const issues: { owners: string[]; reason: string }[] = [];
  const invalid = new Map<string, Set<string>>();
  const active = new Set<string>(),
    done = new Set<string>();
  function visit(t: Assignment) {
    if (done.has(t.id)) return;
    if (active.has(t.id)) {
      const path = [...active];
      const owners = path.slice(path.indexOf(t.id));
      issues.push({
        owners,
        reason:
          "Circular verification dependency at " +
          [...owners, t.id].join(" → "),
      });
      return;
    }
    active.add(t.id);
    const before = new Set(t.depends);
    if (t.verifyAfter !== undefined && !Array.isArray(t.verifyAfter)) {
      issues.push({ owners: [t.id], reason: "Invalid verifyAfter on " + t.id });
    } else
      for (const id of t.verifyAfter ?? []) {
        const writer = map.get(id);
        if (!writer && expected.includes(id)) continue; // the missing assignment is repaired separately
        if (!writer || writer === t || !writer.writes?.length) {
          if (!invalid.has(id)) invalid.set(id, new Set());
          invalid.get(id)!.add(t.id);
          continue;
        }
        for (const parent of writer.depends) {
          if (parent === t.id) {
            issues.push({
              owners: [t.id, writer.id],
              reason:
                "Circular verification dependency at " +
                t.id +
                " → " +
                writer.id +
                " → " +
                t.id +
                ". " +
                t.id +
                " needs the edits of " +
                writer.id +
                " to verify, but " +
                writer.id +
                " depends on the verdict of " +
                t.id +
                " before editing. Repair both assignments together. Preserve genuine edit prerequisites. For independent files with an agreed interface use verifyAfter on both instead of depends. Otherwise make the first edit self-contained, including every referenced asset. Never omit required behavior or tolerate missing files.",
            });
          } else if (map.has(parent)) before.add(parent);
        }
      }
    for (const id of before) {
      const parent = map.get(id);
      if (parent) visit(parent);
      else if (!expected.includes(id))
        issues.push({
          owners: [t.id],
          reason: "Missing dependency " + id + " for " + t.id,
        });
    }
    active.delete(t.id);
    done.add(t.id);
  }
  tasks.forEach(visit);
  for (const [id, consumers] of invalid) {
    const owners = [...consumers];
    issues.push({
      owners,
      reason:
        "Invalid verification producer " +
        id +
        " for " +
        owners.join(", ") +
        ". verifyAfter must name a different assignment with writes. Use depends only when its reviewed result is required.",
    });
  }
  return issues;
}
export function validateVerification(tasks: Assignment[]) {
  const issues = dependencyIssues(tasks);
  if (issues.length) throw Error(issues.map((x) => x.reason).join("\n"));
}

export function linkVerification(tasks: Task[], t: Task, writer: Task) {
  const verifyAfter = [...new Set([...(t.verifyAfter ?? []), writer.id])];
  validateVerification(tasks.map((x) => (x === t ? { ...t, verifyAfter } : x)));
  t.verifyAfter = verifyAfter;
  t.reads = [...new Set([...t.reads, ...writer.writes])];
}

export function bindVerification(tasks: Task[]) {
  // Capture triggering paths before adding the other writer's remaining files.
  const inferred: { task: string; writer: string; paths: string[] }[] = [];
  const explain = (t: Task, writer: Task, inputs: Set<string>) => {
    inferred.push({
      task: t.id,
      writer: writer.id,
      paths: writer.writes.filter((path) => inputs.has(path)),
    });
  };
  for (const t of tasks) {
    if (
      t.origin !== "planned" ||
      (!t.suite && !t.tools?.includes("browser") && !t.verifyAfter?.length)
    )
      continue;
    const after = new Set(t.verifyAfter);
    if (t.suite || t.tools?.includes("browser")) {
      const downstream = dependents(tasks, [t.id]);
      const inputs = new Set(watched(t));
      for (const writer of tasks)
        if (
          !downstream.has(writer.id) &&
          !t.depends.includes(writer.id) &&
          writer.writes.some((path) => inputs.has(path))
        ) {
          if (!after.has(writer.id)) explain(t, writer, inputs);
          after.add(writer.id);
        }
    }
    if (after.size) {
      t.verifyAfter = [...after];
      t.reads = [
        ...new Set([
          ...t.reads,
          ...tasks.filter((x) => after.has(x.id)).flatMap((x) => x.writes),
        ]),
      ];
    }
  }
  // A standalone check can read files owned by another independent writer.
  // Wait for that edit once instead of approving a known interim snapshot.
  // Do not add read access or make an optional optimization a planning error.
  for (const t of tasks) {
    if (
      t.origin !== "planned" ||
      t.suite ||
      t.tools?.includes("browser") ||
      !t.writes.length
    )
      continue;
    const inputs = new Set(watched(t));
    for (const writer of tasks) {
      if (
        writer === t ||
        writer.origin !== "planned" ||
        t.depends.includes(writer.id) ||
        t.verifyAfter?.includes(writer.id) ||
        !writer.writes.some((path) => inputs.has(path))
      )
        continue;
      const after = [...(t.verifyAfter ?? []), writer.id];
      if (
        !dependencyIssues(
          tasks.map((x) => (x === t ? { ...x, verifyAfter: after } : x)),
        ).length
      ) {
        explain(t, writer, inputs);
        t.verifyAfter = after;
      }
    }
  }
  validateVerification(tasks);
  return inferred;
}

export function awaitingEdit(t: Task) {
  return (
    !!t.writes.length &&
    (["analyze", "edit"].includes(t.stage) ||
      (["manager", "blocked"].includes(t.stage) &&
        (!t.changes?.length ||
          ["analyze", "edit"].includes(t.failedAt ?? t.previous ?? ""))))
  );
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
  cause?: string | { evidenceOnly: true },
) {
  // On unchanged files, evidence-only recovery skips ordering gates. Gates
  // consume edits, while depends edges consume reviewed evidence.
  // A concrete edit already lists every watcher in ids. A gate depends
  // on the producer's files, not a later recheck of that producer. For
  // unknown changes and explicit invalidations keep the full closure.
  const affected = new Set(ids);
  for (let n = -1; n !== affected.size;) {
    n = affected.size;
    for (const t of p.tasks)
      if (
        t.depends.some((id) => affected.has(id)) ||
        t.verifyAfter?.some(
          (id) => affected.has(id) && (cause === undefined || id === cause),
        )
      )
        affected.add(t.id);
  }
  for (const id of affected) {
    const t = p.tasks.find((t) => t.id === id)!;
    t.revision++;
    delete t.repairStrategy;
    delete t.verificationAttempts;
    delete t.verificationRepair;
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
// A writer keeps exclusive access while changing its sources. Once the
// edit is complete, isolated checks can read the same snapshot in parallel.
function localReader(t: Task, peer?: Task) {
  // A reviewer can reject a successful local script for fixture fidelity.
  // Its first correction has the same access as the initial check. The
  // other reader must still be an isolated suite. Never admit a failed
  // setup, new access, additional commands or an edit on this path.
  const fixtureReview =
    !t.suite &&
    t.verificationRepair?.direction.category === "setup" &&
    t.observation?.ok &&
    t.observation.exit === 0 &&
    !t.observation.failedCases?.length &&
    !!t.observation.output.trim() &&
    !t.extraChecks?.length &&
    !t.repairStrategy &&
    !t.waitingForTools &&
    t.permissions?.length === 1 &&
    t.readiness?.access?.requested?.length === 1 &&
    t.readiness.access.requested[0] === "workspace-write";
  // An editor becomes a reader once its edit is recorded and the isolated
  // check fails. Any return to edit must acquire the writer lock again.
  const isolatedRepair =
    (!t.writes.length ||
      (t.stage === "verify" &&
        !!t.snapshot &&
        !!t.changes?.length &&
        t.changes.every((path) => t.writes.includes(path)))) &&
    t.suite?.isolated &&
    t.verificationIssue === "verification" &&
    t.observation?.exit === 1 &&
    !t.observation.ok &&
    !t.observation.combinedFailure &&
    !!t.observation.failedCases?.length &&
    !!t.acceptance?.procedure?.supplement?.trim() &&
    !t.extraChecks?.length &&
    !t.repairStrategy &&
    !t.waitingForTools &&
    ["setup", "timing", "syntax", "selector"].includes(
      t.verificationRepair?.direction.category ?? "",
    );
  const access = t.readiness?.access;
  // A review consumes recorded evidence only. A rejected review must
  // return to the scheduler before it can run a repair or edit a file.
  const recordedReview =
    (t.stage === "review" ||
      (t.stage === "verify" &&
        t.suite?.isolated &&
        t.verificationRepair?.direction.category === "coverage" &&
        peer?.stage === "review" &&
        !!peer.snapshot &&
        peer.observation?.ok &&
        peer.observation.exit === 0)) &&
    !!t.snapshot &&
    t.observation?.ok &&
    t.observation.exit === 0 &&
    !!t.observation.output.trim() &&
    !t.observation.failedCases?.length &&
    !t.observation.combinedFailure &&
    !t.waitingForTools &&
    !t.readiness?.missing.length &&
    access?.authorized &&
    !access.pending?.length &&
    !access.missing.length &&
    (!t.writes.length ||
      (!!t.changes?.length &&
        t.changes.every((path) => t.writes.includes(path))));
  const evidenceRepair =
    !!t.verificationIssue &&
    t.verificationRepair?.count === 1 &&
    (fixtureReview ||
      isolatedRepair ||
      ["coverage", "assertion"].includes(
        t.verificationRepair.direction.category,
      )) &&
    (t.stage === "verify" || t.stage === "review") &&
    !t.escalations &&
    !t.readiness?.missing.length &&
    access?.authorized &&
    !access.pending?.length &&
    !access.missing.length;
  // A no-edit suite starts in analyze. Its first step only selects the
  // approved procedure. The scheduler checks verifyAfter again at verify.
  const selecting =
    t.stage === "analyze" &&
    !t.writes.length &&
    !t.finding &&
    t.suite?.isolated;
  if (
    t.origin !== "planned" ||
    (!selecting && !["verify", "review"].includes(t.stage)) ||
    t.manualBrowser ||
    t.services?.length ||
    t.runnerSettings?.length ||
    ((t.verificationIssue || t.verificationRepair) &&
      !evidenceRepair &&
      !recordedReview) ||
    t.permissions?.some((k) => !t.approvedPermissions?.includes(k))
  )
    return false;
  if (t.suite) return !!t.suite.isolated && localSuite(t);
  return (
    !!t.tools?.length &&
    t.tools.every(
      (k) =>
        k === "node" ||
        k === "python" ||
        k.startsWith("py:") ||
        k.startsWith("pyroot:"),
    ) &&
    t.tools.some((k) => k === "node" || k === "python") &&
    (t.permissions ?? []).every((k) => k === "workspace-write")
  );
}

export function ready(tasks: Task[], active: Set<string>, lookAhead = false) {
  const done = new Set(
    tasks.filter((t) => t.stage === "done").map((t) => t.id),
  );
  // Idle workers may inspect one step ahead. Only an analysis can run
  // early, and edits still require every predecessor to be verified.
  // An isolated integration analyst only reads files. Its brief is bound
  // to the source snapshot and is rechecked at edit time. Never relax the
  // dependency gate for the actual editor or an active writer.
  const inspecting = (t: Task, b: Task) =>
    lookAhead &&
    t.stage === "analyze" &&
    t.origin === "planned" &&
    !!t.integration &&
    !!t.writes.length &&
    !t.finding &&
    !t.failures &&
    !t.escalations &&
    !!t.suite?.isolated &&
    localSuite(t) &&
    !t.services?.length &&
    !t.runnerSettings?.length &&
    t.depends.length === 1 &&
    t.depends[0] === b.id &&
    !t.writes.some((path) => b.writes.includes(path)) &&
    (b.stage === "verify" || b.stage === "review") &&
    !b.verificationIssue &&
    localReader(b);
  const upcoming = (t: Task) =>
    lookAhead &&
    t.stage === "analyze" &&
    !(
      t.writes.length &&
      (t.depends.length >= 2 || t.tools?.includes("browser"))
    ) &&
    t.depends.some((id) => active.has(id)) &&
    t.depends.every((id) => done.has(id) || active.has(id));
  // Once a sibling has a prepared edit, a speculative brief reading
  // its target would immediately expire. Keep unrelated work eligible.
  const behindPreparedEdit = (t: Task) =>
    !!t.integration &&
    !!t.writes.length &&
    t.depends.length === 1 &&
    tasks.some(
      (x) =>
        x !== t &&
        x.stage === "edit" &&
        !!x.integrationBrief &&
        x.depends.length === 1 &&
        x.depends[0] === t.depends[0] &&
        x.writes.some((path) => t.reads.includes(path)),
    );
  const pending = new Set(tasks.filter(awaitingEdit).map((t) => t.id));
  const order = tasks.filter(
    (t) =>
      !active.has(t.id) &&
      !["blocked", "done"].includes(t.stage) &&
      !(
        ["verify", "review"].includes(t.stage) &&
        t.verifyAfter?.some((id) => pending.has(id))
      ) &&
      (t.depends.every((id) => done.has(id)) ||
        (upcoming(t) && !behindPreparedEdit(t))),
  );
  const weight = new Map(
    order.map((t) => [t.id, dependents(tasks, [t.id]).size]),
  );
  // Finish ready edits that unlock other checks before a competing
  // review can reserve their inputs. Leave dependency and lock gates intact.
  const gateWriters = new Set(
    lookAhead
      ? tasks
          .filter(
            (t) =>
              t.origin === "planned" && !["done", "blocked"].includes(t.stage),
          )
          .flatMap((t) => t.verifyAfter ?? [])
          .filter((id) => pending.has(id))
      : [],
  );
  const unblocks = (t: Task) =>
    t.origin === "planned" &&
    gateWriters.has(t.id) &&
    (t.stage === "analyze" || t.stage === "edit") &&
    !t.failures &&
    !t.escalations;
  order.sort(
    (a, b) =>
      Number(upcoming(a)) - Number(upcoming(b)) ||
      Number(unblocks(b)) - Number(unblocks(a)) ||
      Number(unblocks(b) && b.stage === "edit" && !!b.integrationBrief) -
        Number(unblocks(a) && a.stage === "edit" && !!a.integrationBrief) ||
      weight.get(b.id)! - weight.get(a.id)!,
  );
  const busy = tasks.filter((t) => active.has(t.id));
  return order.filter(
    (t) =>
      !busy.some(
        (b) =>
          (watched(t).some((p) => b.writes.includes(p)) ||
            t.writes.some((p) => watched(b).includes(p))) &&
          !inspecting(t, b) &&
          !(
            localReader(t, b) &&
            localReader(b, t) &&
            (t.suite?.isolated || b.suite?.isolated)
          ),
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
    { ...a, id, feature: parent.feature },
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
