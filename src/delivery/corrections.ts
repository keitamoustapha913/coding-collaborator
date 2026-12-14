import { dependents, type Project, type Task } from "./graph.ts";
import { hash, type Check, type JourneyStep } from "./workspace.ts";
import { expandLabels, splitScenarios } from "./scenarios.ts";
import { procedureKey } from "./verification-plan.ts";
import { usageSummary, type readings } from "../usage.ts";
import { specialistReview } from "../routing.ts";

type Entry = {
  id: string;
  key: string;
  version: string;
  revision: number;
  snapshot: string;
  verdict: string;
  check: Check;
  steps?: JourneyStep[];
  extras?: Check[];
  supplement?: Check;
};
type Fix = {
  id: string;
  task: string;
  report: string;
  started: number;
  ended?: number;
  affected: string[];
  offset: number;
  endOffset?: number;
  prior: Record<string, string>;
  added?: JourneyStep[];
  extra?: Check;
  probed?: boolean;
  route: string;
};
export type Corrections = { registry?: Entry[]; corrections?: Fix[] };
function key(p: Project, t: Task) {
  return hash(
    JSON.stringify([
      p.contract,
      procedureKey({ ...t, clarification: undefined }),
      t.reads,
      t.writes,
      t.permissions,
      t.services,
      t.repeatBrowserTask,
    ]),
  );
}
export function register(p: Project, t: Task) {
  if (
    t.stage !== "done" ||
    !t.verdict ||
    !t.snapshot ||
    !t.check ||
    !t.observation?.ok ||
    t.observation.exit !== 0
  )
    return;
  const steps = t.observation.journey;
  if (
    t.check.runtime === "codex" &&
    (!steps?.length ||
      (t.origin === "planned" && t.approvedSteps?.key !== procedureKey(t)))
  )
    return;
  const k = key(p, t),
    version = hash(
      JSON.stringify([
        k,
        t.check,
        steps,
        t.extraChecks,
        ...(t.supplement ? [t.supplement] : []),
      ]),
    );
  const registry = (p.registry ??= []);
  if (registry.findLast((x) => x.id === t.id)?.revision !== t.revision)
    registry.push(
      structuredClone({
        id: t.id,
        key: k,
        version,
        revision: t.revision,
        snapshot: t.snapshot,
        verdict: t.verdict,
        check: t.check,
        steps,
        extras: t.extraChecks,
        supplement: t.supplement,
      }),
    );
  return registry.findLast(
    (x) => x.id === t.id && x.version === version && x.snapshot === t.snapshot,
  );
}
export function local(t: Task) {
  return (
    t.writes.length === 1 &&
    t.failures <= 1 &&
    !t.escalations &&
    !t.tools?.some((x) => x.startsWith("mcp:")) &&
    !specialistReview({
      ...t,
      failures: 0,
      integration: undefined,
      tools: [],
      prerequisites: [],
    })
  );
}
export function candidate(p: Project, t: Task, report?: string) {
  return local({
    ...t,
    title: [
      t.title,
      report,
      p.items.find((i) => i.id === t.requirement)?.text,
      t.expected,
      t.clarification,
    ].join(" "),
  });
}
export function beginCorrection(p: Project, t: Task, report: string) {
  const affected = [...dependents(p.tasks, [t.id])],
    prior: Record<string, string> = {};
  for (const task of p.tasks.filter((x) => affected.includes(x.id))) {
    const entry = register(p, task);
    if (entry) prior[task.id] = entry.version + "@" + entry.revision;
  }
  const list = (p.corrections ??= []);
  list.push({
    id: "FIX-" + (list.length + 1),
    task: t.id,
    report,
    started: Date.now(),
    affected,
    offset: p.evidence.length,
    prior,
    route:
      candidate(p, t, report) && prior[t.id] ? "Local candidate" : "Specialist",
  });
}
export function correctionContext(p: Project, t: Task) {
  const fix = p.corrections?.findLast(
    (f) => !f.ended && f.affected.includes(t.id),
  );
  const prior =
    fix?.prior[t.id] &&
    p.registry?.findLast(
      (x) =>
        x.id === t.id &&
        x.version + "@" + x.revision === fix.prior[t.id] &&
        x.key === key(p, t),
    );
  if (!fix || !prior) return {};
  return { fix, prior, direct: fix.task === t.id ? fix : undefined };
}
// A repaired prerequisite's original symptom is historical. Keep downstream
// reviewers focused on what they can establish at their own stage.
export function comparison(p: Project, t: Task, start: string) {
  const { prior, fix, direct } = correctionContext(p, t);
  if (!fix || !prior) return;
  const upstream = p.tasks.find(
    (x) => x.id === fix.task && x.stage === "done" && x.observation?.ok,
  );
  return {
    stage: t.id,
    originalReport: direct?.report,
    reviewedPrerequisite: upstream && {
      id: upstream.id,
      verdict: upstream.verdict,
      changes: upstream.patches,
    },
    previousApproval: prior.verdict,
    identicalFiles: prior.snapshot === start,
    failedChecks: p.evidence
      .slice(fix.offset)
      .filter((e) => e.id === t.id && e.diagnosis)
      .map((e) => e.diagnosis),
  };
}
export function covered(steps: JourneyStep[], extra: JourneyStep[]) {
  return splitScenarios(steps).some((g) =>
    extra.every(
      (s, i) =>
        s.output === g.steps[i]?.output &&
        JSON.stringify(s.clicks) === JSON.stringify(g.steps[i].clicks),
    ),
  );
}
export function addition(id: string, steps: JourneyStep[]) {
  if (
    !Array.isArray(steps) ||
    !steps.length ||
    steps.length > 24 ||
    steps.some(
      (s, i) =>
        !Array.isArray(s.clicks) ||
        (!s.clicks.length && (i > 0 || steps.length === 1)) ||
        s.clicks.some(
          (c) => typeof c !== "string" || !c.trim() || c.length > 100,
        ) ||
        typeof s.output !== "string" ||
        !s.output.trim() ||
        s.output.length > 500,
    ) ||
    expandLabels(steps.flatMap((s) => s.clicks)).length > 2000
  )
    throw Error("Invalid regression example");
  return steps.map(({ clicks, output }, i) =>
    i
      ? { clicks: expandLabels(clicks), output }
      : {
          clicks: expandLabels(clicks),
          output,
          scenario: { name: id, depends: [] },
        },
  );
}
export function finishCorrections(p: Project) {
  if (p.status === "complete")
    for (const f of p.corrections ?? [])
      if (!f.ended) {
        f.ended = Date.now();
        f.endOffset = p.evidence.length;
      }
}
export function correctionReport(
  p: Project,
  rows: ReturnType<typeof readings>,
) {
  const lines = [
    "# Corrections",
    "[Approved check versions](REGISTRY.json) · [Verification evidence](VERIFICATION.md)",
  ];
  for (const f of p.corrections ?? []) {
    const calls = rows.filter(
      (r) =>
        r.start >= f.started &&
        (!f.ended || r.start < f.ended) &&
        (!r.task ||
          f.affected.some((id) => r.task!.split(/[^\w-]+/).includes(id))),
    );
    const evidence = p.evidence
      .slice(f.offset, f.endOffset)
      .filter((e) => f.affected.includes(e.id));
    lines.push(
      "## " + f.id + " · " + f.task + " · " + (f.ended ? "Complete" : "Open"),
      f.report,
      f.route +
        " · " +
        f.affected.join(", ") +
        " · " +
        (f.added || f.extra
          ? "Added a regression example"
          : "No additional example"),
      Math.round(((f.ended ?? Date.now()) - f.started) / 1000) +
        "s elapsed · " +
        usageSummary(calls),
      evidence.length +
        " runs · " +
        evidence.filter((e) => !e.observation.ok || e.diagnosis).length +
        " failed or returned for review",
      ...evidence.map(
        (e) =>
          e.id +
          " r" +
          e.revision +
          " · " +
          (!e.observation.ok
            ? "Failed"
            : e.diagnosis
              ? "Review requested changes"
              : e.review
                ? "Approved"
                : "Pending review") +
          " · " +
          (e.observation.journey?.length ?? 0) +
          " browser checkpoints",
      ),
      ...calls.map((r) =>
        [
          r.task,
          r.role,
          r.model,
          r.ms + "ms",
          r.tokens?.totalTokens ?? "unmetered",
          r.estimatedUSD == null ? "unpriced" : "$" + r.estimatedUSD.toFixed(5),
        ].join(" · "),
      ),
    );
  }
  return lines;
}

