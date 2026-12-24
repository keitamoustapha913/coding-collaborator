import { dirname, basename, join } from "node:path";
import { existsSync } from "node:fs";
import { localSuitePlan } from "./suite-runner.ts";
import type { Task, Project } from "./graph.ts";
import type { ManualStep } from "./briefing.ts";
import { required, type Permission } from "./permissions.ts";
import { safePath } from "./workspace.ts";
import { webTask, needs, nativeCheck } from "./environment.ts";

// Keep the report wording stable so saved plans use the same questions.
export const browserChecks = [
  {
    group: "desktop",
    setup: "Confirm access to a desktop browser for the local preview.",
    later:
      "During verification, perform the planned manual browser checks and report browser, viewport, input sequence, actual result and pass or fail. Repeat affected checks after changes.",
    question:
      "Once the app is built, we’ll try it in a browser. Can you open a browser like Chrome or Firefox on your computer?",
    label: "the desktop browser",
  },
  {
    group: "mobile",
    setup:
      "Confirm a touchscreen mobile browser can reach the same app. Use a trusted port forward to the preview or serve the same files locally on the phone. The computer’s localhost address alone will not work on another device.",
    later:
      "Repeat the interaction and appearance checks on the touchscreen mobile browser.",
    question:
      "We’ll also need to try the app on a touchscreen phone. The preview link on your computer won’t work there by itself. Do you have a way to open the same app on your phone?",
    label: "the touchscreen phone",
  },
  {
    group: "responsive",
    setup:
      "Confirm desktop browser responsive mode with touch emulation is available.",
    later:
      "Repeat mobile checks in desktop responsive mode with touch emulation. Record the viewport and mark the results as emulated.",
    question:
      "Can you use your computer’s browser to simulate a phone screen and taps in responsive mode?",
    label: "the simulated phone screen",
  },
  {
    group: "keyboard",
    setup: "Confirm a physical keyboard is available for the desktop checks.",
    later: "Check physical keyboard input separately from on-screen controls.",
    question:
      "Can you use a physical keyboard to try the app on your computer?",
    label: "keyboard input",
  },
  {
    group: "devTools",
    setup:
      "Confirm browser developer tools are available to inspect application state.",
    later:
      "Inspect internal state in developer tools during the specified interaction.",
    question:
      "We’ll need to see what’s happening inside the app. Can you open the Developer Tools panel in your browser?",
    label: "the Developer Tools panel",
  },
] as const;

const hardware =
  /\b(?:(?:physical|real|actual) (?:touchscreen )?(?:mobile )?(?:phone|smartphone)s?|touchscreen (?:mobile )?phones?)\b/i;
