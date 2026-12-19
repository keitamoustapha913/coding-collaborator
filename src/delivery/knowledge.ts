import { describeExamples } from "./acceptance.ts";
import type { Project, Task } from "./graph.ts";
import { signature } from "./workspace.ts";
import { watched } from "./graph.ts";

export type Rule = { decision: string; reason: string; tasks: string[] };
export function sharedRules(rules: Rule[] = [], ids: string[]) {
  const grouped = new Map<string, Rule>();
  for (const rule of rules) {
    const key = JSON.stringify([rule.decision.trim(), rule.reason.trim()]);
    const row = grouped.get(key) ?? { ...rule, tasks: [] };
    row.tasks.push(...rule.tasks.map((id) => id.trim()));
    grouped.set(key, row);
  }
  return [...grouped.values()].map((x, index) => {
    const tasks = [...new Set(x.tasks)];
    if (
      !x.decision.trim() ||
      !x.reason.trim() ||
      tasks.length < 2 ||
      tasks.some((id) => !ids.includes(id))
    )
      throw Error(
        "Shared decisions need a reason and at least two valid requirement IDs. Check decision " +
          (index + 1) +
          " with references " +
          tasks.join(", ") +
          ". Use only " +
          ids.join(", ") +
          ". Keep single-task guidance on its own task.",
      );
    return { ...x, tasks };
  });
}

// Facts from observed products have a shorter lifetime than plan decisions.
// Dependents already participate in the graph's invalidation and freshness gates.
export function knowledgeFor(root: string, p: Project, t: Task) {
  const decisions =
    p.rules?.filter((r) => r.tasks.includes(t.requirement)) ?? [];
  const facts = p.tasks.flatMap((source) => {
    const fact = source.lesson;
    if (
      !fact ||
      !t.depends.includes(source.id) ||
      source.stage !== "done" ||
      !source.verdict ||
      fact.revision !== source.revision ||
      fact.snapshot !== source.snapshot ||
      signature(root, watched(source)) !== fact.snapshot
    )
      return [];
    return [{ from: source.id, revision: source.revision, fact: fact.text }];
  });
  return decisions.length || facts.length ? { decisions, facts } : undefined;
}

// Resolve landmarks against already selected files only. A model-supplied
// path can never cause a new file to be opened or sent.
export function excerpts(
  sources: { path: string; content: string | null }[],
  refs: { path: string; anchor: string }[],
) {
  return refs.slice(0, 6).map(({ path, anchor }) => {
    const text = sources.find((x) => x.path === path)?.content;
    if (
      !text ||
      !anchor.trim() ||
      anchor.length > 300 ||
      !text.includes(anchor)
    )
      throw Error("Unverified specialist source reference in " + path);
    const pos = text.indexOf(anchor),
      start = Math.max(0, pos - 420);
    return {
      path,
      anchor,
      offset: start,
      text: text.slice(start, pos + anchor.length + 580),
    };
  });
}

export function register(p: Project, goal: string) {
  return [
    "# Project knowledge",
    goal,
    "Approved document pair · " + p.contract,
    "[Plan and dependencies](IMPLEMENTATION.md) · [Verification procedures and evidence](VERIFICATION.md) · [Progress](COMPLETION.md)",
    "## Shared decisions from planning",
    ...(p.rules ?? []).map(
      (r) =>
        r.tasks.join(", ") + " — " + r.decision + "\n\nReason — " + r.reason,
    ),
    "## Requirements and decisions",
    ...p.items.map(
      (i) =>
        i.id +
        " · " +
        i.text +
        "\n\nMessages " +
        i.messages.join(", ") +
        " · Notes " +
        i.notes.map((n) => "N" + n).join(", "),
    ),
    ...p.notes.map(
      (n) =>
        "N" +
        n.id +
        " · " +
        n.kind +
        " · Message " +
        n.source +
        " — " +
        n.text +
        (n.reason ? "\n\nReason — " + n.reason : ""),
    ),
    "## Earlier issues and corrections",
    ...p.evidence.flatMap((e, i) => {
      if (!e.diagnosis && e.observation.ok) return [];
      const t = p.tasks.find((t) => t.id === e.id);
      const resolved =
        t?.stage === "done" &&
        p.evidence
          .slice(i + 1)
          .some(
            (later) =>
              later.id === e.id &&
              later.revision === t.revision &&
              later.snapshot === t.snapshot &&
              later.observation.ok &&
              later.review === t.verdict,
          );
      return [
        e.id +
          " · revision " +
          e.revision +
          " · " +
          (resolved ? "rechecked successfully" : "see verification history") +
          "\n\n" +
          (e.diagnosis ||
            "Failed check. See VERIFICATION.md for the observed output."),
      ];
    }),
    "## Implementation and verified findings",
    ...p.tasks.map((t) =>
      [
        "### " + t.id + " · " + t.title + " · " + t.stage,
        "Inputs · " +
          watched(t).join(", ") +
          "\n\nDepends on · " +
          (t.depends.join(", ") || "none"),
        t.instructions,
        ...describeExamples(t.acceptance),
        t.action,
        t.expected,
        t.direction
          ? "Specialist decision at " +
            t.direction.snapshot +
            " · " +
            t.direction.question +
            " — " +
            t.direction.answer
          : undefined,
        t.lesson &&
        t.stage === "done" &&
        t.lesson.revision === t.revision &&
        t.lesson.snapshot === t.snapshot
          ? "Independent review · revision " +
            t.revision +
            " · " +
            t.snapshot +
            "\n\n" +
            t.lesson.text
          : undefined,
        t.finding ? "Open issue — " + t.finding : undefined,
      ]
        .filter(Boolean)
        .join("\n\n"),
    ),
  ];
}
