import { checkDirection, requiresSupplement } from "./verification-contract.ts";
import { commandProof } from "./review-sharing.ts";
import { evidenceTask, specialistReview } from "../routing.ts";
import { splitCases } from "./isolated.ts";
import { hash, type Check } from "./workspace.ts";
import { currentReuse, localSuite } from "./suite-runner.ts";
import { repairStamp } from "./procedures.ts";
import type { Project, Task } from "./graph.ts";

// A rejection can go directly to repair when every missing observation
// names its own bound case. This never approves a check or an edit.
export function namesBoundCases(
  check: Task["supplement"],
  gaps: { key: string; observe: string }[],
  issue: string,
) {
  if (
    !check?.caseIds?.length ||
    !gaps.length ||
    /shared|reuse|replay|suite|command|primary|disput/i.test(issue)
  )
    return false;
  return gaps.every(({ key, observe }) => {
    const ids = observe.match(/\bS[1-9]\d*\b/g);
    return (
      !!ids?.length &&
      ids.every(
        (id) =>
          check.caseIds!.includes(id) && check.bindings?.[key] === "case:" + id,
      )
    );
  });
}

// This only routes an explicit rejection to verification repair. Never
// accept a result or authorize product edits based on this classification.
export function isolatedRejection(
  check: Task["supplement"],
  result: any,
  gapKeys: string[],
) {
  if (
    !check?.caseIds?.length ||
    result?.supplementOnly !== true ||
    result.approved !== false ||
    result.uncertain !== false ||
    !["evidence", "verification"].includes(result.failure) ||
    !["timing", "coverage", "assertion", "selector", "setup"].includes(
      result.direction?.category,
    ) ||
    !result.direction?.fix?.trim() ||
    result.expandOnRejection?.length ||
    !Array.isArray(result.missingChecks)
  )
    return false;
  // A links-only rejection intentionally has no missing observations.
  // Limit it to existing isolated cases. The corrected map still requires
  // execution and independent review, even if the script stays identical.
  if (!result.missingChecks.length) {
    const keys = result.bindingKeys;
    return (
      result.bindingsOnly === true &&
      result.failure === "evidence" &&
      result.direction.category === "coverage" &&
      !result.orderOnly &&
      !result.serialCases?.length &&
      !result.replayOwner &&
      check.caseIds.length > 1 &&
      Array.isArray(keys) &&
      keys.length > 0 &&
      new Set(keys).size === keys.length &&
      keys.every((key: string) => {
        const value = check.bindings?.[key];
        return (
          gapKeys.includes(key) &&
          value?.startsWith("case:") &&
          check.caseIds!.includes(value.slice(5))
        );
      })
    );
  }
  return result.missingChecks.every((g: { key: string; observe: string }) => {
    const location = check.bindings?.[g?.key];
    return (
      gapKeys.includes(g?.key) &&
      typeof g?.observe === "string" &&
      !!g.observe.trim() &&
      location?.startsWith("case:") &&
      check.caseIds!.includes(location.slice(5))
    );
  });
}

