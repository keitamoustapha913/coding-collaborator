import { splitCases } from "./isolated.ts";
import { exampleKeys, type Acceptance } from "./acceptance.ts";
import type { Check } from "./workspace.ts";
import type { Task } from "./graph.ts";

// Preserve the stable task.key names through planning, generation and review.
// A location is a structural check only. Review still has to examine evidence.
export function requiredBindings(job: {
  task?: { acceptance?: Acceptance; origin?: string };
  repairTemplate?: unknown;
  originalCases?: unknown;
  onlyAdditionalExample?: unknown;
  supplementFor?: unknown;
  freshComponents?: { id: string; linked?: string[] }[];
}) {
  const a = job.task?.acceptance;
  if (
    !a ||
    !job.task?.origin ||
    job.repairTemplate ||
    job.originalCases ||
    job.onlyAdditionalExample
  )
    return [];
  const keys = exampleKeys(a).filter((key) => {
    if (!key.startsWith("linked")) return true;
    const link = a.linkedCases?.[Number(key.slice(6)) - 1];
    return !job.freshComponents?.some(
      (c) => c.linked?.includes(key) && link?.source.startsWith(c.id + "."),
    );
  });
  if (job.supplementFor) keys.push("supplement");
  return keys;
}

function commandCount(c?: Check) {
  if (c?.runtime !== "command") return 0;
  const commands = JSON.parse(c.script);
  return Array.isArray(commands) ? commands.length : 1;
}

export function missingBindings(
  keys: string[],
  check: Check,
  primary?: Check,
  acceptance?: Acceptance,
) {
  const map = check.bindings;
  const lines = check.script
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x && !/^(#|\/\/|\/\*)/.test(x));
  const missing = keys.filter((key) => {
    const value = map?.[key];
    if (typeof value !== "string" || !value.trim() || value.length > 200)
      return true;
    const planned =
      key === "change"
        ? acceptance?.change
        : key.startsWith("preserve")
          ? acceptance?.preserve[Number(key.slice(8)) - 1]
          : key.startsWith("edge")
            ? acceptance?.edgeCases?.[Number(key.slice(4)) - 1]
            : undefined;
    const pos = /^(primary|command):([1-9]\d*)$/.exec(value);
    if (pos)
      return pos[1] === "primary"
        ? key === "supplement" ||
            !!planned?.needsSupplement ||
            Number(pos[2]) > commandCount(primary)
        : Number(pos[2]) > commandCount(check);
    if (value.startsWith("case:"))
      return !check.caseIds?.includes(value.slice(5));
    if (
      check.runtime === "command" ||
      value.trim().length < 4 ||
      !/[\w$]/.test(value)
    )
      return true;
    return !lines.some((line) => line.includes(value.trim()));
  });
  return missing;
}
export function validateBindings(
  keys: string[],
  check: Check,
  primary?: Check,
  acceptance?: Acceptance,
) {
  const missing = missingBindings(keys, check, primary, acceptance);
  if (
    missing.length ||
    Object.keys(check.bindings ?? {}).some((k) => !keys.includes(k))
  )
    throw Error(
      "Missing or invalid verification locations: " +
        (missing.join(", ") || "unexpected key"),
    );
}

export type Direction = {
  category:
    | "coverage"
    | "assertion"
    | "selector"
    | "setup"
    | "timing"
    | "syntax"
    | "product"
    | "environment"
    | "other";
  target: string;
  expected: string;
  observed: string;
  why: string;
  fix: string;
  preserve: string;
  confirm: string;
};
export function checkDirection(d: Direction | undefined) {
  if (
    !d ||
    ![
      "coverage",
      "assertion",
      "selector",
      "setup",
      "timing",
      "syntax",
      "product",
      "environment",
      "other",
    ].includes(d.category) ||
    (
      [
        "target",
        "expected",
        "observed",
        "why",
        "fix",
        "preserve",
        "confirm",
      ] as const
    ).some(
      (k) =>
        typeof d[k] !== "string" ||
        !d[k].trim() ||
        d[k].length > 600 ||
        /^(n\/?a|none|unknown|tbd)$/i.test(d[k].trim()),
    )
  )
    throw Error(
      "Incomplete correction instructions. Identify the target, expected and actual behavior, reason, precise fix, protected work and required proof.",
    );
  return d;
}

// Retry counts belong to the same defect on the same revision. Keep a
// separate global ceiling in the scheduler even if descriptions change.
export function trackIssue(t: Task, d: Direction, keys: string[]) {
  const target = keys.length
    ? [...new Set(keys)].sort().join(",")
    : d.target.trim().toLowerCase().replace(/\s+/g, " ");
  const key = JSON.stringify([t.revision, d.category, target]);
  const history = (t.verificationAttempts ??= []);
  const count = history.filter((x) => x === key).length + 1;
  history.push(key);
  t.verificationAttempts = history.slice(-8);
  t.verificationRepair = { count, direction: d };
  return count;
}

// Evidence-only fixes may add observations but must leave runner setup
// intact. Compare the ordered setup statements, ignoring indentation.
export function guardRepair(
  before: Check,
  after: Check,
  setup = false,
  failed?: string[],
) {
  if (
    before.runtime !== after.runtime ||
    JSON.stringify(before.permissions) !== JSON.stringify(after.permissions) ||
    JSON.stringify(before.caseIds) !== JSON.stringify(after.caseIds)
  )
    throw Error("Keep the approved runtime, permissions and case boundaries.");
  const parts = splitCases(after);
  if (failed?.length && parts) {
    const bodies = (c: Check) =>
      c.script.split(/\n(?:#|\/\/) __DELIBERATOR_CASE__ [-.\w]+\n/).slice(1);
    const beforeBodies = bodies(before),
      afterBodies = bodies(after);
    if (
      parts.some(
        ({ id }, i) =>
          !failed.includes(id) && beforeBodies[i] !== afterBodies[i],
      )
    )
      throw Error(
        "Keep passing isolated case bodies unchanged. Repair only " +
          failed.join(", ") +
          " or the shared helper.",
      );
  }
  if (setup) return;
  // A new boolean scenario switch in a local child environment can
  // select a missing case without changing any existing runner settings.
  const scenarioFlag = (line: string) => {
    const key =
      /^env\[['"]([A-Z_][A-Z_0-9]*)['"]\]\s*=\s*['"]1['"] if \w+ else ['"]0['"]$/.exec(
        line,
      )?.[1];
    return (
      key &&
      !before.script.includes(key) &&
      !/PATH|DIR|PORT|HOST|NODE|PYTHON|PROXY|HOME/.test(key)
    );
  };
  const setupLines = (script: string) =>
    script
      .split("\n")
      .map((x) => x.trim())
      .filter((x) => !scenarioFlag(x))
      .filter((x) =>
        /\b(?:configure|config|local_server|start|build)\s*\(|\b(?:process\.env|os\.environ|env)(?:\.\w+|\[[^\]]+\])?\s*=(?!=)|\b(?:sys\.path|PYTHONPATH|NODE_PATH|TMPDIR|PATH)\b|\benv\s*=|\b(?:from|import)\s+deliberator_runner\b/.test(
          x,
        ),
      );
  if (
    JSON.stringify(setupLines(before.script)) !==
    JSON.stringify(setupLines(after.script))
  )
    throw Error(
      "Restore the working runner configuration, imports, server startup and environment unchanged. Edit only the rejected observation.",
    );
}
