import { automaticGrant, permissionMode } from "./permission-mode.ts";
import {
  browserChecks,
  missedRevision,
  previewDescription,
} from "./browser-plan.ts";
import type { Project } from "./graph.ts";
import { grantText, type Grant } from "./permissions.ts";
import { join } from "node:path";

export type ManualStep = {
  kind: "account" | "administrator" | "installation" | "setup" | "later";
  action: string;
  tasks: string[];
};
export type Briefing = {
  manual: ManualStep[];
  accepted: string[];
  declined?: string;
  paused?: boolean;
  history: { question: string; answer: string }[];
};
export type Topic = {
  key: string;
  grant?: Grant;
  step?: ManualStep;
  type: "replacement" | "permission" | "manual" | "later" | "check";
  title: string;
  why: string;
  tasks: string[];
};
export function briefing(
  manual: ManualStep[] = [],
  ids: string[] = [],
): Briefing {
  for (const step of manual) {
    if (
      !step.action?.trim() ||
      !step.tasks?.length ||
      step.tasks.some((id) => !ids.includes(id))
    )
      throw Error("Link every manual setup action to its exact tasks.");
  }
  return { manual, accepted: [], history: [] };
}

function reason(g: Grant) {
  if (g === "workspace-write")
    return "Build tools may need to create files. This lets verification commands write anywhere in this workspace.";
  if (g === "local-server")
    return "I need to start a local server to try the app. This also allows commands to make outbound connections to the internet.";
  if (g === "external-network")
    return "I need to contact an external service. This also lets verification commands reach other sites.";
  if (g === "browser")
    return "I need to open the local app and interact with it to check visible results.";
  return (
    "I need to use " +
    grantText(g) +
    " to check the app. You may need to sign in."
  );
}
function toolAdvice(tool: string) {
  if (tool === "browser")
    return "Set up Playwright MCP or install the optional Playwright package and Chrome or Chromium.";
  if (tool.startsWith("env:"))
    return "Set this variable outside the chat in the environment used to launch Deliberator.";
  if (tool.startsWith("mcp:"))
    return "Connect this MCP provider in Codex and sign in if required.";
  if (tool.startsWith("pyroot:"))
    return (
      "Check the package directory " +
      tool.slice(7) +
      " used by the project runner or revise the plan."
    );
  if (tool.startsWith("py:"))
    return (
      "I couldn’t locate the Python module " +
      tool.slice(3) +
      " in the interpreter’s installed packages. If your project runner supplies it, ask me to use that runner. Otherwise check the Python environment and say “check again”."
    );
  if (tool.startsWith("package:"))
    return "Install the dependency using the project’s package manager.";
  return "Install the required tool or make it available on PATH. If an administrator is needed, complete that step outside Deliberator.";
}
export function topics(p: Pick<Project, "tasks" | "briefing">) {
  const all = new Map<string, Topic>();
  function add(
    type: Topic["type"],
    id: string,
    title: string,
    why: string,
    tasks: string[],
    step?: ManualStep,
    grant?: Grant,
  ) {
    const key = type + " " + id;
    const prior = all.get(key);
    all.set(key, {
      type,
      ...(grant ? { grant } : {}),
      key,
      step,
      title,
      why,
      tasks: [...new Set([...(prior?.tasks ?? []), ...tasks])],
    });
  }
  for (const t of p.tasks) {
    for (const change of t.replacements ?? [])
      add(
        "replacement",
        t.id + " " + change,
        "Previously verified behavior would change. " + change,
        "Do you agree to replace this behavior?",
        [t.id],
      );
    for (const g of t.readiness?.access?.requested ?? [])
      add("permission", g, grantText(g), reason(g), [t.id], undefined, g);
  }
  for (const m of p.briefing?.manual ?? []) {
    if (m.kind === "later") {
      add(
        "later",
        m.action,
        "Possible interruption later — " + m.action,
        "This needs a human after work starts. We can revise the plan to look for an automated alternative.",
        m.tasks,
        m,
      );
      continue;
    }
    add(
      "manual",
      m.kind + " " + m.action,
      m.kind + " — " + m.action,
      "Please handle this outside Deliberator. I can record your confirmation but cannot verify this step automatically.",
      m.tasks,
      m,
    );
  }
  for (const t of p.tasks) {
    const r = t.readiness;
    if (!r?.access) {
      add(
        "check",
        "unverified",
        "Check the workspace",
        "I need to inspect this task’s permissions and tools.",
        [t.id],
      );
      continue;
    }
    for (const s of r.services ?? []) {
      if (s.optional) continue;
      if (s.remote && s.credentials.length)
        add(
          "manual",
          "account " + s.name,
          "Access to " + s.name,
          "Do you have access to a test account or an authorized test environment? I can check variable names, but I cannot confirm account access during planning.",
          [t.id],
        );
      for (const key of [...s.missing, ...s.unknown]) {
        add(
          "check",
          "configuration " + key,
          (s.credentials.includes(key) ? "Credential " : "Setting ") +
            key +
            " for " +
            s.name,
          "Configure " +
            key +
            " outside the chat. If you changed your shell environment, restart from that shell and use /resume. Never paste the value here.",
          [t.id],
        );
      }
    }
    for (const m of r.access.missing)
      add(
        "check",
        "policy " + m,
        m,
        "Codex permissions cannot grant administrator access. Resolve this in your environment or ask for a different plan.",
        [t.id],
      );
    for (const tool of r.missing) {
      if (
        r.services?.some(
          (s) =>
            tool === s.name + " configuration" ||
            [...s.missing, ...s.unknown].some((k) => tool === "env:" + k),
        )
      )
        continue;
      add("check", "tool " + tool, "Missing " + tool, toolAdvice(tool), [t.id]);
    }
    for (const tool of r.available.filter(
      (n) => n.startsWith("mcp:") && !r.authenticatedTools?.includes(n),
    ))
      add(
        "manual",
        tool,
        "Access to " + tool,
        "Can you confirm the connected provider is signed in and authorized for this check?",
        [t.id],
      );
  }
  return [...all.values()]
    .sort((a, b) => Number(a.type === "check") - Number(b.type === "check"))
    .map((item) => ({
      ...item,
      key: JSON.stringify([item.key, item.tasks.sort()]),
    }));
}

