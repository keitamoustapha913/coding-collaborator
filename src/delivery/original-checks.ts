import { inventoryReading } from "./inventory.ts";
import { runnerBindings, setupProblem } from "./runner-environment.ts";
import { guardRepair } from "./verification-contract.ts";
import {
  patchProcedure,
  unchangedScript,
  rememberOriginalSetup,
} from "./procedures.ts";
import { packCases, splitCases } from "./isolated.ts";
import { ready, type Task, type Project } from "./graph.ts";
import type { Agent } from "./agents.ts";
import { localSuite, localSuitePlan } from "./suite-runner.ts";
import {
  nativeCheck,
  execute,
  prepareExecution,
  type Readiness,
} from "./environment.ts";
import {
  signature,
  packet,
  type Check,
  type Observation,
} from "./workspace.ts";
import { redact } from "./services.ts";
import { preflight, scriptProblem } from "./check-preflight.ts";
import { usage } from "../usage.ts";

export function sameLocatorTimeout(problems: string[]) {
  const targets = problems.map(
    (message) =>
      /TimeoutError/.test(message) &&
      message.match(/(?:getByRole|locator)\([^\n]*?\)/)?.[0],
  );
  return !!targets[0] && targets.every((target) => target === targets[0]);
}

export function originalCases(t: Task) {
  return (t.acceptance?.procedure?.originalChecks ?? []).map((key) => {
    const example = t.acceptance!.preserve[Number(key.slice(8)) - 1];
    return {
      id: t.id + "." + key,
      original: example.before,
      context: example.action,
      comparison: example.expected,
    };
  });
}

// A combined job still has separate approved launch recipes. Only forward
// recipes for the remaining original examples. Never include post-edit actions.
export function originalSetups(
  tasks: Task[],
  cases: ReturnType<typeof originalCases>,
  sources: ReturnType<typeof packet>,
) {
  const groups = new Map<
    string,
    {
      owners: string[];
      setup: string;
      setupCalls: string[];
      runnerBindings?: string;
    }
  >();
  for (const t of tasks) {
    const proc = t.acceptance?.procedure;
    if (!proc?.setup || !cases.some((c) => c.id.startsWith(t.id + ".preserve")))
      continue;
    const setupCalls = proc.setupCalls ?? [];
    const key = JSON.stringify([proc.setup, setupCalls]);
    const group = groups.get(key);
    if (group) {
      group.owners.push(t.id);
      continue;
    }
    let recipe;
    if (t.suite?.before && setupCalls.length) {
      try {
        recipe = runnerBindings(
          nativeCheck(t.suite.before, t.tools),
          proc.setup,
          setupCalls,
          sources,
        );
      } catch {
        /* Optional import hints cannot authorize commands. */
      }
    }
    groups.set(key, {
      owners: [t.id],
      setup: proc.setup,
      setupCalls,
      runnerBindings: recipe,
    });
  }
  return [...groups.values()];
}

export function declaredScript(t: Task, check: Check) {
  return (
    (check?.runtime === "node" &&
      t.tools?.some((x) => x === "cmd:node" || x === "node")) ||
    (check?.runtime === "python" &&
      t.tools?.some((x) => x === "cmd:python3" || x === "python"))
  );
}

// A runner can report an object (for example a JSON response) instead of
// stringifying it twice. Keep the entire value or request smaller evidence.
// Show the shape of the response, never unknown property names, values or
// parser excerpts. Only controller-assigned identifiers may be echoed.
export function parseOriginalOutput(
  raw: string,
  allowed: string[],
): Record<string, unknown> {
  let parsed: unknown;
  const expected =
    allowed.length === 1
      ? "Print one JSON object with only " +
        JSON.stringify(allowed[0]) +
        " as its top-level key. Nest all measured fields under that key. Do not emit sibling cases or raw child output."
      : "Print one JSON object keyed by assigned case IDs only.";
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw Error("Invalid original JSON. " + expected);
  }
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    const keys = Object.keys(parsed);
    if (keys.every((key) => allowed.includes(key)))
      return parsed as Record<string, unknown>;
    const matched = keys.filter((key) => allowed.includes(key)).length;
    throw Error(
      "Unexpected original observations: " +
        matched +
        " assigned and " +
        (keys.length - matched) +
        " unexpected top-level keys. " +
        expected,
    );
  }
  throw Error(
    "Unexpected original observations: received " +
      (Array.isArray(parsed)
        ? "array"
        : parsed === null
          ? "null"
          : typeof parsed) +
      ". " +
      expected,
  );
}

