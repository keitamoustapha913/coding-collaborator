import { hash } from "./workspace.ts";
import type { Task } from "./graph.ts";

// The analyst sees an inventory before the planner has selected a runner.
// A reviewer can challenge a local setting only for the named assignments.
// Do not store source excerpts or any values in the resulting plan.
export type RunnerSetting = {
  tasks: string[];
  service: string;
  setting: string;
  path: string;
  anchor: string;
};

export function reconcileSettings(
  tasks: Task[],
  sources: { path: string; content: string | null }[],
  claims: RunnerSetting[],
) {
  const resolved: (Omit<RunnerSetting, "anchor"> & {
    line: number;
    digest: string;
  })[] = [];
  for (const claim of claims.slice(0, 32)) {
    const { service, setting, path, anchor } = claim;
    if (
      !/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(setting) ||
      !anchor?.trim() ||
      anchor.length > 300 ||
      anchor.includes("\n")
    )
      continue;
    const body = sources.find((s) => s.path === path)?.content;
    const index = body?.indexOf(anchor) ?? -1;
    if (
      tasks.some((t) => t.writes.includes(path)) ||
      !body ||
      index < 0 ||
      index !== body.lastIndexOf(anchor) ||
      anchor.trim() === setting
    )
      continue;
    const line = body.slice(0, index).split("\n").length;
    if (!new RegExp("\\b" + setting + "\\b").test(anchor)) continue;
    const ids: string[] = [];
    for (const t of tasks) {
      if (
        !claim.tasks.includes(t.id) ||
        t.manualBrowser ||
        t.tools?.includes("env:" + setting) ||
        !t.readiness?.services?.some(
          (s) => s.name === service && s.missing.includes(setting),
        ) ||
        t.services?.some(
          (s) =>
            s.credentials.includes(setting) ||
            (s.remote && s.settings.includes(setting)),
        )
      )
        continue;
      const local = t.services?.find(
        (s) => s.name === service && !s.remote && s.settings.includes(setting),
      );
      if (!local) continue;
      local.settings = local.settings.filter((k) => k !== setting);
      if (!local.settings.length && !local.credentials.length)
        t.services = t.services?.filter((s) => s !== local);
      ids.push(t.id);
    }
    if (ids.length)
      resolved.push({
        service,
        setting,
        path,
        line,
        digest: hash(body),
        tasks: ids,
      });
  }
  return resolved;
}
