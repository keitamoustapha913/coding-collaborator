import type { Check } from "./workspace.ts";
import type { Task, Project } from "./graph.ts";
import { verificationScriptLimit, hash, signature } from "./workspace.ts";
import { watched } from "./graph.ts";
import { nativeCheck } from "./environment.ts";
import { currentReuse, localSuite, localSuitePlan } from "./suite-runner.ts";
import { redact } from "./services.ts";

export const replayLimits = {
  maxMatrices: 6,
  maxMixedMatrices: 4,
  maxChecks: 24,
  maxReplayChecks: 48,
  fullLocalReplay: { maxChecks: 56, maxCharacters: 14400 },
  maxCharacters: 12000,
  maxCheckpoints: 12,
};

export type Procedure = {
  actors: string;
  setup: string;
  timing: string;
  supplement: string;
  repeatFrom?: string;
  originalChecks?: string[];
  setupCalls?: string[];
  checkpoints?: string[];
  repeatCases?: string[];
  replayScripts?: string[];
};

export function canCheckOriginals(t: Task) {
  return (
    t.origin === "planned" &&
    !!t.suite?.isolated &&
    !!t.suite.before &&
    !!t.tools?.some((x) =>
      ["python", "cmd:python3", "node", "cmd:node"].includes(x),
    )
  );
}

export function allowsSetupCalls(p: Procedure, t: Task) {
  return !(
    (t.suite && !p.supplement.trim()) ||
    t.manualBrowser ||
    t.tools?.some(
      (k) => k === "inventory" || k === "browser" || k.startsWith("mcp:"),
    ) ||
    !t.tools?.some((k) =>
      ["python", "node", "cmd:node", "cmd:python3"].includes(k),
    )
  );
}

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
  for (const field of [
    "setupCalls",
    "checkpoints",
    "repeatCases",
    "replayScripts",
  ] as const) {
    const values = p[field];
    if (values === undefined) continue;
    if (
      !Array.isArray(values) ||
      values.length >
        (field === "checkpoints"
          ? replayLimits.maxCheckpoints
          : field === "setupCalls"
            ? 4
            : replayLimits.maxMatrices) ||
      values.some(
        (v) =>
          typeof v !== "string" ||
          !v.trim() ||
          v !== v.trim() ||
          v.length > 300,
      ) ||
      new Set(values).size !== values.length
    )
      throw Error("Provide distinct, short " + field + " for " + t.id);
    if (!values.length) continue;
    if (
      field === "repeatCases" &&
      t.origin === "planned" &&
      !t.writes.length &&
      t.suite?.isolated &&
      values.every((id) => t.depends.includes(id))
    )
      continue;
    if (field === "repeatCases" && t.origin === "planned")
      throw Error(
        t.id +
          " repeatCases requires an isolated read-only check, direct prerequisites from freshOptions and execution in the selected order. Otherwise use [] and describe any required executions directly. Compare reviewed evidence in timing.",
      );
    if (field !== "setupCalls" && t.origin !== "integration")
      throw Error(field + " applies only to FINAL.");
    if (
      field === "setupCalls" &&
      (!allowsSetupCalls(p, t) ||
        values.some(
          (v) =>
            !/^[a-zA-Z_]\w{0,79}$/.test(v) || !p.setup.split(/\W+/).includes(v),
        ))
    )
      throw Error(
        "List only required helper names from setup for generated Python or Node scripts on " +
          t.id,
      );
  }
  if (
    p.replayScripts?.length &&
    (!t.suite?.isolated ||
      !p.supplement.trim() ||
      p.repeatFrom ||
      p.replayScripts.some((id, i) => p.repeatCases?.[i] !== id))
  )
    throw Error(
      "FINAL replayScripts requires a separate isolated supplement and an ordered subset of repeatCases starting at the first entry without gaps.",
    );
  // The runner executes selected scripts first and a generated supplement last.
  // Check explicit ordering statements, without guessing order from a list of IDs.
  const order = p.repeatCases ?? [];
  if (order.length > 1) {
    const sequence =
      /(?=\b([\w-]+)\b\s*,?\s*(then|before|after|followed by|→|->)\s*\b([\w-]+)\b)/gi;
    for (const text of [p.timing, p.supplement]) {
      for (const match of text.matchAll(sequence)) {
        const [left, right] = [match[1], match[3]].map((id) =>
          order.findIndex((x) => x.toUpperCase() === id.toUpperCase()),
        );
        if (left < 0 || right < 0) continue;
        if (match[2].toLowerCase() === "after" ? left <= right : left >= right)
          throw Error(
            "FINAL replay order conflicts with " +
              match.slice(1).join(" ") +
              ". Align repeatCases with the approved sequence before verification.",
          );
      }
    }
  }
  if (p.originalChecks !== undefined) {
    const keys = p.originalChecks;
    const cited = new Set<string>();
    for (const [i, entry] of (t.acceptance?.preserve ?? []).entries()) {
      const fields = entry.before?.requiredFields;
      const key = "preserve" + (i + 1);
      const captured = Array.isArray(keys) && keys.includes(key);
      if (entry.before && entry.needsSupplement && !captured)
        throw Error(
          "Record the original observation omitted by the command on " +
            t.id +
            "." +
            key,
        );
      if (
        entry.before &&
        (!captured || entry.before.commandEvidence !== undefined)
      ) {
        const quote = entry.before.commandEvidence?.trim();
        if (
          captured ||
          !quote ||
          cited.has(quote) ||
          quote.length > 320 ||
          !t.suite?.before ||
          !nativeCheck(t.suite.before, t.tools)?.some(
            (c) =>
              c.stdout.trim() === quote ||
              (quote.length >= 8 && c.stdout.includes(quote)),
          )
        )
          throw Error(
            "Quote distinct original command output (8–320 characters or complete shorter result) or supply captureOriginal and requiredFields for " +
              t.id +
              "." +
              key,
          );
        cited.add(quote);
      }
      if (
        fields !== undefined &&
        (!Array.isArray(fields) ||
          !fields.length ||
          fields.length > 24 ||
          new Set(fields).size !== fields.length ||
          fields.some(
            (k) =>
              typeof k !== "string" || !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(k),
          ) ||
          !Array.isArray(keys) ||
          !keys.includes("preserve" + (i + 1)))
      )
        throw Error(
          "List 1–24 unique requiredFields for every captured comparison on " +
            t.id +
            ".preserve" +
            (i + 1),
        );
    }
    if (
      !Array.isArray(keys) ||
      keys.length !== new Set(keys).size ||
      keys.some(
        (key) =>
          typeof key !== "string" ||
          !/^preserve[1-9]\d*$/.test(key) ||
          !t.acceptance?.preserve[Number(key.slice(8)) - 1]?.before,
      ) ||
      (keys.length && !canCheckOriginals(t))
    )
      throw Error(
        "Use unique originalChecks keys such as preserve1 only for executable before examples on isolated planned suites with a before command and approved interpreter: " +
          t.id,
      );
  }
  const procedure = { ...p, supplement: p.supplement.trim() };
  // The structured planning response includes empty arrays on most tasks.
  // Avoid carrying those fields through every downstream handoff.
  for (const field of [
    "setupCalls",
    "repeatCases",
    "checkpoints",
    "replayScripts",
  ] as const)
    if (!procedure[field]?.length) delete procedure[field];
  return procedure;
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
  const last = p.evidence.findLast((e) => e.id === t.id);
  if (last?.components?.length || last?.supporting?.length) return;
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
    check.script.length > verificationScriptLimit ||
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

