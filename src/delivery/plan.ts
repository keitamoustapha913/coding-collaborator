import { prepareBehaviour, behaviourReport } from "./behaviour.ts";
import { replayLimits } from "./acceptance.ts";
import {
  repairExamples,
  repairSelection,
  repeatedReview,
} from "./plan-examples.ts";
import { featureReportLines } from "./features.ts";
import { retryGeneration } from "../retry-generation.ts";
import {
  canCheckOriginals,
  replayOptions,
  standaloneOptions,
  selectReplays,
} from "./procedures.ts";
import {
  checkBaselineInputs,
  planJourneys,
  validateAssignments,
} from "./browser-plan.ts";
import { capabilities, environmentPlan, setupGaps } from "./records.ts";
import { attachWalks, eligible } from "./walkthrough.ts";
import { featureMemory, featureHints, featureReport } from "../features.ts";
import { repository } from "./repository.ts";
import { baselineWait } from "./original-checks.ts";
import { baselinePlan, baselineReport } from "./baseline.ts";
import { planningCheckpoint } from "./checkpoint.ts";
import { correctionReport } from "./corrections.ts";
import {
  linkedEdits,
  interactionRisks,
  recheckRisks,
  sharedWriters,
  attachContracts,
  describeContract,
  verificationPlan,
} from "./verification-plan.ts";
import {
  consolidateSuites,
  expandPlannerDraft,
  structuralScope,
  assignmentGaps,
  auditAssignments,
  AuditConflict,
  mergeRepair,
  missingLibraries,
  libraryScope,
  repairGroups,
  repairPacket,
  repairScope,
  type PlanRepair,
} from "./plan-repair.ts";
import { reconcileSettings } from "./runner-settings.ts";
import { recoverSources } from "./planning-sources.ts";
import { bindInventory } from "./inventory.ts";
import { projectCases, relevantCases, applyCases } from "./regressions.ts";
import {
  attachExamples,
  describeExamples,
  linkFinalCases,
} from "./acceptance.ts";
import { projectBrief, inventoryBrief, reviewedSources } from "./contract.ts";
import { register, sharedRules } from "./knowledge.ts";
import { componentMap, integrationKey, performance } from "./performance.ts";
import { readings, usageReport } from "../usage.ts";
import { confirmedMobile } from "../clarifications.ts";
import {
  arrangeBrowsers,
  sharePreservation,
  browserPolicy,
  missedRevision,
  browserChecks,
  previewCapability,
  previewDescription,
} from "./browser-plan.ts";
import { planLocalChecks } from "./local-journey.ts";
import { automateLocal, fileCapability } from "./direct-file.ts";
import {
  briefing,
  promptFor,
  topics,
  inheritPermissions,
  coveredByMode,
} from "./briefing.ts";
import {
  previewScope,
  dependencyHints,
  mergeServices,
  type Service,
  describeService,
} from "./services.ts";
import { required, grantText } from "./permissions.ts";
import { describe, environment, needs, inventoryTools } from "./environment.ts";
import { join, relative } from "node:path";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import type { Store } from "../store.ts";
import { requirements } from "../trace.ts";
import { hash, files, packet, content } from "./workspace.ts";
import {
  task,
  dependents,
  bindVerification,
  validate,
  type Project,
  type Task,
  type Assignment,
} from "./graph.ts";
import type { Agent } from "./agents.ts";

