import { readings, usageSummary } from "../usage.ts";
import { watched, type Project, type Task } from "./graph.ts";
import { signature, content } from "./workspace.ts";
import { knowledgeFor } from "./knowledge.ts";
import type { Store } from "../store.ts";

type Rows = ReturnType<typeof readings>;
export function componentMap(p: Project) {
  return p.tasks.map((t) => ({
    id: t.id,
    requirement: t.requirement,
    stage: t.stage,
    files: watched(t),
    inputs: t.depends,
    outputs: t.writes,
    action: t.action,
    expected: t.expected,
    contract: t.integration,
    decisions: p.rules?.filter((r) => r.tasks.includes(t.id)),
    revision: t.revision,
    verified:
      t.stage === "done" &&
      t.lesson?.snapshot === t.snapshot &&
      t.lesson?.revision === t.revision
        ? t.lesson
        : undefined,
  }));
}
export function integrationKey(root: string, t: Task, tasks: Task[]) {
  const generated = tasks
    .filter((x) => t.depends.includes(x.id))
    .flatMap((x) => x.writes);
  return JSON.stringify([
    t.depends,
    t.integration,
    signature(
      root,
      watched(t).filter((f) => !generated.includes(f) || t.writes.includes(f)),
    ),
  ]);
}
export function readyBrief(
  root: string,
  p: Project,
  t: Task,
  snapshot: string,
) {
  const c = t.integration;
  if (
    !c ||
    !t.planKey ||
    !t.instructions?.trim() ||
    t.writes.length !== 1 ||
    !t.depends.length ||
    t.specialistReview ||
    t.permissions?.length ||
    t.services?.length ||
    t.manualBrowser ||
    t.finding ||
    t.clarification ||
    t.escalations ||
    t.failures ||
    t.changes?.length ||
    t.planKey !== integrationKey(root, t, p.tasks)
  )
    return;
  const facts = knowledgeFor(root, p, t)?.facts ?? [];
  if (facts.length !== t.depends.length || facts.some((x) => !x.fact.trim()))
    return;
  const path = t.writes[0],
    source = content(root, path);
  if (source && source.length > 32000) return;
  return {
    snapshot,
    interfaces: c.interfaces,
    preserve: c.preserve,
    checks: c.combined,
    steps: [
      { path, anchor: source?.slice(0, 100) || "NEW", change: c.changes },
    ],
  };
}

// Only approved tasks supply training samples. No project text passes between sessions.
export function samples(rows: Rows, tasks: Task[]) {
  const accepted = new Set(
    tasks.filter((t) => t.stage === "done").map((t) => t.id),
  );
  return rows
    .filter(
      (r) =>
        r.ok &&
        r.tokens &&
        !r.compactions &&
        r.task &&
        r.task.split(", ").every((id) => accepted.has(id)) &&
        !rows.some(
          (x) => x.task === r.task && x.role === r.role && x.start > r.start,
        ),
    )
    .map((r) => ({
      role: r.role,
      bytes: r.bytes,
      group: r.task!.split(", ").length,
      tokens: r.tokens!.totalTokens,
    }));
}
export function experience(s: Store, p: Project) {
  const values = s.db
    .prepare(
      "SELECT i.session,i.data FROM implementations i JOIN sessions s ON s.id=i.session WHERE s.project=? AND i.session<>? ORDER BY i.session DESC LIMIT 8",
    )
    .all(s.project, p.session);
  return values.flatMap((r) => {
    const prev = JSON.parse(String(r.data)) as Project;
    return samples(readings(s.root, prev.session), prev.tasks);
  });
}
export function adapt(values: ReturnType<typeof samples>, rows: Rows, t: Task) {
  const successful = values
    .filter((x) => x.role === "implementer" && x.group === 1 && x.bytes > 0)
    .map((x) => x.bytes)
    .sort((a, b) => a - b);
  const repeats = rows.filter(
    (r) => r.role === "implementer" && r.task?.split(", ").includes(t.id),
  );
  const pressure = repeats.some((r) => r.compactions || !r.ok);
  return {
    fullBytes: pressure
      ? 12000
      : Math.max(
          12000,
          Math.min(
            32000,
            Math.round(
              (successful.at(Math.floor(successful.length * 0.75)) ?? 24000) /
                2,
            ),
          ),
        ),
    repeated: repeats.length >= 2,
    pressure,
  };
}
export function performance(p: Project, rows: Rows) {
  const start = rows.findIndex((x) => x.role === "analyst" && !x.task);
  const run = rows.slice(Math.max(start, 0));
  const lines = ["# Implementation performance", usageSummary(run)];
  if (run.length)
    lines.push(
      "Elapsed including waits · " +
        Math.round(
          (Math.max(...run.map((r) => r.start + r.ms)) -
            Math.min(...run.map((r) => r.start))) /
            1000,
        ) +
        " seconds",
    );
  const grouped = new Map<string, Rows>();
  for (const r of run) {
    const k = [r.task || "Planning", r.role].join(" · ");
    grouped.set(k, [...(grouped.get(k) ?? []), r]);
  }
  lines.push(
    "## Repeated requests",
    ...[...grouped]
      .filter(([, v]) => v.length > 1)
      .map(([k, v]) => k + " · " + v.length + " calls · " + usageSummary(v)),
  );
  lines.push(
    "## Context used for accepted work",
    ...samples(run, p.tasks).map(
      (x) =>
        x.role +
        " · " +
        x.group +
        " tasks · " +
        x.bytes +
        " bytes · " +
        x.tokens +
        " tokens",
    ),
  );
  lines.push(
    "## Controller actions",
    ...p.events.filter((x) =>
      /Manager redirect|ticket|knowledge map|scenario|repeated work|complete assigned/i.test(
        x,
      ),
    ),
  );
  return lines;
}

export function scenarioImpact(
  root: string,
  p: Project,
  t: Task,
  reuse: boolean,
) {
  if (t.origin !== "planned") return;
  const parts: Record<string, string> = {};
  const isolated = new Set<string>();
  for (const x of p.tasks) {
    if (
      !t.depends.includes(x.id) ||
      !x.standalone ||
      x.stage !== "done" ||
      !x.snapshot ||
      x.depends.length ||
      x.writes.length !== 1 ||
      x.imported?.length ||
      x.services?.length ||
      x.permissions?.length
    )
      continue;
    const fresh = signature(root, watched(x));
    if (fresh !== x.snapshot) return;
    parts[x.id] = fresh + "@" + x.revision;
    isolated.add(x.writes[0]);
  }
  return {
    common: signature(
      root,
      watched(t).filter((f) => !isolated.has(f)),
    ),
    parts,
    revision: t.revision,
    approved: reuse ? t.approvedSteps?.scenarios : undefined,
  };
}