type ReviewTask = {
  notes?: unknown;
  knowledge?: unknown;
  outcome?: unknown;
  linkedEvidence?: unknown;
  preEdit?: { observed?: unknown; originalSources?: Record<string, string> };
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
      Array.isArray(task.notes)
        ? task.notes.map((n) =>
            n && typeof n === "object" ? [n.text, n.reason] : n,
          )
        : task.notes,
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
  // FINAL may carry individual findings only with fresh, fully bound
  // isolated proofs. Product sources and observations remain in view.
  const final = t.origin === "integration" && t.id === "FINAL";
  // Sensitive corrections must keep every source and every reading in
  // specialist review. Only explicitly confirmed isolated bodies may shrink.
  const sensitive = !final && sensitiveScope(t, task);
  const strict = final || sensitive;
  const components = final
    ? p.evidence.findLast((e) => e.id === t.id)?.components
    : undefined;
  if (components?.length) {
    // A component is replayed, never substituted by an earlier result.
    // Bind its digest, revision and complete output into the review key.
    const primary = primaryOutput(t.observation?.output);
    if (
      !primary ||
      components.some(
        (c) =>
          !c.executed ||
          !c.digest ||
          !primary.includes("\nFresh component " + c.id + ":\n") ||
          !p.tasks.some(
            (x) =>
              x.id === c.id && x.stage === "done" && x.revision === c.revision,
          ),
      )
    )
      return;
  }
  if (
    strict &&
    (!t.suite ||
      !t.supplement?.bindings ||
      !t.supplement.caseIds?.length ||
      !t.supplement.caseIds.every((id) => t.observation?.caseProofs?.[id]) ||
      !primaryOutput(t.observation?.output) ||
      t.observation?.reuse ||
      t.runnerSettings?.length ||
      t.services?.length ||
      t.readiness?.missing.length ||
      !t.observation?.ok ||
      t.observation.failedCases?.length)
  )
    return;
  if (
    (!final && t.origin !== "planned") ||
    t.escalations ||
    t.extraChecks?.length ||
    t.snapshot !== snapshot ||
    !t.observation?.ok ||
    t.observation.exit !== 0 ||
    (t.observation.reuse && (!root || !currentReuse(root, t)))
  )
    return;
  if (!t.suite) {
    // A standalone program has no independent primary result to carry.
    // Bind only the source review. Reassess the entire changed check.
    if (
      !t.check ||
      !["node", "python"].includes(t.check.runtime) ||
      t.supplement ||
      t.manualBrowser ||
      t.services?.length ||
      t.runnerSettings?.length ||
      t.permissions?.some(
        (k) => k !== "workspace-write" || !t.approvedPermissions?.includes(k),
      ) ||
      t.tools?.some(
        (k) => k === "browser" || k.startsWith("mcp:") || k.startsWith("env:"),
      ) ||
      !t.readiness?.access?.authorized ||
      t.readiness.access.pending?.length ||
      t.readiness.access.missing.length ||
      t.readiness.missing.length ||
      t.observation.reuse ||
      !t.observation.output.trim()
    )
      return;
    return hash(
      JSON.stringify([
        "standalone",
        p.contract,
        t.id,
        t.revision,
        snapshot,
        t.title,
        t.instructions,
        t.action,
        t.expected,
        t.acceptance,
        t.depends,
        t.verifyAfter,
        t.reads,
        t.writes,
        t.imported,
        t.clarification,
        t.tools,
        t.permissions,
        t.approvedPermissions,
        t.readiness,
        t.changes,
        t.patches,
        p.notes,
        p.items,
        p.baseline?.[t.id],
        task.preEdit,
        task.outcome,
        task.notes,
        task.knowledge,
        task.linkedEvidence,
        t.check.runtime,
        t.check.permissions,
      ]),
    );
  }
  if (
    !t.supplement ||
    !t.suite.isolated ||
    !localSuite(t) ||
    t.check?.script !== t.suite.check.script
  )
    return;
  const stamp = repairStamp(p, t, {
    ...t.supplement,
    script: "",
    caseIds: undefined,
    bindings: undefined, // recheck each binding against the corrected program below
  });
  // Bind everything except the supplemental program under correction.
  if (!stamp) return;
  const key = hash(
    JSON.stringify([
      stamp,
      ...(strict
        ? [
            t.origin,
            t.title,
            t.supplement.caseIds,
            t.supplement.bindings,
            p.inventoryHash,
            components,
          ]
        : []),
      t.revision,
      t.verifyAfter,
      t.imported,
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
      task.outcome,
      task.notes,
      task.preEdit,
    ]),
  );
  return sensitive ? "isolated:" + key : key;
}
// Carry only explicit independent findings, never infer success from the
// absence of a complaint. Reject an entire case if any bound key is in doubt.
export function isolatedCoverage(
  t: Task,
  keys: string[],
  missing: { key: string }[],
  result: { confirmedIsolated?: unknown; coverage?: unknown },
) {
  if (
    !Array.isArray(result.confirmedIsolated) ||
    !Array.isArray(result.coverage) ||
    result.coverage.length !== keys.length ||
    !missing.length
  )
    return;
  const bindings = t.supplement?.bindings;
  if (!bindings) return;
  const confirmed: Record<string, string> = {};
  for (const key of result.confirmedIsolated) {
    const i = keys.indexOf(key);
    if (i < 0 || typeof key !== "string") continue;
    const location = bindings[key],
      value = result.coverage[i];
    if (
      !location?.startsWith("case:") ||
      !t.observation?.caseProofs?.[location.slice(5)] ||
      missing.some((m) => bindings[m.key] === location) ||
      typeof value !== "string" ||
      !value.trim() ||
      value.length > 480
    )
      continue;
    confirmed[key] = value;
  }
  if (Object.keys(confirmed).length) return confirmed;
}