export function originalReading(value: unknown, structured = false) {
  if (typeof value === "string")
    return value.trim() && value.length <= 1600 ? value : undefined;
  if (!value || typeof value !== "object" || !Object.keys(value).length) return;
  let unsafe = false,
    observed = false;
  const body = JSON.stringify(value, (_, v) => {
    if (
      typeof v === "number" &&
      (!Number.isFinite(v) || (Number.isInteger(v) && !Number.isSafeInteger(v)))
    )
      unsafe = true;
    if (
      typeof v === "number" ||
      typeof v === "boolean" ||
      (typeof v === "string" && v.trim())
    )
      observed = true;
    return v;
  });
  return (observed || structured) && !unsafe && body.length <= 1600
    ? body
    : undefined;
}

// Check persisted readings again on resume. A successful process and a
// populated example ID do not prove that the comparison can be made.
type OriginalCase = ReturnType<typeof originalCases>[number];
export function missingFields(c: OriginalCase, reading?: string) {
  const keys = c.original?.requiredFields;
  if (!keys?.length) return [];
  let row: unknown;
  try {
    row = JSON.parse(reading ?? "");
  } catch {
    return keys;
  }
  if (!row || typeof row !== "object" || Array.isArray(row)) return keys;
  return keys.filter((k) => {
    if (!Object.hasOwn(row, k)) return true;
    const v = (row as Record<string, unknown>)[k];
    return (
      v == null ||
      (typeof v === "string" &&
        (!v.trim() ||
          /^(?:unknown|undefined|n\/a|tbd|missing|not captured)$/i.test(
            v.trim(),
          ))) ||
      JSON.stringify(v).includes("[redacted]")
    );
  });
}
// Diagnose missing evidence by shape without forwarding observed contents.
// Empty text can be a legitimate UI state but cannot alone prove absence.
export function fieldProblem(id: string, keys: string[], reading: string) {
  let row: unknown;
  try {
    row = JSON.parse(reading);
  } catch {}
  const record =
    row && typeof row === "object" && !Array.isArray(row)
      ? (row as Record<string, unknown>)
      : undefined;
  const labels = keys.map((key) => {
    const value = record?.[key];
    const reason = !record
      ? "expected object"
      : !Object.hasOwn(record, key)
        ? "omitted"
        : value == null
          ? "null"
          : typeof value === "string" && !value.trim()
            ? "blank"
            : JSON.stringify(value).includes("[redacted]")
              ? "redacted"
              : "placeholder";
    return key + " (" + reason + ")";
  });
  return (
    id +
    " missing original values: " +
    labels.join(", ") +
    ". Re-observe the whole case. For expected absence wait for settled state and measure a count, visibility boolean or list (0, false or [] allowed). For genuinely empty text capture its measured length. Never invent defaults or expose secrets."
  );
}

export function completeOriginal(
  c: OriginalCase,
  readings?: Record<string, string>,
) {
  const value = readings?.[c.id];
  return !!value?.trim() && !missingFields(c, value).length;
}

// Explicit local before examples need evidence even without a browser suite.
// Legacy implied examples and manual checks retain their own approval flow.
export function requiredLocalOriginal(t: Task) {
  return (
    t.origin === "planned" &&
    !t.suite &&
    !t.manualBrowser &&
    !!t.acceptance?.preserve.some((e) => !!e.before) &&
    !!t.tools?.some(
      (x) => x === "python" || x === "node" || x.startsWith("cmd:"),
    ) &&
    (!t.permissions?.length ||
      t.tools.some((x) => x === "node" || x === "python")) &&
    !t.tools.some(
      (x) => x === "browser" || x.startsWith("env:") || x.startsWith("mcp:"),
    ) &&
    !(t.permissions ?? []).some((x) => x !== "workspace-write") &&
    !t.services?.some(
      (s) => s.remote || s.credentials.length || s.settings.length,
    )
  );
}

