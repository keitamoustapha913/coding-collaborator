import { baselineWait } from "./delivery/original-checks.ts";
import { question as discoveryQuestion } from "./discovery.ts";
import { pendingReadback, readbackPrompt } from "./readback.ts";
import { revisionHint } from "./revision.ts";
import type { Store } from "./store.ts";
import { briefIssue, contract, load } from "./delivery/plan.ts";
import { promptFor, remaining, questionNumber } from "./delivery/briefing.ts";
import type { Project } from "./delivery/graph.ts";
import { missedRevision } from "./delivery/browser-plan.ts";
import { permissionMode } from "./delivery/permission-mode.ts";
import { canUpgrade } from "./delivery/local-journey.ts";
import { grantText } from "./delivery/permissions.ts";
import { progress } from "./workflow.ts";

type Guide = {
  stage: number;
  line: string;
  offer?: string;
  hint: string;
  // Only non-approval transitions can be suggested by the shortcut.
  next?:
    | "review changes"
    | "generate both documents"
    | "generate blueprint"
    | "plan implementation"
    | "continue planning";
};

function step(
  number: number,
  label: string,
  hint: string,
  next?: Guide["next"],
): Guide {
  return { stage: number, line: `Step ${number}/6 · ${label}`, hint, next };
}

export function implementation(p: Project): Guide {
  const count = p.tasks.filter(
    (t) => t.origin === "planned" && t.stage === "done",
  ).length;
  const verified = count + "/" + p.items.length + " verified";
  if (p.status === "complete")
    return step(
      6,
      "Complete · " + verified + " · “show evidence” for results",
      "All checks passed.",
    );
  const label = "Implementation · " + verified;
  if (p.status === "paused" || p.status === "running") {
    const action =
      p.mode === "autonomous" ? "resume implementation" : "approve next";
    return step(5, label + " → “" + action + "”", "Work is paused.");
  }
  const wait = baselineWait(p);
  if (wait) return step(5, label + " → “" + wait.action + "”", wait.hint);
  const blocked = p.tasks.filter((t) => t.stage === "blocked");
  const task = blocked.find((t) => t.waitingManual) ?? blocked[0];
  if (!task)
    return step(
      5,
      label + " → “resume implementation”",
      "Recheck the project.",
    );
  const access = task.readiness?.access?.pending;
  if (task.waitingManual && (task.finding?.length ?? 0) > 500) {
    const report = "manual result " + task.id;
    return step(
      5,
      label + " → Report the result",
      [
        task.id +
          " · " +
          (task.finding?.startsWith("Files changed")
            ? "Files changed. Repeat the check."
            : "Ready for your browser check."),
        "Say “show checklist” for the steps.",
        "Send “" +
          report +
          " pass <observations>” or “" +
          report +
          " fail <observations>”.",
      ].join("\n"),
    );
  }
  if (task.waitingForTools && canUpgrade(p, task) && !access?.length)
    return step(
      5,
      label + " → “resume implementation”",
      task.id +
        " · I can retry the approved browser checks locally.\n" +
        briefIssue(p, task.finding),
    );
  const action = task.waitingManual
    ? "Report the result"
    : access?.length
      ? "“approve permissions " + task.id + "”"
      : task.waitingForTools
        ? "Fix setup, then “resume implementation”"
        : "“resolve " + task.id + ": …”";
  const issue =
    access?.length && !task.waitingManual
      ? "This check needs " + access.map(grantText).join(", ") + "."
      : briefIssue(p, task.finding) || task.title;
  return step(5, label + " → " + action, task.id + " · " + issue);
}

