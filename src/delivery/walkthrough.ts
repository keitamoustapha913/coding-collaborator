import { VerificationEnvironment } from "./verification-environment.ts";
import { createRequire } from "node:module";
import { executable } from "./capabilities.ts";
import { localPage } from "./preview.ts";
import type { Task } from "./graph.ts";
import type { Readiness } from "./environment.ts";
import type { Observation } from "./workspace.ts";

export const operations = [
  "open",
  "click",
  "check",
  "uncheck",
  "get",
  "abort",
  "hold",
  "release",
] as const;
export type Step = { op: (typeof operations)[number]; target: string };
type StartingPoint = { actor: string; steps: Step[] };
export type Walk = { steps: Step[]; before: Step[]; start?: StartingPoint };
const require = createRequire(import.meta.url);
export function driver() {
  if (!localPage(process.env.DELIBERATOR_PREVIEW_URL ?? "")) return;
  try {
    require.resolve("playwright");
  } catch {
    return;
  }
  return ["google-chrome", "chromium", "chromium-browser"]
    .map((n) => executable(n))
    .find(Boolean);
}
export function localRoute(base: string, path: string) {
  const url = new URL(path || "/", base);
  if (
    !localPage(url.href) ||
    url.origin !== new URL(base).origin ||
    !/^\/(?!\/)/.test(path) ||
    url.hash
  )
    throw Error("Use a path on the approved preview.");
  return url.href;
}
export function validateSteps(steps: Step[], base: string) {
  if (
    !steps.length ||
    steps.length > 24 ||
    (steps[0].op !== "open" &&
      !(["abort", "hold"].includes(steps[0].op) && steps[1]?.op === "open"))
  )
    throw Error(
      "Start with open, optionally preceded by abort or hold. Limit the walk to 24 steps.",
    );
  let pending = false,
    held = false;
  for (const { op, target } of steps) {
    if (
      !operations.includes(op) ||
      typeof target !== "string" ||
      target.length > 180
    )
      throw Error("Invalid browser operation");
    if (
      ["get", "open", "abort", "hold"].includes(op) &&
      !(op === "open" && !target)
    )
      localRoute(base, target);
    if (["click", "check", "uncheck"].includes(op) && !target.trim())
      throw Error("Name the control");
    if (pending && !["open", "click", "check", "uncheck"].includes(op))
      throw Error("Trigger the prepared request next");
    pending = false;
    if (op === "hold" || op === "abort") {
      if (held) throw Error("Release the held response first");
      pending = true;
      held = op === "hold";
    }
    if (op === "release") {
      if (!held) throw Error("No response to release");
      held = false;
    }
  }
  if (held || pending) throw Error("Finish the request scenario");
}
export function eligible(t: Task) {
  return (
    t.tools?.includes("browser") &&
    !t.manualBrowser &&
    t.readiness?.browser === "deliberator_browser" &&
    !t.permissions?.length &&
    !t.tools.some(
      (n) => /^(mcp|env):/.test(n) && n !== "env:DELIBERATOR_PREVIEW_URL",
    ) &&
    !t.services?.some((s) => s.remote || s.credentials.length)
  );
}
export function attachWalks(
  tasks: Task[],
  rows: {
    id: string;
    steps: Step[];
    before: Step[];
    actor?: string;
    setup?: Step[];
  }[],
  base: string,
) {
  for (const row of rows) {
    const t = tasks.find((t) => t.id === row.id);
    if (!t || !eligible(t) || !row.steps.length) continue;
    validateSteps(row.steps, base);
    if (row.before.length) validateSteps(row.before, base);
    let start: StartingPoint | undefined;
    if (row.setup?.length || row.actor) {
      if (
        !row.actor?.trim() ||
        row.actor.length > 80 ||
        !row.setup?.length ||
        row.setup.length > 6 ||
        row.setup.some((x) => !["open", "click"].includes(x.op)) ||
        row.setup[0].op !== "open" ||
        row.steps[0].op !== "open" ||
        (row.before.length && row.before[0].op !== "open") ||
        row.setup.some((x) => x.op === "open" && /[?#]/.test(x.target))
      )
        throw Error(
          "Use a named disposable actor, a short local setup and a separate opening step for " +
            row.id,
        );
      validateSteps(row.setup, base);
      start = { actor: row.actor.trim(), steps: row.setup };
    }
    t.walk = {
      steps: row.steps,
      before: row.before,
      ...(start ? { start } : {}),
    };
  }
  for (const t of tasks) {
    const source = tasks.find((x) => x.id === t.repeatBrowserTask);
    if (source?.walk && !source.walk.start && eligible(t))
      t.walk = { steps: structuredClone(source.walk.steps), before: [] };
  }
}
export const walkGuide =
  "For replayIds supply one walks row per id. Use only a read-only local desktop journey. steps exercises all approved examples for this task, before covers preservation checks replayed on BOTH the untouched and edited app (empty for FINAL). Only use steps meaningful on both versions. Cover the full shared action as well as the change example. Each begins with open target empty for configured URL. Up to 24 steps per sequence. For initial-load faults put abort or hold immediately BEFORE the first open. After a fault include recovery. For delayed responses exercise both directions when required. For shared interactions use the actual control to capture the resulting request, not just direct GETs. click uses exact accessible button or link name. check and uncheck use exact checkbox label. get observes a same-origin GET JSON endpoint. abort or hold sets up interception of the next matching real fetch/XHR triggered by the following action. release delivers the held real response after another action. For get/hold/abort use exact origin-relative path including query. Use empty target for release. Every action records visible text, control geometry, check states and real GET request and JSON result. Use [] for unsupported actions so the agent can verify them. Never invent destructive interactions or credentials. Use setup=[] and an empty actor by default. Only for a disposable local demo with a source-confirmed read-only account switch, use up to six open/click setup steps ending with actor visible as an exact unique signed-in label. The starting state must survive a fresh tab. Begin each separate check with open showing that same label. Never put tested interactions, authentication tests, secrets or real accounts in setup.";
// Only shorten exact duplicate observations in the outgoing packet. Every
// event stays in order and the full transcript stays in the evidence store.
export function compactWalk(log: string) {
  const views = new Map<string, number>();
  return log
    .split("\n")
    .map((line, i) => {
      if (!line.startsWith('{"text":') || line.length < 80) return line;
      const first = views.get(line);
      if (first !== undefined)
        return "Same visible state and geometry as view " + first;
      views.set(line, i + 1);
      return "View " + (i + 1) + " " + line;
    })
    .join("\n");
}
// A preservation example can be absent from the change journey (for
// example a failure on first load, as opposed to a failed later click).
type SessionState = Awaited<
  ReturnType<import("playwright").BrowserContext["storageState"]>
>;
export async function playWalk(
  walk: Walk,
  r: Readiness,
  signal: AbortSignal,
  pool?: VerificationEnvironment,
  version?: string,
): Promise<Observation> {
  const { steps, before, start } = walk;
  const env = pool ?? new VerificationEnvironment(signal);
  const key = JSON.stringify([
    process.env.DELIBERATOR_PREVIEW_URL,
    version,
    start,
    r.access,
  ]);
  const run = async (actions: Step[]) => {
    if (!start) return play(actions, r, signal, env);
    const create = async () => {
      let snapshot: SessionState | undefined;
      const result = await play(start.steps, r, signal, env, {
        actor: start.actor,
        capture: (value) => {
          snapshot = value;
        },
      });
      if (!result.ok || !snapshot)
        throw Error(
          "The approved disposable starting state could not be established.",
        );
      return snapshot;
    };
    // A cached identity may expire. Only retry setup when the opening
    // identity check failed, before the first tested interaction.
    const reuse = !!version && env.hasSession(key);
    for (let attempt = 0; ; attempt++) {
      const state = version ? await env.session(key, create) : await create();
      let missing = false;
      const result = await play(actions, r, signal, env, {
        actor: start.actor,
        state,
        missing: () => {
          missing = true;
        },
      });
      if (result.ok) return result;
      env.forget(key);
      if (!reuse || !missing || attempt) return result;
    }
  };
  try {
    const main = await run(steps);
    if (
      !main.ok ||
      before.every(
        (step, i) =>
          steps[i]?.op === step.op && steps[i].target === step.target,
      )
    )
      return main;
    const kept = await run(before);
    return {
      ...kept,
      output:
        main.output +
        "\nPreservation on a separate fresh page:\n" +
        kept.output,
    };
  } finally {
    if (!pool) await env.close();
  }
}
// Execute data only. No generated JavaScript or arbitrary URLs enter the driver.
export async function play(
  steps: Step[],
  r: Readiness,
  signal: AbortSignal,
  pool?: VerificationEnvironment,
  session?: {
    actor: string;
    state?: SessionState;
    missing?: () => void;
    capture?: (value: SessionState) => void;
  },
): Promise<Observation> {
  const base = process.env.DELIBERATOR_PREVIEW_URL ?? "",
    chrome = driver();
  if (
    !chrome ||
    !r.access?.authorized ||
    !r.access.requested?.includes("browser") ||
    r.access.pending?.length ||
    r.access.missing.length
  )
    throw Error("Local browser approval and preview required");
  validateSteps(steps, base);
  signal.throwIfAborted();
  const env = pool ?? new VerificationEnvironment(signal);
  let ctx: import("playwright").BrowserContext | undefined;
  const log: string[] = [];
  let release: (() => void) | undefined;
  try {
    signal.throwIfAborted();
    const browser = await env.browser(chrome);
    ctx = await browser.newContext({
      storageState: session?.state,
      serviceWorkers: "block",
      acceptDownloads: false,
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(4000);
    let armed: Step | undefined;
    let intercepted = false;
    const waiting = new Set<import("playwright").Request>();
    let heldRequest: import("playwright").Request | undefined;
    page.on("request", (r) => {
      if (["fetch", "xhr"].includes(r.resourceType())) waiting.add(r);
    });
    page.on("requestfinished", (r) => waiting.delete(r));
    page.on("requestfailed", (r) => waiting.delete(r));
    const origin = new URL(base).origin;
    await ctx.routeWebSocket("**/*", (s) => s.close());
    await ctx.route("**/*", async (route) => {
      const req = route.request(),
        u = new URL(req.url());
      if (req.method() !== "GET" || u.origin !== origin || req.redirectedFrom())
        return route.abort();
      const api = ["fetch", "xhr"].includes(req.resourceType());
      if (!api) return route.continue();
      const special =
        armed && u.href === localRoute(base, armed.target) ? armed : undefined;
      if (special) {
        armed = undefined;
        intercepted = true;
      }
      const path = u.pathname + u.search;
      if (special?.op === "abort") {
        log.push("aborted GET " + path);
        return route.abort();
      }
      try {
        const response = await route.fetch({ maxRedirects: 0, timeout: 4000 });
        if (special?.op === "hold") {
          heldRequest = req;
          log.push("holding GET " + path);
          await new Promise<void>((resolve) => {
            release = resolve;
          });
        }
        log.push(
          "GET " +
            path +
            " " +
            response.status() +
            " " +
            (await body(response)),
        );
        await route.fulfill({ response });
      } catch {
        await route.abort().catch(() => {});
      }
    });
    async function body(response: import("playwright").APIResponse) {
      if (!response.headers()["content-type"]?.includes("json")) return "";
      return (await response.text()).slice(0, 600);
    }
    async function view() {
      await page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      );
      const state = await page.evaluate(() => ({
        text: document.body.innerText.slice(0, 650),
        elements: Array.from(
          document.querySelectorAll(
            "h1,h2,input[type=checkbox],button,ul,ol,li",
          ),
        )
          .slice(0, 14)
          .map((el) => {
            const { x, y, width, height } = el.getBoundingClientRect();
            return [
              el.tagName,
              el instanceof HTMLInputElement
                ? [el.checked, el.labels?.[0]?.innerText]
                : el.textContent?.trim().slice(0, 48),
              ...[x, y, width, height].map(Math.round),
            ];
          }),
      }));
      log.push(JSON.stringify(state));
    }
    for (const step of steps) {
      const { op, target } = step;
      signal.throwIfAborted();
      log.push(op + " " + target);
      if (op === "hold" || op === "abort") {
        armed = step;
        intercepted = false;
        continue;
      }
      if (op === "get") {
        const res = await ctx.request.get(localRoute(base, target), {
          maxRedirects: 0,
          timeout: 4000,
        });
        log.push(
          "GET " + target + " " + res.status() + " " + (await body(res)),
        );
        continue;
      }
      const expectRequest = armed?.op;
      if (op === "release") {
        if (!release) throw Error("No response was held");
        heldRequest = undefined;
        release();
        release = undefined;
      } else if (op === "open")
        await page.goto(target ? localRoute(base, target) : base, {
          waitUntil: "domcontentloaded",
        });
      else if (op === "click")
        await page
          .getByRole("button", { name: target, exact: true })
          .or(page.getByRole("link", { name: target, exact: true }))
          .click();
      else
        await page
          .getByRole("checkbox", { name: target, exact: true })
          .setChecked(op === "check");
      await page.waitForTimeout(100);
      const busy = () =>
        (expectRequest && !intercepted) ||
        (expectRequest === "hold" && !release) ||
        [...waiting].some((r) => r !== heldRequest);
      for (let i = 0; i < 100 && busy(); i++) await page.waitForTimeout(40);
      if (busy()) throw Error("Expected request did not settle");
      if (session?.state && step === steps[0]) {
        try {
          await page
            .getByText(session.actor, { exact: true })
            .waitFor({ state: "visible" });
        } catch (error) {
          session.missing?.();
          throw error;
        }
        log.push("Confirmed disposable actor · " + session.actor);
      }
      await view();
    }
    if (session?.capture) {
      await page
        .getByText(session.actor, { exact: true })
        .waitFor({ state: "visible" });
      session.capture(await ctx.storageState());
    }
    return { ok: true, exit: 0, output: log.join("\n") };
  } catch (e) {
    signal.throwIfAborted();
    return {
      ok: false,
      exit: 1,
      output: log.join("\n") + "\n" + String(e).slice(0, 350),
    };
  } finally {
    release?.();
    await ctx?.close().catch(() => {});
    if (!pool) await env.close();
  }
}
