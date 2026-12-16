import type { Project, Task } from "./graph.ts";

// Features organize the approved graph. They never add an acceptance edge.
export function featureMap(p: Project) {
  const groups = new Map<string, Task[]>();
  for (const t of p.tasks) {
    if (t.origin === "integration") continue;
    const name = t.feature || t.id;
    const group = groups.get(name) ?? [];
    group.push(t);
    groups.set(name, group);
  }
  return [...groups].map(([name, tasks]) => {
    const ids = new Set(tasks.map((t) => t.id));
    const dependencies = [
      ...new Set(
        tasks.flatMap((t) => [...t.depends, ...(t.verifyAfter ?? [])]),
      ).values(),
    ].filter((id) => !ids.has(id));
    const counts = new Map<string, number>();
    for (const t of tasks)
      for (const path of new Set([...t.reads, ...t.writes]))
        counts.set(path, (counts.get(path) ?? 0) + 1);
    return {
      name,
      tasks,
      dependencies,
      shared: [...counts].filter(([, n]) => n > 1).map(([path]) => path),
    };
  });
}
export function featureReportLines(p: Project) {
  if (!p.tasks.some((t) => t.feature)) return [];
  return [
    "## Implementation by feature",
    "Each outcome needs its own evidence and review. FINAL runs separately.",
    ...featureMap(p).flatMap(({ name, tasks, dependencies, shared }) => [
      "### " +
        name +
        " · " +
        tasks.filter((t) => t.stage === "done").length +
        "/" +
        tasks.length +
        " verified",
      ...(dependencies.length
        ? ["Depends on work in " + dependencies.join(", ")]
        : []),
      ...(shared.length
        ? [
            "Shared files · " +
              shared.slice(0, 12).join(", ") +
              (shared.length > 12 ? " …" : ""),
          ]
        : []),
      ...tasks.map(
        (t) =>
          "- [" +
          t.id +
          "](#task-" +
          t.id +
          ") · " +
          t.title +
          " · " +
          t.stage +
          (t.origin === "prerequisite" ? " · supports " + t.requirement : "") +
          (t.acceptance
            ? " · " +
              (1 + t.acceptance.preserve.length) +
              " change and preservation examples"
            : ""),
      ),
    ]),
  ];
}
