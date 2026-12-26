import { caseRepairScope } from "./case-layout.ts";
import { verificationScriptLimit, type Check } from "./workspace.ts";
import type { Task, Project } from "./graph.ts";
import { validateBindings, guardRepair } from "./verification-contract.ts";

export type BindingRepair = {
  keys: string[];
  only: boolean;
  replayOwner?: string;
};
type Evidence = Project["evidence"][number];

// A reviewer may redirect an existing case reference. It cannot change a
// primary command, invent a checkpoint or waive an outstanding observation.
function redirectableLink(key: string, value: string) {
  if (key === "sharedCheck") return /^primary:[1-9]\d*$/.test(value);
  return /^preserve[1-9]\d*$/.test(key) && /^replay:R-\d+$/.test(value);
}
export function bindingRequest(
  check: Check | undefined,
  keys: unknown,
  only: unknown,
  gaps: unknown,
  replayOwner?: unknown,
): BindingRepair | undefined {
  if (!Array.isArray(keys) || !keys.length) return;
  if (
    !check?.caseIds?.length ||
    !check.bindings ||
    new Set(keys).size !== keys.length ||
    keys.some(
      (k) =>
        typeof k !== "string" ||
        !Object.hasOwn(check.bindings!, k) ||
        (!redirectableLink(k, check.bindings![k]) &&
          (!check.bindings![k]?.startsWith("case:") ||
            !check.caseIds!.includes(check.bindings![k].slice(5)))),
    )
  )
    throw Error("Review must identify distinct existing case bindings.");
  if (
    replayOwner &&
    (typeof replayOwner !== "string" ||
      !/^R-\d+$/.test(replayOwner) ||
      keys.length !== 1 ||
      !/^preserve[1-9]\d*$/.test(keys[0]) ||
      !check.bindings[keys[0]]?.startsWith("case:"))
  )
    throw Error("Expected one preservation case to redirect to a replay.");
  return {
    keys,
    ...(typeof replayOwner === "string" && replayOwner ? { replayOwner } : {}),
    only: only === true && !(Array.isArray(gaps) && gaps.length),
  };
}

// A failed script can also have misplaced labels. Carry only explicit
// destinations into the next script edit, never a map-only replay.
export function diagnosedLinks(
  last: Evidence,
  base: Check,
  primary: Check,
  t: Task,
) {
  const rows = last.caseRedirects;
  if (
    !rows?.length ||
    last.observation.ok ||
    !last.observation.failedCases?.length ||
    !last.diagnosis ||
    t.origin !== "planned" ||
    last.supplement?.script !== base.script ||
    JSON.stringify(last.supplement.bindings) !== JSON.stringify(base.bindings)
  )
    return;
  try {
    const ticket = bindingRequest(
      base,
      rows.map((r) => r.key),
      false,
      [],
    );
    if (ticket)
      return applyBindings(
        base,
        ticket,
        { locations: Object.fromEntries(rows.map((r) => [r.key, r.id])) },
        primary,
        t,
      );
  } catch {
    // Invalid optional advice never blocks the original script repair.
  }
}

export function repairCapability(last: Evidence, base: Check) {
  if (!last.observation.ok || last.observation.exit !== 0 || !last.diagnosis)
    return;
  const ticket = last.bindingRepair;
  if (ticket)
    return bindingRequest(
      base,
      ticket.keys,
      ticket.only,
      last.missingChecks,
      ticket.replayOwner,
    );
  // Older saved reviews named the exact field in the correction target.
  // Never infer authority to edit the map from arbitrary test output.
  const match = /^(?:supplement\.)?bindings:\s*([\w, ]+)$/i.exec(
    last.direction?.target ?? "",
  );
  if (match && last.direction?.category === "coverage")
    return bindingRequest(
      base,
      match[1].split(/,\s*/),
      true,
      last.missingChecks,
    );
}

// Only an explicit single destination from the rejecting reviewer can
// combine a primary-link correction and a missing shared journey step.
export function sharedDestination(
  base: Check,
  request: BindingRepair,
  gaps: Evidence["missingChecks"],
) {
  const gap = gaps?.find((g) => g.key === "sharedCheck");
  if (
    request.only ||
    request.keys.length !== 1 ||
    request.keys[0] !== "sharedCheck" ||
    !redirectableLink("sharedCheck", base.bindings?.sharedCheck ?? "") ||
    !gap?.observe.trim() ||
    gap.editCases?.length !== 1 ||
    !base.caseIds?.includes(gap.editCases[0])
  )
    return;
  return { locations: { sharedCheck: gap.editCases[0] } };
}

// The local case picker cannot select a replay. Honor a single explicit
// reviewer instruction only when this execution has the approved owner.
// All other gaps still require repair and all components still rerun.
export function reviewedReplay(
  base: Check,
  request: BindingRepair,
  fix: string | undefined,
  components: { id: string }[],
  primary: Check | undefined,
  acceptance: Task["acceptance"],
  gaps: Evidence["missingChecks"],
) {
  const [key] = request.keys;
  if (
    request.keys.length !== 1 ||
    !/^preserve[1-9]\d*$/.test(key) ||
    !base.bindings?.[key]?.startsWith("case:") ||
    acceptance?.id !== "FINAL" ||
    gaps?.some((g) => g.key === key)
  )
    return;
  let owner = request.replayOwner;
  // Older reviews have only free text. Require one explicit affirmative
  // instruction and check the existing source if the reviewer named it.
  if (!owner && fix && fix.match(/\breplay:/gi)?.length === 1) {
    const match =
      /(?:^|[.!?]\s+|\n)(?:Rebind (preserve[1-9]\d*) to|Replace (preserve[1-9]\d*): (case:[\w.-]+) with \2:) replay:(R-\d+)(?=\.(?:\s|$)|$)/i.exec(
        fix,
      );
    if (
      match &&
      (match[1] ?? match[2]) === key &&
      (!match[3] || match[3] === base.bindings[key])
    )
      owner = match[4];
  }
  if (!owner || !components.some((c) => c.id === owner)) return;
  const result = {
    ...base,
    bindings: { ...base.bindings, [key]: "replay:" + owner },
  };
  validateBindings(Object.keys(base.bindings), result, primary, acceptance);
  return result;
}

