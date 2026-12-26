import { caseLayout } from "./case-layout.ts";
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

export function requiresSupplement(a: Acceptance | undefined, key: string) {
  if (key.startsWith("linked"))
    return !!a?.linkedCases?.[Number(key.slice(6)) - 1]?.needsSupplement;
  if (key === "change") return !!a?.change.needsSupplement;
  if (key === "blueprint") return !!a?.blueprint?.needsSupplement;
  const row = /^(preserve|edge|regression)([1-9]\d*)$/.exec(key);
  if (!row) return false;
  const examples =
    row[1] === "preserve"
      ? a?.preserve
      : row[1] === "edge"
        ? a?.edgeCases
        : a?.regressions;
  return !!examples?.[Number(row[2]) - 1]?.needsSupplement;
}

// Bind line numbers to this draft only. Persist a literal so a later repair
// cannot silently redirect an earlier location to a different assertion.
export function locationLines(check: Check) {
  if (!["node", "python"].includes(check.runtime)) return [];
  const lines = check.script.split("\n").map((line) => line.trim());
  const seen = new Set<string>(),
    duplicates = new Set<string>();
  for (const line of lines) {
    const fragment = line.slice(0, 200);
    if (seen.has(fragment)) duplicates.add(fragment);
    seen.add(fragment);
  }
  return lines.flatMap((line, i) => {
    const fragment = line.slice(0, 200);
    if (
      fragment.length < 4 ||
      duplicates.has(fragment) ||
      line.includes("__DELIBERATOR_SETUP_") ||
      /^(#|\/\/|\/\*|\*|import\s|from\s)/.test(line) ||
      !/[\w$]/.test(fragment)
    )
      return [];
    return [{ ref: "line:" + (i + 1), fragment }];
  });
}

export function resolveLocations(
  check: Check,
  keys: string[],
  lines = locationLines(check),
) {
  const bindings = { ...check.bindings };
  const byRef = new Map(lines.map(({ ref, fragment }) => [ref, fragment]));
  // A location identifies evidence for independent review, never a verdict.
  // Infer only explicit labels on a single executable assertion or call.
  for (const key of keys) {
    const value = typeof bindings[key] === "string" ? bindings[key].trim() : "";
    const literal =
      byRef.get(value) ?? value.replace(/^`([^`\n]+)`$/, "$1").trim();
    if (
      literal &&
      !missingBindings([key], { ...check, bindings: { [key]: literal } }).length
    ) {
      bindings[key] = literal;
      continue;
    }
    if (check.caseIds?.includes(key)) {
      bindings[key] = "case:" + key;
      continue;
    }
    if (!/^[a-zA-Z]\w*$/.test(key)) continue;
    const tagged: string[] = [],
      observed: string[] = [],
      helpers: string[] = [];
    for (const { fragment } of lines) {
      if (!/^(?:assert\b|(?:await\s+)?[\w$.]+\s*\()/.test(fragment)) continue;
      const tag = fragment.match(/\s+(?:#|\/\/)\s*@checks?\s+([\w, ]+)$/);
      if (tag) {
        if (tag[1].split(/[ ,]+/).includes(key)) tagged.push(fragment);
        continue;
      }
      // A labelled observation takes priority over a call to its wrapper.
      // Ignore comments, arbitrary string values and generic log messages.
      const code = fragment.split(/\s+(?:#|\/\/)/, 1)[0];
      if (/^(?:await\s+)?([\w$]+)\s*\(/.exec(code)?.[1] === key)
        helpers.push(fragment);
      else if (
        /^(?:assert\b|(?:await\s+)?(?:observe|check|expect|verify)\s*\(|await\s+[\w$.]+\s*\()/.test(
          code,
        ) &&
        [...code.matchAll(/[(,]\s*(['"])(\w+)\1(?=\s*[,)]|$)/g)].some(
          (m) => m[2] === key,
        )
      )
        observed.push(fragment);
    }
    const candidates = tagged.length
      ? tagged
      : observed.length
        ? observed
        : helpers;
    if (candidates.length === 1) bindings[key] = candidates[0];
  }
  return bindings;
}

// During a standalone repair an old executable fragment may still exist
// after its label was deliberately moved to a different assertion.
export function followMovedLabels(
  base: Check,
  updated: Check,
  rejected: string[] = [],
) {
  if (
    !base.bindings ||
    !updated.bindings ||
    base.caseIds?.length ||
    !["python", "node"].includes(base.runtime)
  )
    return;
  const keys = Object.keys(base.bindings);
  function tagged(check: Check, existing?: Set<string>) {
    const lines = locationLines(check);
    const tags = new Map<string, string[]>();
    for (const row of check.script.split("\n")) {
      const fragment = row.trim();
      const label = fragment.match(/\s+(?:#|\/\/)\s*@checks?\s+([\w, ]+)$/);
      if (!label) continue;
      for (const key of label[1].split(/[ ,]+/))
        tags.set(key, [...(tags.get(key) ?? []), fragment]);
    }
    for (const key of tags.keys()) existing?.add(key);
    const resolved = resolveLocations({ ...check, bindings: {} }, keys, lines);
    return (key: string) => {
      const rows = tags.get(key);
      return rows?.length === 1 && rows[0] === resolved[key]
        ? rows[0]
        : undefined;
    };
  }
  // A named dispatcher invocation can change callbacks while the
  // former callback still contains the original assertion annotation.
  const call =
    /^(?:await\s+)?([\w$.]+)\(\s*(['"])(\w+)\2\s*,\s*[\w$.]+\s*\);?$/;
  function named(check: Check) {
    const rows = new Map<string, string[]>();
    for (const line of check.script.split("\n")) {
      const match = call.exec(line.trim());
      if (match) rows.set(match[3], [...(rows.get(match[3]) ?? []), match[0]]);
    }
    return rows;
  }
  const oldCalls = named(base),
    newCalls = named(updated);
  const existing = new Set<string>();
  const before = tagged(base, existing),
    after = tagged(updated);
  const bindings = { ...updated.bindings };
  for (const [key, ref] of Object.entries(base.bindings)) {
    const previous = oldCalls.get(key),
      replacements = newCalls.get(key);
    if (
      previous?.length === 1 &&
      replacements?.length === 1 &&
      previous[0] === ref &&
      ref === bindings[key] &&
      replacements[0] !== ref &&
      call.exec(ref)?.[1] === call.exec(replacements[0])?.[1] &&
      missingBindings([key], updated).length &&
      !missingBindings([key], {
        ...updated,
        bindings: { [key]: replacements[0] },
      }).length
    ) {
      bindings[key] = replacements[0];
      continue;
    }
    const old = before(key),
      next = after(key);
    if (
      // A rejected literal can acquire its first explicit label during repair.
      // Never pick a winner among ambiguous original tags.
      ((old && old.includes(ref)) ||
        (!existing.has(key) && rejected.includes(key))) &&
      next &&
      old !== next &&
      ref &&
      ref === bindings[key] &&
      !next.includes(ref) &&
      !/^(?:primary|command|case|replay):/.test(ref) &&
      !missingBindings([key], { ...updated, bindings: { [key]: next } }).length
    )
      bindings[key] = next;
  }
  updated.bindings = bindings;
}

// A location on a fresh component is an index, never an inherited verdict.
// Only FINAL preservation examples can use it. The controller checks the
// ordered live prefix and execution stamps separately before review.
export function replayReferences(check?: Check) {
  return [
    ...new Set(
      Object.values(check?.bindings ?? {})
        .filter((v) => typeof v === "string" && v.startsWith("replay:"))
        .map((v) => v.slice(7)),
    ),
  ];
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
    .filter(
      (x) =>
        x && !x.includes("__DELIBERATOR_SETUP_") && !/^(#|\/\/|\/\*)/.test(x),
    );
  const missing = keys.filter((key) => {
    const value = map?.[key];
    if (typeof value !== "string" || !value.trim() || value.length > 200)
      return true;
    if (value.startsWith("replay:")) {
      const owner = value.slice(7);
      const index = /^preserve([1-9]\d*)$/.exec(key);
      return (
        acceptance?.id !== "FINAL" ||
        !index ||
        !acceptance.preserve[Number(index[1]) - 1] ||
        !/^R-\d+$/.test(owner) ||
        !acceptance.procedure?.replayScripts?.includes(owner) ||
        !acceptance.linkedCases?.some((c) =>
          c.source.startsWith(owner + ".preserve"),
        )
      );
    }
    const pos = /^(primary|command):([1-9]\d*)$/.exec(value);
    if (pos)
      return pos[1] === "primary"
        ? key === "supplement" ||
            requiresSupplement(acceptance, key) ||
            Number(pos[2]) > commandCount(primary)
        : Number(pos[2]) > commandCount(check);
    if (/^(line|command|primary):/.test(value)) return true;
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

// Only line numbers cross the guard. Never quote a
// proposed environment value, which can contain credentials.
export class RepairConflict extends Error {
  kind: "runner" | "passing-case";
  constructor(kind: RepairConflict["kind"], message: string) {
    super(message);
    this.kind = kind;
  }
}
function temporaryRuns(check?: Check) {
  if (check?.runtime !== "python") return;
  const lines = check.script.split("\n");
  const starts = lines.flatMap((line, i) =>
    /^\s*with\s+(?:tempfile\.)?TemporaryDirectory\(.*\)\s+as\s+\w+\s*:/.test(
      line,
    )
      ? [i + 1]
      : [],
  );
  if (!starts.length) return;
  return (
    "For independent fixtures reuse the relevant TemporaryDirectory block (original start lines " +
    starts.slice(0, 8).join(", ") +
    "). Loop over scenario names OUTSIDE that block. Keep one copy of its configuration, launch and cleanup statements, changing indentation only. Each iteration must create fresh state. For Python -c children select the scenario inside the child program via a literal prefix before launch. Preserve multiline literal contents, exit checks and all original assertions."
  );
}
export function changeStrategy(
  t: Task,
  kind: RepairConflict["kind"],
  template?: Check,
) {
  const key = JSON.stringify([
    t.revision,
    t.verificationAttempts?.at(-1),
    kind,
  ]);
  const prior = t.repairStrategy;
  const failures = prior?.key === key ? prior.failures + 1 : 1;
  const strategies =
    kind === "runner"
      ? [
          temporaryRuns(template) ??
            "Extract the existing runner block into a single helper taking the project root. Retain the exact setup statements in order once, changing only indentation. Invoke it for each required comparison, using the original sources and hashes for a disposable baseline when needed.",
          "Keep the runner block in place. Collect values at the existing request and response boundaries, using the existing fixture lifecycle. Do not duplicate setup or infer missing observations.",
        ]
      : [
          "Keep the passing case bodies unchanged. Add observations only to the affected case at the point where real results are returned.",
          "Use the existing shared helper to expose actual results to the failed case. Preserve all previous assertions, approved setup and independent case boundaries.",
        ];
  const approach =
    failures < 2
      ? undefined
      : (strategies[Math.floor(failures / 2) - 1] ??
        "The scoped approaches were exhausted. Inspect missing prerequisites or request a decision. Do not repeat this repair.");
  return (t.repairStrategy = { key, failures, approach });
}

// Evidence-only fixes may add observations but must leave runner setup
// intact. Compare the ordered setup statements, ignoring indentation.
export function guardRepair(
  before: Check,
  after: Check,
  setup: boolean | "extend" | "capture" | "routes" = false,
  failed?: string[],
  ordered: string[] = [],
) {
  if (
    before.runtime !== after.runtime ||
    JSON.stringify(before.permissions) !== JSON.stringify(after.permissions) ||
    JSON.stringify(before.caseIds) !== JSON.stringify(after.caseIds)
  )
    throw Error("Keep the approved runtime, permissions and case boundaries.");
  const parts = splitCases(after);
  const layout = caseLayout(after);
  const original = caseLayout(before);
  if (layout)
    throw new Error(
      original?.move
        ? "Duplicate or incomplete move. " + original.issue
        : "Rejected proposal (line numbers refer to the proposed version). " +
            layout.issue +
            " Start again from the original numbered script.",
    );
  if (original?.move) {
    // The entire proposed script must be the exact one-call transfer.
    // No other change, even to shared setup, may ride along with it.
    if (
      (!failed?.length || failed.includes(original.move.id)) &&
      original.move.script === after.script &&
      JSON.stringify(before.bindings) === JSON.stringify(after.bindings)
    )
      return;
    throw new RepairConflict("passing-case", original.issue);
  }
  if (failed?.length && parts) {
    const bodies = (c: Check) =>
      c.script.split(/\n(?:#|\/\/) __DELIBERATOR_CASE__ [-.\w]+\n/).slice(1);
    const beforeBodies = bodies(before),
      afterBodies = bodies(after);
    const index = parts.findIndex(
      ({ id }, i) =>
        !failed.includes(id) &&
        beforeBodies[i] !== afterBodies[i] &&
        !(
          ordered.includes(id) &&
          afterBodies[i] ===
            (before.runtime === "python" ? "#" : "//") +
              " @after-others\n" +
              beforeBodies[i]
        ),
    );
    if (index >= 0) {
      const offset = before.script.indexOf(
        "__DELIBERATOR_CASE__ " + parts[index].id + "\n",
      );
      const lines = beforeBodies[index].split("\n"),
        changed = afterBodies[index].split("\n");
      let i = 0;
      while (i < lines.length && lines[i] === changed[i]) i++;
      throw new RepairConflict(
        "passing-case",
        "Keep passing isolated case bodies unchanged. Restore " +
          parts[index].id +
          " at original line " +
          (before.script.slice(0, offset).split("\n").length + 1 + i) +
          ". Repair only " +
          failed.join(", ") +
          " or the shared helper.",
      );
    }
  }
  if (setup === true) return;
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
  // JS helpers in embedded browser code can share a name with a runner
  // method. Keep the entire awaited call and its prefix immutable, without
  // protecting unrelated assertions following the statement terminator.
  // Leave complex arguments and all other setup lines under the full guard.
  const setupPattern =
    /\b(?:configure|config|local_server|start|build|run_path)\s*\(|\[["'](?:configure|config|local_server|start|build)["']\]\s*\(|\b(?:process\.env|os\.environ|env)(?:\.\w+|\[[^\]]+\])?\s*=(?!=)|\b(?:sys\.path|PYTHONPATH|NODE_PATH|TMPDIR|PATH)\b|\benv\s*=|\b(?:from|import)\s+deliberator_runner\b/;
  const protectedText = (text: string) => {
    // Before the first execution only, allow capturing an existing child's
    // output without changing its command, arguments, environment or exit check.
    if (
      setup === "capture" &&
      before.runtime === "python" &&
      /^(?:[a-zA-Z_]\w*\s*=\s*)?subprocess\.run\(.*\)$/.test(text) &&
      /\bcheck\s*=\s*True\b/.test(text)
    ) {
      return text
        .replace(/^[a-zA-Z_]\w*\s*=\s*/, "")
        .replace(
          /,\s*capture_output\s*=\s*True(?:,\s*text\s*=\s*True)?\s*\)$/,
          ")",
        );
    }
    const call =
      /(?:^|;)\s*await\s+(?:start|build|config|configure|local_server|run_path)\s*\([^();\n]*\)\s*;/.exec(
        text,
      );
    if (!call || setupPattern.test(text.slice(0, call.index))) return text;
    const end = call.index + call[0].length;
    return setupPattern.test(text.slice(end)) ? text : text.slice(0, end);
  };
  const setupLines = (script: string) =>
    script
      .split("\n")
      .map((x, i) => ({ text: x.trim(), line: i + 1 }))
      .filter(({ text }) => !scenarioFlag(text))
      .filter(
        ({ text }) =>
          setupPattern.test(text) ||
          (setup === "capture" &&
            before.runtime === "python" &&
            /\bsubprocess\.run\s*\(/.test(text)),
      )
      .map((row) => ({ ...row, text: protectedText(row.text) }));
  const a = setupLines(before.script),
    b = setupLines(after.script);
  // An absent browser helper needs one import. Compare every other
  // protected line exactly, including any existing runner imports.
  if (
    setup === "routes" &&
    before.runtime === "python" &&
    !/\bplaywright_routes\b/.test(before.script)
  ) {
    const lines = after.script.split("\n");
    const i = b.findIndex(
      (row) =>
        lines[row.line - 1] ===
        "from deliberator_runner import playwright_routes",
    );
    if (i >= 0) b.splice(i, 1);
  }
  // A missing entry point can be added without replacing any known
  // runner statement. Keep the existing sequence, including repeats.
  if (setup === "extend") {
    let next = 0;
    for (const row of b) if (a[next]?.text === row.text) next++;
    if (next === a.length) return;
  }
  let i = 0;
  while (i < a.length && i < b.length && a[i].text === b[i].text) i++;
  if (i === a.length && i === b.length) return;
  let j = a.length - 1,
    k = b.length - 1;
  while (j >= i && k >= i && a[j].text === b[k].text) {
    j--;
    k--;
  }
  const affected = (rows: typeof a, end: number) =>
    rows
      .slice(i, Math.min(end + 1, i + 5))
      .map((x) => x.line)
      .join(", ");
  // Keep error messages free of script text and credential values. For
  // Python -c jobs point at the child program, not the protected launcher.
  const lines = before.script.split("\n");
  const anchor = a[i]?.line;
  let guidance = "";
  if (anchor && j >= i && before.runtime === "python") {
    const child =
      /\bsubprocess\.run\(\s*\[[^\]\n]*?["']-c["']\s*,\s*([A-Za-z_]\w*)\s*\]/.exec(
        a[i].text,
      );
    if (child) {
      for (let n = anchor - 2; n >= 0; n--) {
        const open = /^\s*(\w+)\s*=\s*[rR]?("""|''')/.exec(lines[n]);
        if (open?.[1] !== child[1]) continue;
        const end = lines.findIndex(
          (line, k) =>
            k >= n && line.indexOf(open[2], k === n ? open[0].length : 0) >= 0,
        );
        if (end >= n && end < anchor - 1)
          guidance =
            " Add child assertions inside the existing -c program at original lines " +
            (n + 1) +
            "–" +
            (end + 1) +
            " before the closing quotes. Preserve exact stdout. Report success only after checking the child exit status in the parent after line " +
            anchor +
            ".";
        break;
      }
    }
  }
  if (
    !guidance &&
    before.runtime === "python" &&
    /with\s+local_server\(/.test(before.script)
  )
    guidance =
      " For independent reruns in the affected case loop over scenario values OUTSIDE the existing with local_server block. Indent its complete body once, preserving protected lines verbatim. Each iteration gets a fresh server. Pass the scenario through a separate child environment copy without changing runner settings. Check the exit and observations each time.";
  if (!guidance && temporaryRuns(before))
    guidance = " " + temporaryRuns(before);
  if (!guidance && anchor && j >= i)
    guidance =
      " Add observations after the complete setup statement starting at original line " +
      anchor +
      " and before teardown. Confirm cleanup after teardown.";
  throw new RepairConflict(
    "runner",
    "Restore the working runner configuration. " +
      (j >= i
        ? "Keep original line(s) " + affected(a, j) + " verbatim. "
        : "") +
      (k >= i
        ? "Undo setup edits at proposed line(s) " + affected(b, k) + ". "
        : "") +
      "Keep setup statements and order, change only indentation." +
      (guidance ||
        " Insert assertions in the existing observation block after setup. Reuse its configured runner without adding setup calls."),
  );
}
