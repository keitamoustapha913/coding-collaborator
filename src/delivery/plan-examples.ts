import { allowsSetupCalls } from "./procedures.ts";
import { retryGeneration } from "../retry-generation.ts";
import { attachRows, attachExamples, type Acceptance } from "./acceptance.ts";
import type { Task, Project } from "./graph.ts";
import type { Agent } from "./agents.ts";

// Keep per-row validation identical to the final gate. Cross-row replay
// constraints are checked on the combined set before returning a candidate.
export function exampleErrors(
  tasks: Task[],
  rows: Acceptance[],
  existing: string[],
  items: Project["items"],
) {
  const errors: Record<string, string> = {};
  for (const t of tasks) {
    const matches = rows.filter((r) => r.id === t.id);
    try {
      const copies = structuredClone(matches);
      attachRows([structuredClone(t)], copies, existing, items);
    } catch (e) {
      errors[t.id] = String(e);
    }
  }
  return errors;
}

export function affectedChecks(tasks: Task[], ids: string[]) {
  const affected = new Set(ids);
  let changed = true;
  while (changed) {
    changed = false;
    for (const t of tasks) {
      if (affected.has(t.id) || t.id === "FINAL") continue;
      if (
        tasks.some(
          (a) =>
            a.id !== "FINAL" &&
            affected.has(a.id) &&
            (t.depends.includes(a.id) ||
              t.verifyAfter?.includes(a.id) ||
              (a.feature && t.feature === a.feature) ||
              a.writes.some(
                (p) => t.reads.includes(p) || t.writes.includes(p),
              ) ||
              (a.suite && a.suite.check.script === t.suite?.check.script)),
        )
      ) {
        affected.add(t.id);
        changed = true;
      }
    }
  }
  affected.add("FINAL");
  return [...affected];
}

export async function repairExamples(
  ask: Agent,
  signal: AbortSignal,
  input: any,
  tasks: Task[],
  rows: Acceptance[],
  items: Project["items"],
  notify: (message: string) => void,
) {
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    rows.some((r) => !tasks.some((t) => t.id === r.id))
  )
    return;
  const errors = exampleErrors(tasks, rows, input.existingWrites, items);
  const ids = Object.keys(errors);
  if (!ids.length) return;
  const reviewIds = affectedChecks(tasks, ids);
  const retained = rows.filter((r) => !reviewIds.includes(r.id));
  const candidates = rows.filter((r) => ids.includes(r.id));
  // A helper typo must never let a repair rewrite expected results.
  const helpersOnly = Object.values(errors).every((message) =>
    /required helper names|short setupCalls/.test(message),
  );
  let priorAttempt: unknown;
  const { priorReview, repository, prior, ...context } = input;
  // Only the helper list is editable. The independent reviewer still
  // receives the full approved documents, proposal, sources and examples.
  const allowed = helpersOnly
    ? candidates.filter((row) =>
        allowsSetupCalls(
          row.procedure!,
          tasks.find((t) => t.id === row.id)!,
        ),
      )
    : candidates;
  const targets = helpersOnly ? allowed.map((row) => row.id) : ids;
  const packet = helpersOnly
    ? {
        procedures: allowed.map(({ id, procedure }) => {
          const task = tasks.find((t) => t.id === id)!;
          return {
            id,
            procedure,
            tools: task.tools,
            commandSuite: !!task.suite,
            manualBrowser: task.manualBrowser,
          };
        }),
        sources: input.sources?.filter((s: { path: string }) =>
          allowed.some((r) => r.procedure?.setup.includes(s.path)),
        ),
      }
    : { ...context, candidates };
  for (let i = 0; i < (targets.length ? 2 : 1); i++) {
    signal.throwIfAborted();
    notify("Repairing acceptance checks · " + ids.join(", "));
    const result = !targets.length
      ? undefined
      : await retryGeneration(signal, () =>
          ask(
            "planExamples",
            {
              ...packet,
              reviewIds: targets,
              helpersOnly,
              errors,
              ...(i
                ? {
                    strategy:
                      "Reconstruct these checks from approved outcomes and runner capabilities. Do not copy the failed procedure.",
                    failedAttempt: priorAttempt,
                  }
                : {}),
            },
            signal,
          ),
        );
    const replacements: Acceptance[] = helpersOnly
      ? candidates.map((row) => ({
          ...row,
          procedure: {
            ...row.procedure!,
            setupCalls: targets.includes(row.id)
              ? result?.helpers?.[row.id]
              : [],
          },
        }))
      : result?.examples;
    if (
      helpersOnly &&
      replacements.some((r) => !Array.isArray(r.procedure?.setupCalls))
    )
      return;
    if (
      !Array.isArray(replacements) ||
      ids.length !== replacements.length ||
      ids.some((id) => !replacements.some((r) => r.id === id))
    )
      return;
    const merged = [
      ...rows.filter((r) => !ids.includes(r.id)),
      ...replacements,
    ];
    try {
      attachExamples(
        structuredClone(tasks),
        structuredClone(merged),
        input.existingWrites,
        items,
      );
      return {
        reviewIds,
        retained,
        originalErrors: helpersOnly
          ? candidates.map((r) => ({
              id: r.id,
              setupCalls: r.procedure?.setupCalls,
            }))
          : candidates,
        candidates: merged.filter((r) => reviewIds.includes(r.id)),
      };
    } catch (e) {
      priorAttempt = { reason: String(e), replacements };
    }
  }
}
