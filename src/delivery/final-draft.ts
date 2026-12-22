import type { Project, Task } from "./graph.ts";
import { fingerprint, localSuite } from "./suite-runner.ts";
import { hash, type Check } from "./workspace.ts";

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
        t.services?.length ||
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

// Verdicts and optional coaching evolve during review. All actual inputs to
// the approved test contract, including original comparisons, must still match.
export function draftStamp(
  root: string,
  p: Project,
  t: Task,
  replay: string[],
  preEdit: unknown,
) {
  const files = fingerprint(root);
  if (!files) return;
  return hash(
    JSON.stringify([
      files,
      p.items,
      p.rules,
      p.notes,
      p.inventoryHash,
      preEdit,
      t.readiness,
      t.journeys,
      replay,
      p.tasks.map((x) => [
        x.id,
        x.origin,
        x.revision,
        x.depends,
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
  async take(current: () => string | undefined) {
    const value = await this.operation;
    this.operation = undefined;
    if (value?.script && this.key && this.key === current()) return value;
  }
  async close() {
    this.controller.abort();
    await this.operation;
  }
}
