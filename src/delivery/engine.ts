import {
  dependentCandidates,
  draftCandidate,
  draftStamp,
  FinalDraft,
  prepareFinal,
} from "./final-draft.ts";
import { layoutPages } from "../visuals.ts";
import {
  bindingRequest,
  repairCapability,
  diagnosedLinks,
  applyBindings,
  sharedDestination,
  reviewedReplay,
  canRebuild,
  caseRebuild,
  availableRepair,
  rebuiltCheck,
} from "./repair-capability.ts";
import { behaviourChannel, prepareBehaviour } from "./behaviour.ts";
import { routeCompilerFailure } from "./compiler.ts";
import {
  caseRepairScope,
  correctionCases,
  reviewedGaps,
  requestedOrdering,
} from "./case-layout.ts";
import { VerificationEnvironment } from "./verification-environment.ts";
import { setupProblem, runnerBindings } from "./runner-environment.ts";
import {
  localFirst,
  evidenceOnly,
  sourceKey,
  correctionKey,
  focusedSources,
  finalReviewScope,
  namesBoundCases,
  isolatedRejection,
  primaryCoverage,
  isolatedCoverage,
  isolatedScriptFailure,
  scriptCorrection,
} from "./review-scope.ts";
import { customAsgi } from "./asgi.ts";
import {
  checkDirection,
  followMovedLabels,
  guardRepair,
  validateBindings,
  replayReferences,
  RepairConflict,
  changeStrategy,
  trackIssue,
  type Direction,
} from "./verification-contract.ts";
import { ensureBindings } from "./agents.ts";
import { preflight } from "./check-preflight.ts";
import {
  baselineGate,
  baselineWait,
  declaredScript,
} from "./original-checks.ts";
import {
  finalSupplement,
  featureProcedure,
  finalComponents,
  sealComponent,
  replayPrefix,
  replaySource,
  replayCheck,
  sameReplay,
  initialReplaySources,
  requestedReplaySources,
  directVerificationFix,
  productCheckDraft,
  repairStamp,
  standaloneRepair,
  standaloneStamp,
  repairTemplate,
  patchProcedure,
  procedureHints,
  originalSetupHints,
  verifiedCorrections,
  peerLessons,
  expandSetup,
  allowsSetupCalls,
  runnerRetry,
  bindPlanningHashes,
  needsRepairContext,
  rememberSupplement,
  reusableSupplement,
} from "./procedures.ts";
import { confirmedCases } from "./regressions.ts";
import { audit } from "./inventory.ts";
import {
  canUpgrade,
  LocalJourneys,
  eligible as localEligible,
} from "./local-journey.ts";
import { executionFlags } from "./permissions.ts";
import { fileCapability, directCheck } from "./direct-file.ts";
import {
  linkedEvidence,
  linkedOriginalIds,
  partialEvidence,
  supportingRows,
  type Support,
} from "./evidence.ts";
import { isolatedRunner, orderedFinal } from "./isolated.ts";
import {
  fingerprint,
  localSuite,
  currentReuse,
  suiteRunner,
  featureCaseRunner,
} from "./suite-runner.ts";
import { playWalk, eligible, compactWalk } from "./walkthrough.ts";
import { fixtureEvidence, recordedActivity } from "./records.ts";
import { hash as digest, verificationScriptLimit } from "./workspace.ts";
import { captureBaselines, priorEvidence, editorOriginal } from "./baseline.ts";
import {
  reportedSteps,
  replayProof,
  comparison,
  covered,
  addition,
  correctionContext,
  finishCorrections,
  candidate,
  register,
} from "./corrections.ts";
import { experience, samples, adapt, readyBrief } from "./performance.ts";
import { scenarioImpact } from "./performance.ts";
import { procedureKey, reusableSteps } from "./verification-plan.ts";
import {
  displayMismatch,
  checkKey,
  costMonitor,
  Diagnoses,
  retryAlert,
  repeatedWork,
} from "./efficiency.ts";
import {
  editorSources,
  restoredRepair,
  lineProposal,
  localRepair,
  managerCosts,
  editorQuote,
} from "./repairs.ts";
import { excerpts, knowledgeFor } from "./knowledge.ts";
import {
  integrationWork,
  specialistReview,
  quickCandidate,
} from "../routing.ts";
import { suiteReview, suitePeers } from "./review-sharing.ts";
import { groupFor, rendezvous } from "./groups.ts";
import { capacity, draftingCapacity, readings, usage } from "../usage.ts";
import { mergeServices, redact } from "./services.ts";
import { required } from "./permissions.ts";
import {
  nativeCheck,
  execute,
  environment,
  exercise,
  captureLayout,
  needs,
  inventoryTools,
  webTask,
  describe,
} from "./environment.ts";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { Store } from "../store.ts";
import { exampleKeys } from "./acceptance.ts";
import { handoff, type Agent, type Role } from "./agents.ts";
import {
  imports,
  applyEdits,
  EditMatchError,
  files,
  packet,
  signature,
  type Check,
  type Observation,
} from "./workspace.ts";
import { event, persist, verifyContract } from "./plan.ts";
import {
  watched,
  linkVerification,
  awaitingEdit,
  insert,
  invalidate,
  paths,
  ready,
  validate,
  type Project,
  type Stage,
  type Task,
} from "./graph.ts";

type RunOptions = {
  draftFinal?: boolean;
  beforeOnly?: string;
  manual?: { id: string; snapshot: string; ok: boolean; output: string };
  ask: Agent;
  signal: AbortSignal;
  notify?: (message: string) => void;
  verify?: (
    root: string,
    check: Check,
    signal: AbortSignal,
  ) => Promise<Observation>;
  concurrency?: number;
  pause?: () => boolean;
};
function scope(p: Project, t: Task) {
  return t.origin === "integration"
    ? [...new Set(p.tasks.flatMap(watched))]
    : watched(t);
}

// Seal the complete ordered acceptance record only after independent review.
// A changed example, even with the same key, requires fresh evidence.
function coverageDigest(t: Task, e: Project["evidence"][number]) {
  return digest(
    JSON.stringify([
      t.id,
      t.revision,
      t.acceptance,
      e.snapshot,
      e.check,
      e.additional,
      e.supplement,
      e.components,
      e.observation,
      e.review,
    ]),
  );
}

export function coverageGaps(p: Project) {
  const latest = new Map(p.evidence.map((e) => [e.id, e]));
  return p.tasks
    .filter((t) => {
      if (t.stage !== "done" || !t.acceptance) return false;
      const e = latest.get(t.id);
      return (
        !e ||
        e.revision !== t.revision ||
        e.snapshot !== t.snapshot ||
        !e.observation.ok ||
        !e.review ||
        e.review !== t.verdict ||
        e.coverageDigest !== coverageDigest(t, e)
      );
    })
    .map((t) => t.id);
}

export function refresh(s: Store, p: Project) {
  const stale = p.tasks.filter(
    (t) =>
      t.snapshot &&
      t.stage !== "blocked" &&
      signature(s.project, scope(p, t)) !== t.snapshot,
  );
  if (stale.length) {
    invalidate(
      p,
      stale.map((t) => t.id),
      (msg) => event(p, msg),
    );
    for (const t of stale) event(p, t.id + " · inputs changed");
    persist(s, p);
  }
  return stale.length > 0;
}

function route(t: Task, stage: Stage, issue: string) {
  t.failedAt = stage;
  t.finding = issue;
  t.stage = "manager";
}

export function classifyFailure(
  t: Task,
  kind: string,
  issue: string,
  direction?: Direction,
  keys: string[] = [],
) {
  delete t.verificationRepair;
  delete t.repairStrategy;
  t.verificationIssue =
    kind === "verification" || kind === "evidence" ? kind : undefined;
  if (kind === "environment") {
    t.previous = "verify";
    t.failedAt = "verify";
    t.stage = "blocked";
    t.waitingForTools = true;
    t.finding = issue;
    delete t.check;
  } else if (kind === "verification" || kind === "evidence") {
    delete t.check;
    delete t.approvedSteps;
    t.finding = issue;
    const repeated = direction ? trackIssue(t, direction, keys) : undefined;
    t.failures++;
    // The first finding starts a repair. Two unsuccessful executions
    // of that repair require a different approach before another try.
    if (repeated === 3 && direction) {
      t.repairStrategy = {
        key: t.verificationAttempts!.at(-1)!,
        failures: 2,
        approach:
          direction.category === "timing" || direction.category === "selector"
            ? "Inspect the actual state transition and synchronize on its observable result instead of repeating the same locator or timeout."
            : "Trace the missing result back to its producer. Use an independent observation at that boundary, keeping existing assertions and scope.",
      };
      route(t, "verify", issue);
      return;
    }
    if (
      (repeated !== undefined
        ? repeated > 3 || (t.verificationAttempts?.length ?? 0) > 5
        : t.failures > 1) ||
      t.manualBrowser
    )
      route(t, t.stage, issue);
    else t.stage = "verify";
  } else if (kind === "product") correction(t, issue);
  else route(t, t.stage, issue);
}
export function replayRequirements(t: Task, tasks: Task[]) {
  const final = tasks.find(
    (x) =>
      x.origin === "integration" &&
      x.repeatBrowserTask === t.id &&
      x.depends.includes(t.id),
  );
  if (final)
    return {
      action: final.action,
      workedExample: final.expected,
      acceptance: final.acceptance,
    };
}
// Only reuse the steps, never the result. A new review still decides coverage.
export function repairProcedure(
  t: Task,
  kind: string,
  replayCoversFix = false,
) {
  if (replayCoversFix !== true) return;
  const prior = t.observation;
  if (
    kind === "product" &&
    t.stage === "edit" &&
    t.failures === 1 &&
    !t.escalations &&
    t.origin === "planned" &&
    (prior?.exit === 1 || (prior?.ok && prior.exit === 0)) &&
    prior.journey?.length
  )
    return prior.journey;
}
export function repeatProcedure(t: Task, tasks: Task[]) {
  if (t.origin !== "integration" || !t.repeatBrowserTask) return;
  const prior = tasks.find((x) => x.id === t.repeatBrowserTask);
  // Retry the sealed procedure even after an escalation. Never fall back
  // to a new model-authored sequence for an approved browser replay.
  if (prior?.approvedSteps) {
    if (
      prior.approvedSteps.key !== procedureKey(prior) ||
      JSON.stringify(prior.approvedSteps.steps) !==
        JSON.stringify(prior.observation?.journey)
    )
      return;
  } else if (t.finding || t.clarification || t.failures || t.escalations)
    return;
  if (
    prior?.stage === "done" &&
    prior.verdict &&
    prior.observation?.ok &&
    prior.observation.exit === 0 &&
    prior.previewEntry === t.previewEntry &&
    t.depends.includes(prior.id) &&
    prior.observation.journey?.length
  )
    return prior.observation.journey;
}
export function validateIntegrationBrief(
  t: Pick<Task, "writes" | "changes" | "finding">,
  b: Task["integrationBrief"],
) {
  if (
    !b?.steps?.length ||
    !b.interfaces?.trim() ||
    !b.preserve?.trim() ||
    !b.checks?.trim()
  )
    throw Error(
      "Integration brief needs interfaces, steps, preservation and checks.",
    );
  for (const step of b.steps) {
    if (!t.writes.includes(step.path))
      throw Error("Integration steps must stay inside " + t.writes.join(", "));
    if (!step.anchor.trim() || !step.change.trim())
      throw Error("Provide an anchor and a precise change for " + step.path);
  }
  const missing = t.writes.filter(
    (path) =>
      !b.steps.some((s) => s.path === path) &&
      !(t.finding && t.changes?.includes(path)),
  );
  if (missing.length)
    throw Error("Missing integration steps for " + missing.join(", "));
}

function correction(t: Task, issue: string) {
  t.finding = issue;
  if (
    ++t.failures > 2 ||
    t.origin === "integration" ||
    (t.localJourney && !t.writes.length)
  ) {
    route(t, t.stage, issue);
  } else t.stage = "edit";
}
function block(t: Task, reason: string) {
  t.previous = t.failedAt ?? "analyze";
  t.stage = "blocked";
  t.finding = reason;
}
function context(p: Project, t: Task) {
  const linked = p.items.filter((i) => i.id === t.requirement);
  return {
    id: t.id,
    feature: t.feature,
    title: t.title,
    origin: t.origin,
    reads: t.reads,
    writes: t.writes,
    action: t.action,
    expected: t.expected,
    instructions: t.instructions,
    integration: t.integration,
    rebindReason: t.rebindReason,
    acceptance: t.acceptance,
    standalone: t.standalone,
    specialistReview: t.specialistReview,
    retryKey: t.retryKey,
    verificationRepair: t.verificationRepair,
    failures: t.failures,
    escalations: t.escalations,
    outcome: linked[0],
    notes: p.notes.filter((n) => linked.some((i) => i.notes.includes(n.id))),
    prerequisites: p.tasks
      .filter((x) => t.depends.includes(x.id))
      .map((x) => ({
        id: x.id,
        title: x.title,
        files: x.writes,
        stage: x.stage,
        ...(t.origin === "integration"
          ? {}
          : { action: x.action, expected: x.expected }),
      })),
    analysis: t.analysis,
    manualBrowser: t.manualBrowser,
    localJourney: t.localJourney,
    directFile: t.directFile ?? t.directManual,
    verifyAfter: t.verifyAfter,
    fixedPrimary:
      t.suite && t.acceptance?.procedure?.supplement ? true : undefined,
    projectBrowserSuite: t.suite
      ? "Approved real browser command suite. No preview interaction needed."
      : undefined,
    previewEntry: t.previewEntry,
    tools: t.tools,
    services: t.services,
    runnerSettings: t.runnerSettings,
    permissions: t.permissions,
    verification: t.readiness,
    correction: t.finding,
    previouslyChanged: t.finding ? t.changes : undefined,
    clarification: t.clarification,
    reason: t.reason,
    ...(t.origin === "integration"
      ? {
          outcomes: p.items.map((i) => ({
            id: i.id,
            action: i.action,
            expected: i.expected,
            test: i.test,
            testExpected: i.testExpected,
          })),
        }
      : {}),
  };
}
function manage(s: Store, p: Project, t: Task, result: any) {
  const { reason, target, action, task: a } = result;
  if (!reason?.trim()) throw Error("Manager supplied no rationale");
  const other = p.tasks.find((x) => x.id === target);
  const log = (msg: string) => event(p, msg);
  if (action === "insert" && a && t.origin !== "integration") {
    if (
      needs(a.tools).some(
        (n) =>
          n === "inventory" ||
          (n.startsWith("pyroot:") && !t.tools?.includes(n)),
      )
    )
      throw Error(
        "Use only approved module directories for inserted work and reserve inventory for planned audits",
      );
    const child = insert(
      p,
      t,
      {
        id: "",
        tools: needs(a.tools),
        services: mergeServices(a.services),
        permissions: required(a.permissions),
        title: a.title,
        reads: a.reads,
        writes: a.writes,
        depends: a.depends,
      },
      a.action,
      a.expected,
      s.project,
    );
    child.reason = reason;
    log(child.id + " added before " + t.id + " — " + reason);
    t.stage = "analyze";
  } else if (action === "reuse" && other && other !== t) {
    const changed = {
      ...t,
      depends: [...new Set([...t.depends, other.id])],
      reads: [...new Set([...t.reads, ...other.writes])],
    };
    const graph = p.tasks.map((x) => (x === t ? changed : x));
    validate(
      s.project,
      graph,
      graph.map((x) => x.id),
    );
    Object.assign(t, changed);
    t.stage = "analyze";
  } else if (action === "inspect")
    t.stage = t.origin === "integration" ? "verify" : "analyze";
  else if (action === "retry") {
    // A rejected check needs fresh evidence. A malformed approval only
    // needs a new report. The review stage rechecks the file signature.
    t.stage =
      t.failedAt === "review" &&
      !t.manualBrowser &&
      t.retryKey !== "coverage-format"
        ? "verify"
        : (t.failedAt ?? "analyze");
    if (t.stage === "verify") delete t.check;
  } else if (action === "correct" && other && other.origin !== "integration") {
    invalidate(p, [other.id], log);
    if (other !== t)
      t.stage =
        t.origin === "integration" ||
        (t.check && t.changes?.length && t.depends.includes(other.id))
          ? "verify"
          : "analyze";
    other.stage = "edit";
    other.finding = reason;
  } else {
    block(t, reason);
    return;
  }
  t.finding = reason;
}

function approvedContext(s: Store, p: Project) {
  const spec = s.flow(p.session).spec!;
  const body =
    s.drafts(p.session).find((d) => d.name === "BLUEPRINT")?.markdown || "";
  const cache = new Map<string, ReturnType<typeof select>>();
  function select(t: Task) {
    const section = body
      .split("## " + t.requirement + "\n")[1]
      ?.split("\n## ")[0];
    const visuals = spec.visuals;
    return {
      design: t.requirement ? section : spec.details,
      components: visuals?.connections.filter((e) =>
        e.requirements.includes(t.requirement),
      ),
      pages:
        visuals &&
        layoutPages(
          visuals.pages.filter((page) =>
            page.rows
              .flat()
              .some((r) => r.requirements.includes(t.requirement)),
          ),
        ),
    };
  }
  return (t: Task) => {
    if (!cache.has(t.requirement)) cache.set(t.requirement, select(t));
    return {
      ...context(p, t),
      knowledge: knowledgeFor(s.project, p, t),
      ...structuredClone(cache.get(t.requirement)!),
    };
  };
}

// A reviewed, isolated creation can reuse the planning analyst's work.
// Existing code, shared dependencies and corrections always get fresh analysis.
export function isolatedCreation(root: string, t: Task) {
  return (
    t.origin === "planned" &&
    t.revision === 0 &&
    t.standalone === true &&
    !!t.instructions?.trim() &&
    !t.finding &&
    !t.reason &&
    !t.failedAt &&
    t.writes.length === 1 &&
    !webTask(t.writes, t) &&
    !t.depends.length &&
    t.reads.every((path) => path === t.writes[0]) &&
    !t.manualBrowser &&
    !t.services?.length &&
    !t.permissions?.length &&
    !!t.tools?.length &&
    t.tools.every((tool) => tool === "node" || tool === "python") &&
    packet(root, t.writes)[0].content === null
  );
}

