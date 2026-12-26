import {
  allowsSetupCalls,
  linkedLimits,
  validateProcedure,
} from "./procedures.ts";
import { retryGeneration } from "../retry-generation.ts";
import {
  linkFinalCases,
  linkedSize,
  replayLimits,
  attachRows,
  attachExamples,
  type Acceptance,
} from "./acceptance.ts";
import type { Task, Project } from "./graph.ts";
import type { Agent } from "./agents.ts";

// Before approval, let the independent reviewer distinguish required
// repetition from accidental duplication. Never rewrite a selected check.
export function repeatedReview(tasks: Task[], rows: Acceptance[]) {
  const final = tasks.find((t) => t.origin === "integration");
  const fresh = new Set(final?.acceptance?.procedure?.replayScripts);
  if (!final || fresh.size < 2) return;
  const reviewIds = tasks
    .filter(
      (t) =>
        t.origin === "planned" &&
        !t.writes.length &&
        t.suite?.isolated &&
        (t.acceptance?.procedure?.replayScripts ?? []).filter((id) =>
          fresh.has(id),
        ).length >= 2,
    )
    .map((t) => t.id);
  if (!reviewIds.length) return;
  const correction =
    "Check repeated execution in " +
    reviewIds.join(", ") +
    " against FINAL. Identify what the approved examples require afresh at each stage. Keep all primary commands, independent checks, comparisons, explicit reruns and fresh FINAL. Where the aggregate only compares prior results, cite current reviewed evidence in timing instead of repeating whole matrices or generating substitutes. Preserve distinct actions and every required observation. Keep both runs if each is required.";
  return {
    correction,
    focus: {
      reviewIds,
      replayReplacements: undefined,
      replayBudget: undefined,
      originalErrors: [],
      retained: rows.filter((r) => !reviewIds.includes(r.id)),
      candidates: rows.filter((r) => reviewIds.includes(r.id)),
    },
  };
}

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
        replayReplacements: undefined,
        replayBudget: undefined,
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

// A successful assignment review can still exceed the controller's bound
// when complete matrices are expanded together with project regressions.
export async function repairSelection(
  ask: Agent,
  signal: AbortSignal,
  tasks: Task[],
  rows: Acceptance[],
  reason: string,
  notify: (message: string) => void,
  revision?: { feedback: string; candidate: Acceptance },
) {
  const final = tasks.find((t) => t.origin === "integration");
  const original = rows.find((r) => r.id === "FINAL");
  const procedure = original?.procedure;
  if (
    !final ||
    !original ||
    !procedure?.repeatCases?.length ||
    !final.acceptance
  )
    return;
  const retained = rows.filter((r) => r.id !== "FINAL");
  // At most five complete matrices are permitted. Price every subset with
  // the actual expansion logic including deduplication and regression cases.
  const ids = procedure.repeatCases;
  if (ids.length > replayLimits.maxMatrices) return;
  const choices: {
    repeatCases: string[];
    replace: string[];
    checks: number;
    characters: number;
    slots: number;
  }[] = [];
  const slots =
    replayLimits.maxCheckpoints - (procedure.checkpoints?.length ?? 0);
  const trial = structuredClone(tasks);
  const target = trial.find((t) => t.id === final.id)!;
  for (let mask = (1 << ids.length) - 2; mask >= 0; mask--) {
    const repeatCases = ids.filter((_, i) => mask & (1 << i));
    if (
      revision &&
      JSON.stringify(repeatCases) !==
        JSON.stringify(revision.candidate.procedure?.repeatCases)
    )
      continue;
    const replace = ids.filter((id) => !repeatCases.includes(id));
    if (replace.length > slots) continue;
    target.acceptance!.procedure!.repeatCases = repeatCases;
    try {
      linkFinalCases(trial);
    } catch {
      continue;
    }
    const linked = target.acceptance!.linkedCases ?? [];
    choices.push({
      repeatCases,
      replace,
      checks: linked.length,
      characters: linkedSize(linked),
      slots,
    });
  }
  if (!choices.length) return;
  const matrices = tasks
    .filter((t) => t.origin === "planned" && ids.includes(t.id))
    .map((t) => {
      const { procedure: unused, ...checks } = t.acceptance!;
      return { id: t.id, checks };
    });
  let error = reason;
  for (let attempt = 0; attempt < 2; attempt++) {
    notify("Repairing final replay selection");
    const answer = await retryGeneration(signal, () =>
      ask(
        "planReplay",
        {
          error,
          journey: final.action,
          reviewerFeedback: revision?.feedback,
          rejectedCandidate: revision?.candidate.procedure,
          availableCheckpoints: slots,
          original,
          matrices,
          choices,
          limits: replayLimits,
          ...(attempt
            ? {
                strategy:
                  "Start from the indispensable full matrices and account for each remaining selection individually.",
              }
            : {}),
        },
        signal,
      ),
    );
    const selected: string[] = answer?.repeatCases;
    const replacements: { id: string; checkpoint: string }[] =
      answer?.replacements;
    const removed = [...new Set(procedure.repeatCases)].filter(
      (id) => !selected?.includes(id),
    );
    if (
      !Array.isArray(selected) ||
      !Array.isArray(replacements) ||
      !choices.some(
        (c) => JSON.stringify(c.repeatCases) === JSON.stringify(selected),
      ) ||
      replacements.length > slots ||
      replacements.some((r) => !removed.includes(r.id)) ||
      (answer.supplement !== undefined &&
        (typeof answer.supplement !== "string" ||
          !!answer.supplement.trim() !== !!procedure.supplement.trim())) ||
      removed.some(
        (id) => !replacements.some((r) => r.id === id && r.checkpoint?.trim()),
      )
    ) {
      error =
        "Use a subset of the original selection and one or more distinct concrete replacement checkpoints per omitted ID.";
      continue;
    }
    const next = {
      ...procedure,
      timing: answer.timing ?? procedure.timing,
      supplement: answer.supplement ?? procedure.supplement,
      repeatCases: selected,
      checkpoints: [
        ...(procedure.checkpoints ?? []),
        ...replacements.map((r) => r.checkpoint),
      ],
    };
    try {
      const trial = structuredClone(tasks);
      const target = trial.find((t) => t.id === final.id)!;
      target.acceptance!.procedure = validateProcedure(
        {
          ...next,
        },
        target,
      );
      linkFinalCases(trial);
      return {
        reviewIds: ["FINAL"],
        retained,
        candidates: [{ ...original, procedure: next }],
        originalErrors: [original],
        replayReplacements: replacements,
        replayBudget: replayBudget(trial),
      };
    } catch (e) {
      error = String(e);
    }
  }
}

export function replayBudget(tasks: Task[]) {
  const a = tasks.find((t) => t.origin === "integration")?.acceptance;
  const linked = a?.linkedCases ?? [];
  return {
    limits: { ...replayLimits, ...linkedLimits(tasks) },
    checks: linked.length,
    characters: linkedSize(linked),
    checkpoints: a?.procedure?.checkpoints?.length ?? 0,
    sources: linked.map((c) => c.source),
  };
}
