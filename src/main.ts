#!/usr/bin/env node
import { permissionMenu, permissionMode } from "./delivery/permission-mode.ts";
import { createInterface } from "node:readline";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { renderDiagram, type Diagram } from "./diagram.ts";
import { Store } from "./store.ts";
import { readings, usageSummary, usage } from "./usage.ts";
import { exchange } from "./server.ts";
import { journeyRequest } from "./discovery.ts";
import { turn, recall, reviewApproval } from "./workflow.ts";

import {
  delivery,
  deliveryApproval,
  refreshLocalPlan,
  inspect,
  isDelivery,
  pauseRequest,
  statusQuery,
} from "./delivery/control.ts";
import {
  load,
  summary as projectSummary,
  verifyContract,
} from "./delivery/plan.ts";
import { readback, pendingReadback, acceptsReadback } from "./readback.ts";
import { guide, implementation } from "./navigation.ts";
import { preview } from "./delivery/preview.ts";
import { monitor } from "./delivery/monitor.ts";
import type { Project } from "./delivery/graph.ts";
const out = process.stdout;
const interactive = !!out.isTTY && !!process.stdin.isTTY;
// In dumb terminals let the kernel edit lines (including Backspace).
const tty = interactive && process.env.TERM !== "dumb";
const color = (n: number, s: string) =>
  tty && !process.env.NO_COLOR ? `\x1b[${n}m${s}\x1b[0m` : s;
const accent = (s: string) => color(36, s);
const dim = (s: string) => color(2, s);
const clean = (s: unknown) =>
  stripVTControlCharacters(String(s)).replace(
    /[\x00-\x08\x0b-\x1f\x7f-\x9f]/g,
    "",
  );

