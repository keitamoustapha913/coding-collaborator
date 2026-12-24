import { caseLayout } from "./case-layout.ts";
import {
  verificationScriptLimit,
  hash,
  type Check,
  type Observation,
} from "./workspace.ts";

// Keep a single editable source for literal repairs. The controller creates
// the separators and checks their identity again after every repair.
export const scenarioLimit = 12;
const token = "__DELIBERATOR_CASE__";
export function packCases(
  check: Check,
  rows: { id: string; body: string }[],
  expected?: string[],
) {
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > (expected?.length ?? scenarioLimit) ||
    !["node", "python"].includes(check.runtime) ||
    typeof check.script !== "string" ||
    check.script.includes(token)
  )
    throw Error(
      "Provide independent Python or Node cases with a common setup.",
    );
  const ids = rows.map((r) => r.id);
  if (
    new Set(ids).size !== ids.length ||
    rows.some(
      (r) =>
        typeof r.id !== "string" ||
        !/^[-.a-zA-Z0-9_]{1,100}$/.test(r.id) ||
        !r.body?.trim() ||
        r.body.includes(token),
    ) ||
    (expected &&
      (ids.length !== expected.length ||
        expected.some((id) => !ids.includes(id))))
  )
    throw Error(
      "Supply every independent case once with an exact ID and nonempty body.",
    );
  const comment = check.runtime === "python" ? "#" : "//";
  const script =
    check.script +
    rows
      .map((r) => "\n" + comment + " " + token + " " + r.id + "\n" + r.body)
      .join("");
  if (script.length > verificationScriptLimit)
    throw Error(
      "Keep the shared setup and cases within " +
        verificationScriptLimit +
        " characters.",
    );
  return { ...check, script, caseIds: ids };
}
export function splitCases(check: Check) {
  const { caseIds, ...base } = check;
  if (!caseIds) return;
  const pieces = check.script.split(
    /\n(?:#|\/\/) __DELIBERATOR_CASE__ ([-.a-zA-Z0-9_]+)\n/,
  );
  if (
    !caseIds.length ||
    pieces.length !== 1 + caseIds.length * 2 ||
    pieces.some((x) => x.includes(token))
  )
    throw Error("Keep all independent case boundaries intact.");
  return caseIds.map((id, i) => {
    const body = pieces[2 * i + 2];
    if (pieces[2 * i + 1] !== id || !body.trim())
      throw Error("Do not remove, reorder or rename an independent case.");
    const last =
      body.trimStart().split(/\r?\n/, 1)[0].trimEnd() ===
      (check.runtime === "python" ? "#" : "//") + " @after-others";
    return {
      id,
      ...(last ? { last: true } : {}),
      check: { ...base, script: pieces[0] + "\n" + body },
    };
  });
}

// Cache only successful siblings of a failed check for a single task in
// this run. A change to common setup invalidates every case. FINAL always
// receives a fresh executor without a cache key.
export function isolatedRunner() {
  const pending = new Map<string, Map<string, Observation>>();
  return async (
    script: Check,
    run: (part: Check) => Promise<Observation>,
    signal: AbortSignal,
    key?: string,
    slots = 1,
    notify?: (message: string) => void,
    timing = "",
  ): Promise<Observation> => {
    const cases = splitCases(script);
    if (!cases) return run(script);
    const layout = caseLayout(script);
    if (layout) throw Error(layout.issue);
    // Case IDs and source boundaries stay stable during literal repairs.
    // Complete ordinary cases including serial launch retries before
    // starting the ordered tail. Neither phase may reuse a previous run.
    // A partially marked tail must not reorder a procedure that explicitly
    // calls for the entire journey in sequence. Never cache its siblings.
    if (
      (/\bin (?:strict )?(?:journey|declaration) order\b/i.test(timing) ||
        timing.split(/[.;!?\n]/).some((sentence) => {
          const verb = sentence.search(/\b(?:exercise|run|execute|replay)\b/i);
          return (
            verb >= 0 &&
            /\bin (?:strict )?order\s*$/i.test(sentence) &&
            (sentence.slice(verb).match(/\bR-\d+\b/gi)?.length ?? 0) >= 2
          );
        })) &&
      !/\b(?:not|except|unless|parallel|concurrent(?:ly)?)\b/i.test(timing)
    ) {
      for (const c of cases) c.last = true;
      notify?.(
        "Running in approved journey order · " +
          cases.map((c) => c.id).join(", "),
      );
    }
    const ordered = cases.some((c) => c.last);
    if (ordered) cases.sort((a, b) => Number(!!a.last) - Number(!!b.last));
    const parallelCount = cases.filter((c) => !c.last).length;
    const previous = key && !ordered ? pending.get(key) : undefined;
    if (key) pending.delete(key);
    const successes = new Map<string, Observation>(),
      logs: string[] = [];
    let comparisonsChecked = 0;
    let failed: Observation | undefined;
    const failedCases: string[] = [];
    const proofs = new Map<string, string>();
    const storage = {
      newScratchSQLiteFiles: 0,
      absentBeforeControllerCleanup: 0,
    };
    // A key reserves retry storage. Only actual retained results force serial execution.
    // Only independent, fresh cases can overlap. Keep evidence, error
    // precedence and proof hashes in declaration order regardless of timing.
    const width =
      previous || !Number.isInteger(slots)
        ? 1
        : Math.max(1, Math.min(3, slots, cases.length));
    const results: Observation[] = [];
    if (width > 1) {
      let next = 0,
        stopped = false;
      // Each child owns a scratch directory. Workspace scans must see
      // the same directory set as a serial run, including ignored entries.
      const scans = cases.map(({ check }) =>
        /\b(?:walk|fwalk|glob|globSync|iglob|rglob|scandir|listdir|iterdir|readdir|readdirSync|opendir|opendirSync)\s*\(|\bgit\b[^\n]{0,40}\b(?:ls-files|status|diff)\b/.test(
          check.script,
        ),
      );
      let end = 0;
      async function worker() {
        try {
          while (!stopped && next < end) {
            signal.throwIfAborted();
            const i = next++;
            results[i] = await run(cases![i].check);
          }
        } catch (error) {
          stopped = true;
          throw error;
        }
      }
      while (next < parallelCount) {
        end = next + 1;
        if (!scans[next]) while (end < parallelCount && !scans[end]) end++;
        const workers = await Promise.allSettled(
          Array.from({ length: Math.min(width, end - next) }, worker),
        );
        for (const result of workers)
          if (result.status === "rejected") throw result.reason;
      }
    }
    for (const [index, { id, check }] of cases.entries()) {
      signal.throwIfAborted();
      // A sibling's binding is metadata, not part of this executable.
      // Keep every local binding, setup byte, runtime and permission.
      const own =
        check.bindings &&
        Object.entries(check.bindings)
          .filter(
            ([, target]) =>
              !target.startsWith("case:") || target === "case:" + id,
          )
          .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0));
      const stamp = hash(JSON.stringify([id, { ...check, bindings: own }]));
      const saved = previous?.get(stamp);
      let o =
        saved ??
        (width > 1 && index < parallelCount
          ? results[index]
          : await run(check));
      // All parallel children have drained. A launch failure has no
      // product evidence. Repeat once in serial under the identical grant.
      if (
        !o.ok &&
        ((o.exit === 1 && o.launchFailure === "missing-remount") ||
          (o.exit === null && o.launchFailure === "scratch-probe"))
      ) {
        signal.throwIfAborted();
        notify?.(
          "Retrying " +
            id +
            (o.launchFailure === "scratch-probe"
              ? " alone after a temporary workspace probe failed"
              : " alone after a Codex mount startup failure"),
        );
        o = await run(check);
      }
      signal.throwIfAborted();
      const ok = o.ok && o.exit === 0 && !!o.output.trim();
      if (ok) {
        successes.set(stamp, o);
        if (!saved && o.storage) {
          storage.newScratchSQLiteFiles += o.storage.newScratchSQLiteFiles;
          storage.absentBeforeControllerCleanup +=
            o.storage.absentBeforeControllerCleanup;
        }
        // Bind the executable case (including shared setup) to real output.
        // A retained result from a failed sibling cannot earn new credit.
        if (!saved && script.bindings)
          proofs.set(
            id,
            hash(
              JSON.stringify([
                stamp,
                o.output,
                o.comparisonsChecked,
                o.storage,
              ]),
            ),
          );
        comparisonsChecked += o.comparisonsChecked ?? 0;
      } else {
        failed ??= o;
        failedCases.push(id);
      }
      logs.push(
        "Case " +
          id +
          (saved
            ? " (retained from the same revision)"
            : ok
              ? ""
              : " (failed)") +
          "\n" +
          o.output,
      );
    }
    const output = logs.join("\n");
    if (Buffer.byteLength(output) > 65536) {
      // The assembled record cannot earn credit. Preserve bounded hints
      // for diagnosis without admitting partial observations to the cache.
      const diagnostics = logs.slice(0, scenarioLimit).map((log, i) => {
        const id = cases[i].id;
        const size = Buffer.byteLength(log);
        if (!failedCases.includes(id)) return id + " · " + size + " bytes";
        const error = log.match(
          /^.{0,60}(?:Error:|Exception:|timed out|failed assertion).{0,240}/im,
        )?.[0];
        return (
          id + " failed · " + size + " bytes · " + (error ?? log.slice(0, 280))
        );
      });
      return {
        ok: false,
        exit: 1,
        output:
          "Combined observations exceed the capture limit. Report compact per-case observations and preserve errors. Rerun all checks. Diagnostic excerpts only:\n" +
          diagnostics.join("\n"),
      };
    }
    if (key && !ordered && failed && successes.size)
      pending.set(key, successes);
    return {
      ok: !failed,
      ...(!failed && storage.newScratchSQLiteFiles ? { storage } : {}),
      ...(!failed && proofs.size
        ? { caseProofs: Object.fromEntries(proofs) }
        : {}),
      ...(failedCases.length ? { failedCases } : {}),
      exit: failed ? failed.exit : 0,
      output,
      ...(!failed && comparisonsChecked ? { comparisonsChecked } : {}),
    };
  };
}

// A reviewer may request a serial permutation of FINAL's independent
// bodies. Keep each ID, binding, setup and executable body intact.
export function orderedFinal(check: Check, order: unknown): Check | undefined {
  const ids = check.caseIds;
  if (
    !ids ||
    ids.length < 2 ||
    !Array.isArray(order) ||
    order.length !== ids.length ||
    new Set(order).size !== ids.length ||
    !order.every((id) => ids.includes(id))
  )
    return;
  const parts = splitCases(check)!;
  const prefix = check.script.split(/\n(?:#|\/\/) __DELIBERATOR_CASE__ /, 1)[0];
  const marker = (check.runtime === "python" ? "#" : "//") + " @after-others\n";
  const rows = order.map((id) => {
    const part = parts.find((x) => x.id === id)!;
    const body = part.check.script.slice(prefix.length + 1);
    return { id, body: part.last ? body : marker + body };
  });
  if (
    check.script.length + parts.filter((x) => !x.last).length * marker.length >
    verificationScriptLimit
  )
    return;
  return packCases({ ...check, script: prefix }, rows);
}