// An explicit fresh-page recipe is already a procedure. Require known
// literal labels and a single unambiguous expected value before binding it.
export function reportedSteps(report: string, controls: string[]) {
  const match =
    /^(?:on (?:a )?fresh page,?\s+|from (?:a )?fresh page,?\s+)(?:press|click|tap)\s+(.+?)\.\s+expected (?:display|output|result)\s*(?:is\s+|:\s*)?("[^"\n]+"|[\p{L}\p{N}_+-]+)(?:,\s*observed\s+[^\n]+|\.?$)/iu.exec(
      report.trim(),
    );
  if (!match) return;
  const clicks = match[1].split(/\s*(?:,|→)\s*/u);
  if (!clicks.every((c) => controls.includes(c))) return;
  const output = match[2].replace(/^"|"$/g, "");
  return [{ clicks, output }];
}

// Parallel downloads can finish in different orders. Keep every resource,
// status, layout and script in the comparison. Script order is significant.
export function canonicalLog(output: string) {
  const marker = "Computed styles, label overflow, scripts and resources ";
  return output
    .split("\n")
    .map((line) => {
      if (!line.startsWith(marker)) return line;
      try {
        const layouts = JSON.parse(line.slice(marker.length));
        for (const layout of layouts)
          layout.resources.sort((a: unknown, b: unknown) =>
            JSON.stringify(a) < JSON.stringify(b)
              ? -1
              : JSON.stringify(a) > JSON.stringify(b)
                ? 1
                : 0,
          );
        return marker + JSON.stringify(layouts);
      } catch {
        return line;
      }
    })
    .join("\n");
}
export function replayProof(p: Project, t: Task, start: string) {
  const { prior, fix } = correctionContext(p, t);
  const now = t.observation;
  if (
    !prior ||
    !fix ||
    prior.snapshot !== start ||
    !now?.ok ||
    now.exit !== 0 ||
    !now.scenarios?.length ||
    !now.journey?.length ||
    !prior.steps?.length ||
    t.escalations ||
    t.specialistReview ||
    t.services?.length ||
    t.permissions?.length ||
    t.manualBrowser
  )
    return;
  const old = p.evidence
    .slice(0, fix.offset)
    .findLast(
      (e) =>
        e.id === t.id &&
        e.revision === prior.revision &&
        e.snapshot === start &&
        e.review === prior.verdict,
    )?.observation;
  if (
    !old?.ok ||
    old.exit !== 0 ||
    !old.scenarios?.length ||
    JSON.stringify(old.journey) !== JSON.stringify(prior.steps)
  )
    return;
  const extra = fix.added ?? [];
  const expected =
    t.id === fix.task || t.repeatBrowserTask === fix.task
      ? [...prior.steps, ...extra]
      : prior.steps;
  if (JSON.stringify(now.journey) !== JSON.stringify(expected)) return;
  const groups = splitScenarios(now.journey);
  if (
    groups.length !== now.scenarios.length ||
    old.scenarios.length !== splitScenarios(prior.steps).length
  )
    return;
  const observations = [];
  for (const [i, s] of now.scenarios.entries()) {
    const before = old.scenarios[i];
    if (
      s.reused ||
      !s.passed ||
      s.name !== groups[i].name ||
      s.checkpoints !== groups[i].steps.length ||
      !s.output.trim()
    )
      return;
    if (
      before &&
      (!before.passed ||
        before.reused ||
        before.name !== s.name ||
        before.checkpoints !== s.checkpoints ||
        canonicalLog(before.output) !== canonicalLog(s.output))
    )
      return;
    observations.push({
      name: s.name,
      checkpoints: s.checkpoints,
      matchesApproved: !!before,
    });
  }
  // Also check the combined smoke test and any diagnostics outside the groups.
  const suffix = now.scenarios
    .slice(old.scenarios.length)
    .map(
      (s, i) =>
        "\nScenario " +
        (old.scenarios!.length + i + 1) +
        " · " +
        s.name +
        " · pass\n" +
        s.output,
    )
    .join("");
  if (canonicalLog(now.output) !== canonicalLog(old.output + suffix)) return;
  return {
    version: prior.version,
    revision: prior.revision,
    observations,
    clicks: now.journey.reduce((n, x) => n + x.clicks.length, 0),
  };
}