export async function run(s: Store, p: Project, opts: RunOptions) {
  const { signal } = opts;
  if (p.status !== "running" || p.reviewIssue)
    throw Error("The plan must be approved before running.");
  const root = s.project;
  const stepContext = approvedContext(s, p);
  const previousRuns = experience(s, p);
  const history = () => readings(s.root, p.session);
  let limit = 0;
  const active = new Map<string, Promise<void>>();
  const deferredAnalysis = new Set<Task>();
  let localProbe: Promise<boolean> | undefined;
  const driftRetries = new Set<string>();
  const replayRecovery = new Set<string>();
  const say = (msg: string) => {
    event(p, msg);
    opts.notify?.(msg);
  };
  const channel = behaviourChannel(root, p, opts.ask, say);
  const ask = channel.ask;
  const diagnoses = new Diagnoses();
  const monitor = costMonitor(say);
  const save = () => persist(s, p);
  const local = new AbortController();
  const stop = AbortSignal.any([signal, local.signal]);
  const manager = environment(root, stop);
  const runSuite = suiteRunner(root, stop);
  const pool = new VerificationEnvironment(stop);
  const journeys = new LocalJourneys(pool);
  const runCases = isolatedRunner();
  const featureCases = featureCaseRunner(root, stop);
  function waitForTools(t: Task, reason: string) {
    t.previous = t.stage;
    t.failedAt = t.stage;
    t.stage = "blocked";
    t.waitingForTools = true;
    t.finding = reason;
  }
  const check = () => {
    stop.throwIfAborted();
    verifyContract(s, p);
  };

  let stopReason = "";
  const productDrafts = new Map<
    string,
    NonNullable<ReturnType<typeof productCheckDraft>> & { snapshot: string }
  >();
  const edits = new Map<string, number>();
  const compilerRedirects = new Set<string>();
  const repairs = new Map<
    Task,
    {
      revision: number;
      entry?: string;
      steps: NonNullable<Observation["journey"]>;
    }
  >();
  const tickets = new Map<
    Task,
    {
      snapshot: string;
      revision: number;
      repair: NonNullable<ReturnType<typeof localRepair>>;
    }
  >();
  const primaryKey = (t: Task) =>
    digest(
      JSON.stringify([
        t.suite?.check,
        t.clarification,
        t.tools,
        t.runnerSettings,
        t.approvedPermissions,
      ]),
    );
  const finalDraft = new FinalDraft();
  const dependentDrafts = new Map<string, FinalDraft>();
  const editStamps = new Map<
    FinalDraft,
    (files: string) => string | undefined
  >();
  const busyDrafts = () =>
    Number(finalDraft.busy) +
    [...dependentDrafts.values()].filter((d) => d.busy).length;
  // Keep the approved component sequence serial. Only the sole active
  // job may spend idle slots inside an isolated local script.
  function replaySlots(owner: Task, source: Task) {
    const access = source.readiness?.access;
    return (owner.origin === "integration" ||
      (owner === source &&
        owner.origin === "planned" &&
        !owner.manualBrowser &&
        !owner.permissions?.includes("external-network"))) &&
      active.size === 1 &&
      active.has(owner.id) &&
      p.mode === "autonomous" &&
      !opts.verify &&
      !opts.manual &&
      source.suite?.isolated &&
      localSuite(source) &&
      !source.services?.length &&
      !source.runnerSettings?.length &&
      access?.authorized &&
      access.requested?.includes("workspace-write") &&
      !access.pending?.length &&
      !access.missing.length &&
      !source.readiness?.missing.length
      ? Math.max(1, limit - busyDrafts())
      : 1;
  }
  function beginDraft(t: Task, draft = finalDraft) {
    const dependent = draft !== finalDraft;
    draft.start(stop, async (draftSignal) => {
      const readiness = await manager.inspect(t.tools ?? [], {
        pythonPath: t.readiness?.pythonPath,
        permissions: t.permissions,
        approvedPermissions: t.approvedPermissions,
        writes: [],
        services: t.services,
        plannedFiles: p.tasks.flatMap((x) => x.writes),
      });
      if (
        draftSignal.aborted ||
        (dependent
          ? !dependentCandidates(p).includes(t)
          : draftCandidate(p) !== t) ||
        !readiness.access?.authorized ||
        readiness.missing.length ||
        readiness.access.pending?.length ||
        readiness.access.missing.length
      )
        return;
      const task = { ...t, readiness };
      const setup = task.acceptance!.procedure!;
      const replay = setup.replayScripts ?? [];
      const files = scope(p, t);
      const preEdit = priorEvidence(
        root,
        p,
        files,
        t.id,
        // Predict the same bounded original-record selection without
        // treating unreviewed prerequisites as verified results.
        dependent
          ? linkedOriginalIds(
              t,
              t.depends.map((id) => ({ id })),
              "",
            )
          : [],
        true,
      );
      const key = draftStamp(root, p, task, replay, preEdit);
      if (!key) return;
      if (dependent)
        editStamps.set(draft, (files) =>
          draftStamp(root, p, { ...t, readiness }, replay, preEdit, files),
        );
      const sources = packet(root, files, 120000);
      const primary = task.suite!.check;
      const job = {
        draftOnly: true,
        procedureHints: originalSetupHints(p, task),
        task: {
          ...stepContext(task),
          preEdit,
          standaloneReplay: replaySource(p, t) || undefined,
        },
        verifiedCorrections: dependent
          ? verifiedCorrections(root, p, t)
          : undefined,
        sources,
        supplementFor: primary,
        sharedJourneys: task.journeys,
        isolateScenarios: true,
        runnerBindings: runnerBindings(
          nativeCheck(primary, task.tools),
          setup.setup,
          setup.setupCalls ?? [],
          sources,
        ),
        freshInventory: (!dependent && !!p.inventoryHash) || undefined,
        ...replayContext(task, replay),
      };
      say(
        dependent
          ? "Preparing " + t.id + " checks while prerequisites are reviewed"
          : "Drafting final checks while individual reviews continue",
      );
      const prepare = (missing?: string[]) =>
        usage.run(
          {
            root: s.root,
            session: p.session,
            task: t.id,
            revision: t.revision,
          },
          () =>
            ask(
              "verifier",
              structuredClone(
                missing ? { ...job, missingDraftLinks: missing } : job,
              ),
              draftSignal,
            ),
        );
      const check = await prepareFinal(
        prepare,
        () =>
          !dependent &&
          !draftSignal.aborted &&
          draftCandidate(p) === t &&
          p.tasks.filter((x) => t.depends.includes(x.id) && x.stage !== "done")
            .length >= 2 &&
          draftStamp(root, p, task, replay, preEdit) === key,
        (message) => say(t.id + " · " + message),
      ).catch((error) => {
        if (!draftSignal.aborted)
          say(
            t.id +
              " · Draft unavailable before execution · " +
              (error instanceof Error &&
              error.message.startsWith(
                "Missing or invalid verification locations:",
              )
                ? "missing verification links"
                : "generation failed"),
          );
        throw error;
      });
      const expanded = expandSetup(check, originalSetupHints(p, task));
      if (expanded !== check) event(p, t.id + " · Draft reused original setup");
      // Only inspect generated bytes here. All commands, authorization
      // checks, execution and verdicts still belong to the live task.
      const current = () =>
        !draftSignal.aborted &&
        draftStamp(root, p, task, replay, preEdit) === key;
      if (
        expanded?.caseIds?.length &&
        declaredScript(task, expanded) &&
        !expanded.permissions?.some(
          (k) =>
            !task.permissions?.includes(k) ||
            !task.approvedPermissions?.includes(k),
        ) &&
        expanded.script.length <= verificationScriptLimit &&
        !/__PLAN_(?:SHA256\(|HASH_)/.test(expanded.script) &&
        [...task.depends, ...(task.verifyAfter ?? [])].some((id) =>
          p.tasks.some((x) => x.id === id && x.stage !== "done"),
        ) &&
        current()
      ) {
        let requested = false;
        try {
          const checked = await usage.run(
            {
              root: s.root,
              session: p.session,
              task: t.id,
              revision: t.revision,
            },
            () =>
              preflight(
                root,
                task,
                expanded,
                draftSignal,
                async (role, data, signal) => {
                  if (requested || !current())
                    throw Error(
                      "Defer remaining preflight to live verification",
                    );
                  requested = true;
                  event(
                    p,
                    t.id +
                      " · Checking prepared script before prerequisite approval",
                  );
                  return ask(role, data, signal);
                },
                p,
                true,
                undefined,
                false,
                undefined,
                expanded === check,
              ),
          );
          if (current()) return { key, check: checked };
        } catch {
          draftSignal.throwIfAborted();
          // Preserve the original draft and all normal repair checks.
        }
      }
      return { key, check: expanded };
    });
  }
  function replayContext(t: Task, ids: string[]) {
    const aggregate =
      t.origin === "planned" &&
      !t.writes.length &&
      !!t.depends.length &&
      !!t.suite;
    return {
      prerequisiteReview: aggregate
        ? {
            primaryCommands: "controller",
            freshScript: ids.length > 1 ? ids : (ids[0] ?? null),
            candidateOwners: t.depends.filter((id) => !ids.includes(id)),
          }
        : undefined,
      freshComponents: ids.length
        ? ids.map((id) => ({
            id,
            linked: t.acceptance?.linkedCases?.flatMap((c, i) =>
              c.source.startsWith(id + ".") ? ["linked" + (i + 1)] : [],
            ),
          }))
        : undefined,
      remainingReplayOrder: t.acceptance?.procedure?.repeatCases?.length
        ? t.acceptance.procedure.repeatCases.slice(ids.length)
        : undefined,
    };
  }
  async function step(t: Task, batch?: ReturnType<typeof rendezvous>) {
    const stage = t.stage,
      version = t.revision;
    const label = (msg: string) => say(t.id + " · " + msg);
    const lastReview = p.evidence.findLast(
      (e) => e.id === t.id && e.diagnosis && e.revision >= version - 1,
    );
    const reviewDirection = () =>
      t.finding &&
      lastReview?.revision === version &&
      lastReview.snapshot === start
        ? lastReview.direction
        : undefined;
    const supporting: Support = [];
    const standaloneReplay = replaySource(p, t);
    const input = () => {
      const includeResults =
        stage === "review" ||
        stage === "manager" ||
        (stage === "verify" && t.verificationIssue);
      // A read-only integration can need a prerequisite's original examples
      // before it generates a check. Only send complete, current dependencies.
      const needOriginals =
        t.id !== "FINAL" &&
        (includeResults ||
          (stage === "verify" &&
            (!t.writes.length || !!t.baselineInputs?.length) &&
            !!t.acceptance?.procedure?.supplement));
      const request = [
        lastReview?.diagnosis,
        t.finding,
        ...(lastReview?.missingChecks ?? []).map((g) => g.observe),
      ].join(" ");
      const linked =
        includeResults ||
        (needOriginals && !t.writes.length && t.depends.length)
          ? linkedEvidence(
              root,
              p,
              t,
              t.verificationIssue === "evidence" ? request : "",
            )
          : undefined;
      const originalIds = needOriginals
        ? linkedOriginalIds(t, linked, request)
        : undefined;
      return {
        linkedEvidence: includeResults ? linked : undefined,
        verificationIssue: t.verificationIssue,
        ...(standaloneReplay ? { standaloneReplay: true } : {}),
        // Rejected output guides repairs but must never become part of the
        // proof of a script FINAL has to execute independently.
        partialEvidence:
          standaloneReplay && stage === "review"
            ? undefined
            : partialEvidence(
                root,
                p,
                t,
                start,
                stage === "review" ? supporting : undefined,
              ),
        recordedActivity: recordedActivity(p, t),
        preEdit:
          ["analyze", "verify", "review", "manager"].includes(stage) ||
          (stage === "edit" && t.finding)
            ? priorEvidence(
                root,
                p,
                scope(p, t),
                t.id,
                originalIds,
                stage === "verify" && !!t.acceptance?.procedure?.supplement,
              )
            : undefined,
        reviewDirection: ["edit", "analyze", "manager"].includes(stage)
          ? reviewDirection()
          : undefined,
        previousFinding:
          t.finding &&
          lastReview?.diagnosis &&
          !t.finding.includes(lastReview.diagnosis)
            ? lastReview.diagnosis.slice(0, 800)
            : undefined,
        ...stepContext(t),
        specialistDirection:
          t.direction?.snapshot === start ? t.direction.answer : undefined,
      };
    };
    const transfer =
      t.writes.length > 0 &&
      (!!t.integration ||
        integrationWork({ prerequisites: t.depends, tools: t.tools }));
    const inspect = (tools: string[]) =>
      manager.inspect(tools, {
        pythonPath: t.readiness?.pythonPath,
        manualBrowser: t.manualBrowser,
        previewEntry: t.previewEntry,
        services: t.services,
        permissions: t.permissions,
        approvedPermissions: t.approvedPermissions ?? [],
        writes: stage === "verify" ? [] : t.writes,
        plannedFiles: p.tasks.flatMap((x) => x.writes),
      });
    if (stage === "verify" && !t.readiness) delete t.check;
    if (stage === "verify" && t.origin !== "integration") {
      t.imported = imports(root, paths(t));
    }
    const before = new Map<string, string | null>();
    let start = signature(
      root,
      scope(p, t),
      undefined,
      stage === "verify" ? before : undefined,
    );
    if (stage === "verify" && t.origin !== "integration") t.snapshot = start;
    const { prior, fix, direct } = correctionContext(p, t);
    const incremental = !!prior && candidate(p, t, direct?.report);
    function recordDirection(result: any, entry?: Project["evidence"][number]) {
      if (!entry || !result.direction) return;
      const clean = JSON.parse(
        redact(JSON.stringify(result.direction), t.services ?? []),
      );
      entry.direction = checkDirection(clean);
      if (
        result.failure === "verification" &&
        result.approved === false &&
        !result.uncertain &&
        entry.snapshot === start &&
        !entry.observation.ok
      )
        channel.publish(t, entry.direction);
      return entry.direction;
    }
    function prepareRepair(result: any) {
      if (directVerificationFix(p, t, start, result)) {
        label("Reviewer correction → verifier · rerunning all checks");
        return;
      }
      const steps = repairProcedure(
        t,
        result.failure,
        result.repair?.replayCoversFix,
      );
      if (steps)
        repairs.set(t, { revision: version, entry: t.previewEntry, steps });
      if (result.failure !== "product" || t.stage !== "edit") return;
      const repair = localRepair(root, t, result);
      if (repair) {
        (t.tickets ??= []).push({
          snapshot: start,
          revision: version,
          repair,
          status: "open",
          verify: t.integration?.combined ?? t.action,
        });
        tickets.set(t, { snapshot: start, revision: version, repair });
        label(
          repair.replacement
            ? "Local correction · exact ticket ready"
            : "Local correction · sending the reviewed change directly to the editor",
        );
      } else {
        label("Complex correction · checking the affected code again");
        if (t.origin === "planned" && result.repair) t.stage = "analyze";
      }
    }
    function fresh() {
      check();
      if (version !== t.revision || stage !== t.stage) return false;
      if (start !== signature(root, scope(p, t))) {
        invalidate(p, [t.id], say);
        label("Files changed while working. Discarding stale result.");
        return false;
      }
      return true;
    }
    // Controller-owned gaps cannot be repaired by editing a supplement.
    // Retry once per affected source in this run, never grant new access.
    function recoverReplay(
      id: string,
      why: string,
      source: boolean | "environment" = false,
    ) {
      const key = JSON.stringify([t.id, id, !!source]);
      const reason = "Controller replay · " + id + " · " + why;
      if (replayRecovery.has(key)) {
        block(
          t,
          reason +
            ". Check the reviewed script, replay size and approved environment before resuming.",
        );
        return;
      }
      replayRecovery.add(key);
      label(reason + " · rechecking " + (source ? id : t.id));
      if (source) {
        const owner = p.tasks.find((x) => x.id === id)!;
        delete owner.approvedSupplement;
        const unchanged =
          source !== "environment" &&
          owner.snapshot &&
          signature(root, scope(p, owner)) === owner.snapshot;
        invalidate(
          p,
          [id],
          say,
          unchanged ? { evidenceOnly: true } : undefined,
        );
      }
      delete t.observation;
      t.stage = "verify";
    }
    const call = async (role: Role, data: object) => {
      label(
        role === "manager"
          ? "Manager investigating " + (t.failedAt ?? "a blocker")
          : role,
      );
      return batch ? batch.call(t.id, role, data) : ask(role, data, stop);
    };
    try {
      check();
      // Planning checks run before approval. Re-evaluate the exact granted
      // scope before sharing a stale "unauthorized" snapshot with an agent.
      if (
        (stage === "analyze" || stage === "manager") &&
        t.approvedPermissions?.length &&
        !t.readiness?.access?.authorized
      ) {
        const current = await inspect(t.tools ?? []);
        if (!fresh()) return;
        t.readiness = current;
      }
      // Also handle a resumed successful execution whose manager was
      // previously asked to solve a controller-owned evidence gap.
      if (
        (stage === "review" || stage === "manager") &&
        (t.origin === "integration" ||
          t.acceptance?.procedure?.replayScripts?.length) &&
        t.observation?.ok &&
        t.snapshot === start
      ) {
        const required = replayPrefix(p, t);
        if (
          replayReferences(t.supplement).some((id) => !required.includes(id))
        ) {
          recoverReplay(t.id, "missing preservation replay before review");
          return;
        }
        if (required.length) {
          const expected = finalComponents(root, p, t);
          const missing = required.find((id, i) => expected[i]?.id !== id);
          if (missing) {
            recoverReplay(
              missing,
              "replay eligibility changed before review",
              true,
            );
            return;
          }
          const record = p.evidence.findLast((e) => e.id === t.id);
          if (
            !record ||
            record.revision !== t.revision ||
            record.snapshot !== start ||
            !sameReplay(expected, record.components)
          ) {
            recoverReplay(t.id, "missing or stale ordered execution records");
            return;
          }
        }
      }
      if (stage === "manager") {
        if (++t.escalations > 3) {
          block(t, "Escalation limit. " + t.finding);
          return;
        }
        const rows = history();
        const previousDirections =
          t.previousDirections?.filter((d) => d.revision === version) ?? [];
        const repeats = repeatedWork(t, rows);
        const strategy = t.failedAt === "verify" ? t.repairStrategy : undefined;
        const request = {
          availableVerificationRepairs: t.verificationIssue
            ? availableRepair(t, lastReview, repairTemplate(p, t, start))
            : undefined,
          changeStrategy: strategy?.approach
            ? {
                failures: strategy.failures,
                requiredApproach: strategy.approach,
              }
            : undefined,
          repeatedWork: repeats.length ? repeats : undefined,
          previousDirections: previousDirections.length
            ? previousDirections
            : undefined,
          retryAlert: t.retryAlert,
          task: input(),
          primaryFailed: !!lastReview?.primaryKey,
          costsByRole: managerCosts(rows),
          failedAt: t.failedAt,
          issue: t.finding,
          files: files(root).slice(0, 1500),
          graph: p.tasks.map(
            ({ id, title, depends, verifyAfter, stage, writes }) => ({
              verifyAfter,
              id,
              title,
              depends,
              stage,
              writes,
            }),
          ),
        };
        let decision: Awaited<ReturnType<typeof call>>;
        try {
          decision = await call("manager", request);
        } catch (error) {
          stop.throwIfAborted();
          if (!(error instanceof Error) || error.message !== "Codex timed out")
            throw error;
          if (!fresh()) return;
          // One short retry in this escalation. Without the full graph the
          // manager may only retry the blocked stage or ask for a decision.
          const issue = t.finding ?? "";
          label("Manager timed out · retrying with the unresolved issue only");
          decision = await call("manager", {
            timeoutRecovery: true,
            failedAt: t.failedAt,
            issue:
              issue.length > 1800
                ? issue.slice(0, 900) + " … " + issue.slice(-900)
                : issue,
            task: {
              id: t.id,
              origin: t.origin,
              title: t.title,
              action: t.action,
              expected: t.expected,
              verificationIssue: t.verificationIssue,
              approvedPermissions: t.approvedPermissions,
              tools: t.tools,
              failures: t.failures,
              escalations: t.escalations,
            },
            primaryFailed: request.primaryFailed,
            missingChecks: lastReview?.missingChecks?.slice(0, 4),
            previousDirections: previousDirections.slice(-1),
            availableVerificationRepairs: request.availableVerificationRepairs,
            changeStrategy: request.changeStrategy,
          });
          if (!["retry", "ask"].includes(decision?.action))
            throw Error("Focused recovery cannot change the approved plan");
        }
        if (!fresh()) return;
        // Reuse a pending approved writer as an edit barrier. This never
        // changes its assignment, approval, or requirement verdict.
        const writer = p.tasks.find((x) => x.id === decision.target);
        if (
          t.verificationIssue &&
          decision.action === "reuse" &&
          writer &&
          writer !== t &&
          awaitingEdit(writer)
        ) {
          if (!decision.reason?.trim())
            throw Error("Manager supplied no rationale");
          linkVerification(p.tasks, t, writer);
          delete t.retryAlert;
          t.stage = "verify";
          delete t.check;
          label(
            "Waiting for the approved edit to " +
              writer.id +
              " before verification",
          );
          return;
        }
        // A request to supply observations cannot authorize changing the
        // product or invalidating an already reviewed dependency.
        if (
          t.verificationIssue &&
          ["correct", "insert", "reuse", "inspect"].includes(decision.action)
        ) {
          decision = {
            action: "retry",
            reason:
              "Verification only. Keep the approved dependencies unchanged. " +
              t.finding,
          };
          t.failedAt = "verify";
        }
        if (
          decision.action === "retry" &&
          t.verificationIssue &&
          lastReview?.primaryKey === primaryKey(t) &&
          lastReview.snapshot === start &&
          lastReview.revision === version &&
          p.evidence.filter(
            (e) =>
              e.id === t.id &&
              e.primaryKey === lastReview.primaryKey &&
              e.revision === version &&
              e.snapshot === start &&
              e.check.script === lastReview.check.script,
          ).length >= 2
        ) {
          block(
            t,
            "The fixed command failed twice before the supplement could run. Check the command or its prerequisite. " +
              lastReview.diagnosis,
          );
          return;
        }
        if (strategy?.approach && decision.action === "retry") {
          if (strategy.failures >= 6) {
            block(
              t,
              "Repeated verification strategies exhausted. " + t.finding,
            );
            return;
          }
          decision = {
            ...decision,
            reason: strategy.approach + " " + decision.reason,
          };
        }
        manage(s, p, t, decision);
        t.previousDirections = [
          ...previousDirections,
          {
            revision: version,
            action: decision.action,
            reason: redact(decision.reason, t.services ?? []).slice(0, 500),
          },
        ].slice(-3);
        delete t.retryAlert;
        label(
          "Manager → " +
            decision.action +
            " · " +
            decision.reason.replace(/\s+/g, " ").slice(0, 200),
        );
        return;
      }
      if (stage === "analyze") {
        if (
          !t.writes.length &&
          !t.finding &&
          (t.suite ||
            t.tools?.includes("inventory") ||
            // Required setup calls bind a standalone check to the approved
            // script runtime. A browser tool cannot execute that contract.
            (t.origin === "planned" &&
              t.acceptance?.procedure?.setupCalls?.length &&
              allowsSetupCalls(t.acceptance.procedure, t)))
        ) {
          t.stage = "verify";
          label("Using the approved verification procedure");
          return;
        }
        if (isolatedCreation(root, t)) {
          label("Using reviewed instructions for a new independent file");
          t.stage = "edit";
          return;
        }
        const planned = readyBrief(root, p, t, start);
        if (planned) {
          t.fromMap = true;
          t.integrationBrief = planned;
          t.stage = "edit";
          label(
            "Using the verified component knowledge map and reviewed contract",
          );
          return;
        }
        delete t.fromMap;
        if (transfer)
          label("Preparing integration instructions from current files");
        const inspected = paths(t);
        const awaiting = p.tasks
          .filter((x) => t.depends.includes(x.id) && x.stage !== "done")
          .map((x) => x.id);
        const canVerifyExisting =
          transfer &&
          !awaiting.length &&
          !t.finding &&
          !t.changes?.length &&
          !!t.suite?.isolated &&
          localSuite(t) &&
          t.writes.every((path) =>
            p.tasks.some(
              (x) =>
                t.depends.includes(x.id) &&
                x.stage === "done" &&
                x.changes?.includes(path),
            ),
          );
        const info = await call("analyst", {
          canVerifyExisting: canVerifyExisting || undefined,
          awaiting,
          task: input(),
          inventory: files(root).slice(0, 2000),
          sources: packet(root, paths(t)),
        });
        if (!fresh()) return;
        // An early read is optional. If the handoff needs a pending
        // verdict, wait for the real prerequisite before escalating.
        if (
          awaiting.length &&
          transfer &&
          (info.missing?.trim() || !info.brief?.steps?.length)
        ) {
          deferredAnalysis.add(t);
          label(
            "Waiting for prerequisite approval before completing the handoff",
          );
          return;
        }
        if (info.missing?.trim()) {
          route(t, stage, info.missing);
          return;
        }
        packet(root, info.files);
        t.reads = [...new Set([...t.reads, ...info.files])];
        // fresh() above checked the original inputs. Adding an unchanged
        // reference changes the path set, not the files. Watch the expanded
        // set across the next await, without repeating a valid analysis.
        start = signature(root, scope(p, t));
        t.analysis = info.assessment;
        if (
          t.reads.some((path) => !inspected.includes(path)) &&
          (transfer || info.question?.trim())
        )
          return;
        if (
          info.question?.trim() &&
          !(
            t.direction?.snapshot === start &&
            t.direction.question === info.question
          )
        ) {
          const prepared = input();
          const answer = await call("architect", {
            question: info.question,
            assessment: info.assessment,
            requirement: prepared.outcome,
            expected: t.expected,
            instructions: t.instructions,
            integration: t.integration,
            rebindReason: t.rebindReason,
            decisions: prepared.notes,
            knowledge: prepared.knowledge,
            sources: excerpts(packet(root, inspected), info.references ?? []),
          });
          if (!fresh()) return;
          if (
            answer.unresolved?.trim() ||
            !answer.decision?.trim() ||
            !answer.reason?.trim()
          ) {
            route(
              t,
              stage,
              answer.unresolved ||
                "Specialist could not resolve the technical question",
            );
            return;
          }
          t.direction = {
            snapshot: start,
            question: info.question,
            answer: answer.decision + " — " + answer.reason,
          };
          label("Received specialist direction for the open question");
        }

        const verifyExisting =
          canVerifyExisting &&
          info.verifyExisting === true &&
          !info.question?.trim() &&
          info.assessment?.trim() &&
          Array.isArray(info.brief?.steps) &&
          !info.brief.steps.length &&
          info.brief.interfaces?.trim() &&
          info.brief.preserve?.trim() &&
          info.brief.checks?.trim();
        if (verifyExisting) {
          delete t.integrationBrief;
          label(
            "Checking the prerequisite’s changes against this outcome before editing",
          );
        } else if (transfer) {
          const b: NonNullable<Task["integrationBrief"]> = info.brief;
          validateIntegrationBrief(t, b);
          t.integrationBrief = { ...b, snapshot: start };
        }
        t.services = mergeServices(t.services, info.services);
        // The approved suite owns the invocation. Analysis can discover a
        // service, but speculative alternative test runners need no grants.
        if (!t.suite && !t.tools?.includes("inventory")) {
          t.permissions = required(t.permissions, info.permissions);
          t.tools = needs(
            t.tools,
            inventoryTools(info.tools).filter(
              (n) => !n.startsWith("pyroot:") && n !== "inventory",
            ),
            webTask(t.writes, t) ? ["browser"] : [],
          );
          if (t.manualBrowser) t.tools = t.tools.filter((n) => n !== "browser");
        }
        t.readiness = await inspect(t.tools ?? []);
        if (!fresh()) return;
        t.stage = t.writes.length && !verifyExisting ? "edit" : "verify";
        return;
      }
      if (stage === "edit") {
        const savedTicket = t.tickets?.findLast((x) => x.status === "open");
        const ticket = tickets.get(t) ?? savedTicket;
        tickets.delete(t);
        const fix =
          ticket?.snapshot === start && ticket.revision === version
            ? ticket.repair
            : undefined;
        if (savedTicket && !fix) savedTicket.status = "superseded";
        if (
          (ticket && !fix) ||
          (transfer && !fix && t.integrationBrief?.snapshot !== start)
        ) {
          t.stage = "analyze";
          delete t.integrationBrief;
          label("Refreshing integration instructions for current files");
          return;
        }
        if (
          t.standalone &&
          !t.analysis &&
          !t.finding &&
          !isolatedCreation(root, t)
        ) {
          t.standalone = false;
          t.stage = "analyze";
          return;
        }
        t.readiness = await inspect(t.tools ?? []);
        if (!fresh()) return;
        if (t.readiness.access?.missing.length || t.readiness.missing.length) {
          waitForTools(t, describe(t.readiness));
          return;
        }
        if ((edits.get(t.id) || 0) >= 6) {
          block(
            t,
            "Repeated edits in this run. Check for conflicting requirements before continuing.",
          );
          return;
        }
        if (
          !opts.verify &&
          !t.originalLayout &&
          !t.changes?.length &&
          t.readiness.browser
        ) {
          const baseline = await captureLayout(
            root,
            t.readiness,
            t.writes,
            stop,
          ).catch(() => {
            stop.throwIfAborted();
            label("Could not measure the initial layout");
          });
          if (!fresh()) return;
          if (baseline) t.originalLayout = redact(baseline, t.services ?? []);
        }
        if (transfer && !fix)
          label(
            "Passing reviewed requirements and integration instructions to editor",
          );
        const rows = history();
        const policy = adapt(
          [...previousRuns, ...samples(rows, p.tasks)],
          rows,
          t,
        );
        const editInput = fix
          ? {
              task: {
                id: t.id,
                title: t.title,
                writes: [fix.path],
                acceptance: t.acceptance,
                expected: t.expected,
                correction: fix.correction,
                reviewDirection: reviewDirection(),
              },
              directRepair: fix,
              sources: editorSources(root, [fix.path], [fix], true),
            }
          : {
              task: input(),
              preserveOriginal: !t.finding ? editorOriginal(p, t) : undefined,
              integrationBrief: transfer ? t.integrationBrief : undefined,
              priorComputedStyles: t.originalLayout,
              sources:
                transfer && t.integrationBrief
                  ? t.fromMap || policy.repeated
                    ? packet(root, t.writes, 120000)
                    : editorSources(
                        root,
                        t.writes,
                        t.integrationBrief.steps,
                        false,
                        policy.fullBytes,
                      )
                  : packet(root, paths(t)),
            };
        const quote =
          fix && !fix.replacement
            ? editorQuote(JSON.stringify(editInput))
            : undefined;
        if (quote)
          label(
            "Local edit estimate · Luna $" +
              quote.luna.toFixed(5) +
              " · Astra $" +
              quote.astra.toFixed(5),
          );
        if (fix?.replacement)
          label("Applying the reviewed exact replacement ticket");
        let result = fix?.replacement
          ? {
              status: "edited",
              edits: [
                { path: fix.path, before: fix.anchor, after: fix.replacement },
              ],
            }
          : await call("implementer", {
              retryPressure: policy.repeated || policy.pressure,
              ...editInput,
              editorQuote: quote,
            });
        if (!fresh()) return;
        // A missing excerpt is a handoff issue. Supply only the assigned
        // write set once, without re-planning or widening permissions.
        if (
          !fix &&
          transfer &&
          result.status === "blocked" &&
          editInput.sources.some((s) => "partial" in s && s.partial)
        ) {
          label("Retrying the editor with complete assigned files");
          result = await call("implementer", {
            ...editInput,
            sources: packet(root, t.writes, 120000),
            previousBlocker: result.reason,
          });
          if (!fresh()) return;
        }
        if (
          fix &&
          (result.status !== "edited" ||
            result.edits?.length !== 1 ||
            result.edits[0].path !== fix.path ||
            result.edits[0].before !== fix.anchor ||
            result.edits[0].after === fix.anchor)
        ) {
          t.stage = "analyze";
          if (savedTicket) savedTicket.status = "superseded";
          label("Correction needs further investigation");
          return;
        }
        if (result.status === "alreadyWorks") {
          t.stage = "verify";
          return;
        }
        if (result.status === "blocked" && t.fromMap) {
          delete t.fromMap;
          delete t.planKey;
          t.finding = result.reason;
          t.stage = "analyze";
          label("Investigating the missing integration detail");
          return;
        }
        if (result.status !== "edited") {
          route(t, stage, result.reason);
          return;
        }
        const draft = productCheckDraft(p, t, start);
        const originalTree = editStamps.size ? fingerprint(root) : undefined;
        const beforeEdit = Array.from(editStamps, ([item, stamp]) => ({
          item,
          stamp,
          before: originalTree && stamp(originalTree),
        }));
        const applyBatch = () =>
          applyEdits(root, t.writes, result.edits, join(p.dir, "backups"));
        let changed: string[];
        try {
          changed = applyBatch();
        } catch (error) {
          if (fix || !(error instanceof EditMatchError)) throw error;
          if (!fresh()) return;
          label("Retrying unmatched replacement against unchanged files");
          result = await call("implementer", {
            ...editInput,
            sources: packet(root, t.writes, 120000),
            previousBlocker:
              error.message +
              ". No edits were applied. Return the entire batch again. Copy unique, non-overlapping before strings verbatim from current sources, in application order.",
          });
          if (!fresh()) return;
          if (result.status !== "edited") {
            route(t, stage, result.reason || error.message);
            return;
          }
          changed = applyBatch();
        }
        if (!changed.length) throw Error("Empty edit");
        if (fix && savedTicket) savedTicket.status = "applied";
        edits.set(t.id, (edits.get(t.id) || 0) + 1);
        t.patches = result.edits.map(
          (e: { path: string; before: string; after: string }) => ({
            path: e.path,
            before: e.before.slice(0, 6000),
            after: e.after.slice(0, 6000),
          }),
        );
        t.changes = [...new Set([...(t.changes || []), ...changed])];
        t.imported = imports(root, paths(t));
        label("Updated " + changed.join(", "));
        const direct = p.tasks.filter(
          (x) => x === t || watched(x).some((path) => changed.includes(path)),
        );
        invalidate(
          p,
          direct.map((x) => x.id),
          say,
          t.id,
        );
        t.snapshot = signature(root, scope(p, t));
        const updatedTree = originalTree && fingerprint(root);
        for (const { item, stamp, before } of beforeEdit)
          item.recordEdit(before, updatedTree && stamp(updatedTree), changed);
        if (draft && t.snapshot !== start)
          productDrafts.set(t.id, { ...draft, snapshot: t.snapshot });
        t.stage = "verify";
        return;
      }
      if (stage === "verify") {
        const browser =
          webTask(t.writes, t) ||
          (!t.suite &&
            t.origin === "integration" &&
            p.tasks.some((x) => x.tools?.includes("browser")));
        t.tools = needs(t.tools, browser ? ["browser"] : []);
        const viaTools =
          !t.manualBrowser &&
          t.tools.some((n) => n === "browser" || n.startsWith("mcp:"));
        if (t.manualBrowser) t.tools = t.tools.filter((n) => n !== "browser");
        t.readiness = await inspect(t.tools);
        if (!fresh()) return;
        if (t.readiness.missing.length || t.readiness.access?.missing.length) {
          waitForTools(t, describe(t.readiness));
          return;
        }
        // Upgrade lazily. A completed check may reopen after a later edit.
        // Never reinterpret an old approval until current access is confirmed.
        if (
          !opts.verify &&
          viaTools &&
          !opts.manual &&
          t.readiness.access?.authorized &&
          canUpgrade(p, t) &&
          (await (localProbe ??= fileCapability(stop)))
        ) {
          if (!fresh()) return;
          t.localJourney = true;
          say(t.id + " · Updated approved local browser check");
        }
        // Older saved sessions only measured styles. Recover coordinates
        // only for an unambiguous single-file baseline with matching styles.
        if (
          !opts.verify &&
          viaTools &&
          t.originalLayout &&
          !t.originalLayout.includes('"positions":')
        ) {
          try {
            const entry = t.readiness.previewEntry ?? "index.html";
            const dir = join(p.dir, "backups");
            const originals = readdirSync(dir)
              .filter((name) => name.endsWith(".json"))
              .flatMap((name) =>
                JSON.parse(readFileSync(join(dir, name), "utf8")).filter(
                  ([path]: [string]) => path === entry,
                ),
              );
            const html = originals.length === 1 && originals[0][1].original;
            if (
              typeof html === "string" &&
              !/<(?:script[^>]+src|link)\b/i.test(html)
            ) {
              const measured = await captureLayout(
                root,
                t.readiness,
                t.writes,
                stop,
                html,
              );
              if (measured) {
                const { positions, ...styles } = JSON.parse(measured);
                if (JSON.stringify(styles) === t.originalLayout)
                  t.originalLayout = redact(measured, t.services ?? []);
              }
            }
          } catch {
            stop.throwIfAborted();
            label("Original positions unavailable");
          }
          if (!fresh()) return;
        }
        const manual =
          t.manualBrowser && opts.manual?.id === t.id ? opts.manual : undefined;
        if (t.manualBrowser && (!manual || manual.snapshot !== start)) {
          t.stage = "blocked";
          t.waitingManual = true;
          t.snapshot = start;
          t.finding =
            (manual ? "Files changed. Repeat this check. " : "") +
            "Manual check — " +
            t.action +
            (t.acceptance
              ? " Also check " + JSON.stringify(t.acceptance)
              : "") +
            " Expected — " +
            t.expected +
            " Report browser, viewport, input and actual result using “manual result " +
            t.id +
            " pass <observations>” or “manual result " +
            t.id +
            " fail <observations>”.";
          return;
        }
        const plannedExtra =
          t.suite &&
          t.acceptance?.procedure?.supplement &&
          !viaTools &&
          !manual;
        delete t.supplement;
        if (t.suite && (plannedExtra || (!t.check && !t.finding && !fix)))
          t.check = structuredClone(t.suite.check);
        if (prior && !viaTools && !manual && !t.check)
          t.check = structuredClone(prior.check);
        const inventory = t.tools.includes("inventory");
        const repairStandalone = async () => {
          const priorCheck = standaloneRepair(p, t, start);
          if (!priorCheck) return;
          const { base, direction, missingChecks } = priorCheck;
          let repairFeedback: string | undefined;
          for (let attempt = 0; attempt < 2; attempt++) {
            const answer = await call("verifier", {
              task: { ...input(), correction: t.finding },
              sources: packet(root, scope(p, t), 120000),
              focusedRepair: true,
              repairFeedback,
              repairTemplate: structuredClone(base),
              direction,
              missingChecks,
            });
            if (!fresh()) return base; // outer freshness gate discards the attempt
            try {
              if (
                Object.keys(answer).some(
                  (k) => k !== "edits" && k !== "repairFeedback",
                )
              )
                throw Error("Expected edits only");
              const updated = patchProcedure(base, answer.edits);
              guardRepair(base, updated, direction.category === "setup");
              followMovedLabels(
                base,
                updated,
                direction.category === "coverage"
                  ? [
                      ...(missingChecks ?? []).map((gap) => gap.key),
                      direction.target.replace(/^(?:script\.)?bindings\./, ""),
                    ]
                  : [],
              );
              if (standaloneStamp(p, t, updated)) return updated;
            } catch (error) {
              // A rejected numbered proposal is never a new edit base.
              if (
                attempt === 0 &&
                (answer.repairFeedback ||
                  (base.script.length >= 4000 && answer.edits?.length))
              ) {
                repairFeedback = answer.repairFeedback || String(error);
                label(
                  "Retrying the rejected verification edit against the original script",
                );
                continue;
              }
            }
            break;
          }
          label("Requesting a full verification check after an unusable edit");
        };
        let checkScript: Check = inventory
          ? {
              runtime: "inventory",
              script: "Compare indexed files with approved writes",
            }
          : manual
            ? { runtime: "manual", script: t.action + " — " + t.expected }
            : viaTools
              ? {
                  runtime: "codex",
                  script:
                    t.action +
                    " — " +
                    t.expected +
                    " via " +
                    describe(t.readiness),
                }
              : ((t.check?.runtime !== "codex" ? t.check : undefined) ??
                (await repairStandalone()) ??
                (await call("verifier", {
                  procedureHints:
                    t.origin === "integration" ||
                    t.verificationIssue ||
                    (t.feature &&
                      !t.suite &&
                      !t.depends.length &&
                      !p.baseline?.[t.id]?.exampleScript)
                      ? procedureHints(root, p, t)
                      : undefined,
                  setupExample:
                    p.baseline?.[t.id]?.status === "observed" &&
                    !fix &&
                    !t.acceptance?.procedure?.setupCalls?.length
                      ? p.baseline[t.id].exampleScript
                      : undefined,
                  task: input(),
                  sources: packet(root, scope(p, t), 120000),
                })));
        if (!fresh()) return;
        if (
          !plannedExtra &&
          t.verificationIssue === "evidence" &&
          t.origin !== "integration" &&
          !viaTools &&
          !manual &&
          !inventory
        ) {
          const repeated = (check: Check) =>
            p.evidence.findLast(
              (e) =>
                e.id === t.id &&
                e.snapshot === start &&
                e.revision === version &&
                e.coverageGap &&
                e.missingChecks?.length &&
                e.observation.ok &&
                e.check.runtime === check?.runtime &&
                e.check.script.trim() === check?.script?.trim(),
            );
          const gap = repeated(checkScript);
          if (gap) {
            label(
              "Duplicate procedure would miss the same observations · requesting a targeted check",
            );
            checkScript = await call("verifier", {
              task: input(),
              sources: packet(root, scope(p, t), 120000),
              issue:
                "This procedure already ran without showing the requested observations. Supply a different check for the gap.",
              missingChecks: gap.missingChecks,
              repeatedProcedure: redact(
                gap.check.script,
                t.services ?? [],
              ).slice(0, 600),
            });
            if (!fresh()) return;
            if (repeated(checkScript)) {
              classifyFailure(
                t,
                "evidence",
                "The same procedure cannot show the missing observations. " +
                  JSON.stringify(gap.missingChecks),
              );
              return;
            }
          }
        }
        // A runtime flag isn't a program. Use a single shared verifier retry
        // for the malformed members, without executing or diagnosing each.
        if (
          !manual &&
          !viaTools &&
          (!checkScript?.script?.trim() ||
            /^(?:(?:node|python3?)\s+)?(?:-e|-c|--eval)$/i.test(
              checkScript.script.trim(),
            ))
        ) {
          classifyFailure(
            t,
            "verification",
            "Provide complete executable test source for the selected runtime. A missing script or interpreter flag cannot run a check. The controller supplies the invocation.",
          );
          if (t.failures === 1)
            t.retryKey = "missing-script-" + checkScript?.runtime;
          label("Rejected an empty test or interpreter flag before execution");
          return;
        }
        if (
          !(
            inventory
              ? ["inventory"]
              : manual
                ? ["manual"]
                : viaTools
                  ? ["codex"]
                  : ["node", "python", "command"]
          ).includes(checkScript.runtime) ||
          !checkScript.script?.trim()
        )
          throw Error("Missing runnable acceptance check.");
        // A script beginning with an unconditional literal exception never
        // reaches a product check. Do not spend a reviewer call diagnosing it.
        if (
          !manual &&
          !viaTools &&
          /^\s*(?:throw\s+(?:new\s+)?(?:Error|TypeError)|raise\s+(?:Exception|RuntimeError|ValueError))\s*\(\s*['"]/.test(
            checkScript.script,
          )
        ) {
          classifyFailure(
            t,
            "verification",
            "The script immediately raises an exception. Write a runnable behavioral check. You only author the script. The controller runs it separately. If a prerequisite is missing, identify it. Returned script: " +
              checkScript.script.slice(0, 350),
          );
          if (t.failures === 1)
            t.retryKey = "unconditional-exception-" + checkScript.runtime;
          label("Rejected a script that stops before checking the product");
          return;
        }
        if (
          t.failures &&
          p.evidence.some(
            (e) =>
              e.id === t.id &&
              e.snapshot === start &&
              e.revision === version &&
              e.observation.exit === 124 &&
              e.check.runtime === checkScript.runtime &&
              e.check.script.trim() === checkScript.script.trim(),
          )
        ) {
          route(
            t,
            "verify",
            "Unchanged timed-out script. Require an alternative check with equivalent assertions.",
          );
          return;
        }
        t.check = checkScript;
        if (!inventory && !manual && !viaTools) {
          t.permissions = required(t.permissions, checkScript.permissions);
          const command = nativeCheck(checkScript, t.tools);
          t.readiness = await inspect(
            needs(t.tools, command ? [] : [checkScript.runtime]),
          );
          if (!fresh()) return;
          if (
            t.readiness.missing.length ||
            t.readiness.access?.missing.length
          ) {
            waitForTools(t, describe(t.readiness));
            return;
          }
        }
        // A setup constraint belongs to generated code only. Never patch
        // the approved command, a browser walk or an inventory operation.
        if (
          !t.suite &&
          !inventory &&
          !manual &&
          !viaTools &&
          (t.acceptance?.procedure?.setupCalls?.length ||
            (checkScript.runtime === "python" &&
              (customAsgi(checkScript.script) ||
                /\bnode\b|\bdef\s+\w+\s*\(/.test(checkScript.script))) ||
            checkScript.runtime === "node")
        ) {
          try {
            if (
              !declaredScript(t, checkScript) &&
              (checkScript.runtime !== "node" ||
                t.acceptance?.procedure?.setupCalls?.length)
            )
              throw Error(
                "Use a declared Python or Node script for the required setup calls.",
              );
            checkScript = await preflight(
              root,
              t,
              checkScript,
              stop,
              ask,
              p,
              true,
            );
            if (!fresh()) return;
            t.check = checkScript;
          } catch (error) {
            if (!fresh()) return;
            classifyFailure(
              t,
              "verification",
              "Setup preparation failed: " + String(error).slice(0, 480),
            );
            return;
          }
        }
        const components: ReturnType<typeof finalComponents> = [];
        const executedComponents = new Map<string, Observation["storage"]>();

        // A writer's approved suite often builds the product. Let it fail
        // before asking a model to design a supplemental check. Retain the
        // actual result only for this step, under the same workspace stamp.
        const primary = () =>
          runSuite(
            t,
            checkScript,
            (c) =>
              opts.verify
                ? opts.verify(root, c, stop)
                : execute(root, c, stop, t.readiness!.access, t.tools),
            label,
          );
        const earlyStamp =
          plannedExtra &&
          !fix &&
          !inventory &&
          t.origin === "planned" &&
          t.changes?.length &&
          !t.verificationIssue &&
          !t.escalations &&
          t.suite?.isolated &&
          localSuite(t) &&
          checkScript.runtime === "command" &&
          t.readiness.access?.authorized &&
          !t.readiness.access.pending?.length
            ? fingerprint(root)
            : undefined;
        let early: Observation | undefined;
        if (earlyStamp) {
          label("Running approved project checks before designing extra tests");
          early = await primary();
          if (!fresh()) return;
          if (fingerprint(root) !== earlyStamp) early = undefined;
        }
        const failedEarly =
          early && (!early.ok || early.exit !== 0 || !early.output.trim());
        // The approved commands and fresh component runs may cover the
        // entire read-only task. No generated tail is necessary in that case.
        const requiredReplays =
          !failedEarly &&
          (plannedExtra ||
            (t.origin === "planned" && t.suite && !manual && !viaTools))
            ? replayPrefix(p, t)
            : [];
        if (requiredReplays.length) {
          for (const component of finalComponents(root, p, t)) {
            const x = component.source;
            const ready = await manager.inspect(x.tools ?? [], {
              pythonPath: x.readiness?.pythonPath,
              permissions: x.permissions,
              approvedPermissions: x.approvedPermissions ?? [],
              writes: [],
              services: x.services,
              plannedFiles: p.tasks.flatMap((x) => x.writes),
            });
            if (!fresh()) return;
            if (JSON.stringify(ready) !== JSON.stringify(x.readiness)) {
              recoverReplay(
                x.id,
                "verification environment changed",
                "environment",
              );
              return;
            }
            components.push(component);
          }
        }
        const missing = requiredReplays.find(
          (id, i) => components[i]?.id !== id,
        );
        if (missing) {
          recoverReplay(
            missing,
            "saved check no longer matches approved replay inputs",
            true,
          );
          return;
        }
        if (plannedExtra && !failedEarly) {
          // A failed primary never launched the supplement. Reuse its
          // proposed bytes once on the same inputs, never a result.
          const previous = p.evidence.findLast((e) => e.id === t.id);
          const deferred =
            !requiredReplays.length &&
            !previous?.components?.length &&
            previous?.primaryKey &&
            previous.deferredKey &&
            previous.supplement &&
            previous.revision === version &&
            previous.snapshot === start &&
            previous.deferredKey === repairStamp(p, t, previous.supplement)
              ? structuredClone(previous.supplement)
              : undefined;
          const own = requiredReplays.length
            ? undefined
            : (reusableSupplement(p, t) ?? finalSupplement(root, p, t));
          const peer =
            !requiredReplays.length && !own && !fix && !deferred && !opts.verify
              ? featureProcedure(root, p, t)
              : undefined;
          if (peer)
            label(
              "Running reviewed feature procedure from " +
                peer.owner +
                " on current files",
            );
          const saved = own ?? peer?.check;
          if (deferred)
            label("Keeping the unexecuted supplement for the primary retry");
          else if (saved)
            label("Replaying reviewed supplemental procedure on current files");
          let template = saved ? undefined : repairTemplate(p, t, start);
          // Reuse a repair template only for the identical, executed prefix.
          if (!sameReplay(components, previous?.components))
            template = undefined;
          let planningHashes: Parameters<typeof bindPlanningHashes>[1];
          const hints = () =>
            procedureHints(
              root,
              p,
              t,
              components.map((x) => x.id),
            );
          const serial =
            template && t.origin === "integration" && previous?.serialCases
              ? orderedFinal(template, previous.serialCases)
              : undefined;
          let mapOnly = false;
          let extension: string | undefined;
          if (template && previous) {
            const linked = diagnosedLinks(previous, template, checkScript, t);
            if (linked) {
              template = linked;
              label("Carrying diagnosed case links into verification repair");
            }
            const request = repairCapability(previous, template);
            if (request) {
              label(
                "Repairing reviewed case links · " + request.keys.join(", "),
              );
              const current = Object.fromEntries(
                request.keys.map((key) => [key, template!.bindings![key]]),
              );
              const replayFix = reviewedReplay(
                template,
                request,
                previous.direction?.fix,
                components,
                checkScript,
                t.acceptance,
                previous.missingChecks,
              );
              if (replayFix) template = replayFix;
              else {
                const answer =
                  sharedDestination(
                    template,
                    request,
                    previous.missingChecks,
                  ) ??
                  (await ask(
                    "verifier",
                    {
                      task: { id: t.id },
                      bindingRepair: {
                        current,
                        cases: template.caseIds,
                        fix:
                          previous.direction?.fix ??
                          previous.diagnosis?.slice(-700),
                      },
                    },
                    stop,
                  ));
                if (!fresh()) return;
                template = applyBindings(
                  template,
                  request,
                  answer,
                  checkScript,
                  t,
                  previous.missingChecks,
                );
              }
              mapOnly = request.only;
              const retained = request.keys.filter(
                (k) => template!.bindings![k] === current[k],
              );
              if (retained.length) {
                extension =
                  "Add the missing real observations within the existing assigned cases: " +
                  retained.map((k) => k + " in " + current[k]).join(", ") +
                  ". If a new scenario was requested, run it independently with fresh setup inside that case. Do not add a case ID, change the link, remove previous steps or rely on earlier evidence.";
                label("Extending existing cases for " + retained.join(", "));
              }
            }
          }
          const repairCases =
            previous?.observation.failedCases ??
            (template && previous?.observation.ok
              ? correctionCases(
                  template,
                  previous.missingChecks,
                  previous.direction?.category === "coverage"
                    ? previous.direction.target
                    : undefined,
                )
              : undefined);
          const ordered =
            template &&
            t.origin === "integration" &&
            previous?.observation.ok &&
            previous.direction?.category === "coverage"
              ? requestedOrdering(template, previous.direction.fix)
              : [];
          const caseRepair = template
            ? caseRepairScope(template, repairCases, ordered)
            : undefined;
          const fullRequest = (
            specialistRepair = false,
            repairFeedback?: string,
            guidanceNeeded = false,
          ) => {
            const task = input();
            if (
              task.preEdit &&
              "planningHashes" in task.preEdit &&
              Array.isArray(task.preEdit.planningHashes)
            )
              planningHashes = task.preEdit.planningHashes;
            const sources = packet(root, scope(p, t), 120000);
            const setup = t.acceptance?.procedure;
            return call("verifier", {
              task,
              sources,
              runnerBindings:
                !template && setup && t.suite?.isolated && localSuite(t)
                  ? runnerBindings(
                      nativeCheck(checkScript, t.tools),
                      setup.setup,
                      setup.setupCalls ?? [],
                      sources,
                    )
                  : undefined,
              ...(specialistRepair ? { specialistRepair: true } : {}),
              repairFeedback: extension
                ? [extension, repairFeedback].filter(Boolean).join(" ")
                : repairFeedback,
              caseRepair,
              requiredApproach: t.repairStrategy?.approach,
              ...(guidanceNeeded ? { guidanceNeeded } : {}),
              supplementFor: checkScript,
              sharedJourneys: t.journeys,
              isolateScenarios:
                !template &&
                t.suite?.isolated &&
                localSuite(t) &&
                t.approvedPermissions?.includes("workspace-write") &&
                t.tools?.some((k) =>
                  ["node", "python", "cmd:node", "cmd:python3"].includes(k),
                )
                  ? true
                  : undefined,
              freshInventory:
                (t.origin === "integration" && !!p.inventoryHash) || undefined,
              ...replayContext(
                t,
                components.map((x) => x.id),
              ),
              verifiedCorrections: verifiedCorrections(root, p, t),
              peerLessons: !template ? peerLessons(root, p, t) : undefined,
              procedureHints: hints(),
              repairTemplate: template,
            });
          };
          let setupChecked: string | undefined;
          const draft = productDrafts.get(t.id);
          productDrafts.delete(t.id);
          let extra: Check;
          if (serial && previous?.orderOnly && !mapOnly) {
            extra = serial;
          } else if (mapOnly && template) {
            // The identical script already ran successfully. Do not send
            // it through an editing preflight during a links-only repair.
            extra = template;
            setupChecked = template.script;
          } else if (deferred) extra = deferred;
          else if (saved) extra = saved;
          else if (template) {
            const last = p.evidence.findLast((e) => e.id === t.id)!;
            const patch = async (
              edits: Parameters<typeof patchProcedure>[1],
            ) => {
              const updated = patchProcedure(template!, edits);
              try {
                guardRepair(
                  template!,
                  updated,
                  t.verificationRepair?.direction.category === "setup" ||
                    !!last.setupRepair ||
                    !!last.runnerRetry,
                  repairCases,
                  ordered,
                );
              } catch (error) {
                if (error instanceof RepairConflict)
                  changeStrategy(t, error.kind, template);
                throw error;
              }
              if (updated.bindings)
                await ensureBindings(
                  Object.keys(updated.bindings),
                  updated,
                  checkScript,
                  t.acceptance,
                  stop,
                  false,
                  undefined,
                  t,
                );
              return updated;
            };
            let patched: Check | undefined;
            let declined = false;
            let feedback: string | undefined;
            if (last.setupRepair && last.diagnosis) {
              patched = await preflight(
                root,
                t,
                template,
                stop,
                ask,
                p,
                true,
                last.diagnosis,
                last.setupRepair === "specialist",
              );
              setupChecked = patched.script;
              if (!fresh()) return;
            }
            // A direct reviewer instruction can often be applied to the
            // existing check alone. Never infer missing app interfaces.
            if (
              !patched &&
              last.directFix &&
              !needsRepairContext(
                last.diagnosis ?? t.finding ?? "",
                last.missingChecks,
              ) &&
              !t.escalations &&
              (t.verificationRepair?.count ?? t.failures) === 1 &&
              !direct &&
              !fix
            ) {
              const { notes, knowledge } = stepContext(t);
              const answer = await call("verifier", {
                task: {
                  id: t.id,
                  ...(standaloneReplay ? { standaloneReplay: true } : {}),
                  title: t.title,
                  action: t.action,
                  expected: t.expected,
                  acceptance: t.acceptance,
                  correction: t.finding,
                  verificationRepair: t.verificationRepair,
                  tools: t.tools,
                  permissions: t.permissions,
                  notes,
                  knowledge,
                  clarification: t.clarification,
                },
                focusedRepair: true,
                repairFeedback: extension,
                caseRepair,
                missingChecks: last.missingChecks,
                supplementFor: checkScript,
                repairTemplate: structuredClone(template),
              });
              if (!fresh()) return;
              if (
                !Array.isArray(answer?.edits) ||
                Object.keys(answer).some(
                  (k) => k !== "edits" && k !== "repairFeedback",
                )
              ) {
                route(
                  t,
                  "verify",
                  "Verification repair must contain only script edits. " +
                    t.finding,
                );
                return;
              }
              feedback = answer.repairFeedback;
              if (answer.edits.length) {
                try {
                  patched = await patch(answer.edits);
                } catch (error) {
                  feedback = String(error);
                }
              }
              if (!patched) {
                declined = true;
                label("Restoring full sources for Luna verification repair");
              }
            }
            if (patched) extra = patched;
            else {
              let empty = 0;
              for (let attempt = 0; attempt < 2; attempt++) {
                const proposal = await fullRequest(
                  declined || attempt > 0,
                  feedback,
                  attempt > 0 && declined,
                );
                if (!fresh()) return;
                try {
                  if (Array.isArray(proposal?.edits) && !proposal.edits.length)
                    empty++;
                  patched = await patch(proposal?.edits);
                  break;
                } catch (error) {
                  feedback =
                    error instanceof RepairConflict
                      ? error.message
                      : proposal?.repairFeedback || String(error);
                  if (
                    error instanceof RepairConflict &&
                    (t.repairStrategy?.failures ?? 0) % 2 === 0
                  )
                    break;
                }
              }
              // A stuck line editor gets one different operation on this
              // revision. Validate the returned script under the same guard.
              if (
                !patched &&
                (empty === 2 || (t.repairStrategy?.failures ?? 0) >= 4) &&
                canRebuild(t, template) &&
                !last.setupRepair &&
                !last.runnerRetry
              ) {
                t.rebuildRevision = t.revision;
                save();
                const target = caseRebuild(template, repairCases);
                label(
                  target
                    ? "Changing repair strategy · rebuild only " + target.id
                    : "Changing repair strategy · rebuild the supplemental script once",
                );
                const answer = await ask(
                  "verifier",
                  {
                    task: { id: t.id, expected: t.expected },
                    rebuildSupplement: template,
                    rebuildCase: target,
                    failedCases: repairCases,
                    issue: last.direction ?? last.diagnosis,
                    feedback: extension
                      ? [extension, feedback].filter(Boolean).join(" ")
                      : feedback,
                  },
                  stop,
                );
                if (!fresh()) return;
                try {
                  patched = rebuiltCheck(template, answer, repairCases);
                  if (patched.bindings)
                    validateBindings(
                      Object.keys(patched.bindings),
                      patched,
                      checkScript,
                      t.acceptance,
                    );
                } catch (error) {
                  patched = undefined;
                  feedback = String(error);
                }
              }
              if (!patched) {
                route(t, "verify", feedback + " " + t.finding);
                return;
              }
              extra = patched;
            }
            delete t.repairStrategy;
          } else if (
            draft &&
            draft.snapshot === start &&
            draft.record === previous &&
            previous.revision + 1 === version &&
            !components.length &&
            !requiredReplays.length &&
            !fix &&
            !direct &&
            previous.repairKey === repairStamp(p, t, draft.base) &&
            JSON.stringify(checkScript) === JSON.stringify(previous.check)
          ) {
            label(
              "Extending checks for corrected behavior before fresh verification",
            );
            const task = input();
            if (
              task.preEdit &&
              "planningHashes" in task.preEdit &&
              Array.isArray(task.preEdit.planningHashes)
            )
              planningHashes = task.preEdit.planningHashes;
            const answer = await call("verifier", {
              task,
              sources: packet(root, scope(p, t), 120000),
              focusedRepair: true,
              productCorrection: previous.direction,
              supplementFor: checkScript,
              repairTemplate: structuredClone(draft.base),
            });
            if (!fresh()) return;
            try {
              const updated = patchProcedure(draft.base, answer?.edits);
              guardRepair(draft.base, updated, false);
              if (updated.bindings)
                await ensureBindings(
                  Object.keys(updated.bindings),
                  updated,
                  checkScript,
                  t.acceptance,
                  stop,
                  false,
                  undefined,
                  t,
                );
              extra = updated;
            } catch (error) {
              if (stop.aborted) throw error;
              if (!fresh()) return;
              extra = await fullRequest();
            }
          } else if (
            (t.origin === "integration"
              ? finalDraft.started
              : dependentDrafts.has(t.id)) &&
            !previous &&
            !t.finding &&
            !fix
          ) {
            const task = input();
            const before = task.preEdit;
            if (
              before &&
              "planningHashes" in before &&
              Array.isArray(before.planningHashes)
            )
              planningHashes = before.planningHashes;
            const prepared =
              t.origin === "integration"
                ? finalDraft
                : dependentDrafts.get(t.id)!;
            editStamps.delete(prepared);
            const proposed = await prepared.take(
              () =>
                draftStamp(
                  root,
                  p,
                  t,
                  components.map((x) => x.id),
                  before,
                ),
              t.origin !== "planned" || components.length
                ? undefined
                : async (candidate, changed) => {
                    if (
                      !fresh() ||
                      !repairStamp(p, t, candidate) ||
                      !declaredScript(t, candidate)
                    )
                      return false;
                    const sources = packet(root, scope(p, t), 120000);
                    if (
                      changed.some(
                        (path) => !sources.some((s) => s.path === path),
                      )
                    )
                      return false;
                    label(
                      "Checking the prepared cases against corrected sources",
                    );
                    const response = await ask(
                      "verifier",
                      {
                        task,
                        sources,
                        supplementFor: checkScript,
                        draftRecheck: { candidate, changed },
                      },
                      stop,
                    );
                    return (
                      response?.decision === "retain" &&
                      !!response.reason?.trim() &&
                      fresh()
                    );
                  },
            );
            if (!fresh()) return;
            if (proposed)
              label(
                t.origin === "integration"
                  ? "Checking the prepared final script against the approved plan"
                  : "Checking prepared script against approved inputs",
              );
            else label("Preparing checks from current inputs");
            extra = proposed ?? (await fullRequest());
          } else extra = await fullRequest();
          if (!fresh()) return;
          if (serial && extra && previous?.serialCases) {
            const sorted = orderedFinal(extra, previous.serialCases);
            if (sorted) {
              extra = sorted;
              label(
                "Running reviewed case order · " +
                  previous.serialCases.join(", "),
              );
            }
          }
          const borrowedSetup = extra?.script?.includes("__DELIBERATOR_SETUP_");
          if (!saved) {
            try {
              if (borrowedSetup) {
                const offers = hints();
                extra = expandSetup(extra, offers);
                if (
                  offers?.some((h) => "originalSetup" in h && h.originalSetup)
                )
                  event(p, t.id + " · Reused original setup");
              }
              if (
                deferred ||
                setupChecked === extra.script ||
                extra.runtime === "command"
              )
                extra = bindPlanningHashes(extra, planningHashes);
            } catch (error) {
              classifyFailure(t, "verification", String(error));
              return;
            }
          }
          const declared =
            extra?.runtime === "command" || declaredScript(t, extra);
          const invalid = () =>
            !declared ||
            !extra.script?.trim() ||
            extra.script.trim() === checkScript.script.trim() ||
            extra.permissions?.some(
              (k) =>
                !t.permissions?.includes(k) ||
                !t.approvedPermissions?.includes(k),
            ) ||
            p.evidence.some(
              (e) =>
                e.id === t.id &&
                e.snapshot === start &&
                e.revision === version &&
                !e.primaryKey &&
                (e.coverageGap || e.diagnosis) &&
                e.supplement?.script === extra.script &&
                (!mapOnly ||
                  Object.keys(extra.bindings ?? {}).every(
                    (k) => e.supplement?.bindings?.[k] === extra.bindings?.[k],
                  )),
            );
          if (invalid()) {
            classifyFailure(
              t,
              "verification",
              "Provide a distinct supplemental procedure for " +
                plannedExtra +
                " using only declared tools and approved access. Keep the existing suite unchanged.",
            );
            return;
          }
          nativeCheck(extra, t.tools);
          if (!saved && !deferred && setupChecked !== extra.script) {
            try {
              extra = await preflight(
                root,
                t,
                extra,
                stop,
                ask,
                p,
                true,
                undefined,
                false,
                planningHashes,
                !previous && !template && !fix && !borrowedSetup && !t.finding,
              );
              if (!fresh()) return;
              if (invalid())
                throw Error("A repaired check must address the previous gap.");
            } catch (error) {
              if (!fresh()) return;
              classifyFailure(
                t,
                "verification",
                "Check preparation failed: " + String(error).slice(0, 480),
              );
              return;
            }
          }
          if (
            replayReferences(extra).some(
              (id) => !components.some((c) => c.id === id),
            )
          ) {
            recoverReplay(
              t.id,
              "preservation binding outside the current replay prefix",
            );
            return;
          }
          t.supplement = extra;
        }
        if (manual) delete opts.manual;
        label(
          manual
            ? "Recording manual observations"
            : "Exercising the outcome · " + describe(t.readiness),
        );
        const repair = repairs.get(t);
        repairs.delete(t);
        const retrySteps =
          viaTools &&
          repair &&
          repair.revision + 1 === version &&
          repair.entry === t.previewEntry &&
          t.failures === 1 &&
          !t.escalations
            ? repair.steps
            : undefined;
        if (
          viaTools &&
          direct &&
          !direct.probed &&
          !direct.added &&
          prior?.steps &&
          t.approvedSteps?.scenarios?.length
        ) {
          const recipe = reportedSteps(direct.report, [
            ...new Set(prior.steps.flatMap((x) => x.clicks)),
          ]);
          if (recipe) {
            const extra = addition(direct.id, recipe);
            if (!covered(prior.steps, extra)) direct.added = extra;
            direct.probed = true;
            label(
              "Running the reported recipe alongside the approved scenarios",
            );
          }
        }
        const registered =
          prior?.steps && (direct || t.origin === "planned")
            ? [...prior.steps, ...(direct?.added ?? [])]
            : undefined;
        const saved = viaTools ? (registered ?? reusableSteps(t)) : undefined;
        const pinned = viaTools ? repeatProcedure(t, p.tasks) : undefined;
        if (
          viaTools &&
          t.origin === "integration" &&
          t.repeatBrowserTask &&
          !pinned &&
          p.tasks.find((x) => x.id === t.repeatBrowserTask)?.approvedSteps
        ) {
          block(
            t,
            "The approved browser steps changed. Reverify the source requirement before FINAL.",
          );
          return;
        }
        const procedure = viaTools
          ? (pinned ?? registered ?? retrySteps ?? saved)
          : undefined;
        if (pinned)
          label("Replaying approved browser steps unchanged on a fresh page");
        else if (retrySteps)
          label("Rechecking the repaired product from the first browser step");
        else if (saved) label("Running the approved checks on current files");
        else if (procedure)
          label(
            "Replaying reviewed browser steps from " +
              t.repeatBrowserTask +
              " on a fresh page",
          );
        const replay =
          !procedure &&
          !manual &&
          !opts.verify &&
          viaTools &&
          t.walk &&
          eligible(t) &&
          t.approvedPermissions?.includes("browser")
            ? t.walk
            : undefined;
        if (replay && !t.finding) {
          label("Replaying planned checks in a fresh local browser");
          checkScript.script = "Local Playwright · " + JSON.stringify(replay);
        }
        let observed: Observation;
        let repairKey: string | undefined;
        let setupRetry: string | undefined;
        let problem: string | undefined;
        const priorSetup = p.evidence.filter(
          (e) =>
            e.id === t.id &&
            e.revision === version &&
            e.snapshot === start &&
            e.setupRepair,
        );
        const allowSetup =
          !fix &&
          !t.extraChecks?.length &&
          !priorSetup.some((e) => e.setupRepair === "specialist") &&
          priorSetup.length < 2;
        let primaryFailed = false;
        try {
          const warm =
            t.origin === "planned" &&
            !t.finding &&
            !t.escalations &&
            !t.failures &&
            !t.services?.length &&
            !t.permissions?.length &&
            !t.tools?.some((k) => k.startsWith("mcp:"))
              ? pool
              : undefined;
          const local = replay
            ? await playWalk(
                replay,
                t.readiness,
                stop,
                warm,
                warm && replay.start ? fingerprint(root) : undefined,
              )
            : undefined;
          const supplement = t.finding && local?.ok ? local.output : undefined;
          const scripted =
            t.localJourney &&
            localEligible(t) &&
            viaTools &&
            !manual &&
            !inventory &&
            !opts.verify &&
            !procedure &&
            !local;
          if (scripted) {
            executionFlags(t.readiness.access);
            if (
              !t.approvedPermissions?.includes("browser") ||
              !t.readiness.access?.authorized
            )
              throw Error("Browser permission required");
            label(
              "Running local browser cases and collecting fresh observations",
            );
            observed = await journeys.run(
              root,
              p,
              t,
              stop,
              label,
              fingerprint(root),
            );
          } else
            observed = inventory
              ? audit(root, p)
              : manual
                ? {
                    ok: manual.ok,
                    exit: manual.ok ? 0 : 1,
                    output: manual.output,
                  }
                : !viaTools && !local && t.suite && !fix
                  ? early && (failedEarly || earlyStamp === fingerprint(root))
                    ? early
                    : await primary()
                  : opts.verify
                    ? await opts.verify(root, checkScript, stop)
                    : local && !t.finding
                      ? local
                      : viaTools
                        ? await exercise(
                            root,
                            t.readiness,
                            {
                              ...handoff({ task: input() }).task,
                              freshLocalObservations:
                                supplement && compactWalk(supplement),
                              escalations: t.escalations,
                              includeForReplay: replayRequirements(t, p.tasks),
                            },
                            stop,
                            procedure,
                            pinned
                              ? undefined
                              : scenarioImpact(root, p, t, !!saved && !fix),
                            warm,
                          )
                        : await execute(
                            root,
                            checkScript,
                            stop,
                            t.readiness.access,
                            t.tools,
                          );
          const directActions = t.directFile ?? t.directManual;
          if (
            !scripted &&
            directActions?.length &&
            observed.ok &&
            observed.exit === 0
          ) {
            if (
              !t.previewEntry ||
              !t.approvedPermissions?.includes("browser") ||
              !t.readiness.access?.authorized
            )
              throw Error(
                "Direct file checks require approved browser access.",
              );
            const report =
              opts.manual?.id === t.id && opts.manual.snapshot === start
                ? opts.manual
                : undefined;
            if (!report)
              label("Checking the HTML file directly in a fresh local browser");
            const directResult = report
              ? {
                  ok: report.ok,
                  exit: report.ok ? 0 : 1,
                  output: "Direct file manual observations: " + report.output,
                }
              : await directCheck(root, t.previewEntry, directActions, stop);
            if (!fresh()) return;
            if ("unavailable" in directResult && directResult.unavailable) {
              t.stage = "blocked";
              t.waitingManual = true;
              t.snapshot = start;
              t.finding =
                "Direct browser unavailable. " +
                directActions.join(" ") +
                " Report the actions and results using “manual result " +
                t.id +
                " pass <observations>” or “manual result " +
                t.id +
                " fail <observations>”.";
              return;
            }
            observed = {
              ...observed,
              ok: directResult.ok,
              exit: directResult.exit,
              output: observed.output + "\n" + directResult.output,
            };
          }
          if (supplement)
            observed = {
              ...observed,
              output:
                observed.output +
                "\nIndependent fresh Playwright observations:\n" +
                supplement,
            };
          if (
            pinned &&
            observed.ok &&
            (JSON.stringify(pinned) !== JSON.stringify(observed.journey) ||
              observed.scenarios?.some((s) => s.reused))
          ) {
            observed = {
              ...observed,
              ok: false,
              exit: 1,
              output:
                "FINAL requires a fresh exact replay of the approved sequence.\n" +
                observed.output,
            };
          }
          // A separate fresh run under the source grant. Never copy a
          // prerequisite verdict or let a failed component pass as evidence.
          for (const { id, check, source, revision, digest } of components) {
            if (!observed.ok || observed.exit !== 0 || !observed.output.trim())
              break;
            if (!fresh()) return;
            if (
              !finalComponents(root, p, t).some(
                (x) =>
                  x.id === id && x.revision === revision && x.digest === digest,
              )
            ) {
              recoverReplay(id, "inputs changed before execution", true);
              return;
            }
            label("Running reviewed component afresh · " + id);

            const part = await runCases(
              check,
              (c) => {
                if (!fresh()) throw Error("Verification inputs changed");
                return opts.verify
                  ? opts.verify(root, c, stop)
                  : execute(
                      root,
                      c,
                      stop,
                      source.readiness!.access,
                      source.tools,
                    );
              },
              stop,
              undefined,
              replaySlots(t, source),
              label,
              source.acceptance?.procedure?.timing,
            );
            if (!fresh()) return;
            executedComponents.set(id, part.storage);
            observed = {
              ...part,
              ok: part.ok && part.exit === 0 && !!part.output.trim(),
              output:
                observed.output +
                "\nFresh component " +
                id +
                ":\n" +
                part.output,
            };
          }
          primaryFailed =
            (!!t.supplement || !!failedEarly || components.length > 0) &&
            (!observed.ok || observed.exit !== 0 || !observed.output.trim());
          if (
            t.supplement &&
            observed.ok &&
            observed.exit === 0 &&
            observed.output.trim()
          ) {
            if (!fresh()) return;
            label("Collecting supplemental observations before review");
            repairKey = repairStamp(p, t, t.supplement);
            const state =
              t.supplement.caseIds &&
              t.origin === "planned" &&
              t.suite?.isolated &&
              localSuite(t)
                ? fingerprint(root)
                : undefined;
            const key = state
              ? JSON.stringify([
                  state,
                  t.id,
                  version,
                  start,
                  primaryKey(t),
                  t.readiness,
                  t.approvedPermissions,
                  t.acceptance,
                  t.runnerSettings,
                ])
              : undefined;
            const runFeature = featureCases(
              t,
              fix ||
                direct ||
                p.evidence.some((e) => e.id === t.id && e.revision === version)
                ? undefined
                : state,
              observed,
              label,
            );
            const part = await runCases(
              t.supplement,
              (c) =>
                runFeature(c, () => {
                  if (!fresh()) throw Error("Verification inputs changed");
                  return opts.verify
                    ? opts.verify(root, c, stop)
                    : execute(root, c, stop, t.readiness!.access, t.tools);
                }),
              stop,
              key,
              replaySlots(t, t),
              label,
              t.acceptance?.procedure?.timing,
            );
            if (allowSetup && repairKey && !part.ok)
              problem = setupProblem(t.supplement, part.output);
            if (problem) setupRetry = problem;
            else if (repairKey && !part.ok && part.exit === null)
              setupRetry = runnerRetry(
                t,
                part.output,
                p.evidence.some(
                  (e) =>
                    e.id === t.id && e.revision === version && e.runnerRetry,
                ),
              );
            observed = {
              ...part,
              ok: part.ok && part.exit === 0 && !!part.output.trim(),
              reuse: observed.reuse,
              output:
                observed.output +
                "\nSupplemental observations:\n" +
                part.output,
            };
          }
          const runExtra = async (script: Check) => {
            if (
              script.runtime !== checkScript.runtime ||
              !script.script?.trim() ||
              script.permissions?.some((x) => !t.permissions?.includes(x))
            )
              throw Error(
                "Regression requires a different runtime or access. Review verification setup.",
              );
            nativeCheck(script, t.tools);
            const next = opts.verify
              ? await opts.verify(root, script, stop)
              : await execute(root, script, stop, t.readiness!.access, t.tools);
            observed = {
              ...next,
              ok: next.ok && !!next.output.trim(),
              output: observed.output + "\nRegression: " + next.output,
            };
          };
          if (!manual && !viaTools)
            for (const extra of [
              ...(t.extraChecks ?? []),
              ...(direct?.extra ? [direct.extra] : []),
            ]) {
              if (
                !observed.ok ||
                observed.exit !== 0 ||
                !observed.output.trim()
              )
                break;
              await runExtra(extra);
            }
          if (
            direct &&
            !manual &&
            !direct.probed &&
            fresh() &&
            observed.exit !== null
          ) {
            if (observed.ok && observed.exit === 0 && observed.output.trim()) {
              if (viaTools && registered) {
                label("Checking the reported example on a fresh page");
                const request = {
                  report: direct.report,
                  previousIssue: t.failures ? t.finding : undefined,
                  action: t.action,
                  expected: t.expected,
                  controls: [...new Set(registered.flatMap((s) => s.clicks))],
                  examples: registered
                    .filter((s) => s.scenario)
                    .map((s) => s.scenario!.name),
                };
                const literal = reportedSteps(request.report, request.controls);
                const result = literal
                  ? { steps: literal }
                  : await call("regression", request);
                if (!fresh()) return;
                let extra;
                try {
                  extra = addition(direct.id, result.steps);
                } catch {
                  label("Checking the new example with a specialist");
                  const revised = await call("regression", {
                    ...request,
                    specialistReview: true,
                    previousIssue:
                      "The first proposal did not supply a valid independent example. Include at least one click and the expected visible result. If the report is ambiguous leave steps empty.",
                  });
                  if (!fresh()) return;
                  try {
                    extra = addition(direct.id, revised.steps);
                  } catch {
                    route(
                      t,
                      stage,
                      "Unable to reproduce the report with a valid browser example. Clarify the controls and expected result before editing. " +
                        direct.report,
                    );
                    return;
                  }
                }
                if (!covered(registered, extra)) {
                  if (!observed.scenarios?.length)
                    throw Error(
                      "Independent regression examples need the isolated local browser driver.",
                    );
                  direct.added = extra;
                  const next = await exercise(
                    root,
                    t.readiness,
                    { ...input(), integration: undefined },
                    stop,
                    extra,
                    scenarioImpact(root, p, t, false),
                  );
                  observed = {
                    ...next,
                    output: observed.output + "\n" + next.output,
                    journey: [...registered, ...extra],
                    scenarios:
                      observed.scenarios && next.scenarios
                        ? [...observed.scenarios, ...next.scenarios]
                        : undefined,
                  };
                }
              } else if (!viaTools) {
                const extra: Check = await call("verifier", {
                  task: input(),
                  sources: packet(root, scope(p, t), 120000),
                  existing: checkScript,
                  onlyAdditionalExample: direct.report,
                  previousIssue: t.failures ? t.finding : undefined,
                });
                if (!fresh()) return;
                if (
                  extra.script !== checkScript.script &&
                  !t.extraChecks?.some((c) => c.script === extra.script)
                ) {
                  await runExtra(extra);
                  direct.extra = extra;
                }
              }
            }
            direct.probed = true;
          }
          if (
            t.origin === "integration" &&
            p.inventoryHash &&
            observed.ok &&
            observed.exit === 0 &&
            observed.output.trim()
          ) {
            const inventoryResult = audit(root, p);
            observed = {
              ...observed,
              ok: inventoryResult.ok,
              exit: inventoryResult.exit,
              output:
                observed.output +
                "\nFresh controller inventory: " +
                inventoryResult.output,
            };
          }
        } catch (e) {
          stop.throwIfAborted();
          observed = { ok: false, exit: null, output: String(e) };
        }
        if (!fresh()) {
          if (
            version !== t.revision &&
            stage === t.stage &&
            start !== signature(root, scope(p, t))
          ) {
            delete t.check;
            const after = new Map<string, string | null>();
            signature(root, scope(p, t), undefined, after);
            const changed = [...before]
              .filter(([path, stamp]) => after.get(path) !== stamp)
              .map(([path]) => path);
            // Never undo an outside edit. Retry once on existing approved
            // sources only. All readers must discard stale evidence.
            if (
              changed.length &&
              !manual &&
              before.size === after.size &&
              !driftRetries.has(t.id) &&
              changed.every(
                (path) =>
                  t.writes.includes(path) &&
                  before.get(path) &&
                  after.get(path),
              )
            ) {
              driftRetries.add(t.id);
              say(
                t.id +
                  " · Project manager found changes to " +
                  changed.join(", ") +
                  ". Rechecking current files.",
              );
              refresh(s, p);
            } else
              waitForTools(
                t,
                "Project files changed during verification. Check the workspace before resuming.",
              );
          }
          return;
        }
        observed = {
          ...observed,
          output: redact(
            observed.output,
            p.tasks.flatMap((x) => x.readiness?.services ?? x.services ?? []),
          ),
        };
        if (
          !observed.ok &&
          t.services?.some((s) => !s.optional) &&
          /\b(?:ENOTFOUND|ECONNREFUSED|EAI_AGAIN|invalid (?:API key|credentials)|authentication failed|HTTP (?:401|403))\b/i.test(
            observed.output,
          )
        ) {
          observed.exit = null;
          observed.output =
            "Check service access and configuration before retrying. " +
            observed.output;
        }
        if (
          allowSetup &&
          !t.supplement &&
          !observed.ok &&
          !viaTools &&
          !manual &&
          !inventory &&
          !t.services?.length &&
          !t.permissions?.includes("external-network") &&
          declaredScript(t, checkScript) &&
          t.readiness.access?.authorized
        ) {
          problem =
            observed.captureExceeded &&
            !t.suite &&
            !priorSetup.length &&
            !t.failures &&
            !t.escalations
              ? "Output exceeded 64 KiB. Edit reporting only. Compare full snapshots in memory and emit compact actual differences, IDs, statuses and preservation readings for each case. Keep every action, assertion, setup, error diagnostic and observation. No truncation. All checks must run again."
              : setupProblem(checkScript, observed.output);
        }
        t.observation = observed;
        t.snapshot = start;
        p.evidence.push({
          id: t.id,
          revision: t.revision,
          time: new Date().toISOString(),
          snapshot: start,
          tools: t.tools?.slice(),
          profile: t.readiness.access?.profile ?? "configured default",
          permissions: t.readiness.access?.requested,
          check: checkScript,
          supplement: t.supplement,
          repairKey:
            repairKey ??
            (!t.supplement ? standaloneStamp(p, t, checkScript) : undefined),
          ...(components.length
            ? {
                components: components.map(({ id, revision, digest }) => ({
                  id,
                  revision,
                  digest,
                  executed: executedComponents.has(id),
                  ...(executedComponents.get(id)
                    ? { storage: executedComponents.get(id) }
                    : {}),
                })),
              }
            : {}),
          ...(primaryFailed && !components.length
            ? {
                primaryKey: primaryKey(t),
                deferredKey: t.supplement && repairStamp(p, t, t.supplement),
              }
            : {}),
          ...(setupRetry ? { runnerRetry: true } : {}),
          ...(problem
            ? {
                setupRepair: priorSetup.length
                  ? ("specialist" as const)
                  : ("local" as const),
              }
            : {}),
          additional: [
            ...(t.extraChecks ?? []),
            ...(direct?.extra ? [direct.extra] : []),
          ],
          observation: observed,
        });
        if (observed.scenarios)
          label(
            observed.scenarios.length +
              " browser scenarios · " +
              observed.scenarios.filter((x) => x.reused).length +
              " unchanged groups reused",
          );
        if (!observed.ok || observed.exit !== 0 || !observed.output.trim()) {
          const issue =
            "Reproduce: " +
            t.action +
            "\nExpected: " +
            t.expected +
            "\nObserved: " +
            (observed.output || "No evidence, exit " + observed.exit);
          if (problem && !setupRetry) {
            const entry = p.evidence.at(-1)!;
            entry.diagnosis = problem;
            label(
              observed.captureExceeded
                ? "Reducing oversized verification output before a fresh run"
                : "Repairing generated check setup before another run",
            );
            const patched = await preflight(
              root,
              t,
              checkScript,
              stop,
              ask,
              p,
              true,
              problem,
              entry.setupRepair === "specialist",
            );
            if (!fresh()) return;
            if (observed.captureExceeded) guardRepair(checkScript, patched);
            t.check = patched;
            t.finding = problem;
            t.verificationIssue ??= "verification";
            t.stage = "verify";
            return;
          }
          if (setupRetry) {
            const diagnosis = redact(setupRetry, t.services ?? []);
            p.evidence.at(-1)!.diagnosis = diagnosis;
            t.verificationIssue ??= "verification";
            t.finding = diagnosis;
            delete t.check;
            delete t.approvedSteps;
            t.stage = "verify";
            label(
              "Retrying the supplemental check with the approved runner setup",
            );
          } else if (inventory) route(t, "verify", issue);
          else if (
            observed.exit === 124 &&
            !t.failures &&
            ["python", "node"].includes(checkScript.runtime)
          ) {
            classifyFailure(
              t,
              "verification",
              "The verification script timed out. Use bounded waits and a different harness. Preserve every assertion and reproduce any product timeout. " +
                issue.slice(0, 600),
            );
            label("Rebuilding timed-out verifier once");
          } else if (
            checkScript.runtime === "node" &&
            !t.failures &&
            observed.exit === 1 &&
            /ReferenceError: require is not defined in ES module scope|ERR_AMBIGUOUS_MODULE_SYNTAX/.test(
              observed.output,
            )
          ) {
            classifyFailure(
              t,
              "verification",
              "The verifier mixes Node module formats. Rewrite the same check using only ES module imports. Preserve all assertions and expected results. " +
                issue.slice(0, 600),
            );
            label(
              "Retrying a verification script with consistent Node imports",
            );
          } else if (
            checkScript.runtime === "node" &&
            t.tools?.some((tool) => tool.startsWith("cmd:")) &&
            /spawn(?:Sync)? [^\n]+ EPERM/.test(observed.output)
          ) {
            classifyFailure(
              t,
              "verification",
              "The Node subprocess failed to launch. Use runtime command with an array of direct calls to declared cmd: tools and exact stdout including newlines. Retain every approved example and exit code. " +
                issue.slice(0, 800),
            );
            label("Retrying the check without nested Node processes");
          } else if (
            checkScript.runtime === "python" &&
            !t.failures &&
            /requires the [\w.-]+ package to be installed/i.test(
              observed.output,
            ) &&
            !t.tools?.some(
              (tool) =>
                tool.startsWith("py:") &&
                observed.output.includes(
                  "requires the " + tool.slice(3) + " package",
                ),
            )
          ) {
            classifyFailure(
              t,
              "verification",
              "The chosen test client needs an undeclared package. Use installed tools for the same checks, without installing packages or weakening assertions. " +
                issue.slice(-750),
            );
            label(
              "Retrying verification without the unavailable optional client",
            );
          } else if (observed.exit === null) {
            // Keep the blocked observation in history. A transient capability
            // failure may have cleared since the shared preflight probe.
            if (
              viaTools &&
              !opts.verify &&
              !manual &&
              !inventory &&
              !procedure &&
              t.readiness.access?.authorized &&
              canUpgrade(p, t) &&
              (await fileCapability(stop))
            ) {
              if (!fresh()) return;
              t.localJourney = true;
              delete t.observation;
              say(
                t.id +
                  " · Browser tool blocked · retrying with local browser cases",
              );
              return;
            }
            waitForTools(t, issue);
          } else if (manual || (opts.verify && !primaryFailed))
            correction(t, issue);
          else if (!observed.output.trim())
            classifyFailure(t, "evidence", issue);
          else {
            label("Diagnosing failed check");
            const task = input();
            const linkedBrowser = incremental && viaTools && !!t.integration;
            const restored =
              incremental &&
              direct &&
              prior &&
              observed.exit === 1 &&
              !observed.combinedFailure &&
              !direct.added &&
              !direct.extra &&
              observed.scenarios?.some((s) => !s.passed)
                ? restoredRepair(root, scope(p, t), t, start, prior.snapshot)
                : undefined;
            const isolated =
              linkedBrowser &&
              direct?.added &&
              !t.failures &&
              observed.exit === 1 &&
              observed.scenarios?.at(-1)?.name === direct.id &&
              observed.scenarios.at(-1)?.passed === false &&
              observed.scenarios.length > 1 &&
              observed.scenarios
                .slice(0, -1)
                .every((s) => s.passed && !s.reused) &&
              reportedSteps(
                direct.report,
                prior!.steps!.flatMap((x) => x.clicks),
              );
            if (restored)
              label("Matched an exact repair against the approved snapshot");
            else if (linkedBrowser && !isolated)
              label("Linked browser failure · direct specialist diagnosis");
            const routine =
              !linkedBrowser &&
              (incremental || !specialistReview(task)) &&
              !t.failures &&
              t.origin === "planned" &&
              (incremental || !viaTools);
            const key =
              routine && !fix && !t.supplement
                ? checkKey(t, checkScript, observed)
                : undefined;
            const details = {
              task,
              sources: packet(root, scope(p, t), 120000),
              script: t.check,
              supplement: t.supplement,
              observation: observed,
              diagnosisOnly: true,
              primaryFailed,
              freshComponents: p.evidence.at(-1)?.components,
              linkedBrowser,
              incremental,
              report: direct?.report,
              additionalChecks: [
                ...(t.extraChecks ?? []),
                ...(direct?.extra ? [direct.extra] : []),
              ],
            };
            const proposal =
              incremental &&
              direct &&
              prior &&
              routine &&
              !viaTools &&
              !direct.extra &&
              observed.exit === 1
                ? lineProposal(root, scope(p, t), t, prior.snapshot)
                : undefined;
            const diagnosis =
              restored ??
              (await diagnoses.get(
                key,
                async () => {
                  if (
                    !incremental &&
                    displayMismatch(observed) &&
                    quickCandidate(task)
                  ) {
                    label("Checking for a single local display correction");
                    const proposal = await call("reviewer", {
                      ...details,
                      quickDiagnosis: true,
                      sources: details.sources.filter((f) =>
                        t.writes.includes(f.path),
                      ),
                    });
                    if (!fresh()) return proposal;
                    const fix = localRepair(
                      root,
                      { ...t, stage: "edit", failures: 1 },
                      proposal,
                    );
                    if (
                      fix?.replacement &&
                      proposal.reason?.trim() &&
                      !/[\r\n]/.test(fix.anchor + fix.replacement)
                    )
                      return proposal;
                    label("No exact local fix · specialist diagnosis");
                    return ask(
                      "reviewer",
                      {
                        ...details,
                        specialistReview: true,
                        openIssue: proposal.reason,
                      },
                      stop,
                    );
                  }
                  if (isolated) {
                    label(
                      "Only the reported example failed · checking the assigned file",
                    );
                    const result = await call("isolatedDiagnosis", {
                      report: direct.report,
                      steps: isolated,
                      actual: observed.scenarios!.at(-1)!.output,
                      source: details.sources.filter((s) =>
                        t.writes.includes(s.path),
                      ),
                      acceptance: t.acceptance,
                      expected: t.expected,
                      decisions: task.knowledge?.decisions,
                    });
                    if (!fresh()) return result;
                    const proposed = {
                      failure: "product",
                      approved: false,
                      uncertain: false,
                      reason: result.reason,
                      correction: result.reason,
                      repair: {
                        complexity: "local",
                        path: t.writes[0],
                        anchor: result.anchor,
                        replacement: result.replacement,
                        replayCoversFix: true,
                      },
                    };
                    if (
                      result.local === true &&
                      localRepair(
                        root,
                        { ...t, stage: "edit", failures: 1 },
                        proposed,
                      )?.replacement
                    )
                      return proposed;
                    label("Reported example needs broader diagnosis");
                    return ask(
                      "reviewer",
                      {
                        ...details,
                        specialistReview: true,
                        openIssue: result?.reason,
                      },
                      stop,
                    );
                  }
                  if (proposal) {
                    label(
                      "Checking the changed line against the original approval",
                    );
                    const result = await call("validateRepair", {
                      task: {
                        id: t.id,
                        expected: t.expected,
                        acceptance: t.acceptance,
                      },
                      report: direct?.report,
                      source: details.sources,
                      script: t.check,
                      observation: observed,
                      approvedLine: proposal,
                    });
                    if (!fresh()) return result;
                    if (result.confirmed === true && result.reason?.trim())
                      return {
                        failure: "product",
                        approved: false,
                        uncertain: false,
                        reason: result.reason,
                        correction:
                          "Restore the reviewed line and rerun all affected checks.",
                        repair: { ...proposal, complexity: "local" },
                      };
                    label(
                      "Line does not fully explain failure · specialist diagnosis",
                    );
                    return ask(
                      "reviewer",
                      {
                        ...details,
                        specialistReview: true,
                        openIssue: result?.reason,
                      },
                      stop,
                    );
                  }
                  const failedScript =
                    !fix &&
                    !direct &&
                    !incremental &&
                    isolatedScriptFailure(t, primaryFailed, p.evidence);
                  if (failedScript) {
                    label("Checking the failed local test script with Luna");
                    const answer = await ask(
                      "reviewer",
                      {
                        ...details,
                        supplement: failedScript,
                        scriptDiagnosis: true,
                      },
                      stop,
                    ).catch(() => undefined);
                    stop.throwIfAborted();
                    const correction = scriptCorrection(answer);
                    if (correction || !fresh()) return correction;
                    label("Requesting full specialist diagnosis");
                    return ask(
                      "reviewer",
                      {
                        ...details,
                        specialistReview: true,
                        openIssue: answer?.reason,
                      },
                      stop,
                    );
                  }
                  const first = await ask(
                    "reviewer",
                    { ...details, routineDiagnosis: routine },
                    stop,
                  );
                  if (
                    !routine ||
                    (!first.uncertain &&
                      first.approved === false &&
                      first.reason?.trim() &&
                      first.correction?.trim() &&
                      (first.failure === "verification" ||
                        first.failure === "evidence" ||
                        (first.failure === "product" &&
                          first.repair?.complexity === "local")))
                  )
                    return first;
                  if (!fresh()) return first;
                  label(
                    "Specialist diagnosis requested · " +
                      (first.uncertain
                        ? "uncertain finding"
                        : first.repair?.complexity === "complex"
                          ? "broader change"
                          : "incomplete repair evidence"),
                  );
                  return ask(
                    "reviewer",
                    {
                      ...details,
                      specialistReview: true,
                      openIssue: first.reason,
                    },
                    stop,
                  );
                },
                () => label("Reused matching verification diagnosis"),
              ));
            if (!fresh()) return;
            const failed = p.evidence.findLast(
              (e) => e.id === t.id && e.revision === version,
            );
            if (
              direct &&
              ["verification", "evidence"].includes(diagnosis.failure) &&
              (direct.added || direct.extra)
            ) {
              delete direct.added;
              delete direct.extra;
              direct.probed = false;
            }
            if (
              failed &&
              !primaryFailed &&
              !observed.combinedFailure &&
              diagnosis.failure === "verification" &&
              diagnosis.approved === false &&
              diagnosis.uncertain === false &&
              Array.isArray(diagnosis.caseRedirects) &&
              diagnosis.caseRedirects.length
            )
              failed.caseRedirects = diagnosis.caseRedirects;
            if (failed)
              failed.diagnosis = redact(
                [diagnosis.reason, diagnosis.correction]
                  .filter(Boolean)
                  .join(" "),
                t.services ?? [],
              );
            if (
              primaryFailed &&
              !compilerRedirects.has(t.id) &&
              !fix &&
              !direct &&
              !incremental &&
              !observed.combinedFailure &&
              diagnosis.failure === "product" &&
              diagnosis.approved === false &&
              !diagnosis.uncertain &&
              failed?.diagnosis &&
              routeCompilerFailure(
                root,
                p,
                t,
                redact(observed.output, t.services ?? []),
                failed.diagnosis,
                (id) => active.has(id),
                say,
              )
            ) {
              compilerRedirects.add(t.id);
              return;
            }
            classifyFailure(
              t,
              diagnosis.failure,
              observed.scenarios?.length &&
                failed?.diagnosis &&
                diagnosis.reason?.trim() &&
                diagnosis.correction?.trim() &&
                !diagnosis.uncertain
                ? failed.diagnosis
                : issue + "\n" + diagnosis.reason + "\n" + diagnosis.correction,
              recordDirection(diagnosis, failed),
            );
            if (
              observed.combinedFailure &&
              diagnosis.failure === "verification" &&
              !diagnosis.uncertain &&
              diagnosis.approved === false &&
              failed?.diagnosis
            ) {
              t.rebindReason = failed.diagnosis;
              label(
                "Rebuilding the faulty combined check within the full walkthrough",
              );
            }
            if (key && diagnosis.failure === "verification" && t.failures === 1)
              t.retryKey = key;
            if (primaryFailed && t.verificationIssue) {
              // No edit to a later script can change the primary outcome.
              route(t, "verify", failed?.diagnosis || issue);
            } else prepareRepair(diagnosis);
          }
          label(
            "Failed verification — " +
              (p.evidence
                .findLast((e) => e.id === t.id && e.revision === version)
                ?.diagnosis?.slice(0, 400) || issue.slice(-500)),
          );
        } else t.stage = "review";
        return;
      }
      if (stage === "review") {
        if (!t.observation?.ok || t.snapshot !== start) {
          t.stage = "verify";
          return;
        }
        const staleReuse = () => {
          if (currentReuse(root, t)) return false;
          delete t.observation;
          t.stage = "verify";
          label(
            "Project or verification setup changed · obtaining current evidence",
          );
          return true;
        };
        if (staleReuse()) return;
        const proof =
          fix && (incremental || t.origin === "integration")
            ? replayProof(p, t, start)
            : undefined;
        if (proof)
          label("Compared fresh browser evidence with the approved version");
        const before = p.baseline?.[t.id];
        const reviewTask = input();
        const routine =
          !fix &&
          !opts.verify &&
          !incremental &&
          !direct &&
          !before?.originalIssue &&
          evidenceOnly(t, reviewTask);
        const first =
          routine || (!fix && !opts.verify && localFirst(t, reviewTask));
        const binding =
          !fix && !first && !opts.verify
            ? sourceKey(p, t, start, reviewTask, root)
            : undefined;
        const freshComponents = p.evidence.findLast(
          (e) => e.id === t.id,
        )?.components;
        const initialSources =
          t.origin === "integration" &&
          (freshComponents?.length ?? 0) > 0 &&
          fresh()
            ? initialReplaySources(
                finalComponents(root, p, t),
                freshComponents,
                t.supplement?.script.length ?? 0,
              )
            : undefined;
        const reviewInput = {
          ...(initialSources ? { replaySources: initialSources } : {}),
          ...(binding ? { checkSourceScope: true } : {}),
          originalBehaviour:
            before && !incremental
              ? {
                  status: before.status,
                  evidence: before.evidence,
                  ...(before.originalIssue
                    ? { unverified: before.originalIssue }
                    : {}),
                }
              : undefined,
          proof,
          task: reviewTask,
          incremental,
          comparison: comparison(p, t, start),
          nextStage:
            replayRequirements(t, p.tasks) &&
            "Review this run only. The controller schedules the second browser run and separate FINAL review after approval. Both runs must pass before project completion.",

          additionalChecks: [
            ...(t.extraChecks ?? []),
            ...(direct?.extra ? [direct.extra] : []),
          ],
          sources: packet(root, scope(p, t), 120000),
          changes: t.changes,
          latestEdits:
            !fix ||
            p.evidence
              .slice(fix.offset)
              .some((e) => e.id === t.id && e.snapshot !== start)
              ? t.patches
              : undefined,
          script: t.check,
          freshComponents,
          supplement: t.supplement,
          observation: t.observation,
          originalLayouts: p.tasks
            .filter(
              (x) => x.originalLayout && (x === t || t.depends.includes(x.id)),
            )
            .map((x) => ({ id: x.id, priorComputedStyles: x.originalLayout })),
        };
        const prior = p.evidence.filter((e) => e.id === t.id).at(-2);
        const narrow = finalReviewScope(
          focusedSources(
            prior,
            correctionKey(p, t, start, reviewTask, root, prior, binding),
            t,
            reviewInput.sources,
          ),
          reviewInput,
          t.origin === "integration",
        );
        if (narrow)
          label(
            "Checking corrected evidence against unchanged reviewed sources",
          );
        if (first)
          label("Independent local review · specialist on uncertainty");
        let fullReview = !narrow;
        const reviewRequest = {
          ...reviewInput,
          ...narrow,
          ...(narrow ? { checkSourceScope: false } : {}),
          ...(first ? { localFirst: true } : {}),
          ...(routine ? { evidenceOnly: true } : {}),
        };
        let result = await call("reviewer", reviewRequest).catch(
          async (error) => {
            stop.throwIfAborted();
            if (!routine) {
              if (
                !(error instanceof Error) ||
                error.message !== "Codex timed out"
              )
                throw error;
              if (!fresh() || staleReuse()) return;
              label("Review timed out · retrying once with the same evidence");
              return ask("reviewer", reviewRequest, stop);
            }
            return {
              approved: false,
              uncertain: true,
              reason:
                "Read-only review unavailable. Assess the original record independently.",
            };
          },
        );
        if (!fresh()) return;
        const keys = exampleKeys(t.acceptance);
        // An aggregate check can have a separate assigned case for its
        // supplemental procedure. It is a repair target, not a new verdict.
        const gapKeys = t.supplement?.bindings?.supplement?.startsWith("case:")
          ? [...keys, "supplement"]
          : keys;
        const missingCoverage = (r: any) =>
          keys.length > 0 &&
          (r.bindingKeys?.length ||
            r.bindingsOnly ||
            r.missingChecks?.length ||
            !Array.isArray(r.coverage) ||
            r.coverage.length !== keys.length ||
            keys.some(
              (_, i) =>
                typeof r.coverage[i] !== "string" || !r.coverage[i].trim(),
            ));
        const uncertain = (r: any) =>
          r.uncertain ||
          (r.approved === true && !!r.expandOnRejection?.length) ||
          r.failure === "unclear" ||
          !r.reason?.trim() ||
          (r.approved === true && r.failure && r.failure !== "none");
        // A narrowed packet never authorizes a correction. Give the
        // specialist all original inputs before acting on doubts or gaps.
        if (
          (narrow || first) &&
          ((routine && result?.uncertain !== false) ||
            (narrow?.priorSourceReview.confirmed &&
              result.priorStillValid !== true) ||
            result.approved !== true ||
            uncertain(result) ||
            missingCoverage(result) ||
            result.correction?.trim())
        ) {
          label("Escalating disputed or incomplete evidence with full sources");
          fullReview = true;
          result = await ask(
            "reviewer",
            {
              ...reviewInput,
              specialistReview: true,
              openIssue: result?.reason,
            },
            stop,
          );
          if (!fresh()) return;
        }
        // Resolve a dispute over coverage using the same fresh record first.
        // Asking for an identical rerun cannot clarify which stage owns a check.
        // If a requested prerequisite was clipped, bring its actual output
        // forward for independent review before requesting another execution.
        let records = reviewInput.task.linkedEvidence;
        const requests: string[] = [];
        let replaySources = [...(initialSources ?? [])];
        for (let attempt = 0; attempt < 2; attempt++) {
          const gaps = Array.isArray(result.missingChecks)
            ? result.missingChecks.filter(
                (g: any) =>
                  gapKeys.includes(g?.key) &&
                  typeof g.observe === "string" &&
                  g.observe.trim(),
              )
            : [];
          const issue = [
            result.reason,
            result.correction,
            ...gaps.map((g: any) => g.observe),
          ].join(" ");
          const rejected =
            result.approved === false && result.failure === "evidence";
          const ids = result.expandOnRejection;
          const targeted =
            (t.origin === "integration" ||
              (t.origin === "planned" && !t.writes.length)) &&
            !uncertain(result) &&
            gaps.length &&
            Array.isArray(ids) &&
            ids.every((id) => records?.some((r) => r.id === id));
          const request = targeted ? ids.join(" ") : issue;
          if (rejected) requests.push(request);
          const requestedEvidence =
            rejected && /\b(?:R|REQ|P)-\d+\b/i.test(request)
              ? linkedEvidence(root, p, t, requests.join(" "))
              : undefined;
          // A reviewer can request the actual assertions behind a fresh
          // replay. Only send complete, sealed sources for this exact run.
          const expandedSources =
            rejected &&
            targeted &&
            ids.length &&
            reviewInput.freshComponents?.length &&
            fresh()
              ? requestedReplaySources(
                  finalComponents(root, p, t),
                  reviewInput.freshComponents,
                  ids,
                  replaySources,
                  t.supplement?.script.length ?? 0,
                )
              : undefined;
          if (expandedSources) replaySources = expandedSources;
          const expanded =
            !!expandedSources ||
            requestedEvidence?.some((e) => {
              const old = records?.find((x) => x.id === e.id);
              return (
                "output" in e &&
                (!old ||
                  ("output" in old &&
                    ((old.truncated && !e.truncated) ||
                      (old.truncated &&
                        e.output.length > old.output.length))) ||
                  (e.setup &&
                    e.setup !== old.setup &&
                    /setup|teardown|runner|procedure|script|environment|storage|isolation|database|cleanup/i.test(
                      issue,
                    )))
              );
            });
          if (attempt && !expanded) break;
          // An explicit gap confined to the extra script does not dispute
          // the shared command. The corrected result still needs review.
          const extraOnly =
            rejected &&
            t.origin === "planned" &&
            t.supplement &&
            !uncertain(result) &&
            gaps.length &&
            (/supplement(?:al)?|extra check/i.test(issue) ||
              (fullReview &&
                t.suite?.isolated &&
                gaps.length === result.missingChecks.length &&
                namesBoundCases(t.supplement, gaps, issue))) &&
            (!/shared|reuse|replay|suite|command/i.test(issue) ||
              (!!binding &&
                result.sourceComplete === true &&
                !!primaryCoverage(t, keys, gaps, result) &&
                gaps.every(
                  (g: { observe: string }) =>
                    !/shared|reuse|replay|suite|command/i.test(g.observe),
                )));
          const disputed =
            incremental &&
            !result.approved &&
            (reviewInput.comparison?.identicalFiles ||
              ["verification", "evidence"].includes(result.failure));
          if (
            expanded ||
            (!!t.observation.reuse &&
              !extraOnly &&
              !(
                fullReview &&
                !uncertain(result) &&
                t.origin === "planned" &&
                t.suite?.isolated &&
                isolatedRejection(t.supplement, result, gapKeys)
              ) &&
              !result.approved &&
              ["evidence", "verification"].includes(result.failure)) ||
            disputed ||
            (proof &&
              (!result.approved ||
                uncertain(result) ||
                missingCoverage(result))) ||
            (uncertain(result) &&
              (incremental || !specialistReview(reviewInput.task)))
          ) {
            label(
              "Independent specialist review requested" +
                (proof
                  ? " · " +
                    redact(
                      result.reason?.slice(0, 240) || "Incomplete evidence",
                      t.services ?? [],
                    )
                  : ""),
            );
            if (expanded && requestedEvidence) records = requestedEvidence;
            fullReview = true;
            result = await ask(
              "reviewer",
              {
                ...reviewInput,
                task: { ...reviewInput.task, linkedEvidence: records },
                specialistReview: true,
                replaySources: replaySources.length ? replaySources : undefined,
                openIssue: expanded ? issue.trim() : result.reason,
              },
              stop,
            );
            if (!fresh()) return;
          } else break;
        }
        if (staleReuse()) return;
        // A newly disputed interpretation of an unchanged, approved result
        // needs investigation before it can authorize an unrelated edit.
        if (
          reviewInput.comparison?.identicalFiles &&
          !direct &&
          result.approved === false &&
          result.failure === "product"
        )
          result = { ...result, failure: "unclear" };
        if (uncertain(result))
          result = { ...result, approved: false, failure: "unclear" };
        const evidence = p.evidence.findLast(
          (e) => e.id === t.id && e.revision === version,
        );
        if (!evidence) throw Error("Missing verification evidence.");
        if (result.approved && missingCoverage(result)) {
          if (t.retryKey !== "coverage-format") {
            t.retryKey = "coverage-format";
            t.finding =
              "Missing observations for the required checks (" +
              keys.join(", ") +
              "). Check the existing evidence again. Report one field per example and reject if actual observations are missing.";
            evidence.diagnosis = t.finding;
            label("Rechecking the review report against the existing evidence");
            return;
          }
          route(
            t,
            "review",
            "Review report is still incomplete. Retry review using the recorded results. Require a rejection if observations are missing.",
          );
          return;
        }
        // A genuine rejection must not inherit the report-only retry path.
        if (t.retryKey === "coverage-format") delete t.retryKey;
        evidence.review =
          result.reason +
          (result.approved && t.acceptance
            ? "\n" + result.coverage.join("\n")
            : "");
        if (result.approved !== true || !result.reason?.trim()) {
          evidence.diagnosis = redact(
            [result.reason, result.correction].filter(Boolean).join(" "),
            t.services ?? [],
          );
          // A passing addition can be a model's near miss. A code review
          // can flag it, but a product edit still needs a failing example.
          if (
            direct &&
            (direct.added || direct.extra) &&
            result.failure === "product" &&
            !p.evidence
              .slice(direct.offset)
              .some(
                (e) =>
                  e.id === t.id &&
                  !e.observation.ok &&
                  e.observation.exit !== null,
              )
          ) {
            result = { ...result, failure: "evidence" };
            evidence.diagnosis =
              "Reproduce the exact report before editing. " +
              evidence.diagnosis;
          }
          if (
            !uncertain(result) &&
            result.approved === false &&
            ["verification", "evidence"].includes(result.failure)
          ) {
            evidence.bindingRepair = bindingRequest(
              evidence.supplement,
              result.bindingKeys,
              result.bindingsOnly,
              result.missingChecks,
              result.replayOwner,
            );
          }
          const isolatedGap =
            result.failure === "verification" &&
            binding &&
            result.sourceComplete === true &&
            result.approved === false &&
            fullReview &&
            !uncertain(result) &&
            Array.isArray(result.confirmedIsolated) &&
            result.confirmedIsolated.length &&
            Array.isArray(result.missingChecks) &&
            result.missingChecks.length &&
            result.missingChecks.every(
              (m: any) =>
                gapKeys.includes(m?.key) &&
                m.observe?.trim() &&
                t.supplement?.bindings?.[m.key]?.startsWith("case:"),
            );
          if (result.failure === "evidence" || isolatedGap) {
            if (
              t.origin === "integration" &&
              result.approved === false &&
              !uncertain(result) &&
              t.supplement &&
              result.direction?.category === "coverage" &&
              result.serialCases?.length
            ) {
              const sorted = orderedFinal(t.supplement, result.serialCases);
              if (sorted && sorted.script !== t.supplement.script) {
                evidence.serialCases = [...result.serialCases];
                evidence.orderOnly =
                  result.orderOnly === true && !result.bindingKeys?.length;
              }
            }
            if (isolatedGap) evidence.isolatedReviewGap = true;
            else evidence.coverageGap = true;
            if (
              binding &&
              records === reviewInput.task.linkedEvidence &&
              fullReview &&
              result.sourceComplete === true &&
              result.approved === false &&
              !uncertain(result) &&
              result.missingChecks?.length
            )
              evidence.sourceReviewKey = binding;
            if (Array.isArray(result.missingChecks)) {
              evidence.missingChecks = reviewedGaps(
                gapKeys,
                result.missingChecks,
                t.supplement?.caseIds ?? [],
                (value) => redact(value, t.services ?? []),
              );
              if (evidence.missingChecks.some((g) => g.key === "supplement"))
                delete evidence.sourceReviewKey;
              if (evidence.sourceReviewKey === binding && binding) {
                const confirmed = isolatedGap
                  ? undefined
                  : primaryCoverage(t, keys, evidence.missingChecks, result);
                const isolated = isolatedCoverage(
                  t,
                  keys,
                  evidence.missingChecks,
                  result,
                );
                if (isolated)
                  evidence.isolatedCoverage = Object.fromEntries(
                    Object.entries(isolated).map(([k, v]) => [
                      k,
                      redact(v, t.services ?? []),
                    ]),
                  );
                if (confirmed)
                  evidence.primaryCoverage = Object.fromEntries(
                    Object.entries(confirmed).map(([k, v]) => [
                      k,
                      redact(v, t.services ?? []),
                    ]),
                  );
              }
            }
          }
          if (direct && ["verification", "evidence"].includes(result.failure)) {
            delete direct.added;
            delete direct.extra;
            direct.probed = false;
          }
          classifyFailure(
            t,
            result.failure ?? "product",
            // The handoff already carries the requirement and expected result.
            // Full interaction logs stay in evidence for independent review.
            (t.observation.journey?.length || t.localJourney) &&
              result.reason?.trim() &&
              result.correction?.trim()
              ? evidence.diagnosis
              : [
                  t.action,
                  t.expected,
                  t.observation.output,
                  result.reason,
                  result.correction,
                ].join("\n"),
            recordDirection(result, evidence),
            evidence.missingChecks?.map((g) => g.key),
          );
          prepareRepair(result);
          label(
            "Review requires changes — " + result.correction?.slice(0, 400),
          );
          return;
        }
        if (supporting.length) {
          if (!supportingRows(root, p, t, evidence, supporting)) {
            t.stage = "verify";
            delete t.observation;
            label("Earlier evidence changed · checking again");
            return;
          }
          evidence.supporting = supporting;
        }
        if (
          standaloneReplay &&
          ["python", "node"].includes(
            (t.suite ? t.supplement : t.check)?.runtime ?? "",
          )
        ) {
          const candidate: Task = {
            ...t,
            stage: "done",
            verdict: evidence.review,
            failures: 0,
            escalations: 0,
            finding: undefined,
          };
          rememberSupplement(p, candidate);
          sealComponent(p, candidate);
          if (!replayCheck(root, p, candidate)) {
            const issue =
              "FINAL needs a self-contained replay. Rerun every required case in one approved script (at most " +
              verificationScriptLimit +
              " characters), preserving setup and all working assertions. Use fresh observations only.";
            evidence.diagnosis = issue;
            classifyFailure(t, "verification", issue);
            label(issue);
            return;
          }
        }
        delete t.retryKey;
        delete t.previousDirections;
        if (before && t.acceptance)
          before.after = {
            revision: t.revision,
            observations: t.acceptance.preserve.map((_, i) =>
              redact(result.coverage[i + 1], t.services ?? []),
            ),
          };
        if (t.acceptance) evidence.coverageDigest = coverageDigest(t, evidence);
        t.stage = "done";
        delete t.verificationIssue;
        delete t.verificationRepair;
        delete t.repairStrategy;
        delete t.verificationAttempts;
        t.verdict = evidence.review;
        t.regressions = confirmedCases(t, result.regressions);
        if (t.origin === "planned" && t.observation.journey?.length)
          t.approvedSteps = {
            scenarios: t.observation.scenarios,
            key: procedureKey(t),
            steps: t.observation.journey,
          };
        else delete t.approvedSteps;
        if (
          direct?.extra &&
          !t.extraChecks?.some((x) => x.script === direct.extra!.script)
        )
          t.extraChecks = [...(t.extraChecks ?? []), direct.extra];
        rememberSupplement(p, t);
        sealComponent(p, t);
        register(p, t);
        const fact = result.lesson?.trim() || result.reason.trim();
        t.lesson = {
          text: redact(fact, t.services ?? []).slice(0, 600),
          revision: t.revision,
          snapshot: start,
        };
        t.finding = undefined;
        t.failures = 0;
        t.escalations = 0;
        channel.clear(t);
        label("Verified and reviewed");
      }
    } catch (error) {
      if (stop.aborted || version !== t.revision) return;
      if (stage === "manager") block(t, String(error) + " · " + t.finding);
      else route(t, stage, String(error));
    } finally {
      if (t.stage === "blocked" && t.waitingManual)
        label("Waiting for browser observations");
      else if (t.stage === "blocked")
        label(
          (t.waitingForTools
            ? "Verification blocked — "
            : "Needs a decision — ") + t.finding?.slice(0, 600),
        );
      save();
    }
  }
  try {
    check();
    for (const t of p.tasks) {
      if (t.waitingForTools) {
        if (
          t.finding?.startsWith("Project files changed during verification")
        ) {
          const peer = p.tasks.find(
            (x) =>
              x.stage === "done" &&
              x.snapshot &&
              scope(p, t).every((path) => scope(p, x).includes(path)) &&
              signature(root, scope(p, x)) === x.snapshot &&
              !coverageGaps(p).includes(x.id),
          );
          event(
            p,
            t.id +
              " · Project manager checked current files" +
              (peer ? " against " + peer.id : "") +
              " · repeating verification",
          );
        }
        t.stage = t.previous === "edit" ? "edit" : "verify";
        delete t.waitingForTools;
        delete t.finding;
      }
    }
    refresh(s, p);
    if (!p.behaviour) p.behaviour = prepareBehaviour(root, p);
    if (
      p.tasks.some((t) => t.walk) &&
      p.environmentPlan?.preview !==
        digest(process.env.DELIBERATOR_PREVIEW_URL ?? "")
    )
      throw Error("Restore the approved browser preview or revise the plan.");
    if (fixtureEvidence(p.environmentPlan)?.some((f) => !f.unchanged))
      throw Error(
        "The verification fixtures have changed. Restore the originals or revise the plan.",
      );
    if (p.baseline && !opts.pause?.())
      await usage.run({ root: s.root, session: p.session }, () =>
        captureBaselines(
          root,
          p,
          ask,
          stop,
          save,
          say,
          opts.verify,
          opts.beforeOnly,
          opts.concurrency ||
            (capacity(history()) === 1 ? 1 : draftingCapacity(history(), 4)),
        ),
      );
    const eligibleWork = (lookAhead = false) => {
      const held = baselineGate(p);
      return ready(p.tasks, new Set(active.keys()), lookAhead).filter(
        (t) =>
          !held(t).length &&
          !(
            t.stage === "analyze" &&
            deferredAnalysis.has(t) &&
            p.tasks.some((x) => t.depends.includes(x.id) && x.stage !== "done")
          ),
      );
    };
    while (true) {
      check();
      if (!opts.pause?.()) {
        const rows = history();
        const spending = monitor(rows);
        if (spending && rows.length) event(p, "Usage checkpoint · " + spending);
        const nextLimit = Math.min(
          6,
          Math.max(1, Math.floor(opts.concurrency || capacity(rows))),
        );
        if (nextLimit !== limit) {
          limit = nextLimit;
          say(
            "Project manager · up to " + limit + " independent steps at once",
          );
        }
        const draftLimit = draftingCapacity(rows, limit, opts.concurrency);
        const foreground = () =>
          Math.max(1, Math.min(limit, draftLimit - busyDrafts()));
        let candidates = eligibleWork(true);
        if (p.mode === "autonomous")
          for (const t of candidates) {
            if (t.stage === "analyze" && isolatedCreation(root, t)) {
              t.stage = "edit";
              say(
                t.id +
                  " · Using reviewed instructions for a new independent file",
              );
            }
          }
        if (
          opts.draftFinal &&
          !opts.beforeOnly &&
          !opts.manual &&
          !finalDraft.started &&
          limit >= 3 &&
          new Set(active.values()).size < limit &&
          candidates.length
        ) {
          const candidate = draftCandidate(p);
          if (candidate) beginDraft(candidate);
        }
        while (
          new Set(active.values()).size < foreground() &&
          candidates.length
        ) {
          const t = candidates.find((t) =>
            p.mode === "autonomous"
              ? // Allow an in-flight sibling to finish the same isolated check
                // before review. No worker waits inside a batch for a future job.
                !(
                  limit > 1 &&
                  suiteReview(t) &&
                  p.tasks.some(
                    (x) =>
                      active.has(x.id) &&
                      x.stage === "verify" &&
                      suitePeers(t, x),
                  )
                )
              : p.approved.includes(t.id),
          );
          if (!t) break;

          const directed =
            t.stage === "verify" &&
            t.verificationIssue &&
            (p.evidence.findLast((e) => e.id === t.id)?.directFix ||
              p.evidence.findLast((e) => e.id === t.id)?.runnerRetry) &&
            repairTemplate(p, t, signature(root, scope(p, t)));
          const pressure =
            p.mode === "autonomous" &&
            !directed &&
            !(
              t.stage === "verify" &&
              t.verificationRepair &&
              t.verificationRepair.count <= 3
            ) &&
            !tickets.has(t) &&
            retryAlert(t, rows);
          if (pressure) {
            t.retryAlert = pressure;
            const reason =
              pressure.cause +
              " · " +
              pressure.role +
              " · " +
              pressure.calls +
              " calls · current revision " +
              t.revision;
            say(t.id + " · Manager redirect · " + reason);
            route(t, t.stage, [reason, t.finding].filter(Boolean).join("\n"));
          }
          const group =
            p.mode === "autonomous" && limit > 1
              ? groupFor(
                  t,
                  candidates.filter(
                    (candidate) =>
                      candidate === t || !retryAlert(candidate, rows),
                  ),
                  rows
                    .slice(-4)
                    .every(
                      (r) =>
                        r.ok &&
                        r.tokens &&
                        !r.compactions &&
                        r.window &&
                        r.peak < r.window * 0.25,
                    )
                    ? 6
                    : 4,
                )
              : [t];
          const batch =
            group.length > 1 ? rendezvous(group, ask, stop) : undefined;
          if (batch)
            say(
              "Shared " +
                t.stage +
                " request · " +
                group.map((x) => x.id).join(", "),
            );
          const worker = Promise.all(
            group.map((x) =>
              usage.run(
                {
                  root: s.root,
                  session: p.session,
                  task: x.id,
                  revision: x.revision,
                },
                async () => {
                  try {
                    await step(x, batch);
                  } finally {
                    await batch?.leave(x.id);
                  }
                },
              ),
            ),
          )
            .then(() => {})
            .finally(() => {
              for (const x of group) active.delete(x.id);
            });
          for (const x of group) active.set(x.id, worker);
          candidates = eligibleWork(true);
        }
        // Dispatch ready work first and always leave a foreground worker.
        if (
          opts.draftFinal &&
          !opts.beforeOnly &&
          !opts.manual &&
          active.size &&
          limit >= 3 &&
          (!candidates.length || new Set(active.values()).size >= limit) &&
          new Set(active.values()).size + busyDrafts() < draftLimit
        ) {
          for (const candidate of dependentCandidates(p)) {
            if (dependentDrafts.has(candidate.id) || active.has(candidate.id))
              continue;
            const draft = new FinalDraft();
            dependentDrafts.set(candidate.id, draft);
            beginDraft(candidate, draft);
            if (new Set(active.values()).size + busyDrafts() >= draftLimit)
              break;
          }
        }
      }
      if (!active.size) {
        if (refresh(s, p)) continue;
        if (p.tasks.every((t) => t.stage === "done")) {
          const gaps = coverageGaps(p);
          if (gaps.length) {
            say(
              "Rechecking missing or changed review evidence for " +
                gaps.join(", "),
            );
            invalidate(p, gaps, say, { evidenceOnly: true });
            persist(s, p);
            continue;
          }
          if (fixtureEvidence(p.environmentPlan)?.some((f) => !f.unchanged))
            throw Error(
              "A protected fixture changed. Check its contents before completion.",
            );
          if (p.inventoryHash) {
            const result = audit(root, p);
            if (!result.ok)
              throw Error(
                "File scope changed before completion: " + result.output,
              );
          }
          p.status = "complete";
        } else if (opts.pause?.()) p.status = "paused";
        else {
          p.status = "blocked";
          const wait = baselineWait(p);
          if (wait) say(wait.hint);
          else if (eligibleWork().length) p.status = "paused";
        }
        break;
      }
      await Promise.race(active.values());
      refresh(s, p);
    }
  } catch (e) {
    stopReason = signal.aborted ? "Cancelled" : String(e);
    local.abort();
    await Promise.allSettled(active.values());
    p.status = "paused";
  } finally {
    await Promise.all(
      [finalDraft, ...dependentDrafts.values()].map((d) => d.close()),
    );
    await pool.close();
    finishCorrections(p);
    monitor(history(), true);
    say(
      stopReason ||
        (p.status === "blocked" && p.tasks.some((t) => t.waitingManual)
          ? "Waiting for a browser check"
          : "Implementation " + p.status),
    );
    save();
  }
}
