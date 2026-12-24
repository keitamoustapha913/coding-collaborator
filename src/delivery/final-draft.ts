import type { Project, Task } from "./graph.ts";
import { fingerprint, localSuite } from "./suite-runner.ts";
import { verificationScriptLimit, hash, type Check } from "./workspace.ts";

// This is a draft of code only. No prerequisite verdict, observation or
// permission can be supplied by a draft. Use once, in this run only.
export function draftCandidate(p: Project) {
  if (p.mode !== "autonomous" || p.status !== "running" || p.reviewIssue)
    return;
  const final = p.tasks.find((t) => t.origin === "integration");
  if (
    !final ||
    final.stage !== "verify" ||
    final.writes.length ||
    final.finding ||
    final.check ||
    final.verificationIssue ||
    final.suite?.check.runtime !== "command" ||
    !final.suite.isolated ||
    !final.acceptance?.procedure?.supplement ||
    final.acceptance.procedure.repeatFrom ||
    !final.approvedPermissions?.includes("workspace-write") ||
    !localSuite(final) ||
    !final.tools?.some((k) =>
      ["node", "python", "cmd:node", "cmd:python3"].includes(k),
    ) ||
    p.evidence.some((e) => e.id === final.id)
  )
    return;
  const others = p.tasks.filter((t) => t !== final);
  if (
    !others.some((t) => t.changes?.length) ||
    !others.some((t) => t.stage !== "done") ||
    p.tasks.some(
      (t) =>
        // A completed or isolated local dependency does not run
        // while drafting. Keep secret-bearing and remote plans excluded.
        (t.services?.length &&
          (t === final ||
            !(
              (t.suite?.isolated && localSuite(t)) ||
              (t.stage === "done" &&
                t.readiness?.access?.authorized &&
                !t.readiness.missing.length &&
                t.services.every(
                  (s) =>
                    !s.remote && !s.credentials.length && !s.settings.length,
                ) &&
                t.tools?.every((k) => /^(?:node$|python$|py:|pyroot:)/.test(k)))
            ))) ||
        t.runnerSettings?.length ||
        t.manualBrowser ||
        t.permissions?.includes("external-network"),
    ) ||
    others.some(
      (t) =>
        t.origin !== "planned" ||
        !final.depends.includes(t.id) ||
        !(
          ["verify", "review", "done"].includes(t.stage) ||
          (t.stage === "analyze" && !t.writes.length && !t.finding)
        ),
    )
  )
    return;
  return final;
}

// A spare drafting slot may prepare a read-only dependent's first local
// check. It cannot change the graph or make that task eligible for execution.
export function dependentCandidates(p: Project) {
  if (!draftCandidate(p)) return [];
  return p.tasks.filter(
    (t) =>
      t.origin === "planned" &&
      ["analyze", "verify"].includes(t.stage) &&
      !t.writes.length &&
      !t.services?.length &&
      !t.finding &&
      !t.check &&
      !t.verificationIssue &&
      (t.depends.some((id) =>
        p.tasks.some((x) => x.id === id && x.stage !== "done"),
      ) ||
        // An unassigned no-edit task can still be queued at procedure
        // selection while every foreground worker is busy. Draft only.
        t.verifyAfter?.some((id) =>
          p.tasks.some(
            (x) => x.id === id && ["verify", "review"].includes(x.stage),
          ),
        )) &&
      t.suite?.isolated &&
      t.suite.check.runtime === "command" &&
      localSuite(t) &&
      t.acceptance?.procedure?.supplement &&
      !t.acceptance.procedure.repeatFrom &&
      !t.approvedSupplement &&
      t.approvedPermissions?.includes("workspace-write") &&
      t.tools?.some((k) =>
        ["node", "python", "cmd:node", "cmd:python3"].includes(k),
      ) &&
      !p.evidence.some((e) => e.id === t.id),
  );
}

