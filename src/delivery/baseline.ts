import { suiteRunner } from "./suite-runner.ts";
import { play, eligible } from "./walkthrough.ts";
import { fixtureEvidence } from "./records.ts";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Task, Project } from "./graph.ts";
import type { Agent } from "./agents.ts";
import { environment, execute, exercise, nativeCheck } from "./environment.ts";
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
  status: "pending" | "observed" | "failed check" | "unverified";
  evidence?: string;
  invocation?: Observation["invocation"];
  after?: { revision: number; observations: string[] };
};
export function baselinePlan(root: string, tasks: Task[], existing: string[]) {
  const entries: Record<string, Baseline> = {};
  for (const t of tasks) {
    const files = [...new Set([...t.reads, ...t.writes])].filter((f) =>
      existing.includes(f),
    );
    if (
      !files.length ||
      !t.acceptance ||
      (!t.acceptance.preserve.length && !t.suite?.before) ||
      t.origin !== "planned"
    )
      continue;
    entries[t.id] = {
      files,
      snapshot: signature(root, files),
      status: "pending",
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
) {
  if (p.status !== "running" || p.reviewIssue)
    throw Error("Approve the plan before baseline checks.");
  const manager = environment(root, signal);
  const originals = suiteRunner(root, signal);
  const walks = new Map<string, Observation>();
  for (const t of p.tasks) {
    const b = p.baseline?.[t.id];
    if (
      !b ||
      b.status !== "pending" ||
      (p.mode !== "autonomous" && !p.approved.includes(t.id))
    )
      continue;
    signal.throwIfAborted();
    const preserve = t.acceptance!.preserve;
    notify(t.id + " · Checking existing behaviour before edits");
    try {
      if (p.tasks.some((x) => x.changes?.length))
        throw Error(
          "Implementation already started. The original workspace is no longer available.",
        );
      const suite = t.suite?.before;
      const approvedSuite =
        suite &&
        suite.runtime === "command" &&
        !t.permissions?.includes("external-network") &&
        (t.permissions ?? []).every((x) => t.approvedPermissions?.includes(x));
      if (
        t.manualBrowser ||
        (t.services?.length &&
          !(
            approvedSuite &&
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
        (t.permissions?.length && !approvedSuite)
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
        permissions: approvedSuite ? t.permissions : [],
        writes: [],
      });
      if (
        r.missing.length ||
        r.access?.missing.length ||
        r.access?.pending?.length
      )
        throw Error("Required tools or approval unavailable.");
      const task = {
        id: t.id,
        reads: t.reads,
        writes: t.writes,
        tools: t.tools,
        action: preserve.map((e) => e.action).join("\n"),
        expected: preserve.map((e) => e.expected).join("\n"),
        acceptance: { preserve },
        instructions:
          "Before edits. For source audits inspect the unchanged source and inventory, using related recorded observations for runtime context. Never claim a runtime result based on source alone. Observe only these existing examples with local read-only checks. Report actual results for each. Use only declared runtimes. For multiple commands use a declared harness, literal argument arrays and captured stdout. Check exit status against zero. Avoid matching source formatting. No setup, edits or external services.",
      };
      const observed = await usage.run(
        {
          ...usage.getStore()!,
          task: "baseline " + t.id,
          revision: t.revision,
        },
        async () => {
          if (approvedSuite && suite && r.access?.authorized) {
            nativeCheck(suite, t.tools);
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
              const key = JSON.stringify(t.walk.before);
              const prior = walks.get(key);
              if (prior) return prior;
              const result = await play(t.walk.before, r, signal);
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
          const sources = packet(root, b.files);
          const request = (correction?: string): Promise<Check> =>
            ask(
              "verifier",
              {
                task: { ...task, preEdit: priorEvidence(root, p, b.files) },
                sources,
                correction,
              },
              signal,
            );
          const eligible = (c: Check) => {
            if (c.permissions?.length || !c.script?.trim()) return false;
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
          let check = await request();
          if (!eligible(check)) {
            signal.throwIfAborted();
            check = await request(
              "Return a nonempty read-only script with permissions=[] using a runtime declared in task.tools. For command use a declared cmd: executable and valid argv/stdout JSON.",
            );
            if (!eligible(check))
              throw Error("No eligible preservation script.");
          }
          return verify
            ? verify(root, check, signal)
            : execute(root, check, signal, r.access, t.tools);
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
          ? text.slice(0, 8192) + "\n[remaining output omitted]"
          : text;
    } catch (error) {
      signal.throwIfAborted();
      b.status = "unverified";
      b.evidence = redact(String(error), t.services ?? []).slice(0, 400);
    }
    if (b.status !== "observed")
      notify(t.id + " · Baseline " + b.status + " · see BASELINE.md");
    save();
  }
}

// Restrict the handoff to requested paths and bounded evidence. The first
// backup found need not be the original after a correction. Match by digest.
export function priorEvidence(
  root: string,
  p: Project,
  paths: string[],
  preferred?: string,
) {
  if (!p.baseline) return;
  const selected = new Set(paths);
  const observed = Object.entries(p.baseline)
    .filter(
      ([, b]) =>
        b.status === "observed" && b.files.some((f) => selected.has(f)),
    )
    // A broad shared file can otherwise push the task's own original
    // observation beyond the handoff limit.
    .sort(([a], [b]) => Number(b === preferred) - Number(a === preferred))
    .slice(0, 6)
    // Only observed checks have both ok=true and exit=0, including
    // older saved plans that did not print the status in the transcript.
    .map(([id, b]) => ({
      id,
      checkExit: 0,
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
    const inventory: { path: string; digest: string | null }[] = JSON.parse(
      readFileSync(map, "utf8"),
    ).files;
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
      planningHashes: tracked.map(({ path, digest }) => ({ path, digest })),
      originalSources: Object.fromEntries(originals),
    };
  } catch {
    return evidence;
  }
}
