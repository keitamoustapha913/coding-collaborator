import { lstatSync, readFileSync } from "node:fs";
import { isAbsolute } from "node:path";
import { hash } from "./workspace.ts";
import type { Task, Project } from "./graph.ts";
import { driver } from "./walkthrough.ts";

// Do not forward raw commands, tool output or fixture paths for an audit.
export function recordedActivity(
  p: Pick<Project, "tasks" | "evidence">,
  task: Task,
) {
  if (
    !/\b(?:install\w*|audit|action history|recorded actions|inventory)\b/i.test(
      [task.action, task.expected, task.instructions].join(" "),
    )
  )
    return;
  const edits = p.tasks.filter((t) => t.changes?.length);
  const checks = new Map<string, number>();
  for (const e of p.evidence) {
    const method =
      e.check.runtime === "codex" &&
      e.check.script.startsWith("Local Playwright · ")
        ? "Playwright"
        : e.check.runtime;
    const key = [e.id, method, ...(e.permissions ?? [])].join(" ");
    checks.set(key, (checks.get(key) ?? 0) + 1);
  }
  return {
    scope:
      "Implementation actions recorded so far. Checks grouped by task, runtime and requested grants. Not a complete command history. Do not infer absence of installation from silence.",
    edits: edits
      .slice(0, 20)
      .map((t) => ({ id: t.id, paths: t.changes!.slice(0, 12) })),
    checks: [...checks].slice(0, 30),
    totalChecks: p.evidence.length,
    truncated:
      edits.length > 20 ||
      edits.some((t) => t.changes!.length > 12) ||
      checks.size > 30,
  };
}

export type EnvironmentPlan = {
  preview?: string;
  fixtures: { id: string; digest: string }[];
  checks: { id: string; method: string; requirements: string[] }[];
};

// Only operator-designated files, never paths inferred from model output.
// No file contents or absolute paths are sent in the task context.
export function fixtureDigests() {
  const raw = process.env.DELIBERATOR_EVIDENCE_FILES;
  if (!raw) return [];
  const paths: unknown = JSON.parse(raw);
  if (!Array.isArray(paths) || paths.length > 16)
    throw Error(
      "Supply up to 16 local fixture paths in DELIBERATOR_EVIDENCE_FILES.",
    );
  return paths.map((path, i) => {
    const id = "fixture-" + (i + 1);
    try {
      if (typeof path !== "string" || !isAbsolute(path)) throw Error();
      const stat = lstatSync(path);
      if (!stat.isFile() || stat.size > 32 * 1024 * 1024) throw Error();
      return { id, digest: hash(readFileSync(path)) };
    } catch {
      throw Error(
        "Check " +
          id +
          " in DELIBERATOR_EVIDENCE_FILES. Use a readable regular file up to 32 MiB.",
      );
    }
  });
}
export function capabilities() {
  const preview = driver()
    ? hash(process.env.DELIBERATOR_PREVIEW_URL!)
    : undefined;
  const fixtures = fixtureDigests();
  return {
    preview,
    fixtures,
    guide: {
      original:
        "Controller retains original inventory, scoped source hashes, edit backups, successful baseline observations and check exits. Compare product files. Hidden metadata, caches, tool reports and generated files are not product changes.",
      fixtures:
        fixtures.length +
        " operator-selected local files have original SHA256 fingerprints. The controller checks them again for each task. Do not request fixture paths or expose file contents.",
      browser: preview
        ? "Local desktop Playwright available after browser approval. Can capture visible text, control geometry, check states, GET paths and JSON, abort a fetch or delay a real response. Does not inject database faults or use credentials."
        : "Use detected browser tools only. Do not assume interception is supported.",
      planning:
        "Identify how each outcome can be observed. Include permissions, missing tools, required test accounts and disposable data before edits. For required tests without automation use manual setup and later checks. Do not invent extra requirements.",
    },
  };
}
export function environmentPlan(
  info: ReturnType<typeof capabilities>,
  tasks: Task[],
): EnvironmentPlan {
  return {
    preview: info.preview,
    fixtures: info.fixtures,
    checks: tasks.map((t) => {
      const requirements = [
        ...(t.readiness?.missing ?? []),
        ...(t.readiness?.access?.missing ?? []),
        ...(t.readiness?.access?.requested ?? []),
      ];
      return {
        id: t.id,
        method: t.manualBrowser
          ? "Manual browser"
          : t.suite
            ? "Project browser commands · " +
              (t.suite.isolated
                ? "isolated, matching observations may be shared before FINAL · "
                : "") +
              [t.suite.before, t.suite.check]
                .filter(Boolean)
                .map((c) =>
                  JSON.parse(c!.script)
                    .map((cmd: { argv: string[] }) => JSON.stringify(cmd.argv))
                    .join(" → "),
                )
                .join(" | ")
            : t.walk
              ? "Playwright · " + t.walk.steps.map((x) => x.op).join(" → ")
              : t.tools?.join(", ") || "Agent verification",
        requirements,
      };
    }),
  };
}
export function fixtureEvidence(plan?: EnvironmentPlan) {
  if (!plan?.fixtures.length) return;
  const now = fixtureDigests();
  return plan.fixtures.map(({ id, digest }, i) => ({
    id,
    sha256: digest,
    unchanged: now[i]?.digest === digest,
  }));
}

// Surface missing arrangements while the plan can still be revised.
// A setup answer never records a passing observation.
export function setupGaps(
  tasks: Task[],
  manual: import("./briefing.ts").ManualStep[],
) {
  const gaps = new Map<string, string[]>();
  for (const task of tasks) {
    if (
      !task.tools?.includes("browser") ||
      task.manualBrowser ||
      manual.some((m) => m.tasks.includes(task.id))
    )
      continue;
    const examples = JSON.stringify([
      task.action,
      task.expected,
      task.acceptance,
    ]);
    const has = (op: string) => task.walk?.steps.some((s) => s.op === op);
    const ask = (why: string) =>
      gaps.set(why, [...(gaps.get(why) ?? []), task.id]);
    if (
      /(?:database|sql(?:ite)?|storage) (?:query |execution |connection )?(?:failure|outage)|(?:disconnect|disable|stop) (?:the )?database/i.test(
        examples,
      )
    )
      ask(
        "Is a disposable test database or safe failure test available? The live database will not be modified.",
      );
    if (
      /out.of.order|delayed response|response arrives last|while (?:the )?.{0,30}request is (?:pending|outstanding)/i.test(
        examples,
      ) &&
      !has("hold")
    )
      ask(
        "Can you provide a way to delay responses? This plan has no automated timing check.",
      );
    if (
      /failed fetch|fetch failure|network (?:failure|outage)|abort (?:the )?request/i.test(
        examples,
      ) &&
      !has("abort")
    )
      ask(
        "Is a way to interrupt test requests available? This plan cannot trigger the failure yet.",
      );
  }
  return [...gaps].map(([action, tasks]) => ({
    kind: "setup" as const,
    action,
    tasks,
  }));
}
