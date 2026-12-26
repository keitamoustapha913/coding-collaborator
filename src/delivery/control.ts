import { automateLocal, folderRequest, folderMatches } from "./direct-file.ts";
import { permissionMode } from "./permission-mode.ts";
import { baselineWait } from "./original-checks.ts";
import { confirmRunnerSettings } from "./services.ts";
import { beginCorrection } from "./corrections.ts";
import {
  briefing,
  currentTopics,
  planDetails,
  promptFor,
  remaining,
} from "./briefing.ts";
import { missedRevision, mobileChoice } from "./browser-plan.ts";
import { revisionRequest } from "../revision.ts";
import { grantText } from "./permissions.ts";
import { describe, environment } from "./environment.ts";
import type { Store } from "../store.ts";
import { codexAgent, type Agent } from "./agents.ts";
import { run, refresh } from "./engine.ts";
import { invalidate, ready, type Mode, type Project } from "./graph.ts";
import {
  dependencyReport,
  event,
  load,
  persist,
  plan,
  summary,
  verifyContract,
} from "./plan.ts";

const planning =
  /^(?:no[, ]+)?(?:(?:please )?(?:create|draft|generate|prepare|make|write|review|revise|update) (?:an? |the )?implementation plan|plan (?:the )?implementation|implementation plan|move to implementation)(?:[.:,] (.+))?[.!]?$/i;
const retryPlan = /^retry planning[.!]?$/i;
const manualResult =
  /^manual result ((?:R|REQ|P)-\d+|FINAL) (pass|fail) (.+)$/i;
const extraApproval =
  /^approve permissions (?:for )?((?:R|REQ|P)-\d+|FINAL)[.!]?$/i;
const partial = /^approve ready tasks only[.!]?$/i;
const continuePlanning = /^(?:continue|resume) planning[.!]?$/i;
const leave =
  /^(?:back to discussion|keep discussing|pause planning|(?:return|go back|back) (?:to )?(?:before planning|(?:the )?(?:requirements|documents|discussion)(?: stage)?))[.!]?$/i;
const yes =
  /^(?:yes|yeah|yep|yes please|yes, please|yes,? i (?:agree|approve|confirm|do|have|can)|i can|yes,? go ahead|i agree|i approve|approve|allow it|that’s fine|confirmed|i confirm|go ahead)[.!]?$/i;
const done =
  /^(?:done|ready|all set|installed|i have|i do|i did|i (?:already )?have an account|i installed it|it[’']s done|i[’']ve done that)[.!]?$/i;
const no =
  /^(?:no|nope|i can.t|no,? i can.t|not yet|decline|no thanks|don.t allow it)[.!]?$/i;
const again =
  /^(?:check again|try again|recheck|i[’']ve installed it|it[’']s ready)[.!]?$/i;
const approval =
  /^(?:approve (?:the )?(?:implementation )?plan|start implementation)(?: (?:in )?(autonomous|supervised|milestone)(?: mode)?)?[.!]?$/i;
const resume =
  /^(?:resume implementation|continue implementation|approve next(?: milestone| task)?|approve (?:task )?((?:R|REQ|P)-\d+|FINAL)|retry implementation)[.!]?$/i;
export const pauseRequest =
  /^(?:pause|pause implementation|pause after (?:the )?current tasks)[.!]?$/i;
const resolveIssue = /^resolve ((?:R|REQ|P)-\d+|FINAL)[ :]+(.+)/i;
const recheck =
  /^(?:recheck|check|refresh) (?:(?:verification )?permissions|(?:external )?dependencies)[?.!]?$/i;
const query =
  /^(?:(?:show |show me |what is )?(?:the )?(?:implementation status|implementation progress|checklist|(?:full )?plan|evidence|verification report|verification tools|(?:external )?dependencies|permissions|verification permissions|verification readiness|completion report|activity|changes)|why is .* blocked|what has been completed|what is the implementer doing)(?: (?:for )?((?:R|REQ|P)-\d+|FINAL))?[?.!]?$/i;
