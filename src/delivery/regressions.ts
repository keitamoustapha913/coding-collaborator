import type { Store } from "../store.ts";
import type { Task } from "./graph.ts";
import type { Example } from "./acceptance.ts";
import { redact } from "./services.ts";
import { join } from "node:path";
import { lstatSync, readFileSync } from "node:fs";
import { safePath, hash } from "./workspace.ts";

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

export function relevantCases(
  s: Store,
  tasks: Task[],
  required = projectCases(s.project),
) {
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
  const selected = new Map<
    string,
    Example & { key: string; task: string; file?: string }
  >();
  for (const c of required) {
    const owner = tasks.find((t) => t.writes.includes(c.file));
    if (!owner) continue;
    const key = hash(JSON.stringify([owner.id, c.action.toLowerCase()])).slice(
      0,
      16,
    );
    if (selected.has(key) && selected.get(key)!.expected !== c.expected)
      throw Error("Conflicting project checks for " + owner.id);
    selected.set(key, { ...c, key, task: owner.id });
  }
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
  for (const { key, task, action, expected, file } of cases) {
    const t = tasks.find((t) => t.id === task)!;
    const a = t.acceptance!;
    const waiver = superseded.find((r) => r.key === key);
    if (waiver && file)
      throw Error(
        "Project regression " +
          key +
          " is required. Resolve conflicts in the project checks before approval.",
      );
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
    const match = [
      a.change,
      ...a.preserve,
      ...(file ? (a.edgeCases ?? []) : []),
      ...(a.regressions ?? []),
    ].find(
      (c) => c.action.trim().toLowerCase() === action.trim().toLowerCase(),
    );
    if (match && match.expected !== expected)
      throw Error("Resolve conflicting expected result for " + key);
    if (match && file) match.projectCheck = true;
    if (!match) {
      const examples = file ? (a.regressions ??= []) : a.preserve;
      examples.push({ action, expected });
    }
  }
}

export type ProjectCase = Example & { file: string };
export function projectCases(root: string): ProjectCase[] {
  const dir = join(root, ".deliberator"),
    path = join(dir, "regressions.json");
  const folder = lstatSync(dir, { throwIfNoEntry: false });
  if (!folder) return [];
  if (folder.isSymbolicLink())
    throw Error("Cannot follow link to project checks.");
  if (!folder.isDirectory()) return [];
  const file = lstatSync(path, { throwIfNoEntry: false });
  if (!file) return [];
  if (!file.isFile() || file.size > 32768)
    throw Error("Invalid project regression file");
  const rows = JSON.parse(readFileSync(path, "utf8"));
  if (!Array.isArray(rows) || rows.length > 48)
    throw Error("Expected up to 48 project regression examples.");
  const seen = new Set<string>();
  return rows.map((row) => {
    if (
      !row ||
      ![row.file, row.action, row.expected].every(
        (v) =>
          typeof v === "string" &&
          v.trim() &&
          v.length <= 400 &&
          !/[\r\n\x00]/.test(v),
      )
    )
      throw Error(
        "Supply file, action and expected for every project regression.",
      );
    safePath(root, row.file);
    const key = JSON.stringify([row.file, row.action.trim().toLowerCase()]);
    if (seen.has(key))
      throw Error("Duplicate project regression for " + row.file);
    seen.add(key);
    return {
      file: row.file,
      action: row.action.trim(),
      expected: row.expected.trim(),
    };
  });
}
