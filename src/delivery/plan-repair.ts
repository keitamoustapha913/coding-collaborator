import { dependencyIssues, type Assignment } from "./graph.ts";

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
    graph: tasks.map(
      ({
        id,
        title,
        feature,
        depends,
        verifyAfter,
        baselineInputs,
        reads,
        writes,
      }) => ({
        feature,
        id,
        title,
        depends,
        verifyAfter,
        baselineInputs,
        reads,
        writes,
      }),
    ),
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
    tasks: [
      ...plan.tasks.flatMap((t: Assignment, index: number) => {
        const replacement = changed.find((x) => x.id === t.id);
        if (!replacement) return [t];
        return plan.tasks.findIndex((x: Assignment) => x.id === t.id) === index
          ? [replacement]
          : [];
      }),
      ...changed.filter(
        (x) => !plan.tasks.some((t: Assignment) => t.id === x.id),
      ),
    ],
  };
}

// A missing test library is a reason to consider an equivalent check, never
// permission to drop a product dependency, a service or an acceptance case.
export function missingLibraries(tasks: import("./graph.ts").Task[]) {
  return tasks.flatMap((t) =>
    (t.readiness?.missing ?? [])
      .filter((tool) => /^(py:|package:)/.test(tool) && t.tools?.includes(tool))
      .map((tool) => ({ id: t.id, tool })),
  );
}

export function libraryScope(
  missing: ReturnType<typeof missingLibraries>,
  text: string,
): PlanRepair | undefined {
  const names: string[] =
    text.match(/(?:py:[A-Za-z_]\w*|package:(?:@[\w-]+\/)?[\w-][\w.-]*)/g) ?? [];
  const targets = missing.filter((x) => names.includes(x.tool));
  if (!targets.length) return;
  return {
    ids: [...new Set(targets.map((x) => x.id).filter((x) => x !== "FINAL"))],
    fields: targets.some((x) => x.id === "FINAL")
      ? ["journeyTools", "journey"]
      : [],
  };
}

// An inventory pass is implemented by the controller. It cannot consume
// grants. Never silently drop an executable check, service or planned edit.
export function auditAssignments(
  tasks: Assignment[],
  journeyTools: string[] = [],
  browserPlan?: { suites?: { tasks: string[] }[]; manualTasks?: string[] },
) {
  const ids: string[] = [];
  const browserIds = new Set([
    ...(browserPlan?.manualTasks ?? []),
    ...(browserPlan?.suites ?? []).flatMap((s) => s.tasks),
  ]);
  const normalized = tasks.map((t) => {
    if (!t.tools?.includes("inventory")) return t;
    if (
      t.tools.some((x) => x !== "inventory") ||
      t.writes.length ||
      browserIds.has(t.id) ||
      t.services?.length
    ) {
      ids.push(t.id);
      return t;
    }
    // A list of changed paths cannot establish what changed inside each file.
    // Include the agreed prerequisite edits in both snapshots before approval.
    const reads = [
      ...new Set([
        ...tasks
          .filter((a) => t.depends?.includes(a.id))
          .flatMap((a) => a.writes),
        ...t.reads,
      ]),
    ];
    if (
      !t.permissions?.length &&
      reads.length === t.reads.length &&
      reads.every((path, i) => path === t.reads[i])
    )
      return t;
    return { ...t, reads, permissions: [] };
  });
  const final = journeyTools.includes("inventory");
  if (ids.length || final)
    throw new AuditConflict({
      ids,
      fields: [
        ...(final ? (["journeyTools", "journeyPermissions"] as const) : []),
        ...(ids.some((id) => browserIds.has(id))
          ? (["browserPlan"] as const)
          : []),
      ],
    });
  return normalized;
}
export class AuditConflict extends Error {
  scope: PlanRepair;
  constructor(scope: PlanRepair) {
    super(
      [
        ...scope.ids,
        ...(scope.fields.includes("journeyTools") ? ["FINAL"] : []),
      ].join(", ") +
        " must separate inventory from executable verification. Use inventory alone with no permissions, services, suite or writes for a read-only audit. For executable tasks and FINAL remove inventory and retain every required check and its tools.",
    );
    this.scope = scope;
  }
}

// Collect all ownership errors in one pass so a missing row doesn't hide
// the next broken dependency. Unknown owners need a fresh complete draft.
export function assignmentGaps(tasks: Assignment[], ids: string[]) {
  const bad = new Set<string>(),
    errors: string[] = [];
  const unknown = tasks.filter((t) => !ids.includes(t.id)).map((t) => t.id);
  if (unknown.length) errors.push("Unknown assignments " + unknown.join(", "));
  for (const id of ids) {
    const rows = tasks.filter((t) => t.id === id);
    if (rows.length !== 1) {
      bad.add(id);
      errors.push((rows.length ? "Duplicate " : "Missing ") + id);
    }
  }
  for (const { owners, reason } of dependencyIssues(tasks, ids)) {
    for (const id of owners) bad.add(id);
    errors.push(reason);
  }
  if (errors.length)
    return {
      scope: unknown.length ? undefined : { ids: [...bad], fields: [] },
      reason:
        "Task IDs must cover the exact requirement set. " + errors.join(". "),
    };
}

