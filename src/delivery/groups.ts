import type { Task } from "./graph.ts";
import { suiteReview, suitePeers } from "./review-sharing.ts";
import { handoff } from "./agents.ts";
import type { Agent, Role } from "./agents.ts";
import { usage } from "../usage.ts";

// Reserve one model call for compatible jobs. Each member still passes the
// normal workspace, permission, freshness and review gates independently.
export function groupFor(first: Task, ready: Task[], max = 4) {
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
      if (ids.length > 1 && first.role === "reviewer" && group[0].suite) {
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
        if (
          !beneficial ||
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
      const reply = Promise.withResolvers<any>();
      entries.set(id, { role, data, reply });
      void arrive(id);
      return reply.promise;
    },
  };
}