function showPicture(diagram?: Diagram, question?: unknown) {
  const picture = renderDiagram(diagram, out.columns || 80);
  if (picture) console.log("\n" + accent(picture));
  if (question) console.log("\n" + clean(question));
}
const store = new Store(
  resolve(process.env.DELIBERATOR_HOME || join(homedir(), ".deliberator")),
  process.cwd(),
);
const rl = createInterface({
  input: process.stdin,
  output: out,
  terminal: tty,
  crlfDelay: Infinity,
});
const lines = rl[Symbol.asyncIterator]();
let pendingLine: ReturnType<typeof lines.next> | undefined;
let session = 0;
let site: Awaited<ReturnType<typeof preview>>;
async function manualPreview() {
  site?.close();
  site = undefined;
  if (!interactive || picking || !session) return;
  const p = load(store, session);
  const t = p?.tasks.find((t) => t.waitingManual && t.stage === "blocked");
  if (!p || !t) return;
  try {
    verifyContract(store, p);
    if (t.directFile || t.directManual) {
      console.log(
        "  Open directly · " + clean(join(store.project, t.previewEntry!)),
      );
      return;
    }
    site = await preview(store.project, t.previewEntry);
    console.log(
      site
        ? "  Manual preview · " + clean(site.url)
        : "  Start the planned project preview to check " + t.id + ".",
    );
  } catch (e) {
    console.log("  Preview unavailable · " + clean(e));
  }
}
async function readInput() {
  const p = interactive && session ? load(store, session) : undefined;
  pendingLine ??= lines.next();
  if (
    !permissions.pending() &&
    !picking &&
    permissionMode() !== "Read Only" &&
    p?.status === "complete"
  ) {
    try {
      verifyContract(store, p);
    } catch {
      const next = await pendingLine;
      pendingLine = undefined;
      return next;
    }
    let close = () => {};
    const changed = new Promise<null>((resolve) => {
      close = monitor(store.project, p, () => resolve(null));
    });
    const next = await Promise.race([pendingLine, changed]);
    close();
    if (next === null) {
      console.log("\n  Project files changed. Rechecking affected outcomes.");
      return { done: false, value: "resume implementation" };
    }
    pendingLine = undefined;
    return next;
  }
  const next = await pendingLine;
  pendingLine = undefined;
  return next;
}
let controller: AbortController | undefined;
let picking = false;
let queued = 0;
function interrupt() {
  if (controller) controller.abort();
  else rl.close();
}
rl.on("SIGINT", interrupt);
process.on("SIGINT", interrupt);
const showUsage = /^(?:show )?(?:token |agent )?usage[?.!]?$/i;
const permissions = permissionMenu();
const commands = "/new   /resume   /help   /exit   /permissions";
let offer = false;
function documents(saved: string[]) {
  if (!saved.length) return;
  console.log(accent("  Documents saved"));
  for (const path of saved) console.log(clean(path));
  for (const warning of store.warnings)
    console.log("  Review · " + clean(warning));
  offer = true;
}
console.log(
  "\n" +
    accent("  ◆ Deliberator") +
    "   " +
    clean(basename(process.cwd())) +
    dim("   adaptive · hybrid"),
);
console.log(dim("  " + commands) + "\n\n  What are we thinking about today?");
try {
  while (true) {
    const here = guide(store, session);
    const waiting = pendingReadback(store, session);
    const asking: boolean = offer && !!here.offer && !picking && !queued;
    offer = false;
    if (!permissions.pending() && !picking && !queued) {
      console.log(
        accent(
          "  " +
            (asking ? "Step 3/6 · " + here.offer + " (yes/no)" : here.line),
        ),
      );
    }
    await manualPreview();
    if (interactive && !queued) {
      out.write("\n");
      rl.setPrompt(
        accent(
          permissions.pending()
            ? "  Permissions › "
            : picking
              ? "  Session # › "
              : "  You › ",
        ),
      );
      if (rl.line) rl.write(null, { ctrl: true, name: "e" });
      rl.prompt(true);
    }
    const next = await readInput();
    site?.close();
    site = undefined;
    if (next.done) break;
    let prompt = next.value.trim();
    const fromQueue = !!queued;
    if (queued) {
      queued--;
      console.log(accent("  You › ") + clean(prompt));
    }
    if (prompt === "/exit") break;
    const permissionReply = permissions(prompt, fromQueue);
    if (permissionReply !== undefined) {
      offer = asking;
      console.log("  " + permissionReply);
      if (
        session &&
        !picking &&
        !waiting &&
        here.stage === 4 &&
        !permissions.pending()
      )
        console.log("  " + clean(guide(store, session).hint));
      continue;
    }
    if (
      fromQueue &&
      ((session &&
        store.flow(session).discovery &&
        (journeyRequest.test(prompt) || reviewApproval.test(prompt))) ||
        (waiting && acceptsReadback.test(prompt)) ||
        (here.stage === 2 && reviewApproval.test(prompt)) ||
        (here.stage >= 4 && deliveryApproval(prompt)))
    ) {
      console.log(
        "  Please answer again now that you can see the current step.",
      );
      continue;
    }
    if (picking && !prompt.startsWith("/")) {
      picking = false;
      if (!prompt) continue;
      const id = Number(prompt);
      if (!store.sessions().some((s) => s.id === id)) {
        console.log("  No such session in this project.");
        continue;
      }
      session = id;
      if (!pendingReadback(store, id))
        try {
          await refreshLocalPlan(store, id, AbortSignal.timeout(15000));
        } catch (e) {
          console.log("  Local check unavailable · " + clean(String(e)));
        }
      const resumed = guide(store, session);
      const flow = store.flow(session);
      if (resumed.offer) {
        documents(
          store
            .docs(session)
            .filter((d) => flow.target !== "spec" || d.name === "SPEC")
            .map((d) => String(d.path)),
        );
      } else if (
        pendingReadback(store, session) ||
        flow.pending ||
        flow.phase === "saved" ||
        flow.phase === "revision" ||
        (flow.phase === "review" && flow.revision)
      ) {
        console.log("  " + clean(resumed.hint));
      } else {
        const last = store.history(session).at(-1);
        if (last) {
          console.log(
            "  " +
              accent(last.role === "user" ? "You" : "Deliberator") +
              "  " +
              clean(last.body),
          );
          showPicture(last.diagram, last.question);
        }
      }
      continue;
    }
    picking = false;
    if (!prompt) continue;
    if (prompt === "/new") {
      session = 0;
      console.log(
        "  Fresh session · Project and personal memory remain available.",
      );
      continue;
    }
    if (prompt === "/resume") {
      const sessions = store.sessions();
      for (const s of sessions)
        console.log("  #" + s.id + "  " + clean(s.title));
      picking = !!sessions.length;
      console.log(
        picking
          ? "  Choose a number or press Enter to cancel."
          : "  No saved sessions in this directory.",
      );
      continue;
    }
    if (prompt === "/help") {
      console.log(`
  /new      Start a fresh discussion
  /permissions   View or change this terminal’s permission mode
  /resume   Choose a saved discussion in this directory
  /help     Show this guide
  /exit     Close Deliberator

  I’ll restate changes first. Say “yes” to confirm, correct me, or say “cancel”.
  Follow the step below each reply. “next” opens the suggested review or plan.
  Ask “what’s next?” to see the current action without advancing.
  Try “Draw how this works” or “Show me where we are and what is left.”
  Ask “Where are we?” or “What did we discuss last time?” for a saved recap.
  To check a source from a document, type “Show message 12”.
  Try “Challenge that assumption” or “Stay in Socratic mode.”
  Ask “Use conversational context only” or “Inspect this project.”
  Say “What do you remember?” or “Retire my preference for React.”
  Ask “Generate both documents.” Review the recap and say “yes” or correct it.
  Say “retry” to continue an interrupted step or “keep discussing” to pause.
  Each revision is saved separately.

  After both documents, say “plan implementation”. Ask “show plan” for details.
  We’ll review each permission and setup question. Ask why or say “check again”.
  During planning, say “back”, “back to requirements”, “edit specification”
  or “change blueprint: …”. Review the change before updating both files.
  “back to discussion” pauses planning. “continue planning” returns.
  If review needs another pass, say “retry planning” or ask what needs fixing.
  For manual checks use “manual result R-001 pass <observations>” or “fail”.
  After review, “approve plan” starts work. Add “supervised” or “milestone”
  to approve one task or one group at a time. Say “approve next” to advance.
  “show permissions” lists access, approvals and blockers. “recheck permissions”
  refreshes the report without starting implementation. “approve permissions R-001”
  grants additional access requested for that task and resumes work.
  “show dependencies” lists services and missing credentials by task.
  “recheck dependencies” refreshes their status. Keep secrets out of chat.
  “show verification tools” lists available and missing tools for each task.
  “implementation status”, “show changes”, “show evidence R-001” and
  “show activity” read saved progress. “pause implementation” finishes active
  steps. “resume implementation” continues. For blockers say “resolve R-001: …”.
  “show usage” reports token use and compactions for this session.
  A completed open session watches mapped files and rechecks affected outcomes.

  Messages and notes are stored locally in ${clean(store.root)}.
  Personal notes follow you across projects. Retiring keeps history.
  During generation, type at Queue › to send a follow-up when ready.
  Ctrl+C cancels a response. Your prompt stays saved.`);
      continue;
    }
    if (session && showUsage.test(prompt)) {
      console.log("  " + usageSummary(readings(store.root, session)));
      const plan = load(store, session);
      if (plan) console.log(clean(join(plan.dir, "USAGE.md")));
      continue;
    }
    if (prompt.startsWith("/")) {
      console.log("  Available commands  " + commands);
      continue;
    }
    if (
      /^(?:what(?:[’']s| is) next|what (?:do|should) i do next)[?.!]?$/i.test(
        prompt,
      )
    ) {
      console.log("  " + clean(here.hint));
      continue;
    }
    if (asking && /^(no|not yet|keep discussing)[.!]?$/i.test(prompt)) {
      console.log("  What would you like to discuss?");
      continue;
    }
    const acceptedOffer =
      asking && /^(yes|yeah|yep|yes please|go ahead)[.!]?$/i.test(prompt);
    if (/^(?:next|next step|move on)[.!]?$/i.test(prompt) || acceptedOffer) {
      if (!here.next || fromQueue) {
        console.log("  " + clean(here.hint));
        continue;
      }
      prompt = here.next;
    }
    const lookup = /^show message #?(\d+)[.?!]?$/i.exec(prompt);
    if (lookup) {
      const original = store.original(Number(lookup[1]));
      console.log(
        original
          ? "  Session " +
              original.session +
              " · Message " +
              lookup[1] +
              "\n" +
              clean(original.body)
          : "  No such user message in this project.",
      );
      continue;
    }
    const summary = recall(store, session, prompt);
    if (summary) {
      console.log(clean(summary));
      continue;
    }
    if (
      session &&
      store.flow(session).revision &&
      /^(?:continue|resume) planning[.!]?$/i.test(prompt)
    ) {
      if (store.flow(session).revision?.changes.length) {
        console.log("  Review your changes before planning again.");
        continue;
      }
      prompt = "back to planning";
    }
    let executing = isDelivery(
      prompt,
      here.stage >= 4 ? load(store, session) : undefined,
    );
    if (executing && !session) {
      console.log("  Resume the session with your approved documents first.");
      continue;
    }
    session ||= store.start(prompt);
    usage.enterWith({ root: store.root, session });

    controller = new AbortController();
    const heading = "  " + accent("◆ Deliberator") + "  ";
    const started = Date.now();
    let reply = "";
    let writing = "";
    let checkingMeaning = true;
    let busyStep = here.stage;
    let pause = false;
    let project: Project | undefined;
    let detail = "";

    let browserWaiting = false;
    let lastPaint = 0;
    // Keep the editable line under readline's control, even while Codex
    // streams. Bound the preview so redrawing never scrolls away the input.
    function paint() {
      if (!tty || browserWaiting) return;
      lastPaint = Date.now();
      const elapsed = Math.floor((lastPaint - started) / 1000);
      const stage = writing ? writing : reply ? "Finishing" : "Thinking";
      const progress =
        "Step " +
        busyStep +
        "/6 · " +
        stage +
        " · " +
        elapsed +
        "s · Ctrl+C cancels";
      const width = Math.max(
        12,
        (out.columns || 80) * Math.min(3, Math.floor((out.rows || 24) / 6)) - 4,
      );
      const tail = Array.from(reply.replace(/\s+/g, " "))
        .slice(-width)
        .join("");
      const preview = detail
        ? "  " + clean(detail).replace(/\s+/g, " ").slice(-width) + "\n"
        : tail
          ? "  " + tail + "\n"
          : "";
      rl.setPrompt(
        preview +
          accent("  " + progress) +
          "\n  " +
          (queued ? queued + " queued · " : "") +
          "Queue › ",
      );
      rl.prompt(true);
    }
    function onQueue(line: string) {
      if (
        executing &&
        (pauseRequest.test(line.trim()) || line.trim() === "/exit")
      )
        pause = true;
      if (showUsage.test(line.trim())) {
        detail = usageSummary(readings(store.root, session));
        paint();
      }
      if (project && statusQuery(line.trim())) {
        detail = inspect(project, line.trim());
        paint();
      }
      queued++;
      paint();
    }
    function finish() {
      rl.off("line", onQueue);
      if (!tty) return;
      // Move to the first input row before removing the transient display.
      rl.write(null, { ctrl: true, name: "a" });
      rl.setPrompt("");
      rl.prompt(true);
      out.cursorTo(0);
      out.clearScreenDown();
    }
    out.write("\n" + heading + (tty ? "\n" : ""));
    if (interactive && !tty)
      console.log("Working… Ctrl+C cancels. Further messages will queue.");
    if (tty || (interactive && executing)) rl.on("line", onQueue);
    paint();
    const clock = tty ? setInterval(paint, 1000) : undefined;
    try {
      const signal = controller.signal;
      const decision = acceptedOffer
        ? { prompt }
        : await readback(store, session, prompt, signal);
      checkingMeaning = false;
      if ("reply" in decision) {
        finish();
        console.log(clean(decision.reply));
        continue;
      }
      prompt = decision.prompt;
      executing = isDelivery(
        prompt,
        here.stage >= 4 ? load(store, session) : undefined,
      );
      if (executing) {
        const response = await delivery(store, session, prompt, {
          signal,
          pause: () => pause,
          resultText: (p) =>
            implementation(p).hint +
            (p.status === "complete"
              ? "\n" + join(p.dir, "COMPLETION.md")
              : ""),
          onState: (p) => {
            project = p;
          },
          notify: (msg) => {
            busyStep = project ? 5 : 4;
            writing = clean(msg).replace(/\s+/g, " ").slice(0, 100);
            if (project)
              detail =
                projectSummary(project).split("\n")[0] +
                " · " +
                project.tasks
                  .filter((t) => !["done", "blocked"].includes(t.stage))
                  .slice(0, 4)
                  .map((t) => t.id + " " + t.stage)
                  .join(" · ");
            if (!tty) console.log("  Step " + busyStep + "/6 · " + clean(msg));
            paint();
          },
        });
        finish();
        console.log(clean(response));
        continue;
      }
      const { result, saved } = await turn(
        store,
        session,
        prompt,
        async (input, guide, format, stage) => {
          signal.throwIfAborted();
          const discussing = stage === "Discussing";
          if (!discussing) {
            busyStep = 3;
            writing = stage;
            if (!tty) console.log("\n  Step 3/6 · " + stage + "…");
            paint();
          }
          const data = await exchange(
            JSON.stringify(input),
            guide,
            format,
            !discussing ||
              ("context" in input && input.context === "conversational"),
            (chunk) => {
              if (!discussing) return;
              reply += clean(chunk);
              if (!tty) out.write(clean(chunk));
              else if (Date.now() - lastPaint > 100) paint();
            },
            signal,
            undefined,
            undefined,
            stage,
          );
          signal.throwIfAborted();
          return data;
        },
        decision.meaning,
        signal,
        interactive
          ? async (message) => {
              browserWaiting = true;
              finish();
              const wait = AbortSignal.any([
                signal,
                AbortSignal.timeout(300000),
              ]);
              try {
                return await new Promise<string>((resolve) => {
                  const cancel = () => resolve("cancel");
                  rl.once("close", cancel);
                  wait.addEventListener("abort", cancel, { once: true });
                  rl.question(
                    "\n" + clean(message) + "\n  Browser › ",
                    { signal: wait },
                    (text) => {
                      rl.off("close", cancel);
                      wait.removeEventListener("abort", cancel);
                      resolve(text.trim().toLowerCase());
                    },
                  );
                });
              } finally {
                browserWaiting = false;
              }
            }
          : undefined,
      );
      finish();
      out.write(clean(result.reply).slice(tty ? 0 : reply.length));
      console.log();
      showPicture(result.diagram, result.check);
      console.log();
      documents(saved);
      if (
        here.stage < 4 &&
        !saved.length &&
        store.flow(session).phase === "saved"
      ) {
        const resumed = guide(store, session);
        if (resumed.stage === 4) console.log(clean(resumed.hint));
      }
    } catch (error) {
      finish();
      if (executing || checkingMeaning) {
        console.log(
          "\n  " + (controller.signal.aborted ? "Interrupted" : clean(error)),
        );
        continue;
      }
      console.log(
        "\n  " +
          (controller.signal.aborted ? "Cancelled" : clean(error)) +
          "\n  Prompt saved in session #" +
          session +
          ".",
      );
    } finally {
      clearInterval(clock);
      controller = undefined;
    }
  }
} finally {
  site?.close();
  rl.close();
  store.db.close();
}
