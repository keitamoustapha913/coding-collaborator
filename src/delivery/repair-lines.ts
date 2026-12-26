// Line numbers address a single immutable draft, never repository files.
// A focused packet may omit unrelated cases. Unseen lines cannot be edited.
export function repairLines(
  script: string,
  finding: string,
  focused: boolean,
  keepVerbatim: string[] = [],
) {
  const lines = script.split("\n");
  const hits = new Set<number>();
  const names = new Set(finding.match(/[a-zA-Z_$][\w$]{3,}/g) ?? []);
  const candidates = new Map<string, number[]>();
  for (const name of names) candidates.set(name, []);
  lines.forEach((line, i) => {
    for (const word of new Set(line.match(/[a-zA-Z_$][\w$]{3,}/g) ?? []))
      candidates.get(word)?.push(i);
  });
  for (const [name, indices] of candidates)
    if (
      indices.length === 1 &&
      (name.includes("_") ||
        /[a-z][A-Z]/.test(name) ||
        finding.includes("`" + name + "`"))
    )
      hits.add(indices[0]);
  for (const m of finding.matchAll(/`([^`\n]{4,200})`/g)) {
    const where = lines.flatMap((l, i) => (l.includes(m[1]) ? [i] : []));
    if (where.length === 1) hits.add(where[0]);
  }
  for (const match of finding.matchAll(/\b(?:original line|Line) (\d+)\b/g)) {
    const line = Number(match[1]);
    if (line > 0 && line <= lines.length) hits.add(line - 1);
  }
  // A case ID in its separator points to a body, not an editable line.
  for (const index of hits)
    if (lines[index].includes("__DELIBERATOR_CASE__")) hits.delete(index);
  const visible = new Set<number>();
  const crop =
    focused && hits.size > 0 && hits.size <= 5 && script.length > 2400;
  // If the reviewer names a case rather than a unique source line, send
  // shared setup and the complete named bodies, retaining original numbers.
  const markers = lines.map(
    (line) => /^(?:#|\/\/) __DELIBERATOR_CASE__ ([-.\w]+)$/.exec(line)?.[1],
  );
  const mentioned = new Set(
    finding.match(/[-.\w]+/g)?.map((word) => word.replace(/\.$/, "")) ?? [],
  );
  const selected =
    focused &&
    !crop &&
    script.length > 2400 &&
    markers.some((id) => id && mentioned.has(id));
  // Controller-protected case boundaries outrank fuzzy text matches.
  // Show the entire common setup and every editable body with original
  // numbers, even when the diagnosis mentions a passing sibling.
  const excluded = new Set(keepVerbatim);
  const scoped =
    excluded.size > 0 &&
    markers.some((id) => id && excluded.has(id)) &&
    markers.some((id) => id && !excluded.has(id));
  let show = true;
  const body: string[] = [];
  lines.forEach((line, i) => {
    const id = markers[i];
    if (id) show = scoped ? !excluded.has(id) : mentioned.has(id);
    if ((scoped || selected) && !show) return;
    if (!scoped && crop && ![...hits].some((h) => Math.abs(h - i) <= 8)) return;
    visible.add(i + 1);
    body.push(i + 1 + "|" + line);
  });
  const packet = {
    numberedScript: body.join("\n"),
    suggestedLines: [...hits]
      .map((i) => i + 1)
      .filter((i) => visible.has(i))
      .slice(0, 12),
    partial: visible.size !== lines.length,
  };
  function resolve(
    edits: { first: number; last: number; replacement: string }[],
    strict = false,
  ) {
    function reject(reason: string): never[] {
      if (strict) throw new InvalidRepair(reason);
      return [];
    }
    if (!Array.isArray(edits) || edits.length > 16)
      return reject("Return at most 16 numbered edits.");
    if (!edits.length)
      return reject(
        "No edit proposed. Resolve the original problem using the full numbered script.",
      );
    const result = lines.slice();
    let limit = lines.length + 1;
    for (const { first, last, replacement } of [...edits].sort(
      (a, b) => b.first - a.first,
    )) {
      if (
        !Number.isSafeInteger(first) ||
        !Number.isSafeInteger(last) ||
        first < 1 ||
        last < first ||
        last >= limit ||
        typeof replacement !== "string" ||
        replacement.length > 32000
      )
        return reject(
          `Invalid or overlapping range ${first}–${last}. Use non-overlapping original lines 1–${lines.length}.`,
        );
      for (let i = first; i <= last; i++)
        if (!visible.has(i) || lines[i - 1].includes("__DELIBERATOR_CASE__"))
          return reject(
            `Line ${i} cannot be edited. Leave omitted lines and case separators intact.`,
          );
      if (replacement.includes("__DELIBERATOR_CASE__"))
        return reject(
          `Replacement for lines ${first}–${last} introduces a case separator. Keep each edit within a single case.`,
        );
      // A repeated context range still reserves its original lines. Ignore it
      // only after checking visibility, separators and disjointness.
      if (replacement === lines.slice(first - 1, last).join("\n")) {
        limit = first;
        continue;
      }
      result.splice(
        first - 1,
        last - first + 1,
        ...(replacement ? replacement.split("\n") : []),
      );
      limit = first;
    }
    const after = result.join("\n");
    return after.trim() && after !== script && after.length <= 32000
      ? [{ before: script, after }]
      : reject(
          "The result must be changed, nonempty and within 32000 characters.",
        );
  }
  function proposal(edits: Parameters<typeof resolve>[0]) {
    try {
      return { edits: resolve(edits, true) };
    } catch (error) {
      if (!(error instanceof InvalidRepair)) throw error;
      return { edits: [], repairFeedback: error.message };
    }
  }
  return { packet, resolve, proposal };
}

export class InvalidRepair extends Error {}