// A reviewer may request an additional isolated scenario. Reconstruct the
// previous layout's key from CURRENT inputs only for an append-only repair.
// All original positions and unaffected bindings must be unchanged. The
// caller still compares each carried proof and reviews every new case.
export function correctionKey(
  p: Project,
  t: Task,
  snapshot: string,
  task: ReviewTask,
  root: string,
  previous: Entry | undefined,
  current: string | undefined,
) {
  const old = previous?.supplement;
  const next = t.supplement;
  if (
    !current ||
    t.origin !== "integration" ||
    t.id !== "FINAL" ||
    !previous?.sourceReviewKey ||
    !previous.missingChecks?.length ||
    !old?.caseIds?.length ||
    !old.bindings ||
    !next?.caseIds ||
    !next.bindings ||
    next.caseIds.length <= old.caseIds.length ||
    old.caseIds.some((id, i) => next.caseIds![i] !== id) ||
    new Set(next.caseIds).size !== next.caseIds.length ||
    Object.keys(old.bindings).length !== Object.keys(next.bindings).length
  )
    return current;
  const added = new Set(
    next.caseIds.slice(old.caseIds.length).map((id) => "case:" + id),
  );
  for (const [key, location] of Object.entries(old.bindings)) {
    const target = next.bindings[key];
    if (
      location !== target &&
      (!added.has(target) || !previous.missingChecks.some((m) => m.key === key))
    )
      return current;
  }
  return sourceKey(
    p,
    {
      ...t,
      supplement: { ...next, caseIds: old.caseIds, bindings: old.bindings },
    },
    snapshot,
    task,
    root,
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
    (t.suite
      ? JSON.stringify(previous.check) !== JSON.stringify(t.check)
      : !t.check ||
        previous.check.runtime !== t.check.runtime ||
        previous.check.script === t.check.script ||
        !!previous.supplement ||
        !!t.supplement) ||
    !previous.review ||
    !previous.diagnosis ||
    !(previous.coverageGap || previous.isolatedReviewGap) ||
    !previous.missingChecks?.length ||
    previous.revision !== t.revision ||
    previous.snapshot !== t.snapshot ||
    !previous.observation.ok ||
    previous.observation.exit !== 0 ||
    (t.suite &&
      (!previous.supplement ||
        !t.supplement ||
        previous.supplement.runtime !== t.supplement.runtime ||
        (previous.supplement.script === t.supplement.script &&
          JSON.stringify(previous.supplement.bindings) ===
            JSON.stringify(t.supplement.bindings)))) ||
    (previous.isolatedReviewGap
      ? t.verificationIssue !== "verification"
      : t.verificationIssue !== "evidence")
  )
    return;
  // Retain every product edit and every source explicitly named in the gap.
  const issue = JSON.stringify([previous.diagnosis, previous.missingChecks]);
  const final = t.origin === "integration";
  const sensitive = key.startsWith("isolated:");
  const keep =
    sensitive || final || previous.isolatedReviewGap
      ? sources
      : sources.filter(
          (x) =>
            t.writes.includes(x.path) ||
            issue.includes(x.path.split("/").at(-1)!),
        );
  const omitted = sources.filter((x) => !keep.includes(x));
  const primary = primaryOutput(t.observation?.output);
  let confirmed: Record<string, string> | undefined;
  if (
    t.suite &&
    previous.supplement &&
    t.supplement &&
    primary &&
    primary === primaryOutput(previous.observation.output)
  ) {
    for (const [key, value] of Object.entries(
      sensitive ? {} : (previous.primaryCoverage ?? {}),
    )) {
      const old = previous.supplement.bindings?.[key];
      if (
        old !== t.supplement.bindings?.[key] ||
        (previous.supplement.bindings !== undefined && !old) ||
        (old &&
          previous.missingChecks.some(
            (m) => t.supplement?.bindings?.[m.key] === old,
          ))
      )
        continue;
      confirmed = { ...confirmed, [key]: value };
    }
    for (const [key, value] of Object.entries(
      previous.isolatedCoverage ?? {},
    )) {
      const location: string | undefined = previous.supplement.bindings?.[key];
      if (
        !location?.startsWith("case:") ||
        t.supplement.bindings?.[key] !== location ||
        previous.missingChecks.some(
          (m) => t.supplement?.bindings?.[m.key] === location,
        )
      )
        continue;
      const id = location.slice(5),
        proof = previous.observation.caseProofs?.[id];
      if (
        typeof proof === "string" &&
        proof &&
        proof === t.observation?.caseProofs?.[id]
      )
        confirmed = { ...confirmed, [key]: value };
    }
  }
  if ((final || previous.isolatedReviewGap) && !confirmed) return;
  if (
    !confirmed &&
    omitted.reduce((n, x) => n + (x.content?.length ?? 0), 0) < 2400
  )
    return;
  // Only elide whole isolated bodies whose every binding has a fresh,
  // identical proof and explicit approval. Keep setup and all observations.
  const check = t.supplement;
  let compact;
  const omittedCases: string[] = [];
  if (
    confirmed &&
    check?.caseIds &&
    check.bindings &&
    previous.supplement?.caseIds
  ) {
    const bindings = Object.entries(check.bindings);
    const old = Object.entries(previous.supplement.bindings ?? {});
    const parts = splitCases(check)!;
    const bodies = check.script.split(
      /\n(?:#|\/\/) __DELIBERATOR_CASE__ [-.\w]+\n/,
    );
    const marker = check.runtime === "python" ? "#" : "//";
    const script = parts.reduce((s, { id }, i) => {
      const location = "case:" + id;
      const keys = [...bindings, ...old]
        .filter(([, v]) => v === location)
        .map(([k]) => k);
      let body = bodies[i + 1];
      if (
        body.length > 240 &&
        keys.length &&
        keys.every((k) => Object.hasOwn(confirmed!, k))
      ) {
        body = marker + " Unchanged isolated case, see confirmed findings";
        omittedCases.push(id);
      }
      return s + "\n" + marker + " __DELIBERATOR_CASE__ " + id + "\n" + body;
    }, bodies[0]);
    if (omittedCases.length) compact = { ...check, script };
  }
  if (sensitive && !compact) return;
  return {
    ...(compact ? { supplement: compact } : {}),
    sources: keep,
    specialistReview: true,
    priorSourceReview: {
      confirmed,
      ...(compact ? { omittedCases } : {}),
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
  t: Task,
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
      requiresSupplement(t.acceptance, key) ||
      (t.supplement?.bindings
        ? !/^primary:[1-9]\d*$/.test(t.supplement.bindings[key] ?? "")
        : !/^(preserve\d+|sharedCheck)$/.test(key)) ||
      !/^(preserve\d+|sharedCheck|change|edge\d+|blueprint|regression\d+)$/.test(
        key,
      ) ||
      (!!t.supplement?.bindings?.[key] &&
        missing.some(
          (m) =>
            t.supplement?.bindings?.[m.key] === t.supplement?.bindings?.[key],
        )) ||
      typeof value !== "string" ||
      !value.trim() ||
      value.length > 480
    )
      continue;
    rows[key] = value;
  }
  if (Object.keys(rows).length) return rows;
}

// Evaluate before compacting the request. Dependencies must have current
// independently reviewed records from linkedEvidence. They do not prove
// this task — the reviewer still checks its own actual observations.
export function evidenceOnly(t: Task, task: ReviewTask) {
  const r = t.readiness,
    o = t.observation;
  if (
    !evidenceTask(task) ||
    !evidenceTask(t) ||
    t.origin !== "planned" ||
    t.writes.length ||
    t.extraChecks?.length ||
    t.runnerSettings?.length ||
    t.tickets?.length ||
    t.failedAt ||
    t.finding ||
    t.retryKey ||
    t.verificationIssue ||
    t.direction ||
    t.rebindReason ||
    !r?.access?.authorized ||
    r.missing.length ||
    r.access.missing.length ||
    r.access.pending?.length ||
    !o?.ok ||
    o.exit !== 0 ||
    !o.output.trim() ||
    !t.check
  )
    return false;
  const records = task.linkedEvidence;
  if (
    t.depends.some(
      (id) =>
        !Array.isArray(records) ||
        !records.some((e) => e.id === id && e.exit === 0),
    )
  )
    return false;
  if (t.check.runtime === "inventory") {
    if (
      t.tools?.length !== 1 ||
      t.tools[0] !== "inventory" ||
      t.services?.length ||
      t.permissions?.length ||
      t.supplement
    )
      return false;
    try {
      const report = JSON.parse(o.output);
      return (
        report.outsideCount === 0 &&
        report.outsideApprovedWrites?.length === 0 &&
        Array.isArray(report.changed) &&
        report.changed.length === report.indexedTextChanges &&
        report.changed.every(
          (path: unknown) =>
            typeof path === "string" &&
            !/(?:^|[^a-z])(?:auth(?:entication|orization)?|login|sessions?|credentials?|tokens?|passwords?|secrets?|permissions?|security|billing|payments?|migrations?)(?:[^a-z]|$)/i.test(
              path,
            ) &&
            t.reads.includes(path) &&
            Object.hasOwn(task.preEdit?.originalSources ?? {}, path),
        )
      );
    } catch {
      return false;
    }
  }
  if (
    !t.suite?.isolated ||
    !localSuite(t) ||
    t.check.runtime !== "command" ||
    t.check.script !== t.suite.check.script
  )
    return false;
  const proof = commandProof({ script: t.check, observation: o });
  if (
    !proof ||
    proof.commands.some((c: any) => (c.exit ?? 0) !== 0 || !c.stdout.trim())
  )
    return false;
  if (!t.supplement) return !proof.suffix;
  return (
    !!o.comparisonsChecked &&
    o.comparisonsChecked <= 4 &&
    !t.supplement.caseIds?.length &&
    proof.suffix.startsWith("\nSupplemental observations:\n")
  );
}

// This packet can only diagnose a rejected verifier. It never authorizes
// product changes, accepts an outcome, or replaces independent review.
export function isolatedScriptFailure(
  t: Task,
  primaryFailed: boolean,
  evidence?: Project["evidence"],
) {
  const obs = t.observation;
  const failed = obs?.failedCases;
  const a = t.readiness?.access;
  const check = t.supplement;
  // A scoped repair can introduce a new child interpreter error. Offer
  // one diagnosis to Luna, never approval or a repeated syntax failure.
  const childError =
    /^Child failure at launcher line \d+ child exit 1 (?:SyntaxError|ReferenceError)\b/m;
  const prior = evidence?.filter(
    (e) =>
      e.id === t.id && e.revision === t.revision && e.snapshot === t.snapshot,
  );
  const newChildError =
    t.origin === "planned" &&
    t.verificationIssue === "verification" &&
    t.verificationRepair?.count === 1 &&
    !t.repairStrategy &&
    !obs?.combinedFailure &&
    failed?.length === 1 &&
    !!obs &&
    childError.test(obs.output) &&
    prior &&
    prior.length > 1 &&
    prior.at(-1)?.observation === obs &&
    !prior.slice(0, -1).some((e) => childError.test(e.observation.output));
  // The first execution of a new coverage case can expose a script error.
  // This is its first diagnosis, even though a review requested the case.
  const addedCase =
    t.verificationIssue === "evidence" &&
    t.failures === 1 &&
    t.verificationRepair?.count === 1 &&
    t.verificationRepair.direction.category === "coverage" &&
    !t.repairStrategy &&
    !obs?.combinedFailure;
  if (
    primaryFailed ||
    !obs ||
    obs.ok ||
    obs.exit !== 1 ||
    !failed?.length ||
    !check?.caseIds?.length ||
    !failed.every((id) => check.caseIds!.includes(id)) ||
    t.escalations ||
    (!addedCase &&
      !newChildError &&
      (t.failures ||
        t.verificationRepair ||
        t.verificationIssue ||
        t.finding)) ||
    t.runnerSettings?.length ||
    t.services?.length ||
    !a?.authorized ||
    a.pending?.length ||
    a.missing.length ||
    t.readiness?.missing.length ||
    !t.suite?.isolated ||
    !localSuite(t) ||
    t.check?.runtime !== "command" ||
    t.check.script !== t.suite.check.script ||
    !["node", "python"].includes(check.runtime) ||
    !obs.output.trim()
  )
    return;
  const lines = check.script.split("\n");
  let show = true;
  const script = lines
    .map((line) => {
      const id = /^(?:#|\/\/) __DELIBERATOR_CASE__ ([-.\w]+)$/.exec(line)?.[1];
      if (id) show = failed.includes(id);
      return id || show ? line : "";
    })
    .join("\n");
  return { ...check, script };
}

export function scriptCorrection(result: any) {
  if (
    result?.approved !== false ||
    result.uncertain !== false ||
    result.failure !== "verification" ||
    !result.reason?.trim() ||
    !result.correction?.trim()
  )
    return;
  try {
    const direction = checkDirection(result.direction);
    if (!["selector", "setup", "timing", "syntax"].includes(direction.category))
      return;
    return {
      approved: false,
      uncertain: false,
      failure: "verification",
      reason: result.reason,
      correction: direction.fix,
      direction,
    };
  } catch {
    return;
  }
}

// A disputed narrowed verdict costs another full independent review.
// On multi-component FINAL, omit cases only for substantial net savings.
export function finalReviewScope<
  T extends { supplement?: Check; priorSourceReview: unknown },
>(
  candidate: T | undefined,
  full: { supplement?: Check; freshComponents?: unknown[] },
  final: boolean,
) {
  if (!candidate || !final || (full.freshComponents?.length ?? 0) < 2)
    return candidate;
  if (!candidate.supplement || !full.supplement) return;
  const saved =
    JSON.stringify(full.supplement).length -
    JSON.stringify(candidate.supplement).length -
    JSON.stringify(candidate.priorSourceReview).length;
  return saved >= JSON.stringify(full).length / 10 ? candidate : undefined;
}