export function planningIntent(text: string) {
  const match = planning.exec(text);
  if (match) return match[1] ? "revision" : "plan";
  if (retryPlan.test(text)) return "retry";
  if (approval.test(text) || partial.test(text)) return "start";
  if (resolveIssue.test(text)) return "resolve";
  if (
    [
      leave,
      continuePlanning,
      yes,
      no,
      done,
      again,
      query,
      recheck,
      resume,
      manualResult,
      extraApproval,
      pauseRequest,
    ].some((pattern) => pattern.test(text))
  )
    return "control";
  return "conversation";
}

export function deliveryApproval(text: string) {
  return [yes, done, approval, resume, partial, extraApproval].some((pattern) =>
    pattern.test(text),
  );
}
export function isDelivery(text: string, p?: Project) {
  if (p?.status === "proposed" && !p.briefing?.paused)
    return !revisionRequest(text);
  return [
    planning,
    retryPlan,
    manualResult,
    continuePlanning,
    partial,
    approval,
    extraApproval,
    recheck,
    resume,
    pauseRequest,
    resolveIssue,
    query,
  ].some((r) => r.test(text));
}
export function inspect(p: Project, text: string) {
  const id = text.match(/\b(?:(?:REQ|R|P)-\d+|FINAL)\b/i)?.[0].toUpperCase();
  if (/checklist/i.test(text))
    return (
      p.tasks.find(
        (t) => t.waitingManual && t.stage === "blocked" && (!id || t.id === id),
      )?.finding ?? "No manual browser check is waiting."
    );
  if (!id && p.status === "proposed" && /\bplan\b/i.test(text))
    return planDetails(p);
  if (/dependencies/i.test(text)) return dependencyReport(p, id).join("\n");
  if (/verification (tools|readiness)|permissions/i.test(text))
    return p.tasks
      .filter((t) => !id || t.id === id)
      .map(
        (t) =>
          t.id +
          " · " +
          describe(t.readiness) +
          (t.waitingForTools ? " — " + t.finding : ""),
      )
      .join("\n");
  if (/evidence|verification report/i.test(text)) {
    return (
      p.evidence
        .filter((e) => !id || id === e.id)
        .map((e) => {
          const t = p.tasks.find((t) => t.id === e.id)!;
          return [
            e.id +
              " · " +
              e.time +
              " · " +
              (t.stage === "done" &&
              t.revision === e.revision &&
              e === p.evidence.findLast((x) => x.id === t.id)
                ? "verified"
                : "historical or pending"),
            t.action,
            "Expected — " + t.expected,
            "Observed — " + e.observation.output,
            e.review,
          ].join("\n");
        })
        .join("\n\n") || "No verification evidence recorded yet."
    );
  }
  if (/activity/i.test(text)) return p.events.slice(-20).join("\n");
  if (/changes/i.test(text))
    return p.tasks
      .filter((t) => !id || t.id === id)
      .map((t) => t.id + " · " + (t.changes?.join(", ") || "No edits"))
      .join("\n");
  return summary(p);
}
export function statusQuery(text: string) {
  return query.test(text);
}
export type Controls = {
  signal: AbortSignal;
  notify: (msg: string) => void;
  pause: () => boolean;
  ask?: Agent;
  resultText?: (p: Project) => string;
  onState?: (p: Project) => void;
};
function acquire(s: Store) {
  s.db.exec(
    "CREATE TABLE IF NOT EXISTS execution_locks(project TEXT PRIMARY KEY,pid INTEGER); BEGIN IMMEDIATE",
  );
  try {
    const owner = s.db
      .prepare("SELECT pid FROM execution_locks WHERE project=?")
      .get(s.project);
    if (owner) {
      let alive = true;
      try {
        process.kill(Number(owner.pid), 0);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ESRCH") alive = false;
      }
      if (alive)
        throw Error("Another implementation is running in this directory.");
    }
    s.db
      .prepare("INSERT OR REPLACE INTO execution_locks VALUES(?,?)")
      .run(s.project, process.pid);
    s.db.exec("COMMIT");
  } catch (e) {
    s.db.exec("ROLLBACK");
    throw e;
  }
  return () =>
    s.db
      .prepare("DELETE FROM execution_locks WHERE project=? AND pid=?")
      .run(s.project, process.pid);
}
function authorize(p: Project, mode: Mode, id?: string) {
  p.mode = mode;
  const available = ready(p.tasks, new Set());
  if (id && !available.some((t) => t.id === id))
    throw Error("Task is not ready. Check its dependencies.");
  if (mode !== "autonomous") {
    const wave =
      mode === "milestone"
        ? available
        : available.filter((t) => !id || t.id === id).slice(0, 1);
    p.approved = [...new Set([...p.approved, ...wave.map((t) => t.id)])];
  }
  p.status = "running";
  event(
    p,
    "Execution authorized · " +
      mode +
      " · " +
      (mode === "autonomous" ? "approved graph" : p.approved.join(", ")),
  );
}
export async function refreshLocalPlan(
  s: Store,
  id: number,
  signal: AbortSignal,
) {
  const p = load(s, id);
  if (
    !p ||
    p.status !== "proposed" ||
    p.reviewIssue ||
    !p.briefing?.manual.length
  )
    return;
  const unlock = acquire(s);
  try {
    verifyContract(s, p);
    if (await automateLocal(s.project, p, signal)) {
      verifyContract(s, p);
      persist(s, p);
      return promptFor(p);
    }
  } finally {
    unlock();
  }
}
export async function delivery(
  s: Store,
  id: number,
  text: string,
  c: Controls,
) {
  const ask = c.ask || codexAgent;
  const p = load(s, id);
  if (p && query.test(text)) {
    try {
      verifyContract(s, p);
    } catch {
      return (
        "Earlier plan · documents or decisions changed. Prepare a new implementation plan.\n" +
        inspect(p, text)
      );
    }
    return inspect(p, text);
  }
  const unlock = acquire(s);
  try {
    const create = planning.exec(text);
    const clarification =
      p?.status === "proposed" &&
      !p.briefing?.paused &&
      mobileChoice(text) === "responsive" &&
      !text.includes("?") &&
      /^(?:no[, ]+)?(?:.+?\bmeans?\b|(?:i (?:mean|want|meant)|use|please use|let[’']s use|simulate|emulate)\b|(?:desktop )?(?:browser resolution|responsive mode|touch emulation)$)/i.test(
        text,
      );
    if (create || retryPlan.test(text) || clarification) {
      const built = await plan(
        s,
        id,
        ask,
        c.signal,
        c.notify,
        create?.[1] ?? (clarification ? text : undefined),
      );
      return promptFor(built);
    }
    if (!p)
      throw Error(
        "Resume a session with both documents and say “plan implementation” first.",
      );
    if (pauseRequest.test(text)) {
      if (p.status === "running" || p.status === "complete")
        p.status = "paused";
      persist(s, p);
      return p.status === "proposed"
        ? promptFor(p)
        : (c.resultText ?? summary)(p);
    }
    const result = manualResult.exec(text);
    const proposed = p.status === "proposed";
    const readyOnly = partial.test(text);
    const start = approval.exec(text) ?? (readyOnly ? ["approve plan"] : null),
      next = resume.exec(text),
      extra = extraApproval.exec(text),
      resolve = resolveIssue.exec(text);
    if (
      permissionMode() === "Read Only" &&
      (start || next || extra || resolve || result)
    )
      return "Read Only · Use /permissions to allow implementation, then confirm the plan.";
    if (readyOnly && !proposed)
      throw Error("Partial handoff is available during planning only.");
    const setup = (p.briefing ??= briefing());
    if (proposed && leave.test(text)) {
      setup.paused = true;
      persist(s, p);
      return "The plan is saved. What would you like to change about the project?";
    }
    verifyContract(s, p);
    if (continuePlanning.test(text)) {
      if (!proposed) return summary(p);
      setup.paused = false;
      persist(s, p);
      return promptFor(p);
    }
    if (proposed && missedRevision(p)) return promptFor(p);
    if (
      p.reviewIssue &&
      (start ||
        yes.test(text) ||
        done.test(text) ||
        next ||
        extra ||
        resolve ||
        result)
    )
      return promptFor(p);
    const current = proposed && !p.reviewIssue ? currentTopics(p) : [];
    const topic = current[0];
    const retry =
      proposed &&
      (again.test(text) ||
        (topic?.type === "check" && (done.test(text) || yes.test(text))));
    if (recheck.test(text) || retry || (proposed && start)) {
      c.notify("Checking tools, permissions and external dependencies");
      const manager = environment(s.project, c.signal);
      const plannedFiles = p.tasks.flatMap((t) => t.writes);
      for (const t of p.tasks) {
        t.readiness = await manager.inspect(t.tools ?? [], {
          pythonPath: t.readiness?.pythonPath,
          permissions: t.permissions,
          manualBrowser: t.manualBrowser,
          previewEntry: t.previewEntry,
          services: t.services,
          writes: t.writes,
          plannedFiles,
          approvedPermissions: proposed
            ? undefined
            : (t.approvedPermissions ?? []),
        });
      }
      c.signal.throwIfAborted();
      verifyContract(s, p);
      if (proposed) await automateLocal(s.project, p, c.signal);
      event(p, "Verification permissions and dependencies rechecked");
      persist(s, p);
      if (!start) {
        const report = /dependencies/i.test(text)
          ? dependencyReport(p).join("\n")
          : p.tasks.map((t) => t.id + " · " + describe(t.readiness)).join("\n");
        return (
          (retry ? "I checked again." : report) +
          (proposed ? "\n\n" + promptFor(p) : "")
        );
      }
      const pending = remaining(p);
      if (
        pending.length &&
        (!readyOnly || pending.some((i) => i.type !== "check"))
      )
        return (
          "Implementation hasn’t started. Let’s finish this review first.\n\n" +
          promptFor(p)
        );
      if (readyOnly && pending.length)
        event(
          p,
          "User opted to start ready tasks only. Unresolved checks remain blocked.",
        );
    }
    if (proposed && !start) {
      const respond = (message = "") => {
        persist(s, p);
        return [message, promptFor(p)].filter(Boolean).join("\n\n");
      };
      if (setup.paused) return "Say “continue planning” to resume.";
      if (topic && no.test(text)) {
        setup.declined = topic.key;
        setup.history.push({
          question: topic.title,
          answer: "Declined or deferred",
        });
        persist(s, p);
        return "On hold. What’s getting in the way?";
      }
      if (
        topic &&
        topic.type !== "check" &&
        (yes.test(text) || (topic.type === "manual" && done.test(text)))
      ) {
        const path =
          topic.step?.kind === "setup" &&
          folderRequest(topic.step.action)?.path;
        if (path && !folderMatches(s.project, path))
          return (
            "I can’t verify that folder. This session uses " +
            s.project +
            ". Open Deliberator from the intended folder or revise the destination before approving."
          );
        for (const item of current) {
          setup.accepted.push(item.key);
          delete setup.declined;
          const answer =
            topic.type === "permission"
              ? "Accepted for this plan"
              : topic.type === "later"
                ? "Possible interruption acknowledged"
                : "Confirmed by you";
          setup.history.push({
            question: item.title + " · " + item.tasks.join(", "),
            answer,
          });
          event(p, answer + " · " + item.title + " · " + item.tasks.join(", "));
        }
        return respond();
      }
      if (
        yes.test(text) ||
        done.test(text) ||
        no.test(text) ||
        next ||
        extra ||
        resolve
      )
        return promptFor(p);
      if (
        /(?:password|token|key|secret)\s*[:=]|[a-zA-Z0-9_+\/-]{32,}/i.test(
          text,
        ) ||
        (!text.includes(" ") &&
          !/^(why|how|explain|alternatives|help)[?!.]?$/i.test(text))
      )
        return (
          "Please keep credentials outside the conversation. Ask a question or answer the current prompt.\n\n" +
          promptFor(p)
        );
      const reply = await ask(
        "planningGuide",
        {
          question: text,
          current: promptFor(p),
          request: current.map(({ title, why, tasks }) => ({
            title,
            why,
            tasks,
          })),
          recent: setup.history.slice(-4),
          tasks: p.tasks.map(({ id, title, action, depends, readiness }) => ({
            id,
            title,
            action,
            depends,
            readiness,
          })),
        },
        c.signal,
      );
      c.signal.throwIfAborted();
      if (!reply.reply?.trim()) return promptFor(p);
      setup.history.push({ question: text, answer: reply.reply });
      return respond(reply.reply);
    }
    function logGrant(id: string, names: string[]) {
      if (names.length)
        event(p!, "Permissions granted · " + id + " · " + names.join(", "));
    }
    if (start && p.status === "proposed") {
      for (const task of p.tasks) {
        task.approvedPermissions = [
          ...(task.readiness?.access?.requested ?? []),
        ];
        logGrant(task.id, task.approvedPermissions.map(grantText));
      }
    }
    if (extra) {
      const task = p.tasks.find((t) => t.id === extra[1].toUpperCase());
      const pending = task?.readiness?.access?.pending;
      if (
        p.status === "proposed" ||
        !task?.waitingForTools ||
        task.stage !== "blocked" ||
        !pending?.length
      )
        throw Error("No additional permissions requested for that task.");
      task.approvedPermissions = [
        ...new Set([...(task.approvedPermissions ?? []), ...pending]),
      ];
      logGrant(task.id, pending.map(grantText));
    }
    if (!start && p.status === "proposed") return summary(p);
    if (resolve) {
      const t = p.tasks.find((x) => x.id === resolve[1].toUpperCase());
      if (p.status === "complete" && t?.stage === "done") {
        // A report is a reason to check again, never proof of a defect.
        beginCorrection(p, t, resolve[2]);
        invalidate(p, [t.id], (msg) => event(p, msg));
        t.clarification = [t.clarification, resolve[2]]
          .filter(Boolean)
          .join("\n");
        t.finding =
          "Reproduce this reported discrepancy against the approved requirements before editing. " +
          resolve[2];
        event(p, "Recheck requested for " + t.id + " — " + resolve[2]);
      } else {
        if (
          !t ||
          (t.stage !== "blocked" &&
            !(
              p.status === "paused" &&
              t.stage === "verify" &&
              t.failedAt === "review" &&
              t.finding
            ))
        )
          throw Error("There is no blocked task with that ID.");
        if (confirmRunnerSettings(t, resolve[2])) {
          t.clarification = resolve[2];
          t.readiness = await environment(s.project, c.signal).inspect(
            t.tools ?? [],
            {
              services: t.services,
              permissions: t.permissions,
              approvedPermissions: t.approvedPermissions,
              writes: t.writes,
            },
          );
        } else {
          if (t.waitingForTools && t.previous) t.failedAt = t.previous;
          delete t.waitingForTools;
          if (
            t.verificationIssue &&
            t.clarification?.trim() !== resolve[2].trim()
          ) {
            delete t.repairStrategy;
            delete t.verificationAttempts;
            delete t.verificationRepair;
          }
          t.clarification = resolve[2];
          t.finding += "\nUser clarification: " + t.clarification;
          t.stage = "manager";
          t.escalations = 0;
        }
        event(p, "Clarification on " + t.id + " — " + resolve[2]);
      }
    }
    let manual;
    if (result) {
      const t = p.tasks.find((t) => t.id === result[1].toUpperCase());
      if (
        t?.stage !== "blocked" ||
        !t.waitingManual ||
        !t.snapshot ||
        !result[3].trim()
      )
        throw Error("No matching manual check awaits a result.");
      manual = {
        id: t.id,
        snapshot: t.snapshot,
        ok: result[2].toLowerCase() === "pass",
        output: result[3].trim(),
      };
      t.stage = "verify";
      delete t.waitingManual;
      delete t.finding;
    }
    if (!start && !next && !resolve && !extra && !manual)
      throw Error("Say “resume implementation” to continue.");
    refresh(s, p);
    if (p.status === "complete") return (c.resultText ?? summary)(p);
    const requested = next?.[1]?.toUpperCase();
    const beforeOnly =
      requested && baselineWait(p)?.approval === requested
        ? requested
        : undefined;
    if (extra || manual || beforeOnly) p.status = "running";
    else
      authorize(
        p,
        (start?.[1]?.toLowerCase() as Mode) || p.mode,
        next?.[1]?.toUpperCase(),
      );
    c.onState?.(p);
    persist(s, p);
    await run(s, p, {
      draftFinal: ask === codexAgent,
      beforeOnly,
      manual,
      ask,
      signal: c.signal,
      notify: c.notify,
      pause: c.pause,
      concurrency: Number(process.env.DELIBERATOR_CONCURRENCY),
    });
    if (c.resultText) return c.resultText(p);
    return summary(p) + "\n\n" + p.events.slice(-6).join("\n");
  } finally {
    unlock();
  }
}