export function coveredByMode(item: Topic, p: Project) {
  return (
    item.type === "permission" &&
    item.key !== p.briefing?.declined &&
    !!item.grant &&
    automaticGrant(item.grant)
  );
}
function asked(p: Project) {
  return topics(p).filter((item) => !coveredByMode(item, p));
}
export function remaining(p: Project) {
  return asked(p).filter(
    (item) => item.type === "check" || !p.briefing?.accepted.includes(item.key),
  );
}
function browserFollowUp(topic: Topic) {
  return (
    topic.type === "later" &&
    browserChecks.find((c) => topic.step?.action === c.later)
  );
}

// Keep the displayed count and the approval handler on the same grouping.
function questions(items: Topic[]) {
  const groups: Topic[][] = [];
  const browser: Topic[] = [];
  for (const item of items) {
    if (!browserFollowUp(item)) groups.push([item]);
    else {
      if (!browser.length) groups.push(browser);
      browser.push(item);
    }
  }
  return groups;
}

export function currentTopics(p: Project) {
  return questions(remaining(p))[0] ?? [];
}

export function questionNumber(p: Project) {
  const total = questions(asked(p)).length;
  return total - questions(remaining(p)).length + 1 + "/" + total;
}

export function promptFor(p: Project) {
  if (missedRevision(p))
    return "Your request to simulate a phone in the desktop browser hasn’t been applied. Say “retry planning” to apply it.";
  if (p.reviewIssue)
    return (
      "Review still open. No work has started.\n" +
      p.reviewIssue +
      "\nAsk me about the issue or say “retry planning” to try again."
    );
  const current = currentTopics(p);
  const next = current[0];
  if (!next && permissionMode() === "Read Only")
    return "Plan saved. Use /permissions to allow implementation.";
  if (!next)
    return [
      p.tasks.some((t) => t.directFile)
        ? "I’ll also open the local HTML file directly and record browser interactions."
        : "",
      p.briefing?.manual.some((m) => m.kind === "later")
        ? "I’ll ask for your help with the agreed checks later."
        : "",
      Object.keys(p.baseline ?? {}).length
        ? "After approval I’ll check what should keep working before editing. See " +
          join(p.dir, "BASELINE.md")
        : "",
      "Ready to begin? Say “show plan” to review the details or “approve plan” to let me edit the project and run checks automatically.",
      permissionMode() === "Full Access"
        ? "Full Access is enabled for verification commands."
        : "I’ll ask before expanding the scope or using new permissions.",
    ]
      .filter(Boolean)
      .join("\n");
  const prefix =
    p.briefing?.declined === next.key
      ? "On hold. We can talk through another way.\n"
      : "";
  if (next.type === "permission")
    return (
      prefix +
      next.why +
      (next.title === grantText("browser") && p.tasks.some((t) => t.walk)
        ? " I’ll replay planned interactions in fresh local Playwright contexts and record visible results and GET responses." +
          (p.tasks.some((t) => t.walk?.start)
            ? " I’ll reuse disposable demo sign-in state in memory for matching checks and discard it after this run."
            : "")
        : "") +
      "\nMay I use this access for the planned checks?"
    );
  if (next.type === "later") {
    const labels = current.flatMap((t) => {
      const check = browserFollowUp(t);
      return check ? [check.label] : [];
    });
    if (labels.length)
      return (
        prefix +
        "Once it’s built, I’ll guide you through checking " +
        new Intl.ListFormat("en").format(labels) +
        ". Can you report what happens and repeat affected checks after fixes?"
      );
    return (
      prefix +
      "I’ll need your help later with this step. " +
      next.step?.action +
      "\nWould you be able to do that when the time comes?"
    );
  }
  if (next.type === "replacement") return prefix + next.title + "\n" + next.why;
  if (next.type === "manual") {
    const check = browserChecks.find(
      (c) => next.step?.kind === "setup" && next.step.action === c.setup,
    );
    if (check) return prefix + check.question;
    if (!next.step) return prefix + next.title + "\n" + next.why;
    return prefix + next.step.action + "\nIs that taken care of?";
  }
  return (
    prefix +
    next.title +
    "\n" +
    next.why +
    "\nWhen it’s ready, say “check again”. To start only independent work, say “approve ready tasks only”."
  );
}
export function planDetails(p: Project) {
  const list = topics(p);
  return [
    "I’ve mapped " +
      p.items.length +
      " outcomes. Let’s cover what needs your attention before any edits.",
    ...p.tasks.map(
      (t) =>
        t.id +
        " · " +
        t.title +
        " · " +
        (t.depends.length ? "after " + t.depends.join(", ") : "independent") +
        " · " +
        (t.writes.join(", ") || "verification only"),
    ),
    ...new Set(
      p.tasks
        .filter((t) => t.previewEntry)
        .map((t) => previewDescription(t.previewEntry)),
    ),
    ...list.map(
      (i) =>
        (p.briefing?.accepted.includes(i.key) || coveredByMode(i, p)
          ? "✓ "
          : "• ") +
        i.title +
        " · " +
        i.tasks.join(", "),
    ),
    ...(p.baseline ? [join(p.dir, "REPOSITORY.json")] : []),
    ...["IMPLEMENTATION", "VERIFICATION", "COMPLETION"].map((name) =>
      join(p.dir, name + ".md"),
    ),
    "You can ask why, request an alternative, or say “back to discussion”. Keep credentials and passwords out of chat.",
    "",
    p.briefing?.paused ? "Say “continue planning” to return." : promptFor(p),
  ].join("\n");
}