// Keep connected edits together. Split at most twice, then reconcile global
// sections using the updated graph. Never publish a partial replacement.
export function repairGroups(plan: any, scope: PlanRepair): PlanRepair[] {
  const tasks: Assignment[] = plan.tasks;
  const named = tasks.filter((t) => scope.ids.includes(t.id));
  if (
    scope.ids.length < 2 ||
    named.length !== scope.ids.length ||
    new Set(named.map((t) => t.id)).size !== named.length
  )
    return [scope];
  const first = relatedTasks(plan, [named[0].id]);
  const ids = scope.ids.filter((id) => first.has(id));
  const rest = scope.ids.filter((id) => !first.has(id));
  // The narrative and the connected tasks it describes can be revised
  // atomically. Keep executable settings and cross-group changes separate.
  if (
    !rest.length &&
    (!scope.fields.length ||
      (scope.fields.length === 1 && scope.fields[0] === "journey"))
  )
    return [scope];
  const groups: PlanRepair[] = [{ ids, fields: [] }];
  if (rest.length) groups.push({ ids: rest, fields: [] });
  if (scope.fields.length) groups.push({ ids: [], fields: scope.fields });
  return groups;
}

export function repairPacket(
  context: any,
  plan: any,
  scope: PlanRepair,
  correction: string,
) {
  const repair = repairInput(plan, scope);
  const packet = { ...context, prior: undefined, correction, repair };
  // A malformed decision reference only needs the approved agreement,
  // graph and decisions. The next independent review gets the full plan.
  if (
    !scope.ids.length &&
    scope.fields.length === 1 &&
    scope.fields[0] === "sharedDecisions" &&
    correction.startsWith("Shared decisions need")
  ) {
    return {
      project: context.project,
      documents: context.documents,
      notes: context.notes,
      reviewedSources: context.reviewedSources,
      feedback: context.feedback,
      correction,
      repair,
      analysis: context.analysis,
      responsiveCheck: context.responsiveCheck,
    };
  }
  if (scope.fields.length)
    return {
      ...packet,
      verificationAssignments: plan.tasks.map(
        ({ id, tools, permissions, services }: Assignment) => ({
          id,
          tools,
          permissions,
          services,
        }),
      ),
    };
  if (!repair.tasks.length || !context.project) return packet;
  // Keep every agreement, note and cited exchange. Exclude only files owned
  // exclusively by other assignments, never unassigned or newly cited sources.
  const related = relatedTasks(plan, scope.ids);
  const sources = context.sources.filter(({ path }: { path: string }) => {
    const owners = repair.graph.filter(
      (t) => t.reads.includes(path) || t.writes.includes(path),
    );
    return (
      !owners.length ||
      owners.some((t) => related.has(t.id)) ||
      correction.includes(path)
    );
  });
  return {
    ...packet,
    sources,
    omittedSources: context.sources
      .filter((s: any) => !sources.includes(s))
      .map((s: any) => s.path),
    repository: undefined,
    analysis: undefined,
  };
}

function relatedTasks(plan: any, ids: string[]) {
  const tasks: Assignment[] = plan.tasks;
  const links: string[][] = [
    ...(plan.sharedDecisions ?? []).map((d: any) => d.tasks),
    ...(plan.browserPlan?.suites ?? []).map((s: any) => s.tasks),
  ];
  const first = new Set(ids);
  for (const id of first) {
    const a = tasks.find((t) => t.id === id);
    if (!a) continue;
    for (const x of tasks) {
      if (first.has(x.id)) continue;
      if (
        a.depends.includes(x.id) ||
        x.depends.includes(id) ||
        a.verifyAfter?.includes(x.id) ||
        x.verifyAfter?.includes(id) ||
        (a.feature && a.feature === x.feature) ||
        a.writes.some((p) => x.reads.includes(p) || x.writes.includes(p)) ||
        x.writes.some((p) => a.reads.includes(p)) ||
        links.some((group) => group?.includes(id) && group.includes(x.id))
      )
        first.add(x.id);
    }
  }
  return first;
}

