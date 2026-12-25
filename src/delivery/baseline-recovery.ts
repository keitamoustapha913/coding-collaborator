import type { Check, Observation } from "./workspace.ts";
import {
  flagMismatches,
  emptyReport,
  liveComparisons,
  usesLibrary,
} from "./check-library.ts";

// Only the controller's comparison format is eligible. Require the exact
// ordered labels (including repetitions), a fresh process and independent
// review of both programs and outputs. A normal assertion is never waived.
export function baselineMismatch(check: Check, failed: Observation) {
  if (
    !usesLibrary(check) ||
    failed.ok ||
    failed.exit !== 1 ||
    check.script.length > 16000 ||
    !failed.output.includes(" != expected ") ||
    /Invalid comparison record|AssertionError|Traceback|assertion failed|truncated|capture limit/i.test(
      failed.output,
    )
  )
    return;
  const labels = liveComparisons(failed);
  if (!labels?.length || failed.output.length > 16000) return;
  const flags = flagMismatches(failed);
  // Limit type repairs to standalone literal comparisons. No expression,
  // fixture, cast, other assertion or label may change.
  const allowed = new Map<string, number>();
  if (flags) {
    for (const [index, n] of flags) {
      const label = labels[index];
      if (labels.indexOf(label) !== labels.lastIndexOf(label)) return;
      allowed.set(label, n);
    }
  }
  const exactRepair = (candidate: Check) => {
    if (!flags) return true;
    const remaining = new Map(allowed);
    const lines = check.script.split("\n"),
      next = candidate.script.split("\n");
    if (next.length !== lines.length) return false;
    for (const [i, line] of lines.entries()) {
      if (line === next[i]) continue;
      const m =
        /^\s*compare\(\s*(['"])([^'"\\]+)\1\s*,.+,\s*(true|false)(\s*\)\s*;?\s*)$/i.exec(
          line,
        );
      if (!m || !remaining.has(m[2])) return false;
      const value = remaining.get(m[2])!;
      if (
        Number(m[3].toLowerCase() === "true") !== value ||
        next[i] !== line.slice(0, -m[3].length - m[4].length) + value + m[4]
      )
        return false;
      remaining.delete(m[2]);
    }
    return remaining.size === 0;
  };
  return {
    assertion: false,
    numericFlag: !!flags,
    exactRepair,
    correction:
      (flags
        ? "Inspect the original source for an integer flag returned directly. Only if the approved contract describes the state without requiring a Boolean and the source independently establishes its numeric encoding, replace just the final Boolean literal of each affected compare call with the source-defined integer. Keep all other bytes identical. Never coerce actual values or infer expectations from output. Otherwise retain the failure. "
        : "Diagnose the original comparison failure. Check whether earlier scenarios left data in this fixture. Isolate independent examples in fresh disposable state, keeping shared state for connected journeys. Preserve every comparison and label in order. Never fit expectations to output, filter out unexpected rows, or change the approved behavior. If the original app violates the contract retain the failing assertion. ") +
      failed.output
        .split("\n")
        .filter((l) => l.includes(" != expected "))
        .join("\n")
        .slice(0, 900),
    intact(candidate: Check, fresh: Observation) {
      return (
        candidate.runtime === check.runtime &&
        candidate.script !== check.script &&
        exactRepair(candidate) &&
        candidate.script.length <= 16000 &&
        usesLibrary(candidate) &&
        fresh.ok &&
        fresh.exit === 0 &&
        fresh.output.length <= 16000 &&
        fresh.comparisonsChecked === labels.length &&
        JSON.stringify(liveComparisons(fresh)) === JSON.stringify(labels)
      );
    },
  };
}

// Only a traceback originating in the generated Python assertion is eligible.
// Product exceptions and assertion failures inside dependencies stay blocked.
export function originalAssertion(check: Check, failed: Observation) {
  if (
    check.runtime !== "python" ||
    failed.ok ||
    failed.exit !== 1 ||
    check.script.length > 16000 ||
    failed.output.length > 16000 ||
    /permission denied|capture limit|truncated|AssertionError:/i.test(
      failed.output,
    )
  )
    return;
  const frame =
    /File "<(?:string|verification)>", line (\d+), in [^\n]+\nAssertionError\s*$/.exec(
      failed.output,
    );
  if (
    !frame ||
    !/(?:^|;)\s*assert\b(?!\s+(?:False|None|0)\s*(?:#.*)?$)/.test(
      check.script.split("\n")[Number(frame[1]) - 1] ?? "",
    )
  )
    return;
  const exactRepair = (candidate: Check) =>
    candidate.runtime === "python" &&
    candidate.script !== check.script &&
    candidate.script.length <= 16000 &&
    JSON.stringify(candidate.permissions ?? []) ===
      JSON.stringify(check.permissions ?? []);
  return {
    assertion: true,
    numericFlag: false,
    exactRepair,
    correction:
      (failed.output.match(
        /^Recent ASGI statuses: (?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|OTHER) [1-5]\d\d(?:, (?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|OTHER) [1-5]\d\d){0,11}$/m,
      )?.[0] ?? "") +
      (/^Recent ASGI statuses: .* (404|405)$/m.test(failed.output)
        ? " Check for an incorrect method, mount prefix or path in the fixture against the source. Keep intentional rejection checks."
        : "") +
      " Line " +
      frame[1] +
      " in the generated original check raised AssertionError. Inspect original sources and setup for a provable fixture or actor mistake. Only fix that setup. Retain every assert and compare expression verbatim and in order, keep all connected actions and print actual readings. Never catch failures, change expected data or weaken a check. If an assertion reflects a product defect or the cause is uncertain, keep the failing test.",
    intact(candidate: Check, fresh: Observation) {
      return (
        exactRepair(candidate) &&
        fresh.ok &&
        fresh.exit === 0 &&
        !!fresh.output.trim() &&
        fresh.output.length <= 16000
      );
    },
  };
}

// Executed as a separate parse-only check in the same disposable workspace.
// Neither candidate nor original code is run by this comparison.
export function assertionGuard(before: string, after: string): Check {
  return {
    runtime: "python",
    script: `import ast
def checks(source):
    tree=ast.parse(source)
    assertions=sorted((n for n in ast.walk(tree) if isinstance(n,ast.Assert) or
        isinstance(n,ast.Call) and getattr(n.func,"id",getattr(n.func,"attr",""))=="compare"),
        key=lambda n:(n.lineno,n.col_offset))
    return [ast.dump(n) for n in assertions]
original=checks(${JSON.stringify(before)})
if not original or original!=checks(${JSON.stringify(after)}): raise SystemExit(1)
print("intact")`,
  };
}

// A successful process that opted into compare but emitted zero records
// is distinct from a malformed record or a measured mismatch.
export function missingReporter(check: Check, failed: Observation) {
  return (
    check.runtime === "python" &&
    check.script.length <= 16000 &&
    /^from deliberator_checks import compare\s*$/m.test(check.script) &&
    !failed.ok &&
    failed.exit === 1 &&
    failed.output.startsWith("No valid comparison records. ") &&
    emptyReport(failed)
  );
}

// Strip only standalone reports of an existing name/subscript against a
// literal expectation. The entire remaining AST must be the same.
export function reportingGuard(before: string, after: string): Check {
  return {
    runtime: "python",
    script: `import ast
before=ast.parse(${JSON.stringify(before)})
after=ast.parse(${JSON.stringify(after)})
def measured(n):
    while isinstance(n,ast.Subscript) and isinstance(n.slice,ast.Constant):
        n=n.value
    return isinstance(n,ast.Name)
class Reports(ast.NodeTransformer):
    count=0
    def visit_Expr(self,node):
        c=node.value
        if not (isinstance(c,ast.Call) and getattr(c.func,"id",None)=="compare" and
                len(c.args)==3 and not c.keywords and isinstance(c.args[0],ast.Constant) and
                isinstance(c.args[0].value,str) and measured(c.args[1])):
            return node
        ast.literal_eval(c.args[2])
        self.count+=1
        return None
reports=Reports()
reports.visit(after)
if not 1<=reports.count<=24 or ast.dump(before)!=ast.dump(after): raise SystemExit(1)
print("intact")`,
  };
}