// Call only for the same project, session and approved document digest.
export function inheritPermissions(prior: Project, p: Project) {
  if (
    prior.session !== p.session ||
    prior.contract !== p.contract ||
    prior.status !== "proposed" ||
    !prior.briefing ||
    !p.briefing
  )
    return;
  const scope = (plan: Project, ids: string[]) =>
    JSON.stringify(
      ids.map((id) => {
        const t = plan.tasks.find((t) => t.id === id)!;
        return [
          id,
          t.previewEntry,
          t.manualBrowser,
          t.tools?.slice().sort(),
          t.permissions?.slice().sort(),
          t.writes.slice().sort(),
          t.services,
          t.runnerSettings,
          t.suite,
          t.readiness?.browser,
          t.readiness?.access?.requested?.slice().sort(),
          t.readiness?.access?.profile,
          plan.environmentPlan?.preview,
        ];
      }),
    );
  const old = topics(prior);
  for (const q of topics(p)) {
    if (
      q.type !== "permission" ||
      !prior.briefing.accepted.includes(q.key) ||
      prior.briefing.declined === q.key ||
      !old.some((o) => o.key === q.key) ||
      scope(prior, q.tasks) !== scope(p, q.tasks)
    )
      continue;
    if (!p.briefing.accepted.includes(q.key)) {
      p.briefing.accepted.push(q.key);
      p.briefing.history.push({
        question: q.title,
        answer:
          "Retained approval for unchanged access on " + q.tasks.join(", "),
      });
    }
  }
}
