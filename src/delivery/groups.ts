import type { Task } from "./graph.ts";
import type { Agent, Role } from "./agents.ts";
import { usage } from "../usage.ts";

// Reserve one model call for compatible jobs. Each member still passes the
// normal workspace, permission, freshness and review gates independently.
export function groupFor(first: Task, ready: Task[], max = 4) {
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