// An explicit before example protects its own task and the writers of its
// inputs. Recompute on dispatch because a manager can insert prerequisites.
export function baselineGate(p: Project) {
  const missing = p.tasks.flatMap((t) => {
    const b = p.baseline?.[t.id];
    if (
      !b ||
      t.origin !== "planned" ||
      !(
        requiredLocalOriginal(t) ||
        (t.suite?.isolated && t.suite.before && localSuitePlan(t))
      )
    )
      return [];
    const ids = originalCases(t)
      .filter((c) => !completeOriginal(c, b.originals))
      .map((c) => c.id);
    if (b.status === "observed" && !ids.length) return [];
    return [
      {
        id: t.id,
        files: new Set([...b.files, ...t.reads, ...t.writes]),
        ids: ids.length ? ids : [t.id],
      },
    ];
  });
  return (t: Task) => [
    ...(t.baselineInputs ?? []).filter((id) => !p.baseline?.[id]),
    ...missing.flatMap((g) =>
      t.id === g.id ||
      t.baselineInputs?.includes(g.id) ||
      t.writes.some((path) => g.files.has(path))
        ? g.ids
        : [],
    ),
  ];
}

// Supervised approval of a writer may require observing a dependent task
// first. Offer a one-time check without authorizing that task's edits.
export function baselineWait(p: Project) {
  if (p.status !== "blocked") return;
  const held = baselineGate(p);
  const missing = [
    ...new Set(
      ready(p.tasks, new Set())
        .filter((t) => p.mode === "autonomous" || p.approved.includes(t.id))
        .flatMap(held),
    ),
  ];
  if (!missing.length) return;
  const approval =
    p.mode !== "autonomous"
      ? missing
          .map((id) => id.split(".")[0])
          .find((id) => !p.approved.includes(id))
      : undefined;
  const action = approval ? "approve " + approval : "resume implementation";
  return {
    approval,
    action,
    hint: approval
      ? "Before editing, I need to check the original behaviour for " +
        approval +
        ". Say “" +
        action +
        "” to run only its original checks and continue approved work."
      : "Missing original observations for " +
        missing.slice(0, 4).join(", ") +
        ". Check BASELINE.md and say “resume implementation” to retry.",
  };
}

// Tasks already passed their approved before commands. Combine only
// identical local environments, keeping separate observations by case.
// Only identical pre-edit contracts in the same live, authorized batch
// can share a reading. Keep each requirement's post-edit checks independent.
export function groupOriginals(cases: OriginalCase[]) {
  // A repeated check within one requirement still means another run.
  const occurrences = new Map<string, number>();
  const groups = new Map<string, OriginalCase[]>();
  for (const c of cases) {
    const before = c.original;
    const key = before?.requiredFields?.length
      ? JSON.stringify([
          before.action,
          before.expected,
          [...before.requiredFields].sort(),
        ])
      : c.id;
    const owner = JSON.stringify([c.id.replace(/\.preserve\d+$/, ""), key]);
    const n = occurrences.get(owner) ?? 0;
    occurrences.set(owner, n + 1);
    const group = JSON.stringify([key, n]);
    const members = groups.get(group) ?? [];
    members.push(c);
    groups.set(group, members);
  }
  return [...groups.values()];
}

