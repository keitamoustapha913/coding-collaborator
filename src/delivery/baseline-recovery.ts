import type { Check, Observation } from "./workspace.ts";
import { liveComparisons, usesLibrary } from "./check-library.ts";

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
  return {
    correction:
      "Diagnose the original comparison failure. Check whether earlier scenarios left data in this fixture. Isolate independent examples in fresh disposable state, keeping shared state for connected journeys. Preserve every comparison and label in order. Never fit expectations to output, filter out unexpected rows, or change the approved behavior. If the original app violates the contract retain the failing assertion. " +
      failed.output
        .split("\n")
        .filter((l) => l.includes(" != expected "))
        .join("\n")
        .slice(0, 900),
    intact(candidate: Check, fresh: Observation) {
      return (
        candidate.runtime === check.runtime &&
        candidate.script !== check.script &&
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