export function load(s: Store, id: number): Project | undefined {
  const row = s.db
    .prepare("SELECT data FROM implementations WHERE session=?")
    .get(id);
  return row ? JSON.parse(String(row.data)) : undefined;
}
export function event(p: Project, text: string) {
  p.events.push(new Date().toISOString() + " · " + text);
}
export function contract(s: Store, id: number) {
  const pair = s.docs(id);
  if (pair.length !== 2)
    throw Error("Generate and review both documents first.");
  return hash(
    JSON.stringify([
      pair.map((d) => [d.path, hash(readFileSync(String(d.path)))]),
      s.notes(id).filter((n) => n.session === id && n.scope !== "personal"),
    ]),
  );
}
export function verifyContract(s: Store, p: Project) {
  const flow = s.flow(p.session);
  if (
    Object.entries(p.runnerSources ?? {}).some(
      ([path, digest]) => hash(content(s.project, path) ?? "") !== digest,
    ) ||
    (p.regressionDigest !== undefined &&
      p.regressionDigest !== hash(JSON.stringify(projectCases(s.project)))) ||
    flow.pending ||
    flow.phase !== "saved" ||
    contract(s, p.session) !== p.contract
  )
    throw Error(
      "The approved documents or decisions changed. Prepare and approve a fresh implementation plan.",
    );
}
// Mode is an authorization setting. Show observed interruptions separately,
// including projects saved before this report was introduced.
export function executionHistory(p: Project) {
  const entries = p.events.map((line) => line.slice(line.indexOf(" · ") + 3));
  const approved = entries.findIndex((line) =>
    line.startsWith("Execution authorized · "),
  );
  if (approved < 0) return [];
  const later = entries.slice(approved + 1);
  const count = (prefix: string) =>
    later.filter((line) => line.startsWith(prefix)).length;
  const manual = p.evidence.filter((e) => e.check.runtime === "manual").length;
  return [
    "After authorization · Stops for blockers " +
      count("Implementation blocked") +
      " · Clarifications " +
      count("Clarification on ") +
      " · Extra permission grants " +
      count("Permissions granted · ") +
      " · Manual result entries " +
      manual,
  ];
}
export function briefIssue(p: Project, finding = "") {
  if (finding.length <= 420 && finding.split("\n").length <= 6) return finding;
  const lines = finding.split("\n");
  const reason =
    finding.match(/\b(?:blocked|error|failure|reason):[^\r\n]+/i)?.[0] ||
    lines.find((line) =>
      /^(?:blocked|error|reason|failure|actual|observed)[: ]/i.test(line),
    ) ||
    lines[0];
  return (
    (reason.length > 200 ? reason.slice(0, 200) + "…" : reason) +
    "\nDetails in " +
    join(p.dir, "VERIFICATION.md")
  );
}
export function summary(p: Project) {
  const done = p.tasks.filter(
    (t) => t.origin === "planned" && t.stage === "done",
  ).length;
  const planned = p.tasks.filter((t) => t.origin === "planned");
  const count = planned.some((t) => t.feature)
    ? new Set(planned.map((t) => t.feature ?? t.id)).size
    : 0;
  return [
    p.status +
      " · " +
      done +
      "/" +
      p.items.length +
      " verified outcomes · " +
      (count ? count + (count === 1 ? " feature · " : " features · ") : "") +
      p.mode +
      " mode",
    ...executionHistory(p),
    ...p.tasks.map(
      (t) =>
        t.id +
        " · " +
        t.stage +
        " · " +
        (t.feature ? t.feature + " · " : "") +
        t.title +
        " · " +
        describe(t.readiness) +
        (t.stage === "blocked" ? " — " + briefIssue(p, t.finding) : ""),
    ),
    ...p.tasks
      .filter(
        (t) => t.stage === "blocked" && t.readiness?.access?.pending?.length,
      )
      .map(
        (t) =>
          "Say “approve permissions " +
          t.id +
          "” to grant " +
          t.readiness!.access!.pending!.map(grantText).join(", ") +
          ", or revise the plan.",
      ),
    "Project manager · " +
      (p.tasks.some((t) => t.stage === "manager")
        ? "investigating"
        : "standby"),
    p.status === "proposed"
      ? p.briefing?.paused
        ? "Say “continue planning” to resume the setup review."
        : promptFor(p)
      : p.status === "paused"
        ? "Say “resume implementation” to continue."
        : p.status === "blocked"
          ? (baselineWait(p)?.hint ??
            (p.tasks.some((t) => t.waitingManual)
              ? "Report the manual observations listed above."
              : p.tasks.some((t) => t.waitingForTools)
                ? "Check “show verification tools”, resolve the environment issue and say “resume implementation”."
                : "Say “resolve TASK-ID: your clarification” to return a blocker to the manager."))
          : "",
    join(p.dir, "IMPLEMENTATION.md"),
    join(p.dir, "VERIFICATION.md"),
    join(p.dir, "COMPLETION.md"),
  ]
    .filter(Boolean)
    .join("\n");
}
export function dependencyReport(p: Project, id?: string) {
  const lines = p.tasks
    .filter((t) => !id || id === t.id)
    .flatMap((t) =>
      (t.readiness?.services ?? []).map((s) => {
        const waiting = !s.optional && (s.missing.length || s.unknown.length);
        const downstream = waiting
          ? [...dependents(p.tasks, [t.id])].filter((x) => x !== t.id)
          : [];
        return (
          t.id +
          " · " +
          describeService(s) +
          (downstream.length ? " · also holds up " + downstream.join(", ") : "")
        );
      }),
    );
  if (
    p.tasks.some(
      (t) =>
        (!id || t.id === id) &&
        t.readiness?.services?.some(
          (s) => !s.optional && (s.missing.length || s.unknown.length),
        ),
    )
  )
    lines.push(
      "Provide the required configuration in the verification environment. Keep secrets out of chat. Say “recheck dependencies”, then “resume implementation” after approval.",
    );
  for (const t of p.tasks)
    if (!id || id === t.id)
      for (const r of t.runnerSettings ?? [])
        lines.push(
          t.id +
            " · " +
            r.setting +
            " supplied by runner · " +
            r.path +
            ":" +
            r.line,
        );
  return lines.length ? lines : ["No external services identified."];
}
function reports(p: Project, s: Store) {
  const sources = s
    .docs(p.session)
    .map((d) => "[" + d.name + ".md](" + relative(p.dir, String(d.path)) + ")")
    .join(" · ");
  const g = p.tasks.flatMap((t) => [
    ...(t.verifyAfter ?? []).map(
      (d) =>
        "  " +
        d.replace("-", "_") +
        " -. edits ready .-> " +
        t.id.replace("-", "_"),
    ),
    ...t.depends.map(
      (d) => "  " + d.replace("-", "_") + " --> " + t.id.replace("-", "_"),
    ),
    "  " + t.id.replace("-", "_") + '["' + t.id + " · " + t.stage + '"]',
  ]);
  const environmentLines = p.environmentPlan
    ? [
        "## Verification environment",
        ...p.environmentPlan.checks.map(
          (c) =>
            c.id +
            " · " +
            c.method +
            " · " +
            (c.requirements.join(", ") || "No extra access"),
        ),
        "Local fixture fingerprints · " + p.environmentPlan.fixtures.length,
        ...p.tasks
          .filter((t) => t.walk)
          .map(
            (t) => t.id + " · Playwright steps\n\n" + JSON.stringify(t.walk),
          ),
      ]
    : [];
  const plan = [
    "# Implementation plan",
    sources,
    ...(p.baseline
      ? [
          "[Repository map](REPOSITORY.json) · [Behaviour baseline](BASELINE.md)" +
            (p.behaviour ? " · [Shared behaviour](BEHAVIOUR.md)" : ""),
        ]
      : []),
    summary(p).replaceAll("\n", "  \n"),
    "[Corrections](CORRECTIONS.md) · [Component map](COMPONENTS.json) · [Performance](PERFORMANCE.md) · [Verification plan](VERIFICATION_PLAN.md) · [Verification library](PROCEDURES.md) · [Verification evidence](VERIFICATION.md) · [Completion report](COMPLETION.md)",
    ...featureReportLines(p),
    ...environmentLines,
    "## External dependencies",
    ...dependencyReport(p),
    ...p.tasks
      .filter((t) => t.directFile)
      .map(
        (t) =>
          t.id +
          " · Automatic direct-file browser verification · " +
          t.directFile!.join(" "),
      ),
    ...p.tasks
      .filter((t) => t.localJourney)
      .map(
        (t) =>
          t.id +
          " · Fresh local Chromium tests and HTTP preview, with recorded browser checkpoints",
      ),
    "## Planning conversation",
    ...(p.planFeedback ?? []),
    ...topics(p).map(
      (q) =>
        (p.briefing?.accepted.includes(q.key)
          ? "Confirmed"
          : coveredByMode(q, p)
            ? "Covered by terminal permissions"
            : "Review") +
        " · " +
        q.title +
        " · " +
        q.tasks.join(", "),
    ),
    ...(p.briefing?.history ?? []).map(
      (h) => "**" + h.question + "**\n\n" + h.answer,
    ),
    "## Plan review",
    p.review,
    "## Dependencies",
    "\x60\x60\x60mermaid\nflowchart TD\n" + g.join("\n") + "\n\x60\x60\x60",
  ];
  for (const t of p.tasks) {
    const it = p.items.find((i) => i.id === t.requirement);
    plan.push(
      '<a id="task-' + t.id + '"></a>',
      "## " + t.id + " · " + t.title,
      [
        t.origin + " · " + t.stage,
        ...(t.repeatBrowserTask
          ? [
              "Fresh replay of verified browser steps from " +
                t.repeatBrowserTask,
            ]
          : []),
        ...(t.direction
          ? [
              "Specialist question — " + t.direction.question,
              t.direction.answer,
            ]
          : []),
        ...describeExamples(t.acceptance),
        ...(t.replacements ?? []).map((r) => "Replaced regression — " + r),
        ...describeContract(t),
        ...(t.tickets ?? []).map(
          (x, i) =>
            "Correction " +
            (i + 1) +
            " · revision " +
            x.revision +
            " · " +
            x.status +
            " · " +
            x.repair.path +
            " — " +
            x.repair.correction +
            " · Verify " +
            x.verify,
        ),
        ...(t.instructions ? ["Instructions — " + t.instructions] : []),
        ...(t.integrationBrief
          ? [
              "Integration handoff · source snapshot " +
                t.integrationBrief.snapshot,
              t.integrationBrief.interfaces,
              ...t.integrationBrief.steps.map(
                (x, i) =>
                  i + 1 + ". " + x.path + " · " + x.anchor + " — " + x.change,
              ),
              "Preserve — " + t.integrationBrief.preserve,
              "Check — " + t.integrationBrief.checks,
            ]
          : []),
        "Depends on " + (t.depends.join(", ") || "no earlier task"),
        ...(t.verifyAfter?.length
          ? ["Verify after edits to " + t.verifyAfter.join(", ")]
          : []),
        "Read " + ([...t.reads, ...(t.imported || [])].join(", ") || "none"),
        "Edit " + (t.writes.join(", ") || "none"),
        ...(it
          ? [
              "Outcome " + it.id + " — " + it.text,
              ...(!t.acceptance?.blueprint && (it.test || it.testExpected)
                ? [
                    "Blueprint check · " +
                      (it.test ?? it.action) +
                      " → " +
                      (it.testExpected ?? it.expected),
                  ]
                : []),
              "Messages " +
                it.messages.join(", ") +
                " · Notes " +
                it.notes.map((n) => "[N" + n + "](#note-" + n + ")").join(", "),
            ]
          : []),
        ...(t.previewEntry || t.manualBrowser
          ? [
              (t.manualBrowser ? "Manual browser check" : "Browser check") +
                " · " +
                previewDescription(t.previewEntry),
            ]
          : []),
        "Exercise — " + t.action,
        "Expect — " + t.expected,
        ...(t.reason ? [t.reason] : []),
      ].join("\n\n"),
    );
  }
  plan.push(
    "## Notes and decisions",
    ...p.notes.map(
      (n) =>
        '<a id="note-' +
        n.id +
        '"></a>\n\nN' +
        n.id +
        " · " +
        n.kind +
        " · Message " +
        n.source +
        " — " +
        n.text +
        " (" +
        n.reason +
        ")",
    ),
    "## Activity",
    ...p.events,
  );
  const verification = [
    "# Verification history",
    ...p.tasks
      .filter((t) => t.stage === "blocked" && t.finding)
      .map((t) => "## " + t.id + " · Blocked\n\n" + t.finding),
    ...(p.tasks.some((t) => t.manualBrowser)
      ? [
          "## Manual browser checklist",
          "Record browser, viewport, input sequence, actual result and pass or fail for each item. Repeat affected checks after edits.",
          ...p.tasks
            .filter((t) => t.manualBrowser)
            .map(
              (t) =>
                "- [" +
                (t.stage === "done" ? "x" : " ") +
                "] " +
                t.id +
                " — " +
                t.action +
                " Expected — " +
                t.expected +
                " " +
                previewDescription(t.previewEntry),
            ),
        ]
      : []),
    ...environmentLines,
    "## External dependencies",
    ...dependencyReport(p),
    "## Permission decisions",
    ...p.events.filter((line) => line.includes("Permissions granted")),
    "## Verification tools and permissions",
    ...p.tasks.map((t) => t.id + " · " + describe(t.readiness)),
    ...p.evidence.map((e) => {
      const t = p.tasks.find((t) => t.id === e.id)!;
      return [
        "## " + e.id + " · " + e.time,
        e.revision === t.revision &&
        t.stage === "done" &&
        e === p.evidence.findLast((x) => x.id === t.id)
          ? "Current"
          : "Historical",
        t.action,
        t.expected,
        "Snapshot " + e.snapshot,
        ...(e.profile
          ? [
              "Codex profile · " + e.profile,
              "Approved verification access · " +
                (e.permissions?.map(grantText).join(", ") ||
                  "no additional permissions"),
            ]
          : []),
        e.check.runtime === "manual"
          ? "Manual result · " + (e.observation.ok ? "pass" : "fail")
          : "Exit " + e.observation.exit,
        "~~~~" + e.check.runtime + "\n" + e.check.script + "\n~~~~",
        ...(e.supplement
          ? [
              "Supplemental check",
              "~~~~" +
                e.supplement.runtime +
                "\n" +
                e.supplement.script +
                "\n~~~~",
            ]
          : []),
        ...(e.additional ?? []).map(
          (c) => "~~~~" + c.runtime + "\n" + c.script + "\n~~~~",
        ),
        "~~~~text\n" + e.observation.output + "\n~~~~",
        e.review || "Not approved",
        ...Object.entries(e.supplement?.bindings ?? e.check.bindings ?? {}).map(
          ([k, value]) => e.id + "." + k + " · " + value,
        ),
        ...(e.direction
          ? [
              "Repair · " + e.direction.category + " · " + e.direction.target,
              "Expected · " + e.direction.expected,
              "Observed · " + e.direction.observed,
              "Reason · " + e.direction.why,
              "Correction · " + e.direction.fix,
              "Preserve · " + e.direction.preserve,
              "Verify again · " + e.direction.confirm,
            ]
          : []),
        ...(e.diagnosis && !e.direction
          ? ["Diagnosis and suggested correction — " + e.diagnosis]
          : []),
      ].join("\n\n");
    }),
  ];
  const completion = [
    "# Completion report",
    "[Agent usage and handoffs](USAGE.md) · [Project knowledge](KNOWLEDGE.md)",
    ...(p.responsiveCheck ? [p.responsiveCheck] : []),
    summary(p).replaceAll("\n", "  \n"),
    p.status === "complete"
      ? "All outcomes, integrated behavior and independent reviews passed."
      : "Work remains open.",
    ...p.tasks.map(
      (t) => "## " + t.id + "\n\n" + (t.verdict || t.finding || t.stage),
    ),
  ];
  return {
    ...(p.behaviour ? { BEHAVIOUR: behaviourReport(p) } : {}),
    KNOWLEDGE: [
      ...register(p, s.flow(p.session).spec?.overview ?? ""),
      ...featureReport(p),
    ],
    ...(p.baseline ? { BASELINE: baselineReport(p) } : {}),
    IMPLEMENTATION: plan,
    VERIFICATION: verification,
    VERIFICATION_PLAN: verificationPlan(p),
    PROCEDURES: [
      "# Verification library",
      "Each procedure runs under its current permissions. Earlier results are recorded separately.",
      ...p.tasks
        .filter((t) => t.origin === "planned")
        .map((t) => {
          const methods = [
            t.suite ? "project commands" : "",
            t.walk ? "local browser walk" : "",
            t.walk?.start ? "disposable actor setup" : "",
            t.approvedSteps ? "reviewed browser steps" : "",
            t.approvedSupplement ? "reviewed supplemental script" : "",
            t.tools?.includes("inventory") ? "file inventory" : "",
          ].filter(Boolean);
          return (
            "## " +
            t.id +
            " · " +
            (t.feature || t.title) +
            "\n\n" +
            (methods.join(" · ") || "Task-specific verification") +
            "\n\n" +
            (t.acceptance?.procedure?.setup ?? "") +
            "\n\n" +
            (t.stage === "done"
              ? "Reviewed revision " + t.revision
              : "Awaiting current verification")
          );
        }),
    ],
    COMPLETION: completion,
    CORRECTIONS: correctionReport(p, readings(s.root, p.session)),
    PERFORMANCE: performance(p, readings(s.root, p.session)),
    USAGE: usageReport(readings(s.root, p.session)),
  };
}
export function persist(s: Store, p: Project) {
  s.db
    .prepare("INSERT OR REPLACE INTO implementations VALUES(?,?)")
    .run(p.session, JSON.stringify(p));
  mkdirSync(p.dir, { recursive: true, mode: 0o700 });
  const registry = join(p.dir, "REGISTRY.json");
  writeFileSync(registry + ".tmp", JSON.stringify(p.registry ?? [], null, 2), {
    mode: 0o600,
  });
  renameSync(registry + ".tmp", registry);
  const map = join(p.dir, "COMPONENTS.json");
  writeFileSync(map + ".tmp", JSON.stringify(componentMap(p), null, 2), {
    mode: 0o600,
  });
  renameSync(map + ".tmp", map);
  for (const [name, lines] of Object.entries(reports(p, s))) {
    const path = join(p.dir, name + ".md");
    const tmp = path + ".tmp";
    writeFileSync(tmp, lines.join("\n\n") + "\n", { mode: 0o600 });
    renameSync(tmp, path);
  }
}
export async function plan(
  s: Store,
  id: number,
  ask: Agent,
  signal: AbortSignal,
  notify: (s: string) => void,
  feedback = "",
) {
  const flow = s.flow(id),
    spec = flow.spec;
  const digest = contract(s, id);
  if (!spec || flow.phase !== "saved" || flow.target === "spec" || flow.pending)
    throw Error(
      "Regenerate the reviewed pair to lock an up-to-date specification and blueprint.",
    );
  if (flow.seal && flow.seal !== digest)
    throw Error(
      "The document pair changed after review. Regenerate both documents before planning.",
    );
  const drafts = s.drafts(id);
  const ids = spec.items.map((i) => i.id);
  for (const d of drafts) {
    const found = requirements(d.markdown || "");
    if (found.size !== ids.length || ids.some((i) => !found.has(i)))
      throw Error("Regenerate both documents. Requirement IDs have changed.");
  }
  const notes = s
    .notes(id)
    .filter(
      (n) =>
        n.scope !== "personal" &&
        (n.session === id || spec.items.some((i) => i.notes.includes(n.id))),
    );
  const earlier = load(s, id);
  const prior =
    earlier?.contract === digest && earlier.status === "proposed"
      ? earlier
      : undefined;
  const previous =
    prior?.planFeedback ?? (prior ? [missedRevision(prior)] : []);
  const planFeedback = [
    ...previous.filter((v): v is string => !!v && v !== feedback),
    ...(feedback ? [feedback] : []),
  ];
  const mobile = confirmedMobile(notes.filter((n) => n.session === id));
  const responsiveCheck = browserPolicy(
    drafts.map((d) => d.markdown).join("\n"),
    mobile
      ? [
          mobile === "responsive" ? "responsive mode" : "physical phone",
          ...planFeedback,
        ]
      : planFeedback,
  );
  // An interrupted revision must not leave the old proposal ready for approval.
  if (prior && feedback) {
    persist(s, {
      ...prior,
      planFeedback,
      reviewIssue: "Your requested changes still need review.",
    });
  }
  const requiredCases = projectCases(s.project);
  const inventory = files(s.project);
  const manager = environment(s.project, signal);
  notify("Verification · discovering Codex tools");
  const mcp = await manager.catalog();
  notify("Analyst · mapping external services and required configuration");
  const environmentInfo = capabilities();
  const hints = dependencyHints(s.project, inventory);
  const brief =
    flow.seal === digest && flow.blueprint
      ? projectBrief(spec, { ...flow.blueprint, visuals: spec.visuals })
      : undefined;
  const items = brief?.outcomes ?? spec.items;
  notify("Mapping project files, callers and tests locally");
  const repo = repository(
    s,
    inventory,
    [spec.overview, ...items.map((i) => i.text + " " + i.action)].join(" "),
  );
  const features = featureMemory(s, id, repo);
  const discoveryClues = featureHints(features);
  const discussion = reviewedSources(s, id, items, notes);
  let localProbe: Promise<boolean> | undefined;
  const probeLocal = () => (localProbe ??= fileCapability(signal));
  const progress = planningCheckpoint(s, id, digest, ask, notify);
  const map = await progress.call(
    "analyst",
    {
      verificationEnvironment: environmentInfo.guide,
      goal: spec.overview,
      feedback: planFeedback.join("\n"),
      mobileVerification: mobile,
      responsiveCheck,
      dependencyHints: hints,
      mcp,
      ...(brief
        ? { project: inventoryBrief(brief) }
        : { documents: drafts, requirements: spec.items }),
      inventory:
        JSON.stringify(inventory).length <= 7000 ? inventory : repo.shortlist,
      repository: repo.focus(),
      discoveryClues,
    },
    signal,
  );
  const detected: (Service & { requirements: string[] })[] = map.services ?? [];
  const sources = packet(s.project, map.files);
  const remembered = [
    ...new Set([...progress.files, ...(prior?.planningFiles ?? [])]),
  ];
  // Retain names only. Re-read bounded inventory entries on every attempt.
  for (let n = 0; n < remembered.length && n < 18; n += 6)
    recoverSources(s.project, inventory, sources, {
      missingFiles: remembered.slice(n, n + 6),
    });
  const planningFiles = () => sources.map((x) => x.path).slice(-18);
  progress.remember(planningFiles());
  notify("Verification · checking required permissions and project tools");
  const context = {
    projectFolder: s.project,
    replayLimits,
    projectChecks: requiredCases.length ? requiredCases : undefined,
    repository: repo.focus(sources.map((x) => x.path)),
    discoveryClues,
    verificationEnvironment: environmentInfo.guide,
    previewCapability,
    mobileVerification: mobile,
    mcp,
    dependencyHints: hints,
    detectedServices: detected,
    verification: await manager.inspect(inventoryTools(map.tools), {
      permissions: required(map.permissions),
      services: detected,
      plannedFiles: inventory,
    }),
    ...(brief ? { project: brief } : { documents: drafts }),
    notes,
    reviewedSources: discussion,
    analysis: map.assessment,
    sources,
    feedback: planFeedback.join("\n"),
    responsiveCheck,
    prior: prior?.tasks.map(({ id, title, depends, reads, writes }) => ({
      id,
      title,
      depends,
      reads,
      writes,
    })),
  };
  // A new instruction may change the premise of the last review. The new
  // proposal will be independently checked against the same approved files.
  const libraryRepair =
    feedback &&
    prior?.reviewedProposal &&
    /\b(?:remove|replace|without|avoid|exclude|instead of)\b/i.test(feedback)
      ? libraryScope(missingLibraries(prior.tasks), feedback)
      : undefined;
  let correction = feedback
    ? libraryRepair
      ? feedback
      : ""
    : (prior?.reviewIssue ?? "");
  let scope: PlanRepair | undefined =
    libraryRepair ?? (correction ? prior?.repairScope : undefined);
  let priorReview:
    { reason: string; correction: string; examples: unknown } | undefined;
  let previousProposal = libraryRepair
    ? prior?.reviewedProposal
    : correction
      ? prior?.rejectedProposal
      : undefined;
  let lastAudit: string | undefined;
  let rebuild = false;
  const failures = new Map<string, number>();
  // Share one hard ceiling between local and semantic corrections. A bad
  // draft shouldn't consume the first independent review correction.
  let rejections = 0;
  let delegated = false;
  for (let i = 0; i < (delegated ? 6 : 5); i++) {
    notify("Planner · mapping outcomes and dependencies");
    let proposal: any = previousProposal;
    let checkingDraft = false;
    let gaps: ReturnType<typeof assignmentGaps>;
    try {
      if (scope && previousProposal) {
        for (const group of repairGroups(previousProposal, scope)) {
          notify("Updating only " + [...group.ids, ...group.fields].join(", "));
          checkingDraft = false;
          const draft = await progress.call(
            "planner",
            {
              ...repairPacket(context, proposal, group, correction),
              requirementIds: ids,
              ...(rebuild ? { rebuild: true } : {}),
            },
            signal,
          );
          checkingDraft = true;
          proposal = mergeRepair(proposal, group, expandPlannerDraft(draft));
        }
      } else {
        proposal = await progress.call(
          "planner",
          { ...context, correction, previousProposal, requirementIds: ids },
          signal,
        );
        checkingDraft = true;
        proposal = expandPlannerDraft(proposal);
      }
      previousProposal = proposal;
      gaps = assignmentGaps(proposal.tasks, ids);
      if (gaps) throw Error(gaps.reason);
      validate(s.project, proposal.tasks, ids);
      for (const a of proposal.tasks)
        if (a.tools?.includes("inventory")) required(a.permissions);
      const organized = consolidateSuites(proposal.browserPlan);
      if (organized !== proposal.browserPlan) {
        previousProposal = proposal = { ...proposal, browserPlan: organized };
        notify(
          "Combined matching browser assignments without changing access.",
        );
      }
      const audited = auditAssignments(
        proposal.tasks,
        proposal.journeyTools,
        proposal.browserPlan,
      );
      if (audited.some((a, n) => a !== proposal.tasks[n])) {
        notify(
          "Prepared read-only inventory checks with prerequisite files and no extra permissions.",
        );
        previousProposal = proposal = { ...proposal, tasks: audited };
      }
      const rules = sharedRules(proposal.sharedDecisions, ids);
      if (proposal.sharedDecisions)
        previousProposal = proposal = { ...proposal, sharedDecisions: rules };
      if (!proposal.journey?.trim()) throw Error("Missing integration journey");

      const tasks = items.map((item) => {
        const a: Assignment = proposal.tasks.find(
          (t: Assignment) => t.id === item.id,
        );
        if (a.instructions !== undefined && !a.instructions.trim())
          throw Error("Provide implementation instructions for " + item.id);
        return task(
          a.feature
            ? { ...a, feature: a.feature.trim().replace(/\s+/g, " ") }
            : a,
          item.id,
          item.action,
          item.expected,
        );
      });
      tasks.push(
        task(
          {
            id: "FINAL",
            repeatBrowserTask: proposal.repeatBrowserTask || undefined,
            tools: needs(proposal.journeyTools),
            services: proposal.journeyServices,
            permissions: required(proposal.journeyPermissions),
            title: "Integrated user journey",
            reads: [],
            writes: [],
            depends: ids,
          },
          "",
          proposal.journey,
          spec.example,
          "integration",
        ),
      );
      const manual = [...(proposal.manual ?? [])];
      const browserCoverage = arrangeBrowsers(
        s.project,
        tasks,
        proposal.browserPlan,
        manual,
        responsiveCheck,
        spec.items,
      );
      sharePreservation(tasks);
      validateAssignments(tasks);
      const inferred = bindVerification(tasks);
      // A disposable copy needs the modules imported by its entry points.
      // Stay within the proposed paths and show additions to the reviewer.
      const allowed = new Set(tasks.flatMap((t) => [...t.reads, ...t.writes]));
      const linked = new Map<string, string[]>();
      for (const t of tasks) {
        if (
          t.origin !== "planned" ||
          t.suite ||
          t.permissions?.length !== 1 ||
          t.permissions[0] !== "workspace-write" ||
          !t.tools?.some((k) => k === "node" || k === "python")
        )
          continue;
        const inputs = repo.linkedInputs([...t.reads, ...t.writes], allowed);
        if (!inputs.length) continue;
        linked.set(t.id, inputs);
        t.reads = [...t.reads, ...inputs];
      }
      const inspectTask = async (t: Task) => {
        t.readiness = await manager.inspect(t.tools!, {
          previewEntry: t.previewEntry,
          manualBrowser: t.manualBrowser,
          permissions: t.permissions,
          services: t.services,
          writes: t.writes,
          plannedFiles: tasks.flatMap((x) => x.writes),
        });
      };
      for (const t of tasks) {
        t.tools = needs(t.tools);
        if (
          t.tools.includes("inventory") &&
          context.repository.indexed !== context.repository.files
        )
          throw Error(
            "Choose a targeted check for " +
              t.id +
              " because inventory cannot compare unindexed files.",
          );
        t.services = mergeServices(
          t.services,
          detected.filter((d) => d.requirements?.includes(t.id)),
        );
        t.permissions = required(t.permissions);
        if (
          t.tools.includes("inventory") &&
          (t.tools.length !== 1 ||
            t.origin !== "planned" ||
            t.writes.length ||
            t.permissions.length ||
            t.services.length ||
            t.manualBrowser ||
            t.suite)
        )
          throw new AuditConflict({ ids: [t.id], fields: [] });
        if (t.tools.includes("browser"))
          Object.assign(
            t,
            previewScope(
              t.services,
              t.permissions,
              process.env.DELIBERATOR_PREVIEW_URL,
            ),
          );
        await inspectTask(t);
      }
      for (const detectedService of detected) {
        if (
          !tasks.some((t) =>
            t.services?.some(
              (s) =>
                s.name.toLowerCase() === detectedService.name.toLowerCase(),
            ),
          )
        )
          throw Error(
            "Map the identified service " +
              detectedService.name +
              " to the exact task or journey that needs it.",
          );
      }
      const setup = briefing(
        manual,
        tasks.map((t) => t.id),
      );
      // Carry built-in setup answers here. Check grant scopes after the complete plan exists.
      if (prior?.briefing) {
        const accepted = prior.briefing.accepted;
        setup.accepted = topics({ briefing: setup, tasks })
          .filter(
            (t) =>
              t.step?.kind === "setup" &&
              browserChecks.some((c) => c.setup === t.step?.action) &&
              accepted.includes(t.key),
          )
          .map((t) => t.key);
      }
      const existingWrites = [
        ...new Set(
          tasks
            .flatMap((t) => t.writes)
            .filter((path) => inventory.includes(path)),
        ),
      ];
      checkBaselineInputs(tasks);
      planJourneys(tasks);
      const localReady =
        tasks.some(
          (t) =>
            t.previewEntry && t.readiness?.browser === "deliberator_browser",
        ) && !process.env.DELIBERATOR_PREVIEW_URL
          ? await probeLocal()
          : false;
      await automateLocal(
        s.project,
        { tasks, briefing: setup, status: "proposed" },
        signal,
        probeLocal,
      );
      if (localReady)
        planLocalChecks(
          tasks,
          setup.manual
            .filter((m) => m.kind === "later")
            .flatMap((m) => m.tasks),
        );
      checkingDraft = false;
      notify("Reviewer · checking the plan");
      const regressions = relevantCases(s, tasks, requiredCases);
      const reviewInput = () => ({
        missingLibraries: missingLibraries(tasks),
        ...context,
        projectChecks: undefined,
        regressions: regressions.length ? regressions : undefined,
        replayIds: environmentInfo.preview
          ? tasks.filter(eligible).map((t) => t.id)
          : [],
        repository: repo.focus([
          ...existingWrites,
          ...sources.map((x) => x.path),
        ]),
        integrationIds: linkedEdits(tasks),
        interactionRisks: interactionRisks(tasks),
        inferredVerification: inferred.length
          ? inferred.slice(0, 12)
          : undefined,
        recheckRisks: recheckRisks(tasks),
        sharedWriters: sharedWriters(tasks),
        replayOptions: replayOptions(tasks),
        existingWrites,
        affected: existingWrites.length
          ? repo.impact(existingWrites)
          : undefined,
        priorReview,
        runnerSettings: tasks.flatMap((t) =>
          (t.runnerSettings ?? []).map((r) => ({ id: t.id, ...r })),
        ),
        sources: [
          ...sources,
          ...packet(
            s.project,
            existingWrites.filter(
              (path) => !sources.some((x) => x.path === path),
            ),
            120000,
          ),
        ],
        proposal: {
          ...proposal,
          manual: setup.manual,
          journey: tasks.at(-1)!.action,
          browserPlan: proposal.browserPlan
            ? {
                ...proposal.browserPlan,
                mobileTasks: browserCoverage
                  .filter((c) => c.mobile)
                  .map((c) => c.id),
                responsiveTasks: browserCoverage
                  .filter((c) => c.responsive)
                  .map((c) => c.id),
              }
            : proposal.browserPlan,
        },
        browserCoverage,
        localBrowserCapabilities: localReady
          ? "Probed local Chromium file launch and control interaction. Eligible standalone browser-only tasks sharing a direct HTML entry can use fresh in-page tests, DOM checkpoints, fault timing and separate HTTP navigation. Each verificationPlan.localJourney is already scheduled automatically with these capabilities, including FINAL. Do not request duplicate manual steps."
          : "No verified direct-file driver. Require an alternative for internal browser checks. HTTP MCP cannot inspect JavaScript or open file URLs.",
        verificationPlan: tasks.map((task) => {
          const { id, tools, readiness, permissions, verifyAfter, suite } =
            task;
          // Match the transitive sources the reviewer can actually inspect.
          // Ordering gates alone provide no approved evidence.
          const owners = new Set<string>();
          const freshOptions = standaloneOptions(tasks, task);
          if (task.origin === "planned" && !task.writes.length) {
            for (const id of task.depends) owners.add(id);
            for (const id of owners)
              for (const parent of tasks.find((x) => x.id === id)?.depends ??
                [])
                owners.add(parent);
          }
          return {
            ...(freshOptions.length ? { freshOptions } : {}),
            ...(owners.size ? { reviewedPrerequisites: [...owners] } : {}),
            // Describe ownership before the reviewer creates examples. A
            // prerequisite is a possible source, never proof of a result.
            ...(owners.size >= 2
              ? {
                  comparisonOnlyCandidates: tasks
                    .filter((x) => owners.has(x.id))
                    .map((x) => ({
                      id: x.id,
                      scope: x.suite
                        ? "command suite"
                        : x.tools?.includes("inventory")
                          ? "inventory"
                          : "independent",
                    })),
                }
              : {}),
            localJourney: task.localJourney
              ? {
                  entry: task.previewEntry,
                  automatic:
                    "Open directly in Chromium with local assets. Run the entire assigned action, acceptance examples and recovery checks in disposable pages, capture live state and layout, independently review evidence.",
                  additional: task.directFile,
                }
              : undefined,
            sharedJourneys: task.journeys,
            baselineInputs: task.baselineInputs,
            linkedInputs: linked.get(id),
            canCheckOriginals: canCheckOriginals(task),
            sharedAfter: suite?.sharedAfter,
            verifyAfter,
            permissions,
            id,
            tools,
            readiness,
          };
        }),
      });
      const reviewKey = hash(JSON.stringify(reviewInput()));
      priorReview = progress.feedback(reviewKey) ?? priorReview;
      let focused: Awaited<
        ReturnType<typeof repairExamples | typeof repairSelection>
      >;
      const reviewPlan = async () => {
        if (!focused) return ask("planReview", reviewInput(), signal);
        const { reviewIds, retained, candidates } = focused;
        const result = await ask(
          "planReview",
          {
            ...reviewInput(),
            reviewIds,
            priorReview: {
              ...priorReview,
              examples: undefined,
              retained,
              candidates,
              originalErrors: focused.originalErrors,
              replayReplacements: focused.replayReplacements,
              replayBudget: focused.replayBudget,
            },
          },
          signal,
        );
        if (result.approved !== true) return result;
        const rows = result.examples;
        if (
          !Array.isArray(rows) ||
          rows.length !== reviewIds.length ||
          !reviewIds.every((id) => rows.some((r) => r.id === id))
        )
          return { ...result, examples: [] };
        return { ...result, examples: [...retained, ...rows] };
      };
      const reviewWithRetry = () =>
        retryGeneration(signal, reviewPlan, () =>
          notify(
            "The plan review was interrupted. Retrying once with the same plan.",
          ),
        );
      let review = await reviewWithRetry();
      let runnerSources: Record<string, string> | undefined;
      if (
        review.approved === false &&
        Array.isArray(review.runnerSettings) &&
        review.runnerSettings.length
      ) {
        const supplied = reconcileSettings(
          tasks,
          reviewInput().sources,
          review.runnerSettings,
        );
        if (supplied.length) {
          runnerSources = Object.fromEntries(
            supplied.map((r) => [r.path, r.digest]),
          );
          for (const t of tasks) {
            const bindings = supplied
              .filter((r) => r.tasks.includes(t.id))
              .map(({ setting, path, line }) => ({ setting, path, line }));
            if (!bindings.length) continue;
            t.runnerSettings = bindings;
            await inspectTask(t);
          }
          notify(
            "Rechecking runner-provided settings against the source and effective readiness",
          );
          planJourneys(tasks);
          review = await reviewWithRetry();
        }
      }
      let exampleIssue: string | undefined;
      let selectionTried = false;
      for (let attempt = 0; review.approved === true; attempt++) {
        let selecting = false;
        try {
          attachExamples(
            tasks,
            structuredClone(review.examples),
            existingWrites,
            items,
          );
          for (const t of tasks) delete t.replacements;
          applyCases(tasks, regressions, review.superseded);
          selecting = true;
          linkFinalCases(tasks);
          selecting = false;
          selectReplays(tasks);
          checkFinalReplay(tasks);
          const overlap =
            attempt === 0 && repeatedReview(tasks, review.examples);
          if (overlap) {
            notify(
              "Reviewer · checking which repeated runs are required before final verification",
            );
            priorReview = {
              reason: review.reason,
              correction: overlap.correction,
              examples: review.examples,
            };
            focused = overlap.focus;
            review = await reviewWithRetry();
            continue;
          }
          for (const task of tasks) delete task.walk;
          if (environmentInfo.preview && review.walks)
            attachWalks(
              tasks,
              review.walks,
              process.env.DELIBERATOR_PREVIEW_URL!,
            );
          if (review.integrations !== undefined)
            attachContracts(tasks, review.integrations);
          break;
        } catch (error) {
          signal.throwIfAborted();
          const reason = error instanceof Error ? error.message : String(error);
          if (
            attempt >= 2 ||
            (attempt && !focused && (!selecting || selectionTried))
          ) {
            exampleIssue = reason;
            break;
          }
          priorReview = {
            reason: review.reason,
            correction: reason,
            examples: review.examples,
          };
          progress.correct(reviewKey, priorReview);
          const repairReplay = selecting && !selectionTried;
          selectionTried ||= selecting;
          focused = repairReplay
            ? await repairSelection(
                ask,
                signal,
                tasks,
                review.examples,
                reason,
                notify,
              )
            : attempt
              ? undefined
              : await repairExamples(
                  ask,
                  signal,
                  reviewInput(),
                  tasks,
                  review.examples,
                  items,
                  notify,
                );
          notify(
            focused
              ? "Reviewer · checking corrections, dependencies and final journey"
              : "Reviewer · correcting incomplete acceptance examples",
          );
          const originalRows = review.examples;
          review = await reviewWithRetry();
          // A rejected replacement may need several checks. Keep every other
          // task and the selected replay fixed. Never self-approve a repair.
          if (
            repairReplay &&
            focused?.replayReplacements &&
            review.approved === false &&
            review.correction?.trim() &&
            !review.missingFiles?.length &&
            !review.runnerSettings?.length &&
            !review.affectedSections?.length &&
            !review.affectedTasks?.some((id: string) => id !== "FINAL")
          ) {
            const revised = await repairSelection(
              ask,
              signal,
              tasks,
              originalRows,
              reason,
              notify,
              { feedback: review.correction, candidate: focused.candidates[0] },
            );
            if (revised) {
              focused = revised;
              priorReview = { ...priorReview, correction: review.correction };
              notify("Reviewer · checking revised final scenarios");
              review = await reviewWithRetry();
            }
          }
        }
      }
      const missingBefore =
        review.approved === true && !exampleIssue
          ? tasks.filter(
              (t) =>
                t.origin === "planned" &&
                t.suite &&
                !t.suite.before &&
                t.acceptance?.procedure &&
                t.acceptance.preserve.some((e) => e.before !== null),
            )
          : [];
      if (missingBefore.length) {
        review = {
          ...review,
          approved: false,
          affectedTasks: [],
          affectedSections: ["browserPlan"],
          correction:
            "Supply original before commands in browserPlan for " +
            missingBefore.map((t) => t.id).join(", ") +
            ". Use only unchanged runner behavior, never new features. Keep all post-edit procedures.",
        };
      }
      const issue =
        exampleIssue ??
        (review.approved === true && review.reason?.trim()
          ? undefined
          : review.correction?.trim() ||
            review.reason?.trim() ||
            "The reviewer could not confirm the plan.");
      const added =
        issue && !exampleIssue && i < 4 && rejections < 2
          ? recoverSources(s.project, inventory, sources, review)
          : [];
      if (added.length) progress.remember(planningFiles());
      const nextScope =
        repairScope(review, ids) ??
        (issue ? libraryScope(missingLibraries(tasks), issue) : undefined);
      const changedFinding =
        i < 4 &&
        nextScope &&
        priorReview &&
        issue !== priorReview.correction &&
        (nextScope.ids.length < ids.length || nextScope.fields.length > 0);
      if (
        issue &&
        !delegated &&
        !exampleIssue &&
        i < 4 &&
        (rejections === 0 || added.length || changedFinding)
      ) {
        rejections++;
        rebuild = false;
        correction = issue;
        if (added.length) {
          context.repository = repo.focus(sources.map((x) => x.path));
          correction +=
            "\nNewly supplied sources: " +
            added.join(", ") +
            ". Resolve the findings using their contents before resubmitting.";
          notify("Retrieved missing planning sources · " + added.join(", "));
        }
        scope = nextScope;
        priorReview = {
          reason: review.reason,
          correction: issue,
          examples: review.examples,
        };
        notify(
          "The reviewer found a gap. I’ll revise the draft and check it again.",
        );
        continue;
      }
      // One exception-only handoff. The manager may direct a journey
      // rewrite, never change assignments, access or acceptance criteria.
      if (
        issue &&
        !delegated &&
        !exampleIssue &&
        review.approved === false &&
        rejections &&
        nextScope?.fields.length === 1 &&
        nextScope.fields[0] === "journey" &&
        !nextScope.ids.length &&
        !review.runnerSettings?.length &&
        !review.missingFiles?.length &&
        review.correction?.trim()
      ) {
        notify("Project manager · investigating the final verification plan");
        const decision = await retryGeneration(signal, () =>
          ask(
            "planManager",
            {
              journey: proposal.journey,
              finding: issue,
              previous: priorReview?.correction,
              requirements: items.map(({ id, action, expected }) => ({
                id,
                action,
                expected,
              })),
              limits: replayLimits,
              ...(focused?.replayBudget
                ? { replayBudget: focused.replayBudget }
                : {}),
            },
            signal,
          ),
        );
        if (
          decision?.action === "retry" &&
          decision.guidance?.trim() &&
          decision.guidance.length <= 1600
        ) {
          delegated = true;
          rebuild = false;
          scope = nextScope;
          correction = issue + "\nManager guidance: " + decision.guidance;
          priorReview = {
            reason: review.reason,
            correction: issue,
            examples: review.examples,
          };
          notify("Project manager · delegating one journey correction to Luna");
          continue;
        }
      }
      signal.throwIfAborted();
      const p: Project = {
        regressionDigest: hash(JSON.stringify(requiredCases)),
        environmentPlan: environmentPlan(environmentInfo, tasks),
        features,
        rules,
        session: id,
        runnerSources,
        planningFiles: planningFiles(),
        planFeedback,
        responsiveCheck,
        briefing: setup,
        dir: join(s.root, "implementation", String(id), randomUUID()),
        contract: digest,
        review: review.reason || issue,
        reviewIssue: issue,
        rejectedProposal: issue ? proposal : undefined,
        reviewedProposal:
          !issue && missingLibraries(tasks).length ? proposal : undefined,
        repairScope: issue ? nextScope : undefined,
        mode: "autonomous",
        status: "proposed",
        tasks,
        items,
        notes,
        approved: [],
        events: [],
        evidence: [],
      };
      if (prior) inheritPermissions(prior, p);
      if (!issue) {
        setup.manual.push(...setupGaps(tasks, setup.manual));
        p.baseline = baselinePlan(s.project, tasks, inventory);
        p.behaviour = prepareBehaviour(s.project, p);
        for (const t of tasks) {
          const record = p.baseline[t.id];
          if (record) record.impact = repo.impact([...new Set(t.writes)]);
        }
      }
      for (const t of tasks)
        if (t.integration) t.planKey = integrationKey(s.project, t, tasks);
      verifyContract(s, p);
      event(
        p,
        issue
          ? "Review pending. Implementation is locked."
          : "Plan reviewed. No source changes authorized yet.",
      );
      mkdirSync(p.dir, { recursive: true, mode: 0o700 });
      repo.save(p.dir, tasks, p.items);
      bindInventory(p);
      persist(s, p);
      if (!issue) progress.clear();
      return p;
    } catch (e) {
      if (signal.aborted || !checkingDraft) throw e;
      correction = e instanceof Error ? e.message : String(e);
      const targetedAudit =
        e instanceof AuditConflict && i < 4 && correction !== lastAudit;
      if (targetedAudit) {
        scope = e.scope;
        lastAudit = correction;
      } else if (!(e instanceof AuditConflict)) {
        const affected = ids.filter((id) =>
          correction.split(/[^A-Za-z0-9-]+/).includes(id),
        );
        if (affected.length) scope = { ids: affected, fields: [] };
      }
      const mechanical = structuralScope(correction, ids);
      scope = mechanical ?? scope;
      if (gaps) scope = gaps.scope;
      const count = (failures.get(correction) ?? 0) + 1;
      failures.set(correction, count);
      rebuild = count === 2;
      const structural =
        !(e instanceof AuditConflict) &&
        (!!scope || !!gaps) &&
        count <= 2 &&
        i < 4;
      if (rebuild && structural && !scope)
        correction +=
          " Reconstruct the task list from the approved requirement IDs, omitting unknown assignments.";
      else if (rebuild && structural)
        correction +=
          " Rebuild only the flagged sections from approved requirements and valid graph IDs. Discard the failed draft for these sections instead of repeating its patch.";
      if (i >= 1 && !targetedAudit && !structural) {
        const held: Project = {
          session: id,
          planningFiles: planningFiles(),
          planFeedback,
          responsiveCheck,
          dir: join(s.root, "implementation", String(id), randomUUID()),
          contract: digest,
          status: "proposed",
          mode: "autonomous",
          review: "The draft needs correction before review.",
          reviewIssue: correction,
          rejectedProposal: proposal,
          ...(e instanceof AuditConflict
            ? { repairScope: e.scope }
            : mechanical
              ? { repairScope: mechanical }
              : {}),
          briefing: briefing(),
          items,
          notes,
          tasks: [],
          approved: [],
          events: [],
          evidence: [],
        };
        verifyContract(s, held);
        event(held, "Draft validation pending. Implementation is locked.");
        persist(s, held);
        progress.clear();
        return held;
      }
      notify(
        "The draft needs a correction. I’ll retry with the previous plan.",
      );
    }
  }
  throw Error(correction);
}

