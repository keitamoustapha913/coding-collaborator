import type { Task, Project } from "./graph.ts";
import type { Agent } from "./agents.ts";
import { localSuite } from "./suite-runner.ts";
import { execute, type Readiness } from "./environment.ts";
import {
  signature,
  packet,
  type Check,
  type Observation,
} from "./workspace.ts";
import { redact } from "./services.ts";
import { preflight } from "./check-preflight.ts";
import { usage } from "../usage.ts";

export function originalCases(t: Task) {
  return (t.acceptance?.procedure?.originalChecks ?? []).map((key) => {
    const example = t.acceptance!.preserve[Number(key.slice(8)) - 1];
    return {
      id: t.id + "." + key,
      original: example.before,
      context: example.action,
    };
  });
}

export function declaredScript(t: Task, check: Check) {
  return (
    (check?.runtime === "node" &&
      t.tools?.some((x) => x === "cmd:node" || x === "node")) ||
    (check?.runtime === "python" &&
      t.tools?.some((x) => x === "cmd:python3" || x === "python"))
  );
}

// Tasks already passed their approved before commands. Combine only
// identical local environments, keeping separate observations by case.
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
) {
  const groups = new Map<string, Task[]>();
  for (const [t, r] of eligible) {
    const b = p.baseline?.[t.id];
    if (
      !b ||
      b.status !== "observed" ||
      b.originals ||
      !originalCases(t).length ||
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
  for (const group of groups.values())
    for (let i = 0; i < group.length; i += 6) {
      const tasks = group.slice(i, i + 6);
      const t = tasks[0],
        r = eligible.get(t)!;
      const cases = tasks.flatMap(originalCases);
      const ids = tasks.map((x) => x.id).join(", ");
      const entries = tasks.map((x) => p.baseline![x.id]);
      const current = () => {
        signal.throwIfAborted();
        if (entries.some((b) => signature(root, b.files) !== b.snapshot))
          throw Error("Original files changed");
      };
      notify("Checking original examples · " + ids);
      try {
        current();
        const sources = packet(
          root,
          entries.flatMap((b) => b.files),
          120000,
        );
        const output = await usage.run(
          {
            ...usage.getStore()!,
            task: "baseline " + ids,
            revision: t.revision,
          },
          async () => {
            const check: Check = await ask(
              "verifier",
              {
                task: {
                  id: t.id,
                  tools: t.tools,
                  permissions: t.permissions,
                  verification: r,
                },
                originalCases: cases,
                originalCommand: t.suite!.before,
                sources,
              },
              signal,
            );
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
            current();
            const fixed = await preflight(
              root,
              { ...t, readiness: r },
              check,
              signal,
              ask,
              p,
            );
            current();
            return verify
              ? verify(root, fixed, signal)
              : execute(root, fixed, signal, r.access, t.tools);
          },
        );
        current();
        if (!output.ok || output.exit !== 0)
          throw Error("Original example check failed");
        let values;
        try {
          values = JSON.parse(output.output);
        } catch {
          throw Error("The original check did not produce a JSON record.");
        }
        if (
          !values ||
          Array.isArray(values) ||
          Object.keys(values).length !== cases.length ||
          cases.some(
            (c) =>
              typeof values[c.id] !== "string" ||
              !values[c.id].trim() ||
              values[c.id].length > 1600,
          )
        )
          throw Error("Incomplete original observations");
        const services = p.tasks.flatMap(
          (x) => x.readiness?.services ?? x.services ?? [],
        );
        for (const x of tasks) {
          delete p.baseline![x.id].originalIssue;
          p.baseline![x.id].originals = Object.fromEntries(
            originalCases(x).map((c) => [c.id, redact(values[c.id], services)]),
          );
        }
      } catch (error) {
        signal.throwIfAborted();
        for (const b of entries)
          b.originalIssue = redact(
            String(error),
            p.tasks.flatMap((x) => x.services ?? []),
          ).slice(0, 240);
        notify("Original examples unverified · " + ids + " · see BASELINE.md");
      }
      save();
    }
}
