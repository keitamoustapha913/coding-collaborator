import type { Check } from "./workspace.ts";

// Inspect only standalone literal calls in isolated dispatch tables. An
// arbitrary program, including a helper definition, is not a dispatch table.
export function caseLayout(check: Check) {
  if (!check.caseIds?.length) return;
  const lines = check.script.split("\n");
  const bodies = new Map<string, number[]>();
  let body: number[] | undefined;
  const python = check.runtime === "python";
  lines.forEach((line, i) => {
    const id = /^(?:#|\/\/) __DELIBERATOR_CASE__ ([-.\w]+)$/.exec(line)?.[1];
    if (id) {
      body = [];
      bodies.set(id, body);
    } else if (
      line.trim() &&
      !line.trimStart().startsWith(python ? "#" : "//")
    ) {
      body?.push(i);
    }
  });
  const noop = (i: number) =>
    (python ? /^(?:pass|\.\.\.);?\s*(?:#.*)?$/ : /^;+\s*(?:\/\/.*)?$/).test(
      lines[i].trim(),
    );
  const call = (i: number) => {
    const m =
      /^((?:await )?[a-zA-Z_$][\w$]*)\(\s*(['"])([-.\w]+)\2\s*\);?\s*$/.exec(
        lines[i],
      );
    if (m && bodies.has(m[3]) && m[1] !== "print")
      return { name: m[1], id: m[3], i };
  };
  for (const [owner, indices] of bodies) {
    const calls = indices.map(call);
    if (!calls.every((c) => !!c)) continue;
    for (const c of calls) {
      const own = calls.find((k) => k.id === owner && k.name === c.name);
      const target = bodies.get(c.id)!;
      const duplicate = target.find(
        (i) => i !== c.i && call(i)?.id === c.id && call(i)?.name === c.name,
      );
      if (duplicate !== undefined && (own || indices.length === 1)) {
        const remove = owner === c.id ? Math.max(c.i, duplicate) : c.i;
        const keep = remove === c.i ? duplicate : c.i;
        return {
          issue:
            "Duplicate dispatch for " +
            c.id +
            ". Line " +
            (keep + 1) +
            " already runs it. Line " +
            (remove + 1) +
            " repeats it. Keep one call in its own case and retain all other checks. Preserve separators and setup.",
        };
      }
      if (c.id === owner) continue;
      if (!own && indices.length === 1 && target.length === 1) {
        const other = call(target[0]);
        if (other?.id === owner && other.name === c.name)
          return {
            issue:
              "Swapped dispatches. Line " +
              (c.i + 1) +
              " belongs to " +
              c.id +
              " and Line " +
              (other.i + 1) +
              " belongs to " +
              owner +
              ". Swap these calls only, leaving both separators in place.",
          };
      }
      if (!own) continue;
      if (indices.length === 2 && target.length === 1 && noop(target[0])) {
        const moved = lines.slice();
        moved[target[0]] = lines[c.i];
        moved.splice(c.i, 1);
        return {
          issue:
            "Misplaced dispatch in " +
            owner +
            ". Line " +
            (c.i + 1) +
            " belongs to " +
            c.id +
            ". Move it verbatim to Line " +
            (target[0] + 1) +
            " replacing the placeholder, then delete the original call. Keep Line " +
            (own.i + 1) +
            " and all other lines unchanged. Never move separators.",
          move: { id: c.id, script: moved.join("\n") },
        };
      }
    }
  }
  for (const [id, indices] of bodies) {
    if (indices.every(noop)) {
      const start =
        indices[0] ??
        lines.findIndex((l) => l.endsWith("__DELIBERATOR_CASE__ " + id)) + 1;
      return {
        issue:
          "Empty case " +
          id +
          ". Line " +
          (start + 1) +
          " needs a real check and observed output. Preserve setup, separators and other cases.",
      };
    }
  }
}

export function requestedOrdering(check: Check, fix: string) {
  const marker = check.runtime === "python" ? "#" : "//";
  const ids = [
    ...fix.matchAll(
      /\bmark\s+([-\w.]+(?:(?:,\s*(?:and\s+)?|\s+and\s+)[-\w.]+)*)\s+(#|\/\/) @after-others\b/gi,
    ),
  ]
    .filter((m) => m[2] === marker)
    .flatMap((m) => m[1].split(/,\s*(?:and\s+)?|\s+and\s+/i));
  return check.caseIds?.filter((id) => ids.includes(id)) ?? [];
}

// Describe the immutable draft, never offsets from a rejected proposal.
export function caseRepairScope(
  check: Check,
  failed?: string[],
  ordered: string[] = [],
):
  | {
      exactMove?: string;
      failedBodies?: { id: string; first: number; last: number }[];
      keepVerbatim?: string[];
      prefixAfterOthersOnly?: string[];
    }
  | undefined {
  if (!check.caseIds?.length || !failed?.length) return;
  const layout = caseLayout(check);
  if (layout?.move && failed.includes(layout.move.id))
    return { exactMove: layout.issue };
  const lines = check.script.split("\n");
  const markers = lines.flatMap((line, i) => {
    const id = /^(?:#|\/\/) __DELIBERATOR_CASE__ ([-.\w]+)$/.exec(line)?.[1];
    return id ? [{ id, i }] : [];
  });
  return {
    failedBodies: markers.flatMap(({ id, i }, index) =>
      failed.includes(id)
        ? [{ id, first: i + 2, last: markers[index + 1]?.i ?? lines.length }]
        : [],
    ),
    keepVerbatim: check.caseIds.filter(
      (id) => !failed.includes(id) && !ordered.includes(id),
    ),
    ...(ordered.some((id) => !failed.includes(id))
      ? { prefixAfterOthersOnly: ordered.filter((id) => !failed.includes(id)) }
      : {}),
  };
}

// A single supplemental key can have independent missing observations.
// Keep each instruction and only accept case IDs from the executed script.
function combinedObservation(key: string) {
  return (
    key === "supplement" || key === "change" || /^checkpoint[1-9]\d*$/.test(key)
  );
}
export function reviewedGaps(
  keys: string[],
  rows: { key: string; observe: string; editCases?: string[] }[],
  cases: string[],
  clean: (s: string) => string,
) {
  return keys.flatMap((key) => {
    const matches = rows.filter(
      (r) =>
        r?.key === key && typeof r.observe === "string" && r.observe.trim(),
    );
    return (combinedObservation(key) ? matches : matches.slice(0, 1)).map(
      (row) => {
        const ids =
          (combinedObservation(key) || key === "sharedCheck") &&
          Array.isArray(row.editCases) &&
          row.editCases.length &&
          row.editCases.every((id) => cases.includes(id))
            ? [...new Set(row.editCases)]
            : undefined;
        return {
          key,
          observe: clean(row.observe.trim()).slice(0, 480),
          ...(ids ? { editCases: ids } : {}),
        };
      },
    );
  });
}

// Scope the editor to the cases identified by the reviewer. This never
// marks another case as passed or removes it from the fresh execution.
export function correctionCases(
  check: Check,
  gaps?: { key: string; observe?: string; editCases?: string[] }[],
  coverageTarget?: string,
) {
  if (!check.caseIds?.length || !check.bindings || !gaps?.length) return;
  const ids = new Set<string>();
  for (const gap of gaps) {
    const value = check.bindings[gap.key];
    if (!value?.startsWith("case:") || !check.caseIds.includes(value.slice(5)))
      return;
    // A single supplemental binding is only an anchor. Prefer explicit
    // scenario lists in the reviewer's missing observations. Do not unlock
    // cases merely mentioned as context or named in a different gap.
    if (combinedObservation(gap.key) && gap.observe) {
      const explicit = gap.editCases;
      if (
        explicit?.length &&
        (!gap.key.startsWith("checkpoint") ||
          explicit.includes(value.slice(5))) &&
        explicit.every((id) => check.caseIds!.includes(id))
      ) {
        for (const id of explicit) ids.add(id);
        continue;
      }
    }
    // A supplement can span more cases than its single binding. A
    // reviewer naming a unique case first can narrow that umbrella gap.
    const named =
      gap.key === "supplement" && coverageTarget
        ? check.caseIds.filter((id) =>
            coverageTarget.split(/[^-.\w]+/).includes(id),
          )
        : [];
    ids.add(
      named.length === 1 && coverageTarget?.split(/[^-.\w]+/)[0] === named[0]
        ? named[0]
        : value.slice(5),
    );
  }
  return [...ids];
}