const runnerKey = (a: Task) =>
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

// A successful original probe can supply boilerplate to the same task's
// first isolated draft. Keep only the setup in memory, never its outcomes.
type OriginalSetup = {
  runtime: Check["runtime"];
  setup: string;
  stamp: string;
};
const originalSetups = new WeakMap<Project, Map<string, OriginalSetup>>();
function originalSetupStamp(p: Project, t: Task) {
  const b = p.baseline?.[t.id],
    proc = t.acceptance?.procedure,
    r = t.readiness;
  if (
    !b?.snapshot ||
    b.status !== "observed" ||
    !proc?.supplement ||
    !t.suite?.isolated ||
    !t.suite.before ||
    !localSuite(t) ||
    !t.approvedPermissions?.includes("workspace-write") ||
    t.runnerSettings?.length ||
    t.services?.length ||
    !r?.access?.authorized ||
    r.access.pending?.length ||
    r.access.missing.length ||
    r.missing.length
  )
    return;
  return hash(
    JSON.stringify([
      t.id,
      b.snapshot,
      runnerKey(t),
      t.suite.before,
      proc.setup,
      proc.setupCalls,
    ]),
  );
}
export function rememberOriginalSetup(p: Project, t: Task, check: Check) {
  const stamp = originalSetupStamp(p, t);
  if (
    !stamp ||
    !check.caseIds?.length ||
    !["python", "node"].includes(check.runtime)
  )
    return;
  const [setup] = check.script.split(/\n(?:#|\/\/) __DELIBERATOR_CASE__ /, 1);
  if (
    setup === check.script ||
    setup.length < 300 ||
    setup.length > 6400 ||
    /__DELIBERATOR_|__PLAN_|\[redacted\]/.test(setup) ||
    !unchangedScript(p, setup)
  )
    return;
  let cache = originalSetups.get(p);
  if (!cache) originalSetups.set(p, (cache = new Map()));
  if (!cache.has(t.id))
    cache.set(t.id, { stamp, runtime: check.runtime, setup });
}
export function originalSetupHints(p: Project, t: Task) {
  const entry = originalSetups.get(p)?.get(t.id);
  if (
    !entry ||
    t.finding ||
    t.failures ||
    t.escalations ||
    p.baseline?.[t.id]?.originalIssue ||
    entry.stamp !== originalSetupStamp(p, t) ||
    !unchangedScript(p, entry.setup)
  )
    return;
  return [
    {
      id: t.id,
      runtime: entry.runtime,
      setup: entry.setup,
      matchingRunner: true,
      truncated: false,
      originalSetup: true,
      previousSetup: undefined,
      setupRef:
        "__DELIBERATOR_SETUP_" +
        hash(JSON.stringify(entry)).slice(0, 20) +
        "__",
    },
  ];
}

// A reference is available only for a complete controller-delimited prefix.
// Re-resolve the offer from current evidence before expansion.
export function expandSetup(
  check: Check,
  offers: ReturnType<typeof procedureHints>,
) {
  if (!check.script?.includes("__DELIBERATOR_SETUP_")) return check;
  const [token, ...rest] = check.script.split("\n");
  const offer = offers?.find(
    (h) => h.setupRef === token && h.runtime === check.runtime,
  );
  if (!offer || !check.caseIds?.length)
    throw Error(
      "Setup reference must match a current offered runner and independent cases.",
    );
  const script = [offer.setup, ...rest].join("\n");
  if (
    script.includes("__DELIBERATOR_SETUP_") ||
    script.length > verificationScriptLimit
  )
    throw Error("Invalid or oversized expanded setup");
  return { ...check, script };
}

// A feature is a search boundary, never proof of compatibility. A saved
// procedure may be executed again, but its result and review stay with its owner.
function featurePeer(t: Task, x: Task) {
  return (
    !!t.feature &&
    t.feature === x.feature &&
    x !== t &&
    t.origin === "planned" &&
    x.origin === "planned" &&
    !t.manualBrowser &&
    !t.finding &&
    !t.failures &&
    !t.escalations &&
    !t.clarification &&
    !x.clarification &&
    !x.finding &&
    !t.extraChecks?.length &&
    !x.extraChecks?.length &&
    !!t.suite?.isolated &&
    !!x.suite?.isolated &&
    localSuite(t) &&
    localSuite(x) &&
    runnerKey(t) === runnerKey(x) &&
    watched(x).every((path) => watched(t).includes(path))
  );
}
// Share setup conventions only. Each verifier must issue its own checks
// against the current files, with independent data, output and review.
function localPeer(t: Task, x: Task) {
  return (
    t !== x &&
    t.origin === "planned" &&
    x.origin === "planned" &&
    !!t.feature &&
    t.feature === x.feature &&
    !t.suite &&
    !x.suite &&
    [t, x].every(
      (a) =>
        !a.manualBrowser &&
        !a.escalations &&
        !a.finding &&
        !a.failures &&
        !a.services?.length &&
        !a.runnerSettings?.length &&
        !a.specialistReview &&
        !a.clarification &&
        !a.extraChecks?.length &&
        a.readiness?.access?.authorized &&
        !a.readiness.missing.length &&
        !a.readiness.access.missing.length &&
        !a.readiness.access.pending?.length &&
        a.permissions?.every((k) => k === "workspace-write") !== false &&
        a.permissions?.every((k) => a.approvedPermissions?.includes(k)) !==
          false &&
        a.tools?.every(
          (k) =>
            k === "python" ||
            k === "node" ||
            k.startsWith("py:") ||
            k.startsWith("package:") ||
            k.startsWith("pyroot:"),
        ),
    ) &&
    runnerKey(t) === runnerKey(x) &&
    watched(x).length > 0 &&
    watched(x).every((path) => watched(t).includes(path)) &&
    !!t.acceptance?.procedure?.setup &&
    t.acceptance.procedure.setup === x.acceptance?.procedure?.setup &&
    JSON.stringify(t.acceptance.procedure.setupCalls) ===
      JSON.stringify(x.acceptance?.procedure?.setupCalls)
  );
}
export function featureProcedure(root: string, p: Project, t: Task) {
  const access = t.readiness?.access;
  if (
    !t.feature ||
    !t.acceptance?.procedure?.supplement ||
    !access?.authorized ||
    access.pending?.length ||
    access.missing.length ||
    t.readiness?.missing.length ||
    t.specialistReview ||
    t.verificationIssue ||
    t.writes.length
  )
    return;
  const contract = (task: Task) =>
    JSON.stringify([
      task.action,
      task.expected,
      { ...task.acceptance, id: undefined },
      task.instructions,
      task.depends,
      task.verifyAfter,
      task.reads,
      task.writes,
      task.imported,
      task.suite,
    ]);
  const key = contract(t);
  for (const x of p.tasks) {
    if (
      !featurePeer(t, x) ||
      x.stage !== "done" ||
      !x.verdict ||
      x.specialistReview ||
      contract(x) !== key ||
      x.snapshot !== signature(root, watched(x))
    )
      continue;
    const evidence = p.evidence.findLast((e) => e.id === x.id);
    if (
      !evidence ||
      evidence.revision !== x.revision ||
      evidence.snapshot !== x.snapshot ||
      evidence.review !== x.verdict ||
      evidence.diagnosis ||
      !evidence.observation.ok ||
      evidence.observation.exit !== 0 ||
      !evidence.observation.output.trim() ||
      !currentReuse(root, { ...x, observation: evidence.observation })
    )
      continue;
    const check = reusableSupplement(p, x);
    if (check && JSON.stringify(check) === JSON.stringify(evidence.supplement))
      return { owner: x.id, check };
  }
}
export function procedureHints(
  root: string,
  p: Project,
  t: Task,
  omit: string[] = [],
) {
  const original = originalSetupHints(p, t);
  if (original) return original;
  const hints = [];
  let budget = 3200;
  const services = p.tasks.flatMap((x) => x.services ?? []);
  const seen = new Set<string>();
  for (const x of p.tasks) {
    const peer = localPeer(t, x);
    if (
      omit.includes(x.id) ||
      (!t.depends.includes(x.id) && !featurePeer(t, x) && !peer) ||
      x.stage !== "done" ||
      !x.verdict ||
      !x.snapshot ||
      x.snapshot !== signature(root, watched(x))
    )
      continue;
    const e = p.evidence.findLast((r) => r.id === x.id);
    if (
      !e ||
      !currentReuse(root, { ...x, observation: e.observation }) ||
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
    if (peer && (e.supplement || JSON.stringify(x.check) !== JSON.stringify(c)))
      continue;
    if (!["python", "node"].includes(c.runtime) || seen.has(c.script)) continue;
    const script = redact(c.script, services);
    // A prior result may rely on supporting evidence. Only offer the
    // literal setup prefix, never its assertions, grants or verdict. The
    // pre-execution stamp also distinguishes literal redaction markers
    // in the runner from a script modified during evidence collection.
    const stamped =
      !!e.repairKey &&
      e.repairKey === repairStamp(p, x, c) &&
      JSON.stringify(x.supplement) === JSON.stringify(c) &&
      script === c.script;
    const from = x.acceptance?.procedure,
      to = t.acceptance?.procedure;
    const sameSetup = from?.setup === to?.setup;
    const linkedHelpers =
      stamped &&
      !!to?.setupCalls?.length &&
      !!t.feature &&
      t.feature === x.feature &&
      JSON.stringify(from?.setupCalls) === JSON.stringify(to.setupCalls);
    const sameRunner = runnerKey(x) === runnerKey(t);
    // Allow additional primary commands only within the same feature and
    // execution profile. The earlier commands must appear in order.
    const extended =
      !sameRunner &&
      linkedHelpers &&
      t.suite?.isolated &&
      x.suite?.isolated &&
      runnerKey({ ...t, suite: x.suite }) === runnerKey(x) &&
      nativeCheck(t.suite.check, t.tools)?.length &&
      nativeCheck(x.suite.check, x.tools)?.length &&
      includesPrimary(t, x);
    const compatible =
      t.suite?.isolated &&
      localSuite(t) &&
      x.suite?.isolated &&
      (sameRunner || extended) &&
      !x.finding &&
      !x.failures &&
      !x.escalations &&
      (stamped ||
        JSON.stringify(reusableSupplement(p, x)) === JSON.stringify(c)) &&
      !!e.supplement;
    const limit = Math.min(compatible ? 2300 : 1100, budget);
    const prelude =
      compatible &&
      c.caseIds?.length &&
      t.approvedPermissions?.includes("workspace-write") &&
      !t.finding &&
      !t.failures &&
      !t.escalations &&
      (sameSetup || linkedHelpers) &&
      JSON.stringify(from?.setupCalls) === JSON.stringify(to?.setupCalls) &&
      (stamped || !script.includes("[redacted]")) &&
      !script.includes("__PLAN_SHA256(")
        ? script.split(/\n(?:#|\/\/) __DELIBERATOR_CASE__ /)[0]
        : undefined;
    const reusable =
      prelude &&
      prelude.length >= 300 &&
      prelude.length <= (stamped ? 9600 : limit) &&
      prelude.length < script.length;
    if (!t.depends.includes(x.id) && !reusable && !peer) continue;
    seen.add(c.script);
    if (reusable && prelude.length > budget) hints.length = 0;
    const sample = reusable
      ? prelude
      : compatible && script.length > limit && limit >= 600
        ? script.slice(0, limit - 500) + "\n…\n" + script.slice(-497)
        : script.slice(0, limit);
    hints.push({
      id: x.id,
      runtime: c.runtime,
      setup: sample,
      ...(compatible ? { matchingRunner: true } : {}),
      ...(reusable
        ? {
            ...(!sameSetup || extended ? { previousSetup: from?.setup } : {}),
            setupRef:
              "__DELIBERATOR_SETUP_" +
              hash(
                JSON.stringify([
                  x.id,
                  c.runtime,
                  sample,
                  e.repairKey,
                  runnerKey(t),
                  to?.setup,
                  to?.setupCalls,
                ]),
              ).slice(0, 20) +
              "__",
          }
        : {}),
      truncated: !reusable && sample.length < script.length,
    });
    budget -= sample.length;
    if (reusable || budget < 100 || hints.length === 4) break;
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
  if (runnerKey(x) !== runnerKey(t)) return;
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
export function standaloneStamp(p: Project, t: Task, check: Check) {
  const access = t.readiness?.access;
  if (
    t.origin !== "planned" ||
    t.suite ||
    !["node", "python"].includes(check.runtime) ||
    !t.tools?.includes(check.runtime) ||
    !access?.authorized ||
    access.pending?.length ||
    access.missing.length ||
    t.readiness?.missing.length ||
    !check.script?.trim() ||
    check.script.length > verificationScriptLimit ||
    !unchangedScript(p, check.script)
  )
    return;
  return procedureStamp(p, t, check);
}

// Only a diagnosed check may supply editable source. Its output is never reused.
export function standaloneRepair(p: Project, t: Task, snapshot: string) {
  if (!t.verificationIssue || !t.finding || t.escalations) return;
  const last = p.evidence.findLast((e) => e.id === t.id);
  if (
    !last?.repairKey ||
    !last.diagnosis ||
    !last.direction ||
    !["coverage", "setup", "assertion"].includes(last.direction.category) ||
    last.snapshot !== snapshot ||
    last.revision !== t.revision ||
    last.supplement ||
    last.components?.length ||
    last.supporting?.length ||
    last.repairKey !== standaloneStamp(p, t, last.check)
  )
    return;
  return {
    base: structuredClone(last.check),
    direction: last.direction,
    missingChecks: last.missingChecks,
  };
}

export function repairStamp(p: Project, t: Task, check: Check) {
  if (
    !t.suite?.isolated ||
    !localSuite(t) ||
    !["node", "python"].includes(check.runtime) ||
    !t.readiness?.access?.authorized ||
    t.readiness.access.pending?.length ||
    t.readiness.access.missing.length ||
    check.script.length > verificationScriptLimit ||
    !unchangedScript(p, check.script)
  )
    return;
  return procedureStamp(p, t, check);
}

// Capture text only while the reviewed product still matches the workspace.
export function productCheckDraft(p: Project, t: Task, snapshot: string) {
  const e = p.evidence.findLast((row) => row.id === t.id);
  if (
    t.origin !== "planned" ||
    !e?.repairKey ||
    !e.supplement ||
    !e.review ||
    !e.diagnosis ||
    e.direction?.category !== "product" ||
    !e.observation.ok ||
    e.components?.length ||
    e.snapshot !== snapshot ||
    e.revision !== t.revision ||
    JSON.stringify(e.check) !== JSON.stringify(t.suite?.check) ||
    e.repairKey !== repairStamp(p, t, e.supplement)
  )
    return;
  return { base: structuredClone(e.supplement), record: e };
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
    (t.verificationRepair && (t.verificationAttempts?.length ?? 0) > 5) ||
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
    attempts.filter((e) => e.directFix).length >=
      (t.verificationRepair ? 5 : 3) ||
    (t.verificationRepair
      ? t.verificationRepair.count >= 3
      : attempts.some((e) => e.directFix === key))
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
  if (script.length > verificationScriptLimit)
    throw Error(
      "Repaired verification script exceeds the limit by " +
        (script.length - verificationScriptLimit) +
        " characters. Original remaining capacity: " +
        (verificationScriptLimit - base.script.length) +
        ". Reuse helpers and shorten only the affected code. Retain all assertions.",
    );
  if (!script.trim() || script === base.script)
    throw Error("Invalid repaired verification procedure.");
  return { ...base, script };
}

// Called only for a failing supplemental script after all approved commands
// passed. An import in that extra process need not be a project dependency.
export function runnerRetry(
  t: Task,
  failure: string,
  alreadyTried = !!(t.failures || t.escalations),
) {
  if (
    !t.suite?.isolated ||
    !localSuite(t) ||
    alreadyTried ||
    !t.readiness?.access?.authorized ||
    t.readiness.missing.length ||
    t.readiness.access.missing.length ||
    t.readiness.access.pending?.length ||
    t.check?.script !== t.suite.check.script ||
    /EACCES|EPERM|permission denied|AssertionError/i.test(failure)
  )
    return;
  const missing =
    t.supplement?.runtime === "python"
      ? /ModuleNotFoundError: No module named ['"]([\w.]+)['"]/.exec(
          failure,
        )?.[1]
      : t.supplement?.runtime === "node"
        ? /Cannot find (?:package|module) ['"]([@\w./-]+)['"]/.exec(
            failure,
          )?.[1]
        : undefined;
  if (
    !missing ||
    missing.startsWith(".") ||
    missing.startsWith("/") ||
    t.tools?.some(
      (tool) =>
        tool === "py:" + missing.split(".")[0] ||
        tool === "py:" + missing ||
        (tool.startsWith("package:") &&
          (missing === tool.slice(8) ||
            missing.startsWith(tool.slice(8) + "/"))),
    )
  )
    return;
  return (
    "The approved suite passed but its supplemental process could not import " +
    missing +
    ". Use the project runner's own setup, build and launch helpers and its temporary environment. Exercise the real application through the runner instead of importing the application into the outer process. Keep every assertion and the approved commands. No installs, new access or product changes."
  );
}

// Use full sources up front when a correction depends on information absent
// from the small edit packet. Keep a targeted path for local timing fixes.
export function needsRepairContext(
  finding: string,
  gaps: { observe: string }[] = [],
) {
  const request = [finding, ...gaps.map((g) => g.observe)].join(" ");
  if (
    gaps.some(
      (g) =>
        /\b(?:browser|page|UI)\b/i.test(g.observe) &&
        /\b(?:while|separately|each|both|another|across)\b/i.test(g.observe),
    )
  )
    return true;
  return (
    /\b(?:preEdit|originalSources|planningHashes|linkedEvidence|partialEvidence|reconstruct\w*|fingerprints?|digests?|hash(?:es)?|sha256)\b/i.test(
      request,
    ) ||
    /\b(?:original|pre-edit|baseline|prior|previous|recorded|retained|prerequisite|existing) (?:application|sources?|snapshot|evidence|observations?|results?|files?|version)\b/i.test(
      request,
    ) ||
    /\b(?:R|REQ|P)-\d+\b.{0,80}\b(?:observations?|evidence|results?)\b/i.test(
      request,
    ) ||
    /\b(?:observations?|evidence|results?)\b.{0,80}\b(?:R|REQ|P)-\d+\b/i.test(
      request,
    )
  );
}

// Resolve only the planning records supplied in this verifier request.
// The token names a record, never a filesystem lookup or a current hash.
export function bindPlanningHashes(
  check: Check,
  records: { path: string; digest?: string }[] = [],
) {
  if (!/__PLAN_(?:SHA256\(|HASH_)/.test(check?.script ?? "")) return check;
  if (!["node", "python"].includes(check.runtime))
    throw Error("Planning hashes require a Node or Python supplement.");
  const script = check.script.replace(
    /__PLAN_(?:SHA256\(([^\r\n]*?)\)|HASH_([1-9]\d*))__/g,
    (_, path: string, index: string) => {
      const digest = index
        ? records[Number(index) - 1]?.digest
        : records.find((r) => r.path === path)?.digest;
      if (!digest || !/^[a-f0-9]{64}$/.test(digest))
        throw Error("Use an exact path from preEdit.planningHashes.");
      return digest;
    },
  );
  if (
    /__PLAN_(?:SHA256\(|HASH_)/.test(script) ||
    script.length > verificationScriptLimit
  )
    throw Error("Invalid or oversized planning hash substitution.");
  return { ...check, script };
}

// Seal an independent script only after a successful review. This is
// separate from replaying a complete browser journey or reusing its output.
export function replaySource(p: Project, x: Task) {
  return (
    x.origin === "planned" &&
    p.tasks.some(
      (t) =>
        (t.origin === "integration" ||
          (t.origin === "planned" &&
            !t.writes.length &&
            t.suite?.isolated &&
            t.depends.includes(x.id))) &&
        t.acceptance?.procedure?.replayScripts?.includes(x.id),
    )
  );
}

export function sealComponent(p: Project, x: Task) {
  delete x.componentStamp;
  if (
    !replaySource(p, x) ||
    p.evidence.findLast((e) => e.id === x.id)?.supporting?.length
  )
    return;
  const c = x.suite ? x.supplement : x.check;
  if (
    c &&
    (c.runtime === "python" || c.runtime === "node") &&
    x.stage === "done" &&
    x.verdict
  )
    x.componentStamp = componentKey(p, x, c);
}

function componentKey(p: Project, x: Task, c: Check) {
  return hash(
    JSON.stringify([
      procedureStamp(p, x, c),
      x.revision,
      x.snapshot,
      x.verdict,
      x.readiness,
    ]),
  );
}

// A supplement alone does not cover its suite. Require the original
// primary command sequence (including repetitions) in the final suite.
function includesPrimary(t: Task, x: Task) {
  if (!x.suite) return true;
  const runs = nativeCheck(t.suite!.check, t.tools);
  const required = nativeCheck(x.suite.check, x.tools);
  if (!runs?.length || !required?.length) return false;
  let i = 0;
  for (const run of runs) {
    if (JSON.stringify(run) === JSON.stringify(required[i])) i++;
    if (i === required.length) return true;
  }
  return false;
}

// A command-only source has no standalone script. From that point the
// verifier must cover the remaining ordered cases itself. A sealed script
// cannot silently switch to that fallback after approval.
export function replayPrefix(p: Project, t: Task) {
  const ids: string[] = [];
  if (t.origin === "planned" && t.acceptance?.procedure?.replayScripts?.length)
    return [...t.acceptance.procedure.replayScripts];
  if (t.origin !== "integration") return ids;
  for (const id of t.acceptance?.procedure?.replayScripts ?? []) {
    const x = p.tasks.find((x) => x.id === id);
    const script = x?.suite ? x.supplement : x?.check;
    if (
      !x?.componentStamp &&
      script?.runtime !== "python" &&
      script?.runtime !== "node"
    )
      break;
    ids.push(id);
  }
  return ids;
}

export function sameReplay(
  expected: { id: string; revision: number; digest: string }[],
  actual: Project["evidence"][number]["components"],
) {
  return (
    expected.length === (actual?.length ?? 0) &&
    expected.every((x, i) => {
      const row = actual?.[i];
      return (
        row?.executed &&
        x.id === row.id &&
        x.revision === row.revision &&
        x.digest === row.digest
      );
    })
  );
}

// Use the same evidence gate before publishing an approval and at FINAL.
// The final environment, ordered prefix and aggregate budget are checked again there.
export function replayCheck(root: string, p: Project, x: Task) {
  if (
    !x.componentStamp ||
    x.stage !== "done" ||
    !x.verdict ||
    x.finding ||
    x.extraChecks?.length ||
    !x.snapshot ||
    x.snapshot !== signature(root, watched(x))
  )
    return;
  const e = p.evidence.findLast((e) => e.id === x.id);
  const c = x.suite ? reusableSupplement(p, x) : x.check;
  if (
    !c ||
    !e ||
    e.diagnosis ||
    e.supporting?.length ||
    e.snapshot !== x.snapshot ||
    e.revision !== x.revision ||
    e.review !== x.verdict ||
    !e.observation.ok ||
    e.observation.exit !== 0 ||
    !e.observation.output.trim() ||
    !currentReuse(root, { ...x, observation: e.observation }) ||
    JSON.stringify(x.suite ? e.supplement : e.check) !== JSON.stringify(c) ||
    !["python", "node"].includes(c.runtime) ||
    c.script.length > verificationScriptLimit ||
    // Only a supplement bound to its exact pre-execution bytes can
    // distinguish a literal masking string from a redacted transcript.
    (c.script.includes("[redacted]") &&
      (!x.suite || !e.repairKey || e.repairKey !== repairStamp(p, x, c))) ||
    !unchangedScript(p, c.script) ||
    c.permissions?.some((k) => !x.permissions?.includes(k)) ||
    x.componentStamp !== componentKey(p, x, c)
  )
    return;
  return c;
}

// Four or more replays can exhaust the expansion allowance before the
// last owner is visible. Borrow only unused space from the generated tail.
// Total script text stays within two expanded scripts plus one supplement.
export function replaySourceBudget(count: number, tail: number) {
  return (
    2 * verificationScriptLimit +
    (count >= 4 ? Math.max(0, verificationScriptLimit - Math.max(0, tail)) : 0)
  );
}

// A later request may concern just the owner that did not fit. Prioritize
// the newly requested whole scripts, then keep other sources when possible.
// This is a new independent review, never a partial approval.
export function requestedReplaySources(
  current: Parameters<typeof initialReplaySources>[0],
  executed: Parameters<typeof initialReplaySources>[1],
  ids: string[],
  supplied: { id: string; digest: string; script: string }[],
  tail: number,
) {
  if (!sameReplay(current, executed)) return;
  let remaining = replaySourceBudget(current.length, tail);
  const priority = (id: string) =>
    ids.includes(id) ? (supplied.some((s) => s.id === id) ? 1 : 0) : 2;
  const selected = new Set<string>();
  for (const { id, check } of [...current].sort(
    (a, b) => priority(a.id) - priority(b.id),
  )) {
    if (
      (priority(id) === 2 && !supplied.some((s) => s.id === id)) ||
      check.script.length > verificationScriptLimit ||
      check.script.length > remaining
    )
      continue;
    selected.add(id);
    remaining -= check.script.length;
  }
  if (!supplied.length && !selected.size) return;
  if (!current.some((x) => selected.has(x.id) && priority(x.id) === 0)) return;
  return current
    .filter((x) => selected.has(x.id))
    .map(({ id, digest, check }) => ({ id, digest, script: check.script }));
}

// Multi-component and isolated multi-case reviews distinguish assertions that
// run in separate processes. Supply a complete bounded set or use the
// existing on-demand path. Never send partial scripts as proof.
export function initialReplaySources(
  current: { id: string; revision: number; digest: string; check: Check }[],
  executed: Project["evidence"][number]["components"],
  supplementLength = verificationScriptLimit,
) {
  // Share unused supplement space with complete replay sources. Respect
  // both the original total and the on-demand source expansion ceiling.
  const budget =
    current.length >= 4
      ? replaySourceBudget(current.length, supplementLength)
      : Math.min(
          2 * verificationScriptLimit,
          48000 + verificationScriptLimit - Math.max(0, supplementLength),
        );
  if (
    (current.length < 2 && (current[0]?.check.caseIds?.length ?? 0) < 2) ||
    !sameReplay(current, executed) ||
    current.some((x) => x.check.script.length > verificationScriptLimit) ||
    current.reduce((sum, x) => sum + x.check.script.length, 0) > budget
  )
    return;
  return current.map(({ id, digest, check }) => ({
    id,
    digest,
    script: check.script,
  }));
}

export function finalComponents(root: string, p: Project, t: Task) {
  const procedure = t.acceptance?.procedure;
  // Eligibility belongs to the reviewed source. FINAL may have failed
  // or escalated independently. Always revalidate and execute from scratch.
  const result: {
    id: string;
    revision: number;
    digest: string;
    check: Check;
    source: Task;
  }[] = [];
  if (
    (t.origin !== "integration" &&
      !(
        t.origin === "planned" &&
        procedure?.replayScripts?.length &&
        validAggregateReplays(p.tasks, t, procedure.replayScripts)
      )) ||
    !t.suite?.isolated ||
    !localSuite(t) ||
    !procedure ||
    (t.origin !== "planned" && !procedure.supplement) ||
    t.readiness?.missing.length ||
    !t.readiness?.access?.authorized ||
    t.readiness.access.missing.length ||
    t.readiness.access.pending?.length
  )
    return result;
  // These programs run in separate processes. The approved matrix count
  // bounds the group, and replayCheck bounds each individual script. A
  // cumulative text limit would incorrectly invalidate an unchanged source.
  if ((procedure.replayScripts?.length ?? 0) > replayLimits.maxMatrices)
    return result;
  for (const id of procedure.replayScripts ?? []) {
    if (procedure.repeatCases?.[result.length] !== id) break;
    const x = p.tasks.find((x) => x.id === id);
    if (
      !x ||
      x.origin !== "planned" ||
      !t.depends.includes(id) ||
      !procedure.repeatCases?.includes(id) ||
      !x.readiness?.access?.authorized ||
      x.readiness.missing.length ||
      x.readiness.access.missing.length ||
      x.readiness.access.pending?.length ||
      x.services?.length ||
      x.runnerSettings?.length ||
      x.manualBrowser ||
      x.tools?.some(
        (k) =>
          !t.tools?.includes(k) ||
          k.startsWith("env:") ||
          k.startsWith("mcp:") ||
          k === "browser",
      ) ||
      x.permissions?.some(
        (k) =>
          !["workspace-write", "local-server"].includes(k) ||
          !x.approvedPermissions?.includes(k) ||
          !t.permissions?.includes(k) ||
          !t.approvedPermissions?.includes(k),
      ) ||
      (x.readiness.pythonPath &&
        x.readiness.pythonPath !== t.readiness.pythonPath)
    )
      break;
    const c = replayCheck(root, p, x);
    if (!c || !includesPrimary(t, x)) break;
    result.push({
      id,
      revision: x.revision,
      digest: hash(c.script),
      check: structuredClone(c),
      source: x,
    });
  }
  return result;
}

function compatibleReplay(final: Task, x: Task, requireSupplement: boolean) {
  if (
    x.origin !== "planned" ||
    x.acceptance?.procedure?.repeatCases?.length ||
    !final.depends.includes(x.id) ||
    x.services?.length ||
    x.runnerSettings?.length ||
    x.manualBrowser ||
    !x.permissions?.includes("workspace-write") ||
    x.permissions.some(
      (k) =>
        !["workspace-write", "local-server"].includes(k) ||
        !final.permissions?.includes(k),
    ) ||
    !x.tools?.some((k) =>
      ["node", "python", "cmd:node", "cmd:python3"].includes(k),
    ) ||
    x.tools.some(
      (k) =>
        !final.tools?.includes(k) ||
        k === "inventory" ||
        k === "browser" ||
        k.startsWith("env:") ||
        k.startsWith("mcp:"),
    )
  )
    return false;
  return x.suite
    ? !!(
        x.suite.isolated &&
        (!requireSupplement || x.acceptance?.procedure?.supplement) &&
        includesPrimary(final, x)
      )
    : !x.permissions.includes("local-server");
}

// A read-only suite may run independent local scripts in approved order.
// No nested replays, synthesized permissions or transitive-only dependencies.
export function standaloneOptions(tasks: Task[], target: Task) {
  if (
    target.origin !== "planned" ||
    target.writes.length ||
    !target.suite?.isolated ||
    !localSuitePlan(target) ||
    target.services?.length ||
    target.runnerSettings?.length
  )
    return [];
  return tasks
    .filter((x) => x !== target && compatibleReplay(target, x, false))
    .map((x) => x.id);
}

// Recheck after examples exist, when command-only and nested sources
// can be distinguished from separately executable supplements.
function validAggregateReplays(tasks: Task[], target: Task, ids: string[]) {
  const allowed = new Set(standaloneOptions(tasks, target));
  return (
    ids.length <= replayLimits.maxMatrices &&
    new Set(ids).size === ids.length &&
    ids.every(
      (id) =>
        allowed.has(id) &&
        tasks.some((x) => x.id === id && compatibleReplay(target, x, true)),
    )
  );
}

// Before examples exist we can establish compatibility, never evidence or approval.
export function replayOptions(tasks: Task[]) {
  const final = tasks.find((t) => t.origin === "integration");
  if (!final?.suite?.isolated || !localSuitePlan(final)) return [];
  return tasks
    .filter((x) => compatibleReplay(final, x, false))
    .map((x) => x.id);
}

// Select candidates before approval. A candidate still needs a reviewed,
// unchanged script and matching effective access at execution time.
function replayCandidates(tasks: Task[]): string[] {
  const final = tasks.find((t) => t.origin === "integration");
  const proc = final?.acceptance?.procedure;
  if (
    !final?.suite?.isolated ||
    !proc?.supplement ||
    proc.repeatFrom ||
    !localSuitePlan(final)
  )
    return [];
  // Never run a later component ahead of an earlier generated check.
  const ids: string[] = [];
  for (const id of proc.repeatCases ?? []) {
    const x = tasks.find((t) => t.id === id);
    if (!x || !compatibleReplay(final, x, true)) break;
    ids.push(id);
  }
  return ids;
}

export function selectReplays(tasks: Task[]) {
  for (const t of tasks) {
    const procedure = t.acceptance?.procedure;
    if (t.origin !== "planned" || !procedure) continue;
    delete procedure.replayScripts;
    const ids = procedure.repeatCases;
    // An explicit request for the entire owner script is distinct from
    // mentioning one of its examples in a different integration scenario.
    // Ask for a reviewed correction before approval. Never infer execution
    // order, remove a check or grant additional permissions here.
    if (procedure.supplement && !t.writes.length && t.suite?.isolated) {
      const named = Array.from(
        procedure.supplement.matchAll(
          /(?:^|[.;]\s+)\s*(?:run|execute|replay|repeat|rerun)\s+(?:the\s+)?(?:(?:full|entire|complete)\s+(R-\d+)|(R-\d+)['’]s\s+(?:full|entire|complete))\s+(?:independent\s+)?(?:(?:browser|backend|frontend|API|CLI)\s+)?(?:matrix|suite|script)\b/gi,
        ),
        (m) => (m[1] ?? m[2]).toUpperCase(),
      );
      // A separately requested full owner matrix may have no browser
      // startup at all. Never make every isolated body run two conflicting
      // fixtures. Require an explicit planning decision before approval.
      const separate = procedure.supplement.matchAll(
        /(?:^|[.;]\s+)\s*(?:separately|freshly)\s+(?:run|execute|replay|repeat|rerun)\s+(?:the\s+)?(?:(?:full|entire|complete)\s+)?(R-\d+)\s+(?:independent\s+)?(?:[a-z][\w-]*\s+(?:and\s+[a-z][\w-]*\s+)?)?(?:matrix|suite|script)\b/gi,
      );
      for (const match of separate) {
        const owner = match[1].toUpperCase();
        if (ids?.includes(owner)) continue;
        if (t.depends.includes(owner)) {
          named.push(owner);
          continue;
        }
        if (
          !procedure.setupCalls?.length ||
          !t.permissions?.includes("local-server")
        )
          continue;
        const candidate = { ...t, depends: [...t.depends, owner] };
        if (
          tasks.some(
            (x) =>
              x !== t &&
              x.id === owner &&
              !x.suite &&
              compatibleReplay(candidate, x, true),
          ) &&
          standaloneOptions(tasks, candidate).includes(owner)
        )
          throw Error(
            t.id +
              " separately repeats " +
              owner +
              " without a dependency. Its mandatory browser startup applies to every isolated supplemental case. Schedule the separate script through an approved direct dependency and repeatCases if ordering allows. Otherwise preserve the independent run at its owner and compare its evidence where approved, or specify a compatible independent setup for every required rerun. Retain all observations and fresh FINAL.",
          );
      }
      if (named.length) {
        const missing = standaloneOptions(tasks, t).filter(
          (id) =>
            named.includes(id) &&
            !ids?.includes(id) &&
            tasks.some((x) => x.id === id && compatibleReplay(t, x, true)),
        );
        if (missing.length)
          throw Error(
            t.id +
              " explicitly repeats the complete checks of " +
              missing.join(", ") +
              ". Schedule compatible whole scripts in repeatCases in required order and describe only distinct remaining work in supplement. If only comparing existing proof, cite the owner and observations in timing, leaving supplement empty only when every executable check is covered. For a fresh repeat alone, use repeatCases with empty supplement and setupCalls. For different sequencing, state or independent implementation, spell out the exact independent actions and comparisons instead. Keep every acceptance check and fresh FINAL.",
          );
      }
    }
    if (!ids?.length) continue;
    if (!validAggregateReplays(tasks, t, ids))
      throw Error(
        "Choose compatible independent prerequisites with executable scripts for " +
          t.id +
          " repeatCases, or use [] and describe the required checks directly.",
      );
    procedure.replayScripts = [...ids];
  }
  const proc = tasks.find((t) => t.origin === "integration")?.acceptance
    ?.procedure;
  if (!proc) return;
  const ids = replayCandidates(tasks);
  if (ids.length) proc.replayScripts = ids;
  else delete proc.replayScripts;
}

// Price full matrices against actual eligibility, never a proposed list
// of replayScripts. A partial prefix still needs generated coverage.
export function linkedLimits(tasks: Task[]) {
  const ids = tasks.find((t) => t.origin === "integration")?.acceptance
    ?.procedure?.repeatCases;
  return ids?.length &&
    ids.length <= replayLimits.maxMatrices &&
    replayCandidates(tasks).length === ids.length
    ? ids.length > replayLimits.maxMixedMatrices
      ? replayLimits.fullLocalReplay
      : {
          maxChecks: replayLimits.maxReplayChecks,
          maxCharacters: replayLimits.maxCharacters,
        }
    : {
        maxChecks: replayLimits.maxChecks,
        maxCharacters: replayLimits.maxCharacters,
      };
}

// Hints have no execution authority. Match the same commands and expected
// results with multiplicity but without imposing the replay sequence.
function matchesAdvice(t: Task, x: Task) {
  const list =
    nativeCheck(t.suite!.check, t.tools)?.map((c) => JSON.stringify(c)) ?? [];
  const required = nativeCheck(x.suite!.check, x.tools);
  return (
    required?.length &&
    required.every((c) => {
      const i = list.indexOf(JSON.stringify(c));
      if (i < 0) return false;
      list.splice(i, 1);
      return true;
    })
  );
}

// Only carry literal tag names when the reviewed repair replaced a
// first-match lookup with a collection. No application strings or scripts.
function selectorChanges(before: string, after: string) {
  const singles = (body: string) =>
    new Set(
      [
        ...body.matchAll(
          /\.querySelector\(\s*["']([a-z][a-z0-9-]{0,30})["']\s*\)/gi,
        ),
      ].map((m) => m[1]),
    );
  const remaining = singles(after);
  const collections = new Set(
    [
      ...after.matchAll(
        /\.querySelectorAll\(\s*["']([a-z][a-z0-9-]{0,30})["']\s*\)/gi,
      ),
    ].map((m) => m[1]),
  );
  return [...singles(before)]
    .filter((tag) => !remaining.has(tag) && collections.has(tag))
    .slice(0, 4);
}

// Transfer the reason for a verified setup correction, never its output,
// approval, or executable script. An unrelated dependency is not a match.
export function verifiedCorrections(root: string, p: Project, t: Task) {
  if (
    !t.suite?.isolated ||
    !localSuite(t) ||
    !t.readiness?.access?.authorized ||
    t.readiness.missing.length ||
    t.readiness.access.pending?.length ||
    t.readiness.access.missing.length
  )
    return;
  const hints = [];
  let budget = 1800;
  for (const x of p.tasks) {
    if (
      x === t ||
      x.origin !== "planned" ||
      x.stage !== "done" ||
      !x.verdict ||
      !x.suite?.isolated ||
      !(t.depends.includes(x.id) || (t.feature && x.feature === t.feature)) ||
      x.services?.length ||
      x.runnerSettings?.length ||
      x.readiness?.missing.length ||
      !x.snapshot ||
      !x.approvedSupplement
    )
      continue;
    const records = p.evidence.filter((e) => e.id === x.id);
    const pass = records.at(-1),
      prior = records.at(-2);
    const d = prior?.direction;
    if (
      !pass ||
      !prior?.diagnosis ||
      !d ||
      !["timing", "setup", "selector"].includes(d.category) ||
      !prior.supplement ||
      !pass.supplement ||
      prior.supplement.script === pass.supplement.script ||
      pass.diagnosis ||
      pass.review !== x.verdict ||
      !pass.observation.ok ||
      pass.observation.exit !== 0 ||
      !pass.observation.output.trim() ||
      pass.supporting?.length ||
      ![pass, prior].every(
        (e) =>
          e.snapshot === x.snapshot &&
          e.revision === x.revision &&
          e.check.script === x.suite!.check.script,
      ) ||
      !matchesAdvice(t, x) ||
      x.snapshot !== signature(root, watched(x)) ||
      JSON.stringify(reusableSupplement(p, x)) !==
        JSON.stringify(pass.supplement) ||
      !currentReuse(root, { ...x, observation: pass.observation })
    )
      continue;
    const tags =
      d.category === "selector"
        ? selectorChanges(prior.supplement.script, pass.supplement.script)
        : [];
    const hint = {
      ...(tags.length ? { multipleMatches: tags } : {}),
      from: x.id,
      target: d.target,
      expected: d.expected,
      fix: d.fix,
    };
    const text = JSON.stringify(hint);
    if (
      text.length > budget ||
      text.includes("[redacted]") ||
      !unchangedScript(p, text)
    )
      continue;
    hints.push(hint);
    budget -= text.length;
    if (hints.length === 3) break;
  }
  if (hints.length < 3)
    for (const hint of standaloneCorrections(root, p, t)) {
      const text = JSON.stringify(hint);
      if (
        text.length > budget ||
        text.includes("[redacted]") ||
        !unchangedScript(p, text)
      )
        continue;
      hints.push(hint);
      budget -= text.length;
      if (hints.length === 3) break;
    }
  return hints.length ? hints : undefined;
}

// A standalone local check can teach a downstream mixed suite what
// to observe. It cannot provide that suite's assertions or its verdict.
function* standaloneCorrections(root: string, p: Project, t: Task) {
  if (
    t.origin === "planned" &&
    t.feature &&
    !t.services?.length &&
    !t.runnerSettings?.length
  ) {
    for (const x of p.tasks) {
      if (
        x.suite ||
        x.origin !== "planned" ||
        x.feature !== t.feature ||
        !t.depends.includes(x.id) ||
        x.stage !== "done" ||
        !x.snapshot ||
        !x.verdict ||
        x.services?.length ||
        x.runnerSettings?.length ||
        x.manualBrowser ||
        !x.readiness?.access?.authorized ||
        x.readiness.missing.length ||
        x.readiness.access.pending?.length ||
        x.readiness.access.missing.length ||
        x.permissions?.some(
          (k) =>
            k !== "workspace-write" ||
            !x.approvedPermissions?.includes(k) ||
            !t.approvedPermissions?.includes(k),
        ) ||
        !x.check ||
        !["python", "node"].includes(x.check.runtime) ||
        !x.tools?.includes(x.check.runtime) ||
        !x.tools.every((k) => t.tools?.includes(k)) ||
        (x.check.runtime === "python" &&
          x.readiness.pythonPath !== t.readiness?.pythonPath) ||
        !watched(x).some((path) => watched(t).includes(path)) ||
        signature(root, watched(x)) !== x.snapshot
      )
        continue;
      const records = p.evidence.filter((e) => e.id === x.id);
      const pass = records.at(-1);
      if (
        !pass ||
        pass.diagnosis ||
        pass.review !== x.verdict ||
        pass.revision !== x.revision ||
        pass.snapshot !== x.snapshot ||
        pass.supporting?.length ||
        !pass.observation.ok ||
        pass.observation.exit !== 0 ||
        !pass.observation.output.trim() ||
        pass.observation.output !== x.observation?.output ||
        pass.check.runtime !== x.check.runtime ||
        pass.check.script !== x.check.script
      )
        continue;
      for (const row of records.slice(-4, -1)) {
        const d = row.direction;
        if (
          !row.diagnosis ||
          row.snapshot !== x.snapshot ||
          row.revision !== x.revision ||
          row.check.runtime !== pass.check.runtime ||
          row.check.script === pass.check.script ||
          !d ||
          !["coverage", "setup"].includes(d.category)
        )
          continue;
        const hint = {
          from: x.id,
          target: d.target,
          expected: d.expected,
          fix: d.fix,
        };
        yield hint;
      }
    }
  }
}

export function sameJourney(t: Task, peer: Task) {
  // Recheck the command behind each identifier in case a plan was revised.
  try {
    const current = nativeCheck(t.suite!.check, t.tools);
    const reviewed = nativeCheck(peer.suite!.check, peer.tools);
    return t.journeys?.some(
      (j) =>
        j.peers.includes(peer.id) &&
        current?.[j.command - 1] &&
        peer.journeys?.some(
          (k) =>
            k.id === j.id &&
            JSON.stringify(current[j.command - 1]) ===
              JSON.stringify(reviewed?.[k.command - 1]),
        ),
    );
  } catch {
    return false;
  }
}

// A peer can offer navigation hints, never evidence or approval. Require
// the same local journey and the exact reviewed revision of the source.
export function peerLessons(root: string, p: Project, t: Task) {
  if (
    !t.feature ||
    !t.journeys?.length ||
    !t.suite?.isolated ||
    !localSuite(t) ||
    t.services?.length ||
    t.runnerSettings?.length ||
    !t.readiness?.access?.authorized ||
    t.readiness.access.pending?.length ||
    t.readiness.access.missing.length ||
    t.readiness.missing.length
  )
    return;
  const hints: { from: string; fact: string }[] = [];
  const seen = new Set<string>();
  for (const peer of p.tasks) {
    const lesson = peer.lesson;
    if (
      !lesson ||
      peer === t ||
      peer.origin !== "planned" ||
      peer.feature !== t.feature ||
      t.depends.includes(peer.id) ||
      !peer.suite?.isolated ||
      !localSuite(peer) ||
      peer.services?.length ||
      peer.runnerSettings?.length ||
      !peer.verdict ||
      !peer.readiness?.access?.authorized ||
      peer.readiness.access.pending?.length ||
      peer.readiness.access.missing.length ||
      peer.readiness.missing.length ||
      !peer.observation?.output.trim() ||
      peer.stage !== "done" ||
      !peer.observation?.ok ||
      peer.observation.exit !== 0 ||
      peer.revision !== lesson.revision ||
      peer.snapshot !== lesson.snapshot ||
      !sameJourney(t, peer) ||
      peer.snapshot !== signature(root, watched(peer))
    )
      continue;
    const entry = p.evidence.findLast((e) => e.id === peer.id);
    if (
      !entry ||
      entry.snapshot !== peer.snapshot ||
      entry.revision !== peer.revision ||
      entry.review !== peer.verdict ||
      entry.check.script !== peer.suite.check.script ||
      entry.observation.output !== peer.observation.output ||
      entry.diagnosis ||
      !entry.observation.ok ||
      entry.observation.exit !== 0 ||
      !currentReuse(root, peer)
    )
      continue;
    const fact = lesson.text.trim();
    if (
      !fact ||
      fact.length > 600 ||
      fact.includes("[redacted]") ||
      seen.has(fact) ||
      !unchangedScript(p, fact)
    )
      continue;
    seen.add(fact);
    hints.push({ from: peer.id, fact });
    if (hints.length === 2) break;
  }
  return hints.length ? hints : undefined;
}
