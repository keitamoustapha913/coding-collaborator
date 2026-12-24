import { type Check, verificationScriptLimit } from "./workspace.ts";
import { guardRepair } from "./verification-contract.ts";

// A draft is not evidence. Accept additions only in the body already
// assigned to the named obligation. Never replace a line, rebind a key or
// alter setup. All normal live validation and independent review still run.
export function extendDraft(
  check: Check,
  keys: string[],
  additions: { key: string; after: string; lines: string }[],
) {
  if (
    !Array.isArray(additions) ||
    !additions.length ||
    additions.length > 6 ||
    !check.caseIds?.length
  )
    return check;
  const rows = check.script.split("\n");
  const edits = new Map<number, string>();
  for (const { key, after, lines } of additions) {
    if (
      !keys.includes(key) ||
      typeof after !== "string" ||
      !after.trim() ||
      typeof lines !== "string" ||
      !lines.trim() ||
      lines.includes("__DELIBERATOR_") ||
      lines.includes("__PLAN_")
    )
      return check;
    const binding = check.bindings?.[key];
    const id = binding?.startsWith("case:") ? binding.slice(5) : undefined;
    if (!id || !check.caseIds.includes(id)) return check;
    let current = "",
      anchor = -1;
    for (const [i, row] of rows.entries()) {
      const marker = /^(?:#|\/\/) __DELIBERATOR_CASE__ ([-.\w]+)$/.exec(row);
      if (marker) current = marker[1];
      else if (current === id && row.trim() === after.trim()) {
        if (anchor >= 0) return check;
        anchor = i;
      }
    }
    if (anchor < 0 || edits.has(anchor)) return check;
    edits.set(anchor, lines);
  }
  const script = rows
    .map((row, i) => (edits.has(i) ? row + "\n" + edits.get(i) : row))
    .join("\n");
  if (
    script.length > verificationScriptLimit ||
    script.length > check.script.length + 6000
  )
    return check;
  const next = { ...check, script };
  guardRepair(check, next);
  return next;
}

// A malformed proposal invalidates its whole scenario, never an independent
// sibling. Resolve line numbers against the untouched draft before any edits.
export function extendIndependentCases(
  check: Check,
  keys: string[],
  additions: { key: string; afterLine: number; lines: string }[],
) {
  if (!Array.isArray(additions) || additions.length > 6) return check;
  const rows = check.script.split("\n");
  const groups = new Map<
    string,
    { key: string; after: string; lines: string }[]
  >();
  let current = "";
  const owners = rows.map((row) => {
    const marker = /^(?:#|\/\/) __DELIBERATOR_CASE__ ([-.\w]+)$/.exec(row);
    if (!marker) return current;
    current = "case:" + marker[1];
    return "";
  });
  for (const edit of additions) {
    if (!keys.includes(edit?.key)) continue;
    const owner = check.bindings?.[edit.key];
    if (!owner?.startsWith("case:")) continue;
    const index = edit.afterLine - 1;
    const after =
      Number.isSafeInteger(edit.afterLine) && owners[index] === owner
        ? rows[index]
        : "";
    const group = groups.get(owner) ?? [];
    group.push({ key: edit.key, after, lines: edit.lines });
    groups.set(owner, group);
  }
  let draft = check;
  for (const group of groups.values()) {
    try {
      const next = extendDraft(draft, keys, group);
      if (next.script.length <= check.script.length + 6000) draft = next;
    } catch {
      // A protected setup or layout is never relaxed for optional additions.
    }
  }
  return draft;
}