// Resolve only equivalent declarations. Conflicting authority, setup or
// isolation must be settled by the planner before independent review.
export function consolidateSuites(
  plan?: import("./browser-plan.ts").BrowserPlan,
) {
  if (!plan?.suites?.length) return plan;
  type Suite = NonNullable<typeof plan.suites>[number];
  const byId = new Map<string, Suite>();
  let changed = false;
  for (const s of plan.suites) {
    if (!s.tasks.length || !s.checks.length) return plan;
    for (const id of s.tasks) {
      const prior = byId.get(id);
      if (!prior) {
        byId.set(id, { ...s, tasks: [id] });
        continue;
      }
      const policy = (x: Suite) =>
        JSON.stringify([
          x.isolated,
          [...(x.permissions ?? [])].sort(),
          x.before,
        ]);
      if (policy(prior) !== policy(s))
        throw Error(
          "Incompatible browser suites for " +
            id +
            ". Reconcile permissions, isolation and original commands in one browserPlan suite. Keep all required checks.",
        );
      changed = true;
      // Preserve intentional repetition and order within each sequence.
      if (JSON.stringify(prior.checks) !== JSON.stringify(s.checks))
        prior.checks = [...prior.checks, ...s.checks];
    }
  }
  if (!changed) return plan;
  const grouped = new Map<string, Suite>();
  for (const row of byId.values()) {
    const k = JSON.stringify({ ...row, tasks: [] });
    const same = grouped.get(k);
    if (same) same.tasks.push(...row.tasks);
    else grouped.set(k, row);
  }
  return { ...plan, suites: [...grouped.values()] };
}

export function structuralScope(
  message: string,
  ids: string[],
): PlanRepair | undefined {
  const baseline = /^([\w-]+) baselineInputs cannot use ([\w-]+):/.exec(
    message,
  );
  if (baseline && ids.includes(baseline[1]))
    return {
      ids: ids.filter((id) => baseline.slice(1).includes(id)),
      fields: message.includes("browserPlan requires") ? ["browserPlan"] : [],
    };
  if (message.startsWith("Remove device prerequisites that are absent"))
    return { ids: [], fields: ["manual"] };
  if (
    message.startsWith(
      "Keep manual and device checks separate from the desktop command suite for ",
    )
  )
    return { ids: [], fields: ["browserPlan"] };
  if (message.startsWith("Shared decisions need"))
    return { ids: [], fields: ["sharedDecisions"] };
  if (
    message.startsWith("Incompatible browser suites") ||
    message.startsWith("Missing browser command stdout at ")
  )
    return { ids: [], fields: ["browserPlan"] };
  if (message.startsWith("Assign one project browser suite")) {
    const id = message.split(" ").at(-1)!;
    return {
      ids: ids.includes(id) ? [id] : [],
      fields:
        id === "FINAL"
          ? ["browserPlan", "journeyTools", "repeatBrowserTask"]
          : ["browserPlan"],
    };
  }
}

// These references exist only inside one planner response. Expand before
// merging scoped edits so a repair cannot change a different assignment.
// Previous checkpoints already contain the literal forms.
export function expandPlannerDraft(draft: any) {
  if (
    !draft ||
    (!Object.hasOwn(draft, "sharedReads") && !draft.browserPlan?.commands)
  )
    return draft;
  const { sharedReads = [], ...out } = draft;
  if (!Array.isArray(sharedReads))
    throw Error("Provide sharedReads as an array.");
  if (sharedReads.length) {
    const extra = new Map<string, string[]>();
    for (const t of out.tasks ?? []) extra.set(t.id, []);
    for (const group of sharedReads) {
      if (!group.tasks?.length || !group.paths?.length)
        throw Error("Name tasks and paths for each sharedReads group.");
      for (const id of group.tasks) {
        const paths = extra.get(id);
        if (!paths) throw Error("Use only returned task IDs in sharedReads.");
        paths.push(...group.paths);
      }
    }
    out.tasks = out.tasks.map((t: Assignment) => ({
      ...t,
      reads: [...new Set([...extra.get(t.id)!, ...t.reads])],
    }));
  }
  if (out.browserPlan?.commands) {
    const { commands, suites, ...plan } = out.browserPlan;
    const lookup = new Map<string, { argv: string[]; stdout: string }>();
    for (const { id, argv, stdout } of commands) {
      if (!id.trim() || id.trim() !== id || lookup.has(id))
        throw Error("Use unique nonempty browserPlan command IDs.");
      lookup.set(id, { argv, stdout });
    }
    const resolve = (id: string) => {
      const c = lookup.get(id);
      if (!c)
        throw Error(
          "Every browserPlan before/checks entry must reference a command in this response.",
        );
      return { argv: [...c.argv], stdout: c.stdout };
    };
    out.browserPlan = {
      ...plan,
      suites: suites.map((s: any) => ({
        ...s,
        before: s.before.map(resolve),
        checks: s.checks.map(resolve),
      })),
    };
  }
  return out;
}