// A full prerequisite rerun at the very start of the remaining journey
// can use a sealed component immediately after the approved replay prefix.
// Test the actual expanded limits on a copy. Only a reviewed plan may
// change the order, move the work or choose a separate implementation.
export function checkFinalReplay(tasks: Task[]) {
  const final = tasks.find((t) => t.origin === "integration");
  const p = final?.acceptance?.procedure;
  const ids = p?.repeatCases ?? [];
  if (
    !p?.supplement ||
    ids.length >= replayLimits.maxMatrices ||
    ids.length !== (p.replayScripts?.length ?? 0)
  )
    return;
  const match =
    /^\s*(?:(?:independently|separately)\s+)?(?:repeat|rerun|execute|replay)\s+(R-\d+)['’]s\s+(?:full|entire|complete)\s+(?:[a-z][\w-]*\s+){0,3}(?:matrix|suite|script)\b/i.exec(
      p.supplement,
    );
  if (!match) return;
  const owner = match[1].toUpperCase();
  if (ids.includes(owner)) return;
  const trial = structuredClone(tasks);
  const next = trial.find((t) => t.origin === "integration")!.acceptance!
    .procedure!;
  next.repeatCases = [...ids, owner];
  delete next.replayScripts;
  try {
    linkFinalCases(trial);
    selectReplays(trial);
  } catch {
    return;
  }
  if (
    !trial
      .find((t) => t.origin === "integration")
      ?.acceptance?.procedure?.replayScripts?.includes(owner)
  )
    return;
  throw Error(
    "FINAL begins its supplement with a complete rerun of " +
      owner +
      ". The complete script fits as the next repeatCases entry. Schedule that fresh replay in order and retain all additional observations in the supplement. If independent implementation or a different setup is essential, specify the distinct required steps and compatible setup explicitly. Preserve all original comparisons and checkpoints.",
  );
}
