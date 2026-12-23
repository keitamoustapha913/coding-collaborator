import { hash, type Check, type Observation } from "./workspace.ts";
import type { Task } from "./graph.ts";
import type { readings } from "../usage.ts";

// A run-local cache shares only verified check-writing failures. No product
// verdicts, edit anchors, permissions or test results are transferable.
export class Diagnoses {
  private pending = new Map<string, Promise<any>>();
  async get(
    key: string | undefined,
    request: () => Promise<any>,
    reused: () => void,
  ) {
    if (!key) return request();
    const prior = this.pending.get(key);
    if (prior) {
      const result = await prior.catch(() => undefined);
      if (reusable(result)) {
        reused();
        return result;
      }
      return request();
    }
    const job = request();
    this.pending.set(key, job);
    try {
      const result = await job;
      if (!reusable(result)) this.pending.delete(key);
      return result;
    } catch (error) {
      this.pending.delete(key);
      throw error;
    }
  }
}
function reusable(r: any) {
  return (
    r?.failure === "verification" &&
    r.approved === false &&
    !r.uncertain &&
    r.reason?.trim() &&
    r.correction?.trim()
  );
}
export function checkKey(t: Task, check: Check, observed: Observation) {
  if (
    !t.standalone ||
    t.failures ||
    t.escalations ||
    t.services?.length ||
    t.permissions?.length ||
    t.depends.length ||
    t.writes.length !== 1 ||
    !["node", "python"].includes(check.runtime) ||
    !observed.exit
  )
    return;
  // Group only known harness errors with identical messages and scripts.
  // An assertion failure may indicate a different product bug in each file.
  const line = observed.output
    .split("\n")
    .find((x) =>
      /^(?:SyntaxError|IndentationError|TabError|ReferenceError|NameError): /.test(
        x,
      ),
    );
  if (!line) return;
  const normalized = (s: string) =>
    s.replaceAll(t.writes[0], "<target>").replaceAll(t.id, "<task>");
  return hash(
    JSON.stringify([
      check.runtime,
      normalized(check.script),
      normalized(line),
      observed.exit,
    ]),
  );
}
export function costMonitor(report: (msg: string) => void) {
  let count = 0;
  const repeats = new Map<string, number>();
  const warned = new Set<string>();
  return (rows: ReturnType<typeof readings>, final = false) => {
    const current = rows.slice(count);
    count = rows.length;
    for (const r of current) {
      if (!r.task) continue;
      const key = r.task + " · " + r.role;
      const n = (repeats.get(key) ?? 0) + 1;
      repeats.set(key, n);
      if (n === 3 && !warned.has(key)) {
        warned.add(key);
        const matches = rows.filter(
          (x) => x.task === r.task && x.role === r.role,
        );
        report(
          "Repeated work · " +
            key +
            " · " +
            matches.reduce((n, x) => n + (x.tokens?.totalTokens ?? 0), 0) +
            " tokens · estimated $" +
            matches.reduce((n, x) => n + (x.estimatedUSD ?? 0), 0).toFixed(4) +
            " for " +
            matches.filter((x) => x.estimatedUSD !== undefined).length +
            "/" +
            matches.length +
            " calls",
        );
      }
    }
    if (!final && !current.length) return;
    const dollars = rows.reduce((s, r) => s + (r.estimatedUSD ?? 0), 0);
    const covered = rows.filter((r) => r.estimatedUSD !== undefined).length;
    const tokens = rows.reduce((s, r) => s + (r.tokens?.totalTokens ?? 0), 0);
    const summary =
      tokens +
      " tokens · estimated $" +
      dollars.toFixed(4) +
      " · " +
      covered +
      "/" +
      rows.length +
      " calls priced";
    if (final && rows.length) report("Session usage · " + summary);
    return summary;
  };
}