// Reconstruct the prompt from the same checkpoints used by turn() and delivery().
// No extra cursor to drift out of sync after a retry, edit or restart.
export function guide(store: Store, id: number): Guide {
  const state = currentStep(store, id);
  const pending = pendingReadback(store, id);
  if (!pending) return state;
  return step(
    state.stage,
    pending.correcting || pending.question
      ? "Clarify or say “cancel”"
      : "Confirm with “yes”, correct me or say “cancel”",
    readbackPrompt(pending),
  );
}
function currentStep(store: Store, id: number): Guide {
  const f = store.flow(id);
  if (f.pending)
    return step(
      f.phase === "saved" || f.phase === "spec" || f.phase === "blueprint"
        ? 3
        : f.phase === "review"
          ? 2
          : 1,
      "Interrupted → Say “retry”",
      progress(f),
    );
  if (f.discovery)
    return step(
      1,
      "Application discovery · " +
        {
          investigate: "Interpret unfamiliar files? → Yes or no",
          preview: "Preview → Yes, no, explore or sign in",
          change: "What changes?",
          keep: "What stays the same?",
          rule: "Check a possible rule",
        }[f.discovery.step],
      discoveryQuestion(f.discovery),
    );
  if (f.phase === "clarify" && f.clarification)
    return step(
      1,
      f.clarification.kind === "mobile"
        ? "Requirements · Choose 1 or 2, or ask why"
        : "Requirements · Answer, ask why or say “leave open”",
      f.clarification.prompt,
    );
  if (f.phase === "revision" && f.revision) {
    const section = f.revision.section;
    return step(
      section === "requirements" ? 1 : 3,
      "Edit " +
        section +
        (f.revision.changes.length
          ? " → Describe the change or say “next” to review"
          : " → Describe the change or say “cancel”"),
      revisionHint(f.revision),
      f.revision.changes.length ? "review changes" : undefined,
    );
  }
  if (f.phase === "review" && f.revision)
    return step(
      2,
      "Review changes → Say “yes” to update both files or correct me",
      "Your latest change was “" +
        store.original(f.revision.changes.at(-1)!)?.body +
        "”. Update the specification and blueprint?",
    );
  if (f.phase === "review")
    return step(
      2,
      "Review → Documents · Say “yes” or correct the recap",
      "Check the recap before I write the documents.",
    );
  if (f.phase !== "saved") {
    if (f.phase === "discussion")
      return step(
        1,
        "Discuss the idea → " + (f.target ? "Review" : "Example"),
        "What are we thinking about today?",
      );
    const focus =
      f.phase === "example"
        ? "Walk through an example"
        : f.phase === "scope"
          ? "Set the limits"
          : "Discuss open questions";
    return step(
      1,
      focus + " → Type “next” to review when ready",
      "Keep discussing your idea or review it now.",
      "generate both documents",
    );
  }
  if (f.target === "spec" && f.spec)
    return {
      ...step(
        3,
        "Specification saved → Type “next” to review for the blueprint",
        "Review the requirements before drafting the blueprint.",
        "generate blueprint",
      ),
      offer: "Specification saved · Prepare the blueprint?",
    };
  const revise = step(
    3,
    "Documents need updating → Type “next” to review",
    "The saved documents or decisions changed.",
    "generate both documents",
  );
  if (!f.spec) return revise;
  let digest: string;
  try {
    digest = contract(store, id);
  } catch {
    return revise;
  }
  if (f.seal && f.seal !== digest) return revise;
  const p = load(store, id);
  if (!p || p.contract !== digest)
    return {
      ...step(
        3,
        "Documents saved → Type “next” to plan implementation",
        "You can plan implementation or keep discussing changes.",
        "plan implementation",
      ),
      offer: "Documents saved · Plan implementation now?",
    };
  if (p.status !== "proposed") return implementation(p);
  if (p.briefing?.paused)
    return step(
      3,
      "Documents · Planning paused → Type “next” to return",
      "We can keep discussing the project.",
      "continue planning",
    );
  const topic = remaining(p)[0];
  const label =
    p.reviewIssue || missedRevision(p)
      ? "Plan review → “retry planning”"
      : !topic
        ? permissionMode() === "Read Only"
          ? "Read Only → /permissions"
          : "Plan ready → Implementation"
        : topic.type === "check"
          ? "Check setup → “check again”"
          : "Planning · Question " + questionNumber(p) + " → Answer or ask why";
  return step(4, label + " · “back” to edit", promptFor(p));
}