// Before dependency approval we rank original records by the declared
// dependencies. A linked review can later prioritize a cited ID. Only
// this outer list of unique records is unordered. Never sort journey
// steps, observations within a record, replay IDs or case bindings.
function originalRecords(value: unknown) {
  if (
    !value ||
    typeof value !== "object" ||
    !("observed" in value) ||
    !Array.isArray(value.observed)
  )
    return value;
  const records = value.observed;
  if (
    records.some((x) => typeof x?.id !== "string" || !x.id) ||
    new Set(records.map((x) => x.id)).size !== records.length
  )
    return value;
  return {
    ...value,
    observed: [...records].sort((a, b) =>
      a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
    ),
  };
}

// Verdicts and optional coaching evolve during review. All actual inputs to
// the approved test contract, including original comparisons, must still match.
export function draftStamp(
  root: string,
  p: Project,
  t: Task,
  replay: string[],
  preEdit: unknown,
  files = fingerprint(root),
) {
  if (!files) return;
  return hash(
    JSON.stringify([
      files,
      t.id,
      p.contract,
      p.items,
      p.rules,
      p.notes,
      p.inventoryHash,
      originalRecords(preEdit),
      t.readiness,
      t.journeys,
      replay,
      p.tasks.map((x) => [
        x.id,
        x.origin,
        x.revision,
        x.depends,
        x.verifyAfter,
        x.reads,
        x.writes,
        x.action,
        x.expected,
        x.instructions,
        x.acceptance,
        x.tools,
        x.permissions,
        x.approvedPermissions,
        x.suite,
        x.runnerSettings,
        x.services,
        x.clarification,
        x.changes,
      ]),
    ]),
  );
}

export class FinalDraft {
  private operation?: Promise<Check | undefined>;
  private controller = new AbortController();
  started = false;
  busy = false;
  private key?: string;
  start(
    signal: AbortSignal,
    prepare: (
      stop: AbortSignal,
    ) => Promise<{ key: string; check: Check } | undefined>,
  ) {
    if (this.started) return;
    this.started = this.busy = true;
    this.operation = prepare(AbortSignal.any([signal, this.controller.signal]))
      .then((result) => {
        this.key = result?.key;
        return result?.check;
      })
      .catch(() => undefined)
      .finally(() => {
        this.busy = false;
      });
  }
  // Record only synchronous controller edits between two complete stamps.
  // Never authorize an old draft on a changed workspace by stamp alone.
  private transitions: { before: string; after: string; paths: string[] }[] =
    [];
  recordEdit(
    before: string | undefined,
    after: string | undefined,
    paths: string[],
  ) {
    if (before && after && before !== after && paths.length)
      this.transitions.push({ before, after, paths: [...paths] });
  }
  async take(
    current: () => string | undefined,
    reassess?: (candidate: Check, paths: string[]) => Promise<boolean>,
  ) {
    const value = await this.operation;
    this.operation = undefined;
    if (!value?.script || !this.key || this.controller.signal.aborted) return;
    const target = current();
    if (this.key === target) return value;
    if (
      !target ||
      !reassess ||
      !this.transitions.length ||
      !value.caseIds?.length ||
      !["node", "python"].includes(value.runtime) ||
      value.script.length > verificationScriptLimit
    )
      return;
    let key = this.key;
    const paths = new Set<string>();
    for (const edit of this.transitions) {
      if (edit.before !== key) return;
      key = edit.after;
      for (const path of edit.paths) paths.add(path);
    }
    if (
      key === target &&
      (await reassess(structuredClone(value), [...paths])) &&
      !this.controller.signal.aborted &&
      current() === target
    )
      return value;
  }
  async close() {
    this.controller.abort();
    await this.operation;
  }
}

// A missing coverage location is a draft construction error, not a
// permission, tool or product failure. Never retry arbitrary exceptions.
export async function prepareFinal<T>(
  prepare: (missing?: string[]) => Promise<T>,
  eligible: () => boolean,
  report: (message: string) => void,
) {
  try {
    return await prepare();
  } catch (error) {
    const match =
      error instanceof Error &&
      /^Missing or invalid verification locations: ([a-zA-Z]+\d*(?:, [a-zA-Z]+\d*)*)$/.exec(
        error.message,
      );
    if (!match || !eligible()) throw error;
    const keys = match[1].split(", ");
    report(
      "Redrafting missing verification links · " + keys.slice(0, 12).join(", "),
    );
    return prepare(keys);
  }
}
