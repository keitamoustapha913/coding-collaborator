// Line numbers address a single immutable draft, never repository files.
// A focused packet may omit unrelated cases. Unseen lines cannot be edited.
export function repairLines(script: string, finding: string, focused: boolean) {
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
  for (const match of finding.matchAll(/\bLine (\d+)\b/g)) {
    const line = Number(match[1]);
    if (line > 0 && line <= lines.length) hits.add(line - 1);
  }
  const visible = new Set<number>();
  const crop =
    focused && hits.size > 0 && hits.size <= 5 && script.length > 2400;
  const body: string[] = [];
  lines.forEach((line, i) => {
    if (crop && ![...hits].some((h) => Math.abs(h - i) <= 8)) return;
    visible.add(i + 1);
    body.push(i + 1 + "|" + line);
  });
  const packet = {
    numberedScript: body.join("\n"),
    suggestedLines: [...hits].map((i) => i + 1).slice(0, 12),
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
        return reject("Use valid, non-overlapping original line ranges.");
      for (let i = first; i <= last; i++)
        if (!visible.has(i) || lines[i - 1].includes("__DELIBERATOR_CASE__"))
          return reject(
            "Cannot edit omitted lines or case separators. Edit the case body or shared setup only.",
          );
      if (
        replacement.includes("__DELIBERATOR_CASE__") ||
        replacement === lines.slice(first - 1, last).join("\n")
      )
        return reject(
          "Replace changed lines only and preserve all case separators.",
        );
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
  return { packet, resolve };
}

export class InvalidRepair extends Error {}