// A completed request is evidence of pressure only when the scheduler is
// about to repeat the same work. Never interrupt a first pass or skip a gate.
export function retryAlert(t: Task, rows: ReturnType<typeof readings>) {
  const role =
    t.stage === "analyze"
      ? "analyst"
      : t.stage === "edit"
        ? "implementer"
        : t.stage === "verify" && !t.check
          ? t.tools?.includes("browser")
            ? "browserVerifier"
            : "verifier"
          : undefined;
  if (
    !role ||
    t.waitingManual ||
    t.manualBrowser ||
    t.retryKey === "coverage-format"
  )
    return;
  rows = rows.slice(
    rows.findLastIndex((r) => r.role === "planReview" && !r.task) + 1,
  );
  // An early script can already be waiting to be consumed, including
  // after resuming a project. It is not a failed execution attempt.
  // Keep failed or compacted drafts visible and bill all drafts normally.
  rows = rows.filter(
    (r) =>
      !r.task?.startsWith("baseline ") &&
      !(
        r.role === "verifier" &&
        r.ok &&
        !r.compactions &&
        r.handoff?.includes("draftOnly")
      ),
  );
  const own = rows.filter((r) => r.task?.split(", ").includes(t.id));
  const attempts = own
    .slice(own.findLastIndex((r) => r.role === "manager") + 1)
    .filter(
      (r) =>
        r.role === role &&
        (r.revision === t.revision ||
          (role === "implementer" &&
            t.failures >= 2 &&
            r.revision !== undefined &&
            r.revision >= t.revision - t.failures &&
            r.revision < t.revision)),
    );
  const last = attempts.at(-1);
  if (!last) return;
  const peers = rows
    .filter(
      (r) =>
        r.role === role &&
        r.ok &&
        r.task &&
        r.task !== last.task &&
        r.model === last.model &&
        !r.compactions &&
        r.ms > 0 &&
        r.bytes >= last.bytes / 2 &&
        r.bytes <= last.bytes * 2,
    )
    .map((r) => r.ms)
    .sort((a, b) => a - b);
  const slow =
    last.ms >=
    (peers.length >= 3
      ? Math.max(45000, 3 * peers[Math.floor(peers.length / 2)])
      : 120000);
  const cause = last.compactions
    ? "context compaction"
    : slow
      ? "slow retry"
      : attempts.length >= 2
        ? "repeated requests"
        : undefined;
  if (!cause) return;
  return {
    role,
    cause,
    revision: t.revision,
    calls: attempts.length,
    elapsedMs: attempts.reduce((n, r) => n + r.ms, 0),
    tokens: attempts.reduce((n, r) => n + (r.tokens?.totalTokens ?? 0), 0),
    shared: attempts.some((r) => r.task?.includes(", ")),
  };
}

export function displayMismatch(observed: Observation) {
  if (!observed.combinedFailure || observed.ok || observed.exit !== 1)
    return false;
  const last = observed.output.split("\n").at(-1)!;
  const values =
    / → ("(?:[^"\\]|\\.)*") expected ("(?:[^"\\]|\\.)*")(?: \(preceding display .+\))?$/.exec(
      last,
    );
  return !!values && values[1] !== values[2];
}

// Manager requests delimit dispatch windows, but they must not erase the cost
// of earlier attempts on the same files from the manager's own view.
export function repeatedWork(t: Task, rows: ReturnType<typeof readings>) {
  const groups = new Map<string, typeof rows>();
  for (const r of rows.slice(
    rows.findLastIndex((r) => r.role === "planReview" && !r.task) + 1,
  )) {
    if (
      r.revision !== t.revision ||
      r.task?.startsWith("baseline ") ||
      r.role === "manager" ||
      !r.task?.split(", ").includes(t.id)
    )
      continue;
    if (!groups.has(r.role)) groups.set(r.role, []);
    groups.get(r.role)!.push(r);
  }
  return [...groups]
    .filter(([, calls]) => calls.length > 1)
    .map(([role, calls]) => ({
      role,
      calls: calls.length,
      elapsedMs: calls.reduce((n, r) => n + r.ms, 0),
      tokens: calls.reduce((n, r) => n + (r.tokens?.totalTokens ?? 0), 0),
      shared: calls.some((r) => r.task?.includes(", ")),
    }));
}
