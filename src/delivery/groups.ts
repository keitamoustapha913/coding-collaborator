import { watched, type Task } from "./graph.ts";
import { suiteReview, suitePeers } from "./review-sharing.ts";
import { handoff } from "./agents.ts";
import type { Agent, Role } from "./agents.ts";
import { exampleKeys } from "./acceptance.ts";
import { requiresSupplement } from "./verification-contract.ts";
import { usage } from "../usage.ts";

// A shared request designs separate checks. Only the local temporary-write
// grant is eligible and every member must independently hold that grant.
function localDesign(t: Task) {
  return (
    t.stage === "verify" &&
    !t.suite &&
    t.permissions?.length === 1 &&
    t.permissions[0] === "workspace-write" &&
    t.approvedPermissions?.includes("workspace-write") &&
    t.readiness?.access?.authorized &&
    !t.readiness.access.pending?.length &&
    !t.readiness.access.missing.length &&
    !t.readiness.missing.length &&
    !t.runnerSettings?.length &&
    !t.verificationIssue &&
    t.tools?.some((k) => k === "node" || k === "python")
  );
}
function designKey(t: Task) {
  return JSON.stringify([
    t.depends,
    t.tools,
    t.permissions ?? [],
    t.approvedPermissions,
    ...(t.permissions?.length
      ? [t.verifyAfter, t.readiness?.access, t.readiness?.pythonPath]
      : []),
  ]);
}

// Do not merge tasks. Share the request only for ready siblings with
// compatible execution contracts and no read/write or write/write races.
function featureBatch(first: Task, ready: Task[], max: number) {
  const group = [first];
  const eligible = (t: Task) =>
    t.origin === "planned" &&
    t.feature === first.feature &&
    t.stage === first.stage &&
    !!t.instructions?.trim() &&
    !!t.acceptance &&
    !t.finding &&
    !t.failedAt &&
    !t.clarification &&
    !t.failures &&
    !t.escalations &&
    (!t.specialistReview || localDesign(t)) &&
    !!t.specialistReview === !!first.specialistReview &&
    !t.manualBrowser &&
    !t.integration &&
    !t.tickets?.length &&
    !t.retryKey &&
    !t.direction &&
    !t.extraChecks?.length &&
    t.depends.length < 2 &&
    !t.services?.length &&
    (!t.permissions?.length || localDesign(t)) &&
    !t.tools?.some(
      (k) => k === "browser" || k.startsWith("env:") || k.startsWith("mcp:"),
    ) &&
    designKey(t) === designKey(first) &&
    (["analyze", "edit"].includes(t.stage)
      ? t.revision === 0 && t.writes.length > 0
      : t.stage === "verify" &&
        t.revision <= 1 &&
        !t.suite &&
        !t.check &&
        !t.tools?.includes("inventory"));
  if (!eligible(first)) return group;
  for (const t of ready) {
    if (group.length >= Math.min(3, max)) break;
    if (
      t === first ||
      !eligible(t) ||
      group.some(
        (x) =>
          x.writes.some((path) => watched(t).includes(path)) ||
          t.writes.some((path) => watched(x).includes(path)),
      )
    )
      continue;
    group.push(t);
  }
  return group;
}

// Reserve one model call for compatible jobs. Each member still passes the
// normal workspace, permission, freshness and review gates independently.
export function groupFor(first: Task, ready: Task[], max = 4) {
  if (first.feature) {
    ready = ready.filter((t) => t.feature === first.feature);
    const suiteDesign = (t: Task) =>
      t.stage === "verify" &&
      !t.check &&
      !t.approvedSupplement &&
      !!t.acceptance?.procedure?.supplement &&
      suitePeers(first, t) &&
      (t.suite?.check.script === first.suite?.check.script ||
        !!first.journeys?.some((j) =>
          t.journeys?.some((x) => x.id === j.id),
        )) &&
      !t.verificationIssue &&
      t.readiness?.access?.authorized &&
      !t.readiness.access.pending?.length &&
      !t.readiness.access.missing.length &&
      !t.readiness.missing.length;
    if (suiteDesign(first)) {
      const overlap = (t: Task) =>
        first.journeys?.filter((j) => t.journeys?.some((x) => x.id === j.id))
          .length ?? 0;
      // Share primary execution independently of authoring. Two dense
      // programs compete for a single generation deadline when pooled.
      const size = (task: Task) =>
        exampleKeys(task.acceptance).filter((key) =>
          requiresSupplement(task.acceptance, key),
        ).length;
      // One example can specify multiple independent journeys. Bound
      // narrative density as well as the number of supplemental bindings.
      const detail = (task: Task) =>
        task.acceptance?.procedure?.supplement?.length ?? 0;
      const firstSize = size(first);
      const peer = ready
        .filter(
          (t) =>
            t !== first &&
            suiteDesign(t) &&
            firstSize + size(t) <= 6 &&
            detail(first) + detail(t) <= 600,
        )
        .sort((a, b) => overlap(b) - overlap(a))[0];
      if (peer && max > 1) return [first, peer];
    }
    const siblings = featureBatch(first, ready, max);
    if (siblings.length > 1) return siblings;
  } else ready = ready.filter((t) => !t.feature);
  if (suiteReview(first) && suitePeers(first, first)) {
    return [
      first,
      ...ready.filter(
        (t) =>
          t !== first &&
          suiteReview(t) &&
          suitePeers(first, t) &&
          t.snapshot === first.snapshot,
      ),
    ].slice(0, Math.min(max, 2));
  }
  const eligible = (t: Task) =>
    t.origin === "planned" &&
    t.standalone &&
    t.instructions?.trim() &&
    t.stage === first.stage &&
    ["edit", "verify", "review"].includes(t.stage) &&
    !t.depends.length &&
    !t.imported?.length &&
    !t.manualBrowser &&
    (!t.finding || (!!t.retryKey && t.retryKey === first.retryKey)) &&
    t.retryKey === first.retryKey &&
    !t.clarification &&
    !t.failedAt &&
    (!t.failures || (t.failures === 1 && !!t.retryKey && t.stage !== "edit")) &&
    !t.escalations &&
    !t.analysis &&
    !t.reason &&
    !t.permissions?.length &&
    !t.services?.length &&
    t.writes.length === 1 &&
    t.reads.every((path) => path === t.writes[0]) &&
    t.tools?.length === 1 &&
    ["node", "python"].includes(t.tools[0]) &&
    t.tools[0] === first.tools?.[0] &&
    (t.stage !== "verify" || !t.check) &&
    t.revision === (t.stage === "edit" ? 0 : 1);
  const group = [first];
  if (!eligible(first)) return group;
  let bytes = JSON.stringify(first).length;
  for (const t of ready) {
    if (group.length >= Math.min(max, 6)) break;
    if (!eligible(t) || group.some((x) => x.writes[0] === t.writes[0]))
      continue;
    const size = JSON.stringify(t).length;
    if (bytes + size > 32000) continue;
    group.push(t);
    bytes += size;
  }
  return group;
}

