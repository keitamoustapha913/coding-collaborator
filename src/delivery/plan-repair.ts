import type { Assignment } from "./graph.ts";

// Only named sections may be replaced. A broad rejection still needs a full draft.
export const sections = [
  "manual",
  "browserPlan",
  "sharedDecisions",
  "journey",
  "journeyTools",
  "journeyServices",
  "journeyPermissions",
  "repeatBrowserTask",
] as const;
type Section = (typeof sections)[number];
export type PlanRepair = { ids: string[]; fields: Section[] };
export function repairScope(
  review: { affectedTasks?: string[]; affectedSections?: Section[] },
  ids: string[],
): PlanRepair | undefined {
  const tasks = [...new Set(review.affectedTasks ?? [])];
  const fields = [...new Set(review.affectedSections ?? [])];
  if (
    !tasks.every((id) => ids.includes(id)) ||
    !fields.every((f) => sections.includes(f)) ||
    (!tasks.length && !fields.length)
  )
    return;
  return { ids: tasks, fields };
}
export function repairInput(plan: any, scope: PlanRepair) {
  const tasks: Assignment[] = plan.tasks;
  return {
    ...scope,
    tasks: tasks.filter((t) => scope.ids.includes(t.id)),
    graph: tasks.map(({ id, title, depends, reads, writes }) => ({
      id,
      title,
      depends,
      reads,
      writes,
    })),
    current: Object.fromEntries(
      sections
        .filter(
          (k) =>
            scope.fields.includes(k) ||
            k === "sharedDecisions" ||
            k === "journey",
        )
        .map((k) => [k, plan[k]]),
    ),
  };
}
export function mergeRepair(plan: any, scope: PlanRepair, patch: any) {
  const keys = [...scope.fields, ...(scope.ids.length ? ["tasks"] : [])];
  if (
    !patch ||
    keys.length !== Object.keys(patch).length ||
    !keys.every((k) => Object.hasOwn(patch, k))
  )
    throw Error("Plan changes exceeded the reviewed sections.");
  const changed: Assignment[] = patch.tasks ?? [];
  if (
    !Array.isArray(changed) ||
    changed.length !== scope.ids.length ||
    scope.ids.some((id) => !changed.some((t) => t.id === id))
  )
    throw Error("Replace exactly the flagged tasks.");
  return {
    ...plan,
    ...patch,
    tasks: plan.tasks.map(
      (t: Assignment) => changed.find((x) => x.id === t.id) ?? t,
    ),
  };
}
