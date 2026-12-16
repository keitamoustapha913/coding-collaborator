import { setupProblem } from "./runner-environment.ts";
import { splitCases } from "./isolated.ts";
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
import { preflight, scriptProblem } from "./check-preflight.ts";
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
      !originalCases(t).some((c) => !b.originals?.[c.id]) ||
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
      const entries = tasks.map((task) => ({
        b: p.baseline![task.id],
        cases: originalCases(task),
      }));
      const missing = () =>
        entries.flatMap(({ b, cases }) =>
          cases.filter((c) => !b.originals?.[c.id]),
        );
      const ids = tasks.map((x) => x.id).join(", ");
      const services = p.tasks.flatMap(
        (x) => x.readiness?.services ?? x.services ?? [],
      );
      const current = () => {
        signal.throwIfAborted();
        if (entries.some(({ b }) => signature(root, b.files) !== b.snapshot)) {
          for (const { b } of entries) delete b.originals;
          throw Error("Original files changed");
        }
      };
      notify("Checking original examples · " + ids);
      let issue = "Incomplete original observations";
      const reason = (error: unknown) =>
        redact(String(error), services).slice(0, 240);
      try {
        for (let attempt = 0; attempt < 2 && missing().length; attempt++) {
          current();
          const cases = missing();
          const sources = packet(
            root,
            entries
              .filter((e) => e.cases.some((c) => cases.includes(c)))
              .flatMap((e) => e.b.files),
            120000,
          );
          if (attempt)
            notify(
              "Retrying only missing original examples · " +
                cases.map((c) => c.id).join(", "),
            );
          const check: Check = await usage.run(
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
                  originalCommand: t.suite!.before,
                  sources,
                  ...(attempt ? { previousFailure: issue } : {}),
                },
                signal,
              ),
          );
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
          )
            throw Error("Incomplete original case assignments");
          const problems: string[] = [];
          for (const part of parts ?? [{ id: "", check }]) {
            current();
            try {
              // A shared syntax error should cost at most one retry for
              // the entire batch. Still run all independently valid cases.
              const task = { ...t, readiness: r };
              let fixed = part.check;
              if (parts) {
                const problem = await scriptProblem(root, fixed, task, signal);
                if (problem) throw Error(problem);
              } else fixed = await preflight(root, task, fixed, signal, ask, p);
              current();
              const output = await (verify
                ? verify(root, fixed, signal)
                : execute(root, fixed, signal, r.access, t.tools));
              current();
              if (!output.ok || output.exit !== 0) {
                const hint = setupProblem(fixed, output.output);
                if (hint) throw Error(hint);
                throw Error(
                  "Original example check failed " + output.output.slice(-170),
                );
              }
              const values = JSON.parse(output.output);
              const allowed = part.id ? [part.id] : cases.map((c) => c.id);
              if (
                !values ||
                typeof values !== "object" ||
                Array.isArray(values) ||
                Object.keys(values).some((id) => !allowed.includes(id))
              )
                throw Error("Unexpected original observations");
              for (const id of allowed) {
                const value = values[id];
                if (
                  typeof value !== "string" ||
                  !value.trim() ||
                  value.length > 1600
                )
                  continue;
                const { b } = entries.find((e) =>
                  e.cases.some((c) => c.id === id),
                )!;
                (b.originals ??= {})[id] = redact(value, services);
              }
            } catch (error) {
              problems.push(part.id + " " + reason(error));
            }
            current();
            save();
          }
          issue =
            problems.join(" · ").slice(0, 600) ||
            "Incomplete original observations";
          if (!parts && cases.length === 1) break;
        }
      } catch (error) {
        signal.throwIfAborted();
        issue = reason(error);
      }
      for (const { b, cases } of entries) {
        if (cases.some((c) => !b.originals?.[c.id])) b.originalIssue = issue;
        else delete b.originalIssue;
      }
      if (missing().length)
        notify("Original examples unverified · " + ids + " · see BASELINE.md");
      save();
    }
}
