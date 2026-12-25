import {
  baselineMismatch,
  originalAssertion,
  assertionGuard,
  missingReporter,
  reportingGuard,
} from "./baseline-recovery.ts";
import { customAsgi, routeDeclarations } from "./asgi.ts";
import { preflight } from "./check-preflight.ts";
import {
  requiredLocalOriginal,
  collectOriginals,
  originalCases,
  completeOriginal,
} from "./original-checks.ts";
import { unchangedScript } from "./procedures.ts";
import { audit, original } from "./inventory.ts";
import { suiteRunner, localSuitePlan } from "./suite-runner.ts";
import { playWalk, eligible } from "./walkthrough.ts";
import { fixtureEvidence } from "./records.ts";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import type { Task, Project } from "./graph.ts";
import type { Agent } from "./agents.ts";
import {
  withCheckDirectory,
  environment,
  execute,
  exercise,
  nativeCheck,
} from "./environment.ts";
import {
  packet,
  hash,
  content,
  files,
  signature,
  type Observation,
  type Check,
} from "./workspace.ts";
import { redact } from "./services.ts";
import { localPage } from "./preview.ts";
import { usage } from "../usage.ts";

export type Baseline = {
  impact?: ReturnType<
    ReturnType<typeof import("./repository.ts").repository>["impact"]
  >;
  files: string[];
  snapshot: string;
  status:
    "after edits only" | "pending" | "observed" | "failed check" | "unverified";
  evidence?: string;
  sharedFrom?: string;
  originals?: Record<string, string>;
  originalSources?: Record<string, string>;
  originalIssue?: string;
  invocation?: Observation["invocation"];
  exampleScript?: { runtime: string; script: string };
  after?: { revision: number; observations: string[] };
};
export function baselinePlan(root: string, tasks: Task[], existing: string[]) {
  const entries: Record<string, Baseline> = {};
  for (const t of tasks) {
    const files = [...new Set([...t.reads, ...t.writes])].filter((f) =>
      existing.includes(f),
    );
    if (
      (!files.length && !t.tools?.includes("inventory") && !t.suite?.before) ||
      !t.acceptance ||
      (!t.acceptance.preserve.length &&
        !t.suite?.before &&
        !t.tools?.includes("inventory")) ||
      t.origin !== "planned"
    )
      continue;
    entries[t.id] = {
      files,
      snapshot: signature(root, files),
      status:
        !t.suite?.before &&
        !t.tools?.includes("inventory") &&
        t.acceptance.preserve.every((e) => e.before === null)
          ? "after edits only"
          : "pending",
    };
  }
  return entries;
}
export function baselineReport(p: Project) {
  const lines = [
    "# Behaviour before implementation",
    "[Repository map](REPOSITORY.json) · [Plan](IMPLEMENTATION.md) · [Verification](VERIFICATION.md)",
    "Preservation examples are expectations. Only a recorded check describes the original application. A failed check may indicate an existing defect or a faulty check. It never excuses a later failure.",
  ];
  for (const t of p.tasks) {
    const b = p.baseline?.[t.id];
    if (!b) continue;
    lines.push(
      "## " + t.id + " · " + t.title,
      b.files.join(", ") + " · " + b.snapshot,
      ...(b.sharedFrom
        ? ["Identical original check shared from " + b.sharedFrom]
        : []),
      ...(b.impact
        ? [
            "Possible downstream files · " +
              b.impact.possibleDependents +
              " · " +
              b.impact.examples.join(", "),
            "Related test hints · " +
              (b.impact.relatedTests.join(", ") || "none found"),
          ]
        : []),
      "Approved change — " + t.action + " → " + t.expected,
      "Before edits · " + b.status,
      ...originalCases(t).map(
        (c) =>
          c.id +
          (b.originalSources?.[c.id] && completeOriginal(c, b.originals)
            ? " (shared from " + b.originalSources[c.id] + ")"
            : "") +
          " · " +
          ((completeOriginal(c, b.originals)
            ? b.originals?.[c.id]
            : undefined) ??
            "No additional observation · " +
              (b.originalIssue ?? "pending or unavailable")),
      ),
      ...(b.evidence
        ? [
            b.evidence
              .split("\n")
              .map((x) => "    " + x)
              .join("\n"),
          ]
        : []),
    );
    for (const [i, e] of (t.acceptance?.preserve ?? []).entries()) {
      lines.push(
        ...(e.before === null
          ? ["After edits only · no original observation claimed"]
          : e.before
            ? [
                "Original check — " +
                  e.before.action +
                  " → " +
                  e.before.expected,
              ]
            : []),
        "Keep — " + e.action + " → " + e.expected,
        "After edits · " +
          (t.stage === "done" && b.after?.revision === t.revision
            ? b.after.observations[i]
            : "awaiting independent review"),
      );
    }
  }
  if (!Object.keys(p.baseline ?? {}).length)
    lines.push(
      "No preservation examples linked to existing files. No runtime behaviour was measured.",
    );
  return lines;
}
// Only the approved text sources enter this disposable Codex workspace.
// Recheck both the copy and the original before recording an observation.
async function disposable(
  root: string,
  b: Baseline,
  run: (cwd: string) => Promise<Observation>,
) {
  const copy = mkdtempSync(join(root, ".deliberator-original-"));
  try {
    for (const path of b.files) {
      const text = content(root, path);
      if (text === null) throw Error("Missing original source");
      const target = join(copy, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, text, { mode: 0o600 });
    }
    if (signature(copy, b.files) !== b.snapshot)
      throw Error("Snapshot mismatch before baseline");
    const observed = await run(copy);
    if (signature(copy, b.files) !== b.snapshot)
      throw Error("Baseline modified its original sources");
    return observed;
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}

export async function captureBaselines(
  root: string,
  p: Project,
  ask: Agent,
  signal: AbortSignal,
  save: () => void,
  notify: (s: string) => void,
  verify?: (
    root: string,
    check: Check,
    signal: AbortSignal,
  ) => Promise<Observation>,
  beforeOnly?: string,
  concurrency = 4,
) {
  if (p.status !== "running" || p.reviewIssue)
    throw Error("Approve the plan before baseline checks.");
  const extra = new Map<Task, import("./environment.ts").Readiness>();
  const slots = Math.max(1, Math.min(6, Math.floor(concurrency || 4)));
  // These approved, standalone checks run in disposable copies. Their
  // source snapshots and permissions are still checked in captureRows.
  const separate = new Set(
    slots > 1 &&
      p.mode === "autonomous" &&
      !beforeOnly &&
      p.tasks.some(
        (t) => t.suite?.isolated && t.suite.before && originalCases(t).length,
      )
      ? p.tasks.filter(
          (t) =>
            requiredLocalOriginal(t) &&
            t.permissions?.length === 1 &&
            t.approvedPermissions?.includes("workspace-write") &&
            !t.depends.length &&
            !t.runnerSettings?.length &&
            // requiredLocalOriginal excludes remote services, settings and credentials.
            p.baseline?.[t.id]?.status === "pending",
        )
      : [],
  );
  const observe = (tasks: Task[]) =>
    captureRows(
      tasks,
      extra,
      root,
      p,
      ask,
      signal,
      save,
      notify,
      verify,
      beforeOnly,
    );
  await observe(p.tasks.filter((t) => !separate.has(t)));
  // Only authoring may overlap. The original workspace is handed back
  // before parsing or running any drafted program. Drain both on abort.
  const backend = separate.size ? observe([...separate]) : Promise.resolve();
  const drafts = collectOriginals(
    root,
    p,
    extra,
    ask,
    signal,
    save,
    notify,
    verify,
    backend,
    slots - Number(!!separate.size),
    !!separate.size,
  );
  const results = await Promise.allSettled([backend, drafts]);
  for (const result of results)
    if (result.status === "rejected") throw result.reason;
}

async function captureRows(
  tasks: Task[],
  extra: Map<Task, import("./environment.ts").Readiness>,
  root: string,
  p: Project,
  ask: Agent,
  signal: AbortSignal,
  save: () => void,
  notify: (s: string) => void,
  verify?: (
    root: string,
    check: Check,
    signal: AbortSignal,
  ) => Promise<Observation>,
  beforeOnly?: string,
) {
  const manager = environment(root, signal);
  const originals = suiteRunner(root, signal);
  const walks = new Map<string, Observation>();
  // Only successful disposable observations can be shared during this pass.
  const peers = new Map<
    string,
    {
      owner: string;
      observation: Observation;
      script?: Baseline["exampleScript"];
    }
  >();
  for (const t of tasks) {
    const b = p.baseline?.[t.id];
    const isolatedBefore =
      b && t.suite?.isolated && t.suite.before && localSuitePlan(t);
    const protectedBefore = isolatedBefore || requiredLocalOriginal(t);
    const touched =
      protectedBefore && b
        ? p.tasks.some((x) =>
            x.changes?.some(
              (path) =>
                b.files.includes(path) ||
                t.reads.includes(path) ||
                t.writes.includes(path),
            ),
          )
        : p.tasks.some((x) => x.changes?.length);
    if (
      b &&
      protectedBefore &&
      !touched &&
      (b.status === "failed check" || b.status === "unverified")
    )
      b.status = "pending";
    // An interruption may leave the primary result persisted but the
    // grouped observations pending. Recheck permissions before resuming.
    const resumeOriginal =
      b?.status === "observed" &&
      originalCases(t).some((c) => !completeOriginal(c, b.originals)) &&
      t.suite?.before &&
      t.acceptance?.procedure?.originalChecks?.length &&
      !touched;
    if (
      !b ||
      (b.status !== "pending" && !resumeOriginal) ||
      (p.mode !== "autonomous" &&
        !p.approved.includes(t.id) &&
        beforeOnly !== t.id)
    )
      continue;
    signal.throwIfAborted();
    if (b.status === "pending") {
      delete b.sharedFrom;
      delete b.exampleScript;
      delete b.originals;
      delete b.originalSources;
      delete b.originalIssue;
    }
    const preserve = t.acceptance!.preserve.flatMap((e) =>
      e.before === null ? [] : [e.before ?? e],
    );
    notify(t.id + " · Checking existing behaviour before edits");
    try {
      if (touched)
        throw Error(
          "Implementation already started. The original workspace is no longer available.",
        );
      const suite = t.suite?.before;
      const temporary =
        !t.suite &&
        t.permissions?.length === 1 &&
        t.permissions[0] === "workspace-write" &&
        t.approvedPermissions?.includes("workspace-write") &&
        t.tools?.some((n) => n === "python" || n === "node") &&
        !t.tools?.some((n) => n === "browser" || /^(mcp|env):/.test(n)) &&
        !t.services?.some(
          (s) => s.remote || s.credentials.length || s.settings.length,
        );
      const approvedSuite =
        suite &&
        suite.runtime === "command" &&
        !t.permissions?.includes("external-network") &&
        (t.permissions ?? []).every((x) => t.approvedPermissions?.includes(x));
      if (
        t.manualBrowser ||
        (t.services?.length &&
          !(
            (approvedSuite || temporary) &&
            t.services.every(
              (s) => !s.remote && !s.credentials.length && !s.settings.length,
            )
          ) &&
          !(
            t.tools?.includes("browser") &&
            localPage(process.env.DELIBERATOR_PREVIEW_URL ?? "") &&
            t.services.every(
              (service) =>
                !service.remote &&
                !service.credentials.length &&
                service.settings.every(
                  (key) => key === "DELIBERATOR_PREVIEW_URL",
                ),
            )
          )) ||
        (!eligible(t) &&
          t.tools?.some((x) => x.startsWith("mcp:") || x.startsWith("env:"))) ||
        (t.permissions?.length && !approvedSuite && !temporary)
      )
        throw Error(
          "Manual, external or elevated checks need separate observation.",
        );
      if (signature(root, b.files) !== b.snapshot)
        throw Error("Files changed since planning.");
      const r = await manager.inspect(t.tools ?? [], {
        pythonPath: t.readiness?.pythonPath,
        approvedPermissions: t.approvedPermissions ?? [],
        previewEntry: t.previewEntry,
        permissions: approvedSuite || temporary ? t.permissions : [],
        writes: [],
      });
      if (
        (temporary && !r.access?.authorized) ||
        r.missing.length ||
        r.access?.missing.length ||
        r.access?.pending?.length
      )
        throw Error("Required tools or approval unavailable.");
      if (resumeOriginal) {
        if (approvedSuite && r.access?.authorized) extra.set(t, r);
        continue;
      }
      const task = {
        id: t.id,
        reads: t.reads,
        writes: t.writes,
        tools: t.tools,
        action: preserve.map((e) => e.action).join("\n"),
        expected: preserve.map((e) => e.expected).join("\n"),
        acceptance: {
          preserve,
          ...(temporary && t.acceptance?.procedure?.setup
            ? {
                procedure: {
                  setup: t.acceptance.procedure.setup,
                  setupCalls: t.acceptance.procedure.setupCalls,
                },
              }
            : {}),
        },
        permissions: temporary ? t.permissions : [],
        instructions: temporary
          ? "Before edits, check only the original preservation examples. Existing operations named in those examples are required. Follow the approved local procedure.setup directly, without invoking a browser CLI. In-process ASGI dispatch uses no server or network. Do not exercise proposed operations, simulate an implementation, or infer success from a missing route. Use a declared Python or Node script in a disposable copy of the listed sources. Only temporary files under TMPDIR are writable for the check. Follow the actual project fixture setup, initialize disposable data before loading the app, and use real public entry points. No installation, product edits, server or network. Print observed results for each example. Read actual route status codes instead of assuming framework defaults. Changing a database path does not repeat import-time initialization. Derive exact JSON types from the original serialization path. SQL flags may be numbers. Never coerce them into booleans."
          : "Before edits. For source audits inspect the unchanged source and inventory, using related recorded observations for runtime context. Never claim a runtime result based on source alone. Observe only these existing examples with local read-only checks. Report actual results for each. Use only declared runtimes. For multiple commands use a declared harness, literal argument arrays and captured stdout. Check exit status against zero. Avoid matching source formatting. No setup, edits or external services.",
      };
      const observed = await usage.run(
        {
          ...usage.getStore()!,
          task: "baseline " + t.id,
          revision: t.revision,
        },
        async () => {
          if (t.tools?.length === 1 && t.tools[0] === "inventory") {
            const original = audit(root, p);
            if (JSON.parse(original.output).indexedTextChanges !== 0)
              throw Error("Files changed since the approved inventory.");
            return original;
          }
          if (approvedSuite && suite && r.access?.authorized) {
            nativeCheck(suite, t.tools);
            extra.set(t, r);
            const run = (check: Check) =>
              verify
                ? verify(root, check, signal)
                : execute(root, check, signal, r.access, t.tools);
            if (t.suite?.isolated !== undefined)
              return originals(
                { ...t, readiness: r, suite: { ...t.suite, check: suite } },
                suite,
                run,
                (msg) => notify(t.id + " · Original · " + msg),
              );
            const key = JSON.stringify([
              suite.script,
              t.permissions,
              t.tools,
              r.access,
            ]);
            const prior = walks.get(key);
            if (prior) return prior;
            const result = await run(suite);
            if (result.ok) walks.set(key, result);
            return result;
          }
          if (t.tools?.includes("browser")) {
            if (
              !r.access?.authorized ||
              !t.approvedPermissions?.includes("browser")
            )
              throw Error("Browser not approved.");
            if (t.walk?.before.length) {
              const key = JSON.stringify([t.walk.before, t.walk.start]);
              const prior = walks.get(key);
              if (prior) return prior;
              const result = await playWalk(
                { ...t.walk, steps: t.walk.before, before: [] },
                r,
                signal,
              );
              if (result.ok) {
                walks.set(key, result);
                return result;
              }
            }
            return exercise(root, r, task, signal);
          }
          if (
            !t.tools?.some(
              (x) => ["node", "python"].includes(x) || x.startsWith("cmd:"),
            )
          )
            throw Error("No suitable local runtime.");
          const peerKey =
            temporary &&
            t.feature &&
            requiredLocalOriginal(t) &&
            !t.specialistReview &&
            !t.services?.length &&
            !t.runnerSettings?.length
              ? JSON.stringify([
                  t.feature,
                  b.files,
                  b.snapshot,
                  preserve,
                  t.acceptance?.procedure,
                  t.tools,
                  t.permissions,
                  t.approvedPermissions,
                  r,
                ])
              : undefined;
          const peer = peerKey ? peers.get(peerKey) : undefined;
          if (peer) {
            notify(
              t.id + " · Reused matching original check from " + peer.owner,
            );
            b.sharedFrom = peer.owner;
            b.exampleScript = peer.script;
            return structuredClone(peer.observation);
          }
          const sources = packet(root, b.files);
          const routeHints =
            temporary && /\bASGI\b/i.test(t.acceptance?.procedure?.setup ?? "")
              ? routeDeclarations(sources)
              : undefined;
          const request = (correction?: string): Promise<Check> =>
            ask(
              "verifier",
              {
                task: { ...task, preEdit: priorEvidence(root, p, b.files) },
                sources,
                ...(routeHints
                  ? {
                      routeHints,
                      routing:
                        "Verify each method, mount prefix and path against the original source. These declarations are partial. Never infer a route from a page label.",
                    }
                  : {}),
                ...(correction &&
                check &&
                unchangedScript(p, check.script) &&
                check.script.length <= 16000
                  ? { failedBaseline: check.script }
                  : {}),
                correction,
              },
              signal,
            );
          const eligible = (c: Check) => {
            if (
              !c.script?.trim() ||
              c.permissions?.some(
                (n) => !temporary || n !== "workspace-write",
              ) ||
              (temporary && c.runtime === "command")
            )
              return false;
            if (c.runtime === "command") {
              try {
                return !!nativeCheck(c, t.tools);
              } catch {
                return false;
              }
            }
            return (
              ["node", "python"].includes(c.runtime) &&
              !!t.tools?.includes(c.runtime)
            );
          };
          let check: Check | undefined;

          const attempt = async (
            correction?: string,
            permitted?: (candidate: Check) => boolean,
            assertionSource?: string,
            reportOnly = false,
          ) => {
            const prepare = async (
              cwd: string,
              run: (c: Check) => Promise<Observation>,
            ) => {
              const candidate = await request(correction);
              if (
                correction &&
                (!eligible(candidate) || candidate.script === check?.script)
              )
                throw Error("No eligible replacement baseline script.");
              check = candidate;
              if (!eligible(check)) {
                signal.throwIfAborted();
                check = await request(
                  temporary
                    ? "Provide a complete Python or Node script using the declared runtime, only temporary writes, and no new permissions."
                    : "Return a nonempty read-only script with permissions=[] using a runtime declared in task.tools. For command use a declared cmd: executable and valid argv/stdout JSON.",
                );
                if (!eligible(check))
                  throw Error("No eligible preservation script.");
              }
              if (check.runtime === "python" && customAsgi(check.script)) {
                check = await preflight(
                  root,
                  { ...t, readiness: r },
                  check,
                  signal,
                  ask,
                  p,
                );
                if (!eligible(check))
                  throw Error("Invalid original check repair.");
              }
              if (permitted && !permitted(check))
                throw Error(
                  "The replacement exceeds the allowed original check correction.",
                );
              if (assertionSource) {
                const guard = await run(
                  (reportOnly ? reportingGuard : assertionGuard)(
                    assertionSource,
                    check.script,
                  ),
                );
                if (
                  !guard.ok ||
                  guard.exit !== 0 ||
                  guard.output.trim() !== "intact"
                )
                  throw Error("Original assertion expressions changed.");
              }
              return verify ? verify(cwd, check, signal) : run(check);
            };
            if (!temporary)
              return prepare(root, (c) =>
                execute(root, c, signal, r.access, t.tools),
              );
            return disposable(root, b, async (cwd) => {
              const local = await environment(cwd, signal).inspect([], {
                permissions: ["workspace-write"],
                approvedPermissions: t.approvedPermissions,
              });
              if (!local.access?.authorized || local.access.missing.length)
                throw Error("Temporary workspace write unavailable.");
              return withCheckDirectory(
                cwd,
                signal,
                local.access,
                t.tools ?? [],
                (run) => prepare(cwd, run),
                root,
              );
            });
          };
          let result = await attempt();
          const original = check as Check | undefined;
          const reporting =
            !!original &&
            !verify &&
            temporary &&
            requiredLocalOriginal(t) &&
            missingReporter(original, result) &&
            unchangedScript(p, original.script) &&
            unchangedScript(p, result.output) &&
            signature(root, b.files) === b.snapshot;
          if (reporting) {
            notify(t.id + " · Adding missing original comparison reports");
            const fresh = await attempt(
              "The original exited successfully but emitted no comparison records. Keep the entire script unchanged. Only insert standalone compare('label', measured, expected) lines for actual readings against the approved expectations. Use an existing variable or literal-key subscript for measured and a literal for expected. Preserve every assertion and output.",
              (c) => c.runtime === "python" && unchangedScript(p, c.script),
              original.script,
              true,
            ).catch(() => {
              signal.throwIfAborted();
              return undefined;
            });
            if (
              fresh?.ok &&
              fresh.exit === 0 &&
              fresh.comparisonsChecked &&
              unchangedScript(p, fresh.output)
            )
              result = fresh;
            else check = original;
          }
          for (
            let retry = 0;
            !reporting && retry < (requiredLocalOriginal(t) ? 2 : 1);
            retry++
          ) {
            const skippedLocal =
              !retry &&
              temporary &&
              requiredLocalOriginal(t) &&
              check?.runtime === "python" &&
              /\bASGI\b/i.test(t.acceptance?.procedure?.setup ?? "") &&
              /^\s*raise RuntimeError\(["'][^\n]+\)\s*$/.test(check.script) &&
              /RuntimeError: (?:cannot|unable|could not).*\b(?:server|network|browser)\b/i.test(
                result.output,
              );
            const asyncDeadline =
              requiredLocalOriginal(t) &&
              check?.runtime === "python" &&
              /asyncio[\\/]tasks\.py[^\n]*in wait_for/.test(result.output) &&
              /(?:^|\n)(?:asyncio(?:\.exceptions)?\.)?TimeoutError(?::[^\n]*)?\s*$/.test(
                result.output,
              );
            if (
              result.ok ||
              (!temporary && !requiredLocalOriginal(t)) ||
              /AssertionError|assertion failed/i.test(result.output) ||
              !(
                skippedLocal ||
                result.exit === 124 ||
                asyncDeadline ||
                /SyntaxError|IndentationError|ModuleNotFoundError|ImportError|Cannot find module|ERR_MODULE_NOT_FOUND|NameError/.test(
                  result.output,
                )
              )
            )
              break;
            signal.throwIfAborted();
            if (signature(root, b.files) !== b.snapshot)
              throw Error("Files changed during original check.");
            notify(t.id + " · Repairing original verification setup");
            result = await attempt(
              [
                skippedLocal
                  ? "The script only raised an error. For this approved original ASGI check load the app in process, with the declared disposable fixture and separate deliberator_asgi Session(app) actors. Use existing endpoints only. No browser CLI, network or server. If genuinely blocked, keep the failure."
                  : asyncDeadline
                    ? "The original asyncio wait timed out. For ASGI only, use the provided deliberator_asgi Session or invoke for in-process ASGI dispatch with bounded worker polling. Preserve all callbacks, assertions and time limits. Do not mask a product timeout."
                    : retry
                      ? "Rebuild the fixture setup using a different approach from the failed script."
                      : "Repair only the verification setup.",
                "Retain every original assertion. Use only supplied sources. Include all required local imports in any disposable copy before loading the application. Do not edit the project or install anything.",
                redact(result.output, t.services ?? []).slice(-900),
              ].join(" "),
            );
          }
          const failedCheck = check as Check | undefined;
          const mismatch =
            temporary &&
            requiredLocalOriginal(t) &&
            failedCheck &&
            unchangedScript(p, failedCheck.script) &&
            unchangedScript(p, result.output)
              ? (baselineMismatch(failedCheck, result) ??
                (!verify ? originalAssertion(failedCheck, result) : undefined))
              : undefined;
          const requirement =
            mismatch?.numericFlag || mismatch?.assertion
              ? p.items.find((item) => item.id === t.requirement)
              : undefined;
          if (
            mismatch &&
            (!mismatch.assertion || requirement) &&
            (!mismatch.numericFlag ||
              (requirement &&
                !/\b(?:bool(?:ean)?s?|true|false)\b/i.test(
                  JSON.stringify([requirement, task.expected, task.action]),
                ))) &&
            failedCheck &&
            signature(root, b.files) === b.snapshot
          ) {
            notify(
              t.id +
                (mismatch.assertion
                  ? " · Checking the failed original assertion against its fixture"
                  : mismatch.numericFlag
                    ? " · Checking the original flag representation"
                    : " · Checking whether the original test mixed independent scenarios"),
            );
            const fresh = await attempt(
              mismatch.correction,
              mismatch.exactRepair,
              mismatch.assertion ? failedCheck.script : undefined,
            ).catch((error) => {
              signal.throwIfAborted();
              if (!mismatch.assertion) throw error;
              // A failed diagnostic must not replace the original traceback.
              notify(
                t.id +
                  " · No verified fixture correction. Retained the original failure.",
              );
              return result;
            });
            signal.throwIfAborted();
            if (
              check &&
              mismatch.intact(check, fresh) &&
              unchangedScript(p, check.script) &&
              unchangedScript(p, fresh.output) &&
              signature(root, b.files) === b.snapshot
            ) {
              const judgment = await ask(
                "reviewer",
                {
                  specialistReview: true,
                  baselineReview: true,
                  numericFlag: mismatch.numericFlag,
                  assertionFixture: mismatch.assertion,
                  requirement,
                  task,
                  sources,
                  failedBaseline: failedCheck.script,
                  failure: result.output,
                  candidate: check.script,
                  freshOutput: fresh.output,
                },
                signal,
              );
              signal.throwIfAborted();
              if (
                judgment?.verdict ===
                  (mismatch.numericFlag ? "numeric-flag" : "fixture-only") &&
                (!(mismatch.numericFlag || mismatch.assertion) ||
                  (typeof judgment.anchor === "string" &&
                    judgment.anchor.trim().length >= 8 &&
                    !judgment.anchor.includes("\n") &&
                    sources.some(
                      (s) =>
                        s.path === judgment.path &&
                        s.content?.includes(judgment.anchor),
                    ))) &&
                judgment.reason?.trim() &&
                judgment.preserved === true &&
                judgment.observed === true
              ) {
                result = fresh;
                notify(
                  t.id +
                    (mismatch.numericFlag
                      ? " · Original numeric flag independently verified · "
                      : " · Original test isolation independently verified · ") +
                    redact(judgment.reason, t.services ?? []).slice(0, 240),
                );
              }
            }
          }
          if (
            temporary &&
            result.ok &&
            result.exit === 0 &&
            result.output.trim() &&
            check &&
            check.script.length <= 5000 &&
            unchangedScript(p, check.script)
          )
            b.exampleScript = { runtime: check.runtime, script: check.script };
          if (
            peerKey &&
            result.ok &&
            result.exit === 0 &&
            result.output.trim() &&
            signature(root, b.files) === b.snapshot
          )
            peers.set(peerKey, {
              owner: t.id,
              observation: result,
              script: b.exampleScript,
            });
          return result;
        },
      );
      signal.throwIfAborted();
      if (signature(root, b.files) !== b.snapshot)
        throw Error("Files changed during observation.");
      b.status =
        observed.exit === null || !observed.output.trim()
          ? "unverified"
          : observed.ok && observed.exit === 0
            ? "observed"
            : "failed check";
      b.invocation = observed.invocation;
      const text = redact(observed.output, t.services ?? []);
      b.evidence =
        text.length > 8192
          ? text.slice(0, 4096) +
            "\n[middle output omitted]\n" +
            text.slice(-4096)
          : text;
    } catch (error) {
      signal.throwIfAborted();
      const message = redact(String(error), t.services ?? []).slice(0, 400);
      if (resumeOriginal) b.originalIssue = message;
      else {
        b.status = "unverified";
        b.evidence = message;
      }
    }
    if (b.status !== "observed")
      notify(t.id + " · Baseline " + b.status + " · see BASELINE.md");
    save();
  }
}

// Restrict the handoff to requested paths and bounded evidence. The first
// backup found need not be the original after a correction. Match by digest.
// Only the editor's own successful readings. Avoid sending the repository
// snapshot, runner script or other tasks' evidence on the first edit.
export function editorOriginal(p: Project, t: Task) {
  const b = p.baseline?.[t.id];
  if (
    !b ||
    b.status !== "observed" ||
    !b.files.some((path) => t.writes.includes(path))
  )
    return;
  const values: Record<string, string> = {};
  let left = 1600;
  for (const [i] of (t.acceptance?.preserve ?? []).entries()) {
    const key = "preserve" + (i + 1);
    const value = b.originals?.[t.id + "." + key];
    if (!value || value.length > left) continue;
    values[key] = value;
    left -= value.length;
  }
  if (Object.keys(values).length) return values;
  if (b.evidence && b.evidence.length <= 600) return { observed: b.evidence };
}

export function priorEvidence(
  root: string,
  p: Project,
  paths: string[],
  preferred?: string,
  linked: string[] = [],
  supplement = false,
) {
  if (!p.baseline) return;
  const selected = new Set(paths);
  // Keep the existing six-record and character limits. Named prerequisites
  // can have different files, so prefer them over incidental path matches.
  const rank = (id: string) =>
    id === preferred
      ? -1
      : linked.includes(id)
        ? linked.indexOf(id)
        : linked.length;
  let originalBudget = 6400;
  function boundedOriginals(values: Record<string, string>) {
    const retained: Record<string, string> = {};
    for (const [key, value] of Object.entries(values)) {
      if (value.length > originalBudget) continue;
      retained[key] = value;
      originalBudget -= value.length;
    }
    return retained;
  }
  const observed = Object.entries(p.baseline)
    .filter(
      ([id, b]) =>
        b.status === "observed" &&
        ((linked.includes(id) && (b.originals || b.evidence?.trim())) ||
          b.files.some((f) => selected.has(f))),
    )
    // A broad shared file can otherwise push the task's own original
    // observation beyond the handoff limit.
    .sort(
      ([a, x], [b, y]) =>
        rank(a) - rank(b) || Number(!!y.originals) - Number(!!x.originals),
    )
    .slice(0, 6)
    // Only observed checks have both ok=true and exit=0, including
    // older saved plans that did not print the status in the transcript.
    .map(([id, b]) => ({
      id,
      checkExit: 0,
      ...(b.originals &&
      (id === preferred || preferred === "FINAL" || linked.includes(id))
        ? { originals: boundedOriginals(b.originals) }
        : {}),
      ...(b.invocation ? { invocation: b.invocation } : {}),
      result:
        b.evidence && b.evidence.length > 800
          ? b.evidence.slice(0, 800) + " [truncated]"
          : b.evidence,
    }));
  const evidence = { observed, fixtures: fixtureEvidence(p.environmentPlan) };
  try {
    const map = join(p.dir, "REPOSITORY.json");
    if (statSync(map).size > 4000000) return evidence;
    const inventory: { path: string; digest: string | null }[] =
      original(p).entries;
    const currentPaths = inventory.length <= 25 ? files(root) : undefined;
    const scopeDelta = currentPaths
      ? {
          added: currentPaths
            .filter((f) => !inventory.some((x) => x.path === f))
            .slice(0, 30),
          removed: inventory
            .filter((x) => !currentPaths.includes(x.path))
            .map((x) => x.path),
          modified: inventory
            .filter(
              (x) =>
                x.digest &&
                currentPaths.includes(x.path) &&
                hash(content(root, x.path)!) !== x.digest,
            )
            .map((x) => x.path),
          count: currentPaths.length,
          exclusions:
            "Product inventory excludes hidden paths, caches, vendor and build output. Compare the same scope.",
        }
      : undefined;
    const tracked = inventory
      .filter((x) => selected.has(x.path) && x.digest)
      .slice(0, 20);
    const changed = tracked.filter((x) => {
      const current = content(root, x.path);
      return current === null || hash(current) !== x.digest;
    });
    const originals = new Map<string, string>();
    const dir = join(p.dir, "backups");
    let remaining = 6000;
    if (changed.length && existsSync(dir)) {
      for (const entry of readdirSync(dir, { withFileTypes: true })
        .filter((x) => x.isFile() && x.name.endsWith(".json"))
        .slice(0, 100)) {
        const file = join(dir, entry.name);
        if (statSync(file).size > 1200000) continue;
        for (const [path, { original }] of JSON.parse(
          readFileSync(file, "utf8"),
        )) {
          if (
            typeof original === "string" &&
            original.length <= remaining &&
            !originals.has(path) &&
            changed.some((x) => x.path === path && x.digest === hash(original))
          ) {
            originals.set(path, original);
            remaining -= original.length;
          }
        }
        if (originals.size === changed.length) break;
      }
    }
    return {
      ...evidence,
      scopeDelta,
      planningInventory:
        inventory.length <= 25 ? inventory.map((x) => x.path) : undefined,
      planningHashes: (supplement && p.inventoryHash && inventory.length <= 25
        ? inventory.filter((x) => x.digest)
        : tracked
      ).map(({ path, digest }) => ({ path, digest })),
      originalSources: Object.fromEntries(originals),
    };
  } catch {
    return evidence;
  }
}
