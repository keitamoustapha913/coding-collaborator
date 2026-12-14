import type { Store } from "../store.ts";
import type { Task } from "./graph.ts";
import type { Example } from "./acceptance.ts";
import { redact } from "./services.ts";
import { hash } from "./workspace.ts";

// Persist behavior, never a previous session's executable verifier or its grants.
export function confirmedCases(
  t: Task,
  cases?: (Example & { observed: string })[],
): Example[] {
  if (!t.observation?.ok || !t.writes.length || !Array.isArray(cases))
    return [];
  return cases
    .filter(
      (c) =>
        [c.action, c.expected, c.observed].every(
          (v) =>
            typeof v === "string" &&
            v.trim() &&
            v.length <= 240 &&
            redact(v, t.services ?? []) === v &&
            !v.includes("[redacted]"),
        ) &&
        c.observed.trim().length >= 6 &&
        t.observation!.output.includes(c.observed),
    )
    .slice(0, 2)
    .map(({ action, expected }) => ({ action, expected }));
}

export function relevantCases(s: Store, tasks: Task[]) {
  const rows = s.db
    .prepare(
      `SELECT json_extract(t.value,'$.writes') AS paths,
              json_extract(t.value,'$.regressions') AS cases
         FROM implementations i JOIN sessions s ON s.id=i.session,
              json_each(i.data,'$.tasks') t
        WHERE s.project=? AND json_extract(i.data,'$.status')='complete'
          AND json_extract(t.value,'$.stage')='done'
          AND json_array_length(t.value,'$.regressions')>0
        ORDER BY i.session DESC`,
    )
    .iterate(s.project);
  const selected = new Map<string, Example & { key: string; task: string }>();
  for (const row of rows) {
    const paths: string[] = JSON.parse(String(row.paths));
    const cases: Example[] = JSON.parse(String(row.cases));
    const owner = tasks.find((t) =>
      t.writes.some((path) => paths.includes(path)),
    );
    if (!owner) continue;
    for (const c of cases) {
      const key = hash(
        JSON.stringify([owner.id, c.action.trim().toLowerCase()]),
      ).slice(0, 16);
      if (!selected.has(key)) selected.set(key, { ...c, key, task: owner.id });
    }
  }
  return [...selected.values()];
}

export function applyCases(
  tasks: Task[],
  cases: ReturnType<typeof relevantCases>,
  superseded: { key: string; requirement: string; reason: string }[] = [],
) {
  for (const { key, task, action, expected } of cases) {
    const t = tasks.find((t) => t.id === task)!;
    const a = t.acceptance!;
    const waiver = superseded.find((r) => r.key === key);
    if (waiver) {
      if (
        !waiver.reason.trim() ||
        !tasks.some(
          (x) => x.requirement && x.requirement === waiver.requirement,
        )
      )
        throw Error("Explain which current requirement replaces " + key);
      (t.replacements ??= []).push(
        action +
          " → " +
          expected +
          " replaced by " +
          waiver.requirement +
          " — " +
          waiver.reason,
      );
      continue;
    }
    const match = [a.change, ...a.preserve].find(
      (c) => c.action.trim().toLowerCase() === action.trim().toLowerCase(),
    );
    if (match && match.expected !== expected)
      throw Error("Resolve conflicting expected result for " + key);
    if (!match) a.preserve.push({ action, expected });
  }
}