// Parser locations refer to setup + one body. The repair agent sees
// setup + markers + only outstanding bodies. Remap in that exact layout.
export function originalLocations(issue: string, template: Check) {
  const markers = template.script
    .split("\n")
    .flatMap((line, i) =>
      /^(?:#|\/\/) __DELIBERATOR_CASE__ /.test(line) ? [i] : [],
    );
  if (!markers.length) return issue;
  return issue
    .split(" · ")
    .map((message) => {
      const index =
        template.caseIds?.findIndex((id) =>
          message.startsWith(id + " Error: Line "),
        ) ?? -1;
      if (index < 0) return message;
      return message.replace(/\bLine (\d+)/, (raw, n) =>
        Number(n) <= markers[0]
          ? raw
          : "Line " + (Number(n) + markers[index] - markers[0] + 1),
      );
    })
    .join(" · ");
}

function originalTemplate(rejected: Check, ids: string[], allowSmall = false) {
  const parts = splitCases(rejected);
  if (!parts || !ids.length || rejected.bindings) return;
  const prefix = rejected.script.split(
    /\n(?:#|\/\/) __DELIBERATOR_CASE__ /,
    1,
  )[0];
  const rows = parts
    .filter(({ id }) => ids.includes(id))
    .map(({ id, check }) => ({
      id,
      body: check.script.slice(prefix.length + 1),
    }));
  if (rows.length !== ids.length) return;
  const base = packCases({ ...rejected, script: prefix }, rows, ids);
  if (allowSmall || base.script.length >= 2400) return base;
}

// Keep at least two cases per draft. A single busy group can use idle
// slots for roughly three cases each, without splitting any journey.
export function originalDraftCount(
  fields: number[],
  limit: number,
  spare = false,
) {
  if (!fields.length || fields.some((n) => !n)) return 1;
  const total = fields.reduce((a, b) => a + b, 0);
  if (spare && fields.length >= 5 && total >= 4 * fields.length)
    return Math.max(1, Math.min(limit, Math.round(fields.length / 3)));
  const dense = total >= 6 * fields.length;
  return Math.max(
    1,
    Math.min(limit, Math.floor(fields.length / (dense ? 3 : 4))),
  );
}

export async function collectOriginals(
  root: string,
  p: Project,
  eligible: Map<Task, Readiness>,
  ask: Agent,
  signal: AbortSignal,
  save: () => void,
  notify: (message: string) => void,
  verify?: (
    root: string,
    check: Check,
    signal: AbortSignal,
  ) => Promise<Observation>,
  workspaceReady: Promise<void> = Promise.resolve(),
  workers = 3,
  reclaimWorkspaceSlot = false,
) {
  const groups = new Map<string, Task[]>();
  let inventory: string | undefined;
  for (const [t, r] of eligible) {
    const b = p.baseline?.[t.id];
    if (
      !b ||
      b.status !== "observed" ||
      !originalCases(t).some((c) => !completeOriginal(c, b.originals)) ||
      !t.suite?.isolated ||
      !t.suite.before ||
      !localSuite(t) ||
      !r.access?.authorized ||
      r.missing.length ||
      r.access.pending?.length ||
      r.access.missing.length
    )
      continue;
    const key = JSON.stringify([
      t.suite.before,
      t.tools,
      t.permissions,
      t.approvedPermissions,
      r.access,
      r.pythonPath,
      t.runnerSettings,
      t.services,
    ]);
    const group = groups.get(key) ?? [];
    group.push(t);
    groups.set(key, group);
  }
  // Split only independent, structured examples on disposable suites.
  // Partition after deduplication so one observation still serves all its
  // consumers. Keep neighboring examples together to share their setup.
  const limit = Math.max(1, Math.min(5, Math.floor(workers || 1)));
  const batches: { task: Task; cases: OriginalCase[] }[][] = [];
  for (const group of groups.values()) {
    for (let i = 0; i < group.length; i += 6) {
      const entries = group.slice(i, i + 6).map((task) => ({
        task,
        cases: originalCases(task).filter(
          (c) => !completeOriginal(c, p.baseline![task.id].originals),
        ),
      }));
      const unique = groupOriginals(entries.flatMap((e) => e.cases));
      const count = originalDraftCount(
        unique.map(([c]) => c.original?.requiredFields?.length ?? 0),
        limit,
        groups.size === 1 && group.length <= 6,
      );
      for (let j = 0; j < count; j++) {
        const selected = new Set(
          unique
            .slice(
              Math.floor((j * unique.length) / count),
              Math.floor(((j + 1) * unique.length) / count),
            )
            .flat(),
        );
        const batch = entries
          .map(({ task, cases }) => ({
            task,
            cases: cases.filter((c) => selected.has(c)),
          }))
          .filter((e) => e.cases.length);
        if (batch.length) batches.push(batch);
      }
    }
  }
  // Overlap independent model calls. All executable checks still share
  // one workspace, so serialize them and recheck snapshots on entry.
  let execution = Promise.resolve();
  const queue = batches.values();
  const worker = async () => {
    for (const batch of queue) {
      const tasks = batch.map((e) => e.task);
      signal.throwIfAborted();
      const t = tasks[0],
        r = eligible.get(t)!;
      const entries = batch.map(({ task, cases }) => ({
        b: p.baseline![task.id],
        task,
        cases,
      }));
      const missing = () =>
        entries.flatMap(({ b, cases }) =>
          cases.filter((c) => !completeOriginal(c, b.originals)),
        );
      const ids = tasks.map((x) => x.id).join(", ");
      const services = p.tasks.flatMap(
        (x) => x.readiness?.services ?? x.services ?? [],
      );
      const current = () => {
        signal.throwIfAborted();
        if (entries.some(({ b }) => signature(root, b.files) !== b.snapshot)) {
          for (const { b } of entries) {
            delete b.originals;
            delete b.originalSources;
          }
          throw Error("Original files changed");
        }
      };
      notify("Checking original examples · " + ids);
      const priorIssue = entries.find(
        ({ b, cases }) =>
          b.originalIssue && cases.some((c) => b.originalIssue!.includes(c.id)),
      )?.b.originalIssue;
      let issue = priorIssue
        ? redact(priorIssue, services).slice(0, 600)
        : "Incomplete original observations";
      const reason = (error: unknown) =>
        redact(String(error), services).slice(0, 240);
      try {
        const local = missing().filter((c) => {
          const before = c.original;
          return (
            before?.requiredFields?.length === 2 &&
            before.requiredFields.includes("indexedPaths") &&
            before.requiredFields.includes("sourceHashes") &&
            /\b(?:indexed|inventory)\b/i.test(before.action) &&
            /\bhash(?:es)?\b/i.test(before.action)
          );
        });
        if (local.length && p.inventoryHash) {
          current();
          inventory ??= inventoryReading(root, p);
          if (inventory && redact(inventory, services) === inventory) {
            current();
            for (const c of local) {
              const { b } = entries.find((e) => e.cases.includes(c))!;
              (b.originals ??= {})[c.id] = inventory;
              if (b.originalSources) delete b.originalSources[c.id];
              notify("Recorded approved file inventory locally · " + c.id);
            }
            save();
          }
        }
        let rejected: Check | undefined;
        let focusedRetry: Check | undefined;
        let partialRepair: Check | undefined;
        let repairHint = "";
        for (let attempt = 0; attempt < 4 && missing().length; attempt++) {
          if (attempt === 3 && !focusedRetry) break;
          current();
          const outstanding = missing();
          const groups = groupOriginals(outstanding);
          const cases = groups.map(([first]) => first);
          if (outstanding.length > cases.length)
            notify(
              "Sharing " +
                (outstanding.length - cases.length) +
                " identical original observations",
            );
          const sources = packet(
            root,
            entries
              .filter((e) => e.cases.some((c) => outstanding.includes(c)))
              .flatMap((e) => e.b.files),
            120000,
          );
          if (attempt)
            notify(
              "Retrying only missing original examples · " +
                cases.map((c) => c.id).join(", "),
            );
          // Failed bodies keep their exact setup. Remove successful cases
          // from the editable program and from the subsequent execution.
          const template =
            attempt === 3
              ? focusedRetry
              : attempt === 2
                ? partialRepair
                : attempt === 1 && rejected
                  ? originalTemplate(
                      rejected,
                      cases.map((c) => c.id),
                    )
                  : undefined;
          const feedback = template
            ? originalLocations(issue, template)
            : issue;
          let check: Check;
          try {
            const proposal = await usage.run(
              {
                ...usage.getStore()!,
                task: "baseline " + ids,
                revision: t.revision,
              },
              () =>
                ask(
                  "verifier",
                  {
                    task: {
                      id: t.id,
                      tools: t.tools,
                      permissions: t.permissions,
                      verification: r,
                    },
                    originalCases: cases,
                    originalSetups: originalSetups(tasks, cases, sources),
                    ...(template
                      ? {
                          focusedRepair: true,
                          repairTemplate: structuredClone(template),
                        }
                      : {}),
                    ...(attempt === 2
                      ? {
                          originalRecovery: true,
                          diagnosticScript:
                            rejected && !template
                              ? originalTemplate(
                                  rejected,
                                  cases.map((c) => c.id),
                                )?.script
                              : undefined,
                        }
                      : {}),
                    ...(attempt === 3
                      ? {
                          preflight: feedback + repairHint,
                        }
                      : {}),
                    originalCommand: t.suite!.before,
                    sources,
                    ...(attempt || priorIssue
                      ? { previousFailure: feedback }
                      : {}),
                  },
                  signal,
                ),
            );
            if (template) {
              if (
                Object.keys(proposal).some(
                  (k) => k !== "edits" && k !== "repairFeedback",
                )
              )
                throw Error("Expected original script edits only");
              check = patchProcedure(template, proposal.edits);
              guardRepair(template, check);
              if (!unchangedScript(p, check.script))
                throw Error("Original script requires redaction");
            } else check = proposal;
          } catch (error) {
            signal.throwIfAborted();
            if (!template) issue = reason(error);
            else
              issue =
                issue.slice(0, 420) +
                " · Repair rejected: " +
                reason(error).slice(0, 150);
            continue;
          }
          await workspaceReady;
          current();
          if (
            !declaredScript(t, check) ||
            !check.script?.trim() ||
            check.script.length > 32000 ||
            check.permissions?.some(
              (k) =>
                !t.permissions?.includes(k) ||
                !t.approvedPermissions?.includes(k),
            )
          )
            throw Error(
              "Use only approved original check tools and permissions",
            );
          const parts = splitCases(check);
          if (
            parts &&
            (parts.length !== cases.length ||
              cases.some((c) => !parts.some((part) => part.id === c.id)))
          ) {
            issue = "Incomplete original case assignments";
            continue;
          }
          if (
            attempt < 2 &&
            parts &&
            check.script.length >= 2400 &&
            cases.every((c) => c.original?.requiredFields?.length) &&
            unchangedScript(p, check.script)
          )
            rejected = structuredClone(check);
          const problems: string[] = [];
          let syntaxErrors = 0;
          for (const part of parts ?? [{ id: "", check }]) {
            current();
            try {
              // A shared syntax error should cost at most one retry for
              // the entire batch. Still run all independently valid cases.
              const task = { ...t, readiness: r };
              let fixed = part.check;
              if (parts) {
                const problem = await scriptProblem(
                  root,
                  fixed,
                  task,
                  signal,
                  "measure-original",
                );
                if (
                  problem &&
                  /^Line \d+: (?:SyntaxError:|invalid syntax|unmatched |unterminated |expected ':'|unexpected indent|.* was never closed)/i.test(
                    problem,
                  )
                )
                  syntaxErrors++;
                if (problem) throw Error(problem);
              } else fixed = await preflight(root, task, fixed, signal, ask, p);
              current();
              const run = execution.then(() => {
                current();
                return verify
                  ? verify(root, fixed, signal)
                  : prepareExecution(signal, () => {
                      current();
                      return execute(root, fixed, signal, r.access, t.tools);
                    });
              });
              execution = run.then(
                () => {},
                () => {},
              );
              const output = await run;
              current();
              if (!output.ok || output.exit !== 0) {
                const hint = setupProblem(fixed, output.output);
                if (hint) throw Error(hint);
                throw Error(
                  "Original example check failed " + output.output.slice(-170),
                );
              }
              const allowed = part.id ? [part.id] : cases.map((c) => c.id);
              const values = parseOriginalOutput(output.output, allowed);
              for (const id of allowed) {
                const original = cases.find((c) => c.id === id)!;
                const value = originalReading(
                  values[id],
                  !!original.original?.requiredFields?.length,
                );
                if (!value) {
                  const length = JSON.stringify(values[id] ?? null).length;
                  problems.push(
                    length > 1600
                      ? id +
                          " produced " +
                          length +
                          " characters. Keep every required field under 1600 total. Use compact arrays or lossless encodings and specify the encoding. Never truncate values."
                      : "Incomplete " +
                          id +
                          ": return a nonempty observation under its exact ID, at most 1600 characters. Quote large integers.",
                  );
                  continue;
                }
                const { b } = entries.find((e) =>
                  e.cases.some((c) => c.id === id),
                )!;
                const clean = redact(value, services);
                const absent = missingFields(original, clean);
                if (absent.length) {
                  problems.push(fieldProblem(id, absent, clean));
                  continue;
                }
                (b.originals ??= {})[id] = clean;
                if (b.originalSources) delete b.originalSources[id];
                for (const other of groups
                  .find((g) => g[0] === original)!
                  .slice(1)) {
                  const target = entries.find((e) =>
                    e.cases.includes(other),
                  )!.b;
                  (target.originals ??= {})[other.id] = clean;
                  (target.originalSources ??= {})[other.id] = id;
                }
              }
            } catch (error) {
              problems.push(part.id + " " + reason(error));
            }
            current();
            save();
          }
          // If the first repair proved the shared setup, retain it and
          // only patch the remaining browser wait with independent advice.
          if (
            attempt === 1 &&
            parts &&
            problems.length === 1 &&
            cases.length > 1 &&
            /TimeoutError/.test(problems[0]) &&
            !/AssertionError/.test(problems[0]) &&
            unchangedScript(p, check.script)
          ) {
            const remaining = groupOriginals(missing()).map(
              ([first]) => first.id,
            );
            if (remaining.length === 1)
              partialRepair = originalTemplate(check, remaining);
          }
          // One bounded, focused retry for a concrete harness problem.
          // Keep completed observations outside the repair and its execution.
          if (
            attempt === 2 &&
            parts &&
            problems.length &&
            unchangedScript(p, check.script)
          ) {
            const syntax = syntaxErrors === problems.length;
            const cookie =
              problems.every((msg) => msg.includes("CookieJar is storage")) &&
              check.runtime === "python";
            const childWait =
              check.runtime === "python" &&
              problems.length === 1 &&
              /Child failure at launcher line [0-9]+ child exit -?[0-9]+ TimeoutError (getByRole|getByText|locator|waitForResponse|waitForSelector|waitForURL)\b/.test(
                problems[0],
              ) &&
              !/AssertionError/.test(problems[0]);
            const locator =
              problems.length === cases.length &&
              sameLocatorTimeout(problems) &&
              /\.(?:getByRole|locator)\(/.test(check.script);
            const response =
              problems.length === 1 &&
              cases.length === 1 &&
              /waitForResponse: Timeout \d+ms exceeded/.test(problems[0]) &&
              check.script.includes(".waitForResponse(");
            const imports =
              check.runtime === "python" &&
              problems.every((msg) =>
                msg.includes("missing standard library import"),
              );
            if (
              syntax ||
              imports ||
              cookie ||
              locator ||
              response ||
              childWait
            ) {
              repairHint = syntax
                ? " Correct only the indicated parser error in this reduced program. Keep all measurements, checks and setup unchanged."
                : imports || cookie
                  ? " Correct only the indicated Python setup issue."
                  : locator
                    ? " Match the actual markup and runner locators. A title in a strong or span element has no implicit heading role. Check for stale views and previously consumed fixtures. Verify the starting actor and fixture state before the action."
                    : "";
              if (locator || response || childWait)
                repairHint +=
                  " Inspect the actual navigation and request trigger in sources. Register the matching wait before the action. Re-selecting an active view may not send a request. Use a genuine refresh after cross-session changes only when allowed. Preserve actor identity, timing, all measurements and bounded failure. Do not just increase timeouts.";
              focusedRetry = originalTemplate(
                check,
                groupOriginals(missing()).map(([first]) => first.id),
                syntax,
              );
            }
          }
          if (parts && !problems.length && !missing().length)
            for (const task of tasks)
              rememberOriginalSetup(
                p,
                { ...task, readiness: eligible.get(task)! },
                check,
              );
          issue =
            problems.join(" · ").slice(0, 600) ||
            "Incomplete original observations";
          if (
            !parts &&
            cases.length === 1 &&
            !cases[0].original?.requiredFields
          )
            break;
        }
      } catch (error) {
        signal.throwIfAborted();
        issue = reason(error);
      }
      for (const { b, cases, task } of entries) {
        if (cases.some((c) => !completeOriginal(c, b.originals)))
          b.originalIssue = issue;
        else if (
          originalCases(task).every((c) => completeOriginal(c, b.originals))
        )
          delete b.originalIssue;
      }
      if (missing().length)
        notify("Original examples unverified · " + ids + " · see BASELINE.md");
      save();
    }
  };
  const jobs = Array.from({ length: Math.min(limit, batches.length) }, worker);
  // Reclaim the reserved slot only once the disposable observation has
  // completed. The serial execution queue is still shared by all batches.
  if (reclaimWorkspaceSlot && batches.length > limit)
    jobs.push(workspaceReady.then(worker));
  const results = await Promise.allSettled(jobs);
  for (const result of results)
    if (result.status === "rejected") throw result.reason;
}