export function applyBindings(
  base: Check,
  request: BindingRepair,
  answer: unknown,
  primary: Check,
  t: Task,
  gaps: { key: string }[] = [],
): Check {
  if (
    !answer ||
    typeof answer !== "object" ||
    Array.isArray(answer) ||
    Object.keys(answer).length !== 1 ||
    !("locations" in answer)
  )
    throw Error("Only binding locations are editable.");
  const map = answer.locations;
  if (
    !map ||
    typeof map !== "object" ||
    Array.isArray(map) ||
    Object.keys(map).length !== request.keys.length
  )
    throw Error("Return every requested case binding exactly once.");
  const bindings = { ...base.bindings };
  for (const key of request.keys) {
    const id = Object.hasOwn(map, key)
      ? (map as Record<string, unknown>)[key]
      : undefined;
    // Empty means no existing destination. A real missing observation
    // can instead be added to its original case. Never relax map-only fixes.
    if (
      !request.only &&
      typeof id === "string" &&
      gaps.some((g) => g.key === key) &&
      (id === "" || bindings[key] === "case:" + id)
    )
      continue;
    if (
      typeof id !== "string" ||
      !base.caseIds?.includes(id) ||
      (!bindings[key]?.startsWith("case:") &&
        !redirectableLink(key, bindings[key])) ||
      bindings[key] === "case:" + id
    )
      throw Error("Select a different existing case for " + key + ".");
    bindings[key] = "case:" + id;
  }
  const result = { ...base, bindings };
  validateBindings(Object.keys(base.bindings!), result, primary, t.acceptance);
  return result;
}

// The budget is scoped to one revision. A fresh proposal gets no new
// permissions, no new case IDs and no ability to change runner setup.
export function canRebuild(t: Task, base: Check | undefined) {
  return !!(
    base &&
    ["python", "node"].includes(base.runtime) &&
    t.verificationIssue &&
    t.rebuildRevision !== t.revision &&
    !t.manualBrowser &&
    !t.waitingForTools
  );
}

// Request only the body when the controller has identified exactly one
// failed case. Keep the rest of the script as context for helper reuse.
export function caseRebuild(base: Check, failed?: string[]) {
  if (failed?.length !== 1 || (base.caseIds?.length ?? 0) < 2) return;
  const target = caseRepairScope(base, failed)?.failedBodies?.[0];
  if (!target) return;
  const length = base.script
    .split("\n")
    .slice(target.first - 1, target.last)
    .join("\n").length;
  return {
    ...target,
    maxCharacters: verificationScriptLimit - base.script.length + length,
  };
}

export function rebuiltCheck(base: Check, answer: unknown, failed?: string[]) {
  const target = caseRebuild(base, failed);
  if (target) {
    if (
      !answer ||
      typeof answer !== "object" ||
      Object.keys(answer).length !== 1 ||
      !("body" in answer) ||
      typeof answer.body !== "string" ||
      !answer.body.trim() ||
      answer.body.length > target.maxCharacters ||
      answer.body.includes("__DELIBERATOR_CASE__")
    )
      throw Error(
        "Return only the complete replacement body for " +
          target.id +
          " within " +
          target.maxCharacters +
          " characters.",
      );
    const lines = base.script.split("\n");
    lines.splice(target.first - 1, target.last - target.first + 1, answer.body);
    answer = { script: lines.join("\n") };
  }
  if (
    !answer ||
    typeof answer !== "object" ||
    Object.keys(answer).length !== 1 ||
    !("script" in answer) ||
    typeof answer.script !== "string" ||
    !answer.script.trim() ||
    answer.script === base.script ||
    answer.script.length > verificationScriptLimit
  )
    throw Error("Expected one changed verification script.");
  const result = { ...base, script: answer.script };
  guardRepair(base, result, false, failed);
  return result;
}

// Describe the controller's actual dispatch options to a manager. Never
// promise a line edit on a missing template, or ask it to restore grants.
export function availableRepair(
  t: Task,
  last: Evidence | undefined,
  base: Check | undefined,
) {
  if (
    !t.verificationIssue ||
    t.manualBrowser ||
    t.waitingForTools ||
    !t.suite?.isolated ||
    !t.acceptance?.procedure?.supplement
  )
    return;
  if (!base || !last) return ["generate fresh supplement"];
  const map = repairCapability(last, base);
  if (map?.only) return ["correct case links only"];
  return [
    ...(map ? ["correct case links"] : []),
    "edit script lines",
    ...(canRebuild(t, base) && !last.setupRepair && !last.runnerRetry
      ? ["one guarded script replacement if line edits stall"]
      : []),
  ];
}