// A member can leave before requesting the model (e.g. stale inputs).
// Release the remaining callers even when a sibling cannot participate.
export function rendezvous(group: Task[], ask: Agent, signal: AbortSignal) {
  const pending = new Set(group.map((t) => t.id));
  const entries = new Map<
    string,
    {
      role: Role;
      data: object;
      reply: ReturnType<typeof Promise.withResolvers<any>>;
    }
  >();
  async function arrive(id: string) {
    if (!pending.delete(id) || pending.size || !entries.size) return;
    const ids = [...entries.keys()];
    const first = entries.get(ids[0])!;
    try {
      signal.throwIfAborted();
      const scope = usage.getStore();
      // Source and linked evidence sizes are only known at the rendezvous.
      // Split oversized requests rather than clipping any task's proof.
      if (
        ids.length > 1 &&
        (group[0].feature || (first.role === "reviewer" && group[0].suite))
      ) {
        const jobs = [...entries.values()].map((x) => x.data);
        const bytes = Buffer.byteLength(JSON.stringify(handoff({ jobs })));
        // Compare against what two independent reviewers would actually
        // receive after compaction. Only spend extra context on substantial
        // exact sharing. Never combine two already oversized reviews.
        const separate = jobs.map((job) =>
          Buffer.byteLength(JSON.stringify(handoff(job))),
        );
        const total = separate.reduce((a, b) => a + b, 0);
        const beneficial =
          bytes <= 56000
            ? bytes < total * 0.9
            : jobs.length === 2 &&
              bytes <= 80000 &&
              separate.every((size) => size <= 56000) &&
              bytes <= total * 0.8;
        const largeSharedVerification =
          first.role === "verifier" &&
          !!group[0].feature &&
          group.length === 2 &&
          group.every((t) => suitePeers(group[0], t)) &&
          jobs.every((j: any) => j.supplementFor && !j.repairTemplate) &&
          beneficial;
        if (
          [...entries.values()].some((e) => e.role !== first.role) ||
          (first.role === "reviewer" && group[0].suite
            ? !beneficial
            : bytes > 56000 && !largeSharedVerification) ||
          (localDesign(group[0]) &&
            (!beneficial || first.role !== "verifier")) ||
          new Set(jobs.map((j: any) => !!j.evidenceOnly)).size > 1 ||
          jobs.some((j: any) => j.incremental || j.proof || j.specialistReview)
        ) {
          await Promise.all(
            [...entries].map(async ([key, x]) => {
              try {
                x.reply.resolve(
                  await usage.run(
                    { ...scope!, task: key, revision: group[0].revision },
                    () => ask(x.role, x.data, signal),
                  ),
                );
              } catch (error) {
                x.reply.reject(error);
              }
            }),
          );
          return;
        }
      }
      const results = await usage.run(
        { ...scope!, task: ids.join(", "), revision: group[0].revision },
        () =>
          ask(
            first.role,
            ids.length === 1
              ? first.data
              : { jobs: [...entries.values()].map((x) => x.data) },
            signal,
          ),
      );
      for (const [key, x] of entries) {
        const value = ids.length === 1 ? results : results?.[key];
        if (!value) x.reply.reject(Error("Missing result for " + key));
        else x.reply.resolve(value);
      }
    } catch (e) {
      for (const x of entries.values()) x.reply.reject(e);
    }
  }
  return {
    leave: arrive,
    call(id: string, role: Role, data: object) {
      // A clarification or corrective request after the first rendezvous
      // belongs to that task alone. Siblings have already been released.
      if (!pending.has(id)) return ask(role, data, signal);
      const reply = Promise.withResolvers<any>();
      entries.set(id, { role, data, reply });
      void arrive(id);
      return reply.promise;
    },
  };
}