// An exclusion is not an instruction to select a different test method.
// Only positive statements may supply evidence for a device check.
export function requestedScope(text: string) {
  return text
    .split(
      /(?:[.!?;\n]|,\s*(?=(?:use|test|check|verify|instead|revise|please)\b)|\b(?:but|instead use|rather use)\b)/i,
    )
    .map((part) =>
      part.replace(
        /\b(?:no|not|never|without|exclude|excluding|remove|skip|avoid|don’t|don't|rather than|instead of)\b.*$/i,
        "",
      ),
    )
    .join("\n");
}

export function requiresPhone(text: string) {
  return hardware.test(requestedScope(text));
}

function phoneSetup(text: string) {
  return (
    requiresPhone(text) ||
    /\b(?:phone-local|port forward(?:ing)?|touchscreen mobile browser|on (?:your|a) phone)\b/i.test(
      text,
    )
  );
}

export function mobileChoice(input: string) {
  const text = requestedScope(input);
  if (
    /\b(?:responsive mode|touch emulation|browser resolution|browser emulation|device emulation|emulat(?:e|ed|ing) (?:a )?(?:phone|mobile)|simulat(?:e|ed) (?:a )?(?:phone|mobile))\b/i.test(
      text,
    )
  )
    return "responsive";
  if (requiresPhone(text)) return "physical";
}

// Older versions logged explicit revisions as questions instead of routing them.
export function missedRevision(p: Project) {
  if (p.planFeedback || p.status !== "proposed") return;
  return p.briefing?.history.findLast(
    (h) =>
      /^(?:no[, ]+)?revise (?:the )?implementation plan:/i.test(h.question) &&
      mobileChoice(h.question) === "responsive",
  )?.question;
}

export function browserPolicy(documents: string, feedback: string[]) {
  const choice = feedback.map(mobileChoice).findLast(Boolean);
  if (choice === "responsive" && requiresPhone(documents))
    throw Error(
      "The reviewed documents specify physical hardware. Say “return before planning” to change the requirement first.",
    );
  // Describing a layout does not select a testing method.
  if (choice !== "responsive") return;
  const viewport = [...feedback]
    .reverse()
    .concat(documents)
    .map((t) => t.match(/\b([2-9]\d{2})\s*[x×]\s*(\d{3,4})\b/i))
    .find(Boolean);
  return (
    "For mobile checks use desktop browser responsive mode" +
    (viewport
      ? " at " + viewport[1] + " × " + viewport[2]
      : " at a narrow viewport") +
    " with touch emulation. Report the result as emulated, not physical-device evidence."
  );
}

type Invocation = { argv: string[]; stdout: string };
export type BrowserPlan = {
  suites?: {
    permissions?: Permission[];
    isolated?: boolean;
    tasks: string[];
    before: Invocation[];
    checks: Invocation[];
  }[];
  staticEntry: string;
  manualTasks: string[];
  mobileTasks: string[];
  keyboardTasks?: string[];
  developerToolsTasks?: string[];
};
export const previewCapability =
  "The local static button/output browser driver records viewport and control geometry, label fit, colors, document scroll down and back, bottom and top bounds, horizontal overflow, widest output and internal scroll. Specify the user interactions for reachability and any additional measurement needs. Deliberator has a built-in Node HTTP static preview. Set browserPlan.staticEntry to the actual relative HTML path for vanilla HTML/CSS/JS (even under a folder in an existing Node repo). Deliberator serves that directory on 127.0.0.1 with an ephemeral port. No extra executable, project server script, npm install or separate server permission needed. Existing DELIBERATOR_PREVIEW_URL takes precedence. Manual browser checks use the user's browser instead of Playwright. Desktop localhost does not automatically reach a phone. Deliberator automatically generates the manual checklist in VERIFICATION.md from task actions and expectations and records human reports. Use writes=[] for verification-only tasks. All Markdown paths, test files and fixtures are protected. Never add them to writes.";

export function arrangeBrowsers(
  root: string,
  tasks: Task[],
  plan: BrowserPlan | undefined,
  manual: ManualStep[],
  responsiveCheck?: string,
  requirements: { id: string; text: string }[] = [],
) {
  if (
    responsiveCheck &&
    (manual.some((m) => phoneSetup(m.action)) ||
      tasks.some((t) => t.origin === "integration" && phoneSetup(t.action)))
  )
    throw Error(
      "Remove the physical phone and connection instructions. " +
        responsiveCheck,
    );
  const writes = tasks.flatMap((t) => t.writes);
  const known = (file: string) =>
    writes.includes(file) || existsSync(safePath(root, file));
  const candidates = [
    ...new Set(
      writes.filter(
        (f) =>
          /(^|\/)index\.html$/i.test(f) &&
          !known(join(dirname(f), "package.json")),
      ),
    ),
  ];
  const entry =
    plan?.staticEntry?.trim() || (candidates.length === 1 ? candidates[0] : "");
  if (entry && (!/\.html?$/i.test(entry) || !known(entry)))
    throw Error("Choose an existing or planned static HTML entry.");
  const missing = (plan?.suites ?? []).flatMap((suite, index) =>
    (["before", "checks"] as const).flatMap((field) =>
      (suite[field] ?? []).flatMap((command, i) =>
        command.stdout?.trim() ? [] : [`suites[${index}].${field}[${i}]`],
      ),
    ),
  );
  if (missing.length)
    throw Error(
      "Missing browser command stdout at " +
        missing.slice(0, 12).join(", ") +
        ". Trace the runner and child scripts. Supply exact nonblank output including trailing newlines for each affected command. Preserve all commands, order and coverage.",
    );
  for (const suite of plan?.suites ?? []) {
    for (const id of suite.tasks) {
      const t = tasks.find((t) => t.id === id);
      if (
        !t ||
        t.suite ||
        t.tools?.some((n) => n === "browser" || n.startsWith("mcp:")) ||
        t.repeatBrowserTask
      )
        throw Error(
          "Assign one project browser suite without a separate browser, MCP or repeatBrowserTask for " +
            id,
        );
      const commands = (steps: Invocation[]) => {
        const check = {
          runtime: "command" as const,
          script: JSON.stringify(steps),
        };
        nativeCheck(check, t.tools);
        return check;
      };
      t.permissions = required(t.permissions, suite.permissions);
      t.suite = {
        isolated: suite.isolated === true,
        check: commands(suite.checks),
        before:
          suite.before.length && t.origin === "planned"
            ? commands(suite.before)
            : undefined,
      };
    }
  }
  const byHand = new Set(plan?.manualTasks ?? []);
  const assigned = new Set(plan?.mobileTasks ?? []);
  const mobile = new Set<string>();
  const hardwareTargets = new Set(
    tasks
      .filter(
        (t) =>
          t.origin === "planned" &&
          requiresPhone(
            [
              t.action,
              t.expected,
              requirements.find((r) => r.id === t.id)?.text,
            ].join("\n"),
          ),
      )
      .map((t) => t.id),
  );
  if (
    !hardwareTargets.size &&
    manual.some((step) => requiresPhone(step.action))
  )
    throw Error(
      "Remove device prerequisites that are absent from the approved requirements.",
    );
  const responsive = new Set<string>();
  const keyboard = new Set(plan?.keyboardTasks ?? []);
  const needsHardware = (text: string) =>
    /\bphysical keyboard\b/i.test(
      text.replace(
        /\b(?:no|without|not|remove|avoid)(?: a| the)? physical keyboard/gi,
        "",
      ),
    );
  const hardwareRequired = tasks.some(
    (t) => t.origin === "planned" && needsHardware(t.action + " " + t.expected),
  );
  const devTools = new Set(plan?.developerToolsTasks ?? []);
  for (const id of [...byHand, ...assigned, ...keyboard, ...devTools])
    if (!tasks.some((t) => t.id === id))
      throw Error("Unknown browser task " + id);
  for (const t of tasks) {
    const multi = /\b(mobile|touchscreen|phone|responsive mode)\b/i.test(
      requestedScope(t.action + " " + t.expected),
    );
    if (
      responsiveCheck &&
      (multi ||
        assigned.has(t.id) ||
        (t.origin === "integration" && responsive.size))
    ) {
      responsive.add(t.id);
      if (byHand.size) byHand.add(t.id);
      t.action += " " + responsiveCheck;
    }
    if (
      multi &&
      byHand.size &&
      /\bbrowsers?\b/i.test(t.action + " " + t.expected)
    )
      byHand.add(t.id);
    if (
      !responsiveCheck &&
      ((hardwareTargets.has(t.id) &&
        (byHand.has(t.id) || assigned.has(t.id))) ||
        (t.origin === "integration" &&
          hardwareTargets.size &&
          assigned.has(t.id)))
    ) {
      mobile.add(t.id);
      if (byHand.size) byHand.add(t.id);
    }
    // Keyboard events can be dispatched in a browser. A planner's task
    // assignment alone cannot turn that behavior into a hardware requirement.
    if (!hardwareRequired) keyboard.delete(t.id);
    else if (needsHardware(t.action)) keyboard.add(t.id);
    if (
      /developer tools|devtools|inspect the application logic|observe the stored/i.test(
        t.action,
      )
    )
      devTools.add(t.id);
    if (t.origin === "integration" && byHand.size) byHand.add(t.id);
    if (t.suite) {
      if (byHand.has(t.id) || mobile.has(t.id) || responsive.has(t.id))
        throw Error(
          "Keep manual and device checks separate from the desktop command suite for " +
            t.id +
            ". Reconcile browserPlan.manualTasks, mobileTasks and suites. For automated desktop-only checks remove conflicting manual assignments. Retain all required device checks, commands and original observations.",
        );
      continue;
    }
    const browser =
      byHand.has(t.id) ||
      mobile.has(t.id) ||
      responsive.has(t.id) ||
      webTask(t.writes, t) ||
      t.tools?.includes("browser") ||
      (t.origin === "integration" &&
        tasks.some((x) => x.tools?.includes("browser")));
    if (!browser) continue;
    t.manualBrowser = byHand.has(t.id);
    t.previewEntry = entry || undefined;
    t.tools = t.manualBrowser
      ? needs(t.tools).filter((n) => n !== "browser")
      : needs(t.tools, ["browser"]);
    if (entry) {
      t.reads = [...new Set([...t.reads, entry])].filter(
        (f) => !t.writes.includes(f),
      );
    }
  }
  const ids = tasks.filter((t) => t.manualBrowser).map((t) => t.id);
  if (ids.length) {
    const groups = { desktop: byHand, mobile, responsive, keyboard, devTools };
    for (const kind of ["setup", "later"] as const) {
      for (const check of browserChecks) {
        const tasks = ids.filter((id) => groups[check.group].has(id));
        if (tasks.length) manual.push({ kind, tasks, action: check[kind] });
      }
    }
  }
  return tasks
    .filter((t) => t.manualBrowser || t.tools?.includes("browser"))
    .map((t) => ({
      id: t.id,
      method: t.manualBrowser ? "manual browser" : "Playwright MCP",
      preview: previewDescription(t.previewEntry),
      mobile: mobile.has(t.id),
      responsive: responsive.has(t.id),
      keyboard: keyboard.has(t.id),
      developerTools: devTools.has(t.id),
    }));
}
export function previewDescription(entry?: string) {
  if (process.env.DELIBERATOR_PREVIEW_URL)
    return "Existing local preview via DELIBERATOR_PREVIEW_URL";
  if (!entry) return "Use project startup tools or a configured local preview";
  return (
    "Deliberator starts a Node HTTP server for " +
    dirname(entry) +
    " on 127.0.0.1 at an available port and serves /" +
    basename(entry) +
    "."
  );
}

// A before-only check is not generally valid after the change. Require
// exactly the same invocation AND result in both a peer and fresh FINAL.
// Plan the extra observation before review, never at execution time.
export function sharePreservation(tasks: Task[]) {
  const final = tasks.find((t) => t.origin === "integration");
  if (!final?.suite?.isolated) return;
  const commands = (c: NonNullable<Task["suite"]>["check"], t: Task) =>
    nativeCheck(c, t.tools)!;
  const finalChecks = commands(final.suite.check, final);
  const peers = tasks
    .filter(
      (t) =>
        t.origin === "planned" &&
        t.suite?.isolated &&
        !t.services?.length &&
        !t.manualBrowser &&
        !t.permissions?.includes("external-network") &&
        !t.tools?.some(
          (x) =>
            x.startsWith("env:") || x.startsWith("mcp:") || x === "browser",
        ),
    )
    .map((t) => ({
      t,
      env: JSON.stringify([t.tools, t.permissions, t.runnerSettings]),
      checks: commands(t.suite!.check, t),
    }));
  for (const { t, env, checks } of peers) {
    const suite = t.suite!;
    if (!suite.before || suite.sharedAfter) continue;
    const after = [...checks];
    const sameArgs = (a: (typeof checks)[number], b: (typeof checks)[number]) =>
      JSON.stringify(a.argv) === JSON.stringify(b.argv);
    for (const cmd of commands(suite.before, t)) {
      if (after.length >= 16 || after.some((x) => sameArgs(x, cmd))) continue;
      const identical = (x: typeof cmd) =>
        JSON.stringify(x) === JSON.stringify(cmd);
      if (
        !finalChecks.some(identical) ||
        finalChecks.some((x) => sameArgs(x, cmd) && !identical(x))
      )
        continue;
      const compatible = peers.filter((x) => x.t !== t && x.env === env);
      if (
        compatible.some((x) =>
          x.checks.some((c) => sameArgs(c, cmd) && !identical(c)),
        )
      )
        continue;
      const peer = compatible.find((x) => x.checks.some(identical));
      if (!peer) continue;
      (suite.sharedAfter ??= []).push({ argv: cmd.argv, peer: peer.t.id });
      after.push(cmd);
    }
    if (after.length !== checks.length) {
      suite.check = {
        ...suite.check,
        script: JSON.stringify([
          ...JSON.parse(suite.check.script),
          ...after.slice(checks.length),
        ]),
      };
    }
  }
}

// An identical isolated invocation in the same post-edit environment
// cannot promise two different exact results. Before checks may differ.
export function validateAssignments(tasks: Task[]) {
  const seen = new Map<string, { id: string; stdout: string; exit: number }>();
  for (const t of tasks) {
    if (!t.suite?.isolated) continue;
    for (const { argv, stdout, exit } of nativeCheck(t.suite.check, t.tools) ??
      []) {
      const key = JSON.stringify([
        argv,
        [...(t.tools ?? [])].sort(),
        [...(t.permissions ?? [])].sort(),
        t.runnerSettings,
        t.services,
      ]);
      const prior = seen.get(key);
      if (prior && (prior.stdout !== stdout || prior.exit !== exit))
        throw Error(
          "Conflicting expected output or exit for the same isolated command on " +
            prior.id +
            " and " +
            t.id +
            ". Reconcile the post-edit assignments.",
        );
      seen.set(key, { id: t.id, stdout, exit });
    }
  }
}

// The before observation already gates every writer of a watched input.
// Keep real reviewed dependencies intact, including transitive ones.
export function checkBaselineInputs(tasks: Task[]) {
  for (const writer of tasks) {
    for (const id of writer.baselineInputs ?? []) {
      const source = tasks.find((t) => t.id === id);
      const gaps: string[] = [];
      if (!writer.writes.length)
        gaps.push("only a writer may declare baselineInputs");
      if (!source || source.origin !== "planned")
        gaps.push("the named source must be a planned task");
      else {
        if (source.writes.length)
          gaps.push("the original check must be read-only");
        if (
          !source.suite?.isolated ||
          !source.suite.before ||
          !localSuitePlan(source)
        )
          gaps.push(
            "browserPlan requires an isolated local suite with a before command for the original check",
          );
        if (
          !source.verifyAfter?.includes(writer.id) &&
          !source.depends.includes(writer.id)
        )
          gaps.push(
            "the original check must name the writer in verifyAfter or depends",
          );
        if (!source.reads.some((path) => writer.writes.includes(path)))
          gaps.push(
            "the original check must read a file changed by the writer",
          );
      }
      if (gaps.length)
        throw Error(
          writer.id +
            " baselineInputs cannot use " +
            id +
            ": " +
            gaps.join(". ") +
            ". Correct this link or remove only the invalid reference. Preserve every original observation, all writes and real dependencies in depends.",
        );
    }
  }
}

// Use measured command identity rather than guessing from similar titles.
// An offer is only a planning hint. Execution still checks live grants,
// workspace contents, program identity and results separately.
export function planJourneys(tasks: Task[]) {
  const groups = new Map<string, { t: Task; command: number }[]>();
  for (const t of tasks) {
    delete t.journeys;
    if (
      !t.feature ||
      t.origin !== "planned" ||
      !t.suite?.isolated ||
      !localSuitePlan(t) ||
      t.services?.length
    )
      continue;
    const seen = new Set<string>();
    for (const [i, cmd] of (
      nativeCheck(t.suite.check, t.tools) ?? []
    ).entries()) {
      const key = JSON.stringify([
        t.feature,
        t.tools,
        t.permissions,
        t.runnerSettings,
        cmd,
      ]);
      if (seen.has(key)) continue;
      seen.add(key);
      const group = groups.get(key) ?? [];
      group.push({ t, command: i + 1 });
      groups.set(key, group);
    }
  }
  let n = 0;
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const id = "J" + ++n;
    for (const { t, command } of group) {
      (t.journeys ??= []).push({
        id,
        command,
        peers: group
          .filter((x) => x.t !== t)
          .slice(0, 8)
          .map((x) => x.t.id),
      });
    }
  }
}
