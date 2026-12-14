import type { Task, Project } from "./graph.ts";
import type { Agent } from "./agents.ts";
import { environment, execute, exercise, nativeCheck } from "./environment.ts";
import {
  packet,
  signature,
  type Observation,
  type Check,
} from "./workspace.ts";
import { redact } from "./services.ts";
import { usage } from "../usage.ts";

export type Baseline = {
  impact?: ReturnType<
    ReturnType<typeof import("./repository.ts").repository>["impact"]
  >;
  files: string[];
  snapshot: string;
  status: "pending" | "observed" | "failed check" | "unverified";
  evidence?: string;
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
      !t.acceptance?.preserve.length ||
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
      if (
        t.manualBrowser ||
        t.services?.length ||
        t.tools?.some((x) => x.startsWith("mcp:") || x.startsWith("env:")) ||
        t.permissions?.length
      )
        throw Error(
          "Manual, external or elevated checks need separate observation.",
        );
      if (signature(root, b.files) !== b.snapshot)
        throw Error("Files changed since planning.");
      const r = await manager.inspect(t.tools ?? [], {
        approvedPermissions: t.approvedPermissions ?? [],
        previewEntry: t.previewEntry,
        permissions: [],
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
          "Before edits. Observe only these existing examples with local read-only checks. Report actual results for each. No setup, edits or external services.",
      };
      const observed = await usage.run(
        {
          ...usage.getStore()!,
          task: "baseline " + t.id,
          revision: t.revision,
        },
        async () => {
          if (t.tools?.includes("browser")) {
            if (
              !r.access?.authorized ||
              !t.approvedPermissions?.includes("browser")
            )
              throw Error("Browser not approved.");
            return exercise(root, r, task, signal);
          }
          if (
            !t.tools?.some(
              (x) => ["node", "python"].includes(x) || x.startsWith("cmd:"),
            )
          )
            throw Error("No suitable local runtime.");
          const check: Check = await ask(
            "verifier",
            { task, sources: packet(root, b.files) },
            signal,
          );
          if (
            !["node", "python", "command"].includes(check.runtime) ||
            !(
              nativeCheck(check, t.tools) || t.tools?.includes(check.runtime)
            ) ||
            check.permissions?.length ||
            !check.script?.trim()
          )
            throw Error("No eligible preservation script.");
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
