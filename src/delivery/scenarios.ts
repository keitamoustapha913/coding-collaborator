import { availableParallelism, freemem } from "node:os";
import { createRequire } from "node:module";
import { hash, type JourneyStep, type Observation } from "./workspace.ts";
import { localPage } from "./preview.ts";

export type Scenario = {
  name: string;
  depends: string[];
  steps: JourneyStep[];
};
export type ScenarioResult = {
  key: string;
  name: string;
  output: string;
  revision: number;
  passed: boolean;
  checkpoints: number;
  reused?: boolean;
};
export type Impact = {
  common: string;
  parts: Record<string, string>;
  revision: number;
  approved?: ScenarioResult[];
};
export function splitScenarios(steps: JourneyStep[]) {
  const result: Scenario[] = [];
  for (const step of steps) {
    if (!result.length || step.scenario)
      result.push({
        name: step.scenario?.name || "Main journey",
        depends: step.scenario?.depends ?? [],
        steps: [],
      });
    result.at(-1)!.steps.push(step);
  }
  return result;
}
export function scenarioKey(group: Scenario, impact?: Impact) {
  if (
    !impact ||
    !group.depends.length ||
    group.depends.some((k) => !Object.hasOwn(impact.parts, k))
  )
    return;
  return hash(
    JSON.stringify([
      group,
      impact.common,
      group.depends.map((k) => impact.parts[k]),
    ]),
  );
}
export function expandLabels(labels: string[]) {
  const out: string[] = [];
  for (const label of labels) {
    const match = /^@repeat\((\d+)\):(.+)$/u.exec(label);
    if (!match) {
      out.push(label);
      continue;
    }
    const n = Number(match[1]);
    if (n < 1 || n > 1000 || out.length + n > 2000)
      throw Error("Invalid repeat count");
    out.push(...Array<string>(n).fill(match[2]));
  }
  return out;
}

export async function schedule(
  groups: Scenario[],
  impact: Impact | undefined,
  execute: (group: Scenario) => Promise<Observation>,
  limit = Math.min(
    6,
    availableParallelism(),
    Math.max(1, Math.floor(freemem() / 536870912)),
  ),
) {
  const results: Observation[] = [],
    records: ScenarioResult[] = [];
  // Long independent journeys start first. Evidence stays in procedure order.
  const queue = groups
    .map((g, i) => ({
      i,
      work: g.steps.reduce((n, s) => n + s.clicks.length, 0),
    }))
    .sort((a, b) => b.work - a.work);
  let cursor = 0;
  const workers = Math.max(1, Math.min(limit, groups.length));
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (cursor < groups.length) {
        const i = queue[cursor++].i,
          group = groups[i],
          key = scenarioKey(group, impact);
        const prior =
          key && impact?.approved?.find((r) => r.key === key && r.passed);
        if (prior) {
          results[i] = {
            ok: true,
            exit: 0,
            output:
              "Reused reviewed evidence from revision " +
              prior.revision +
              "\n" +
              prior.output,
          };
          records[i] = { ...prior, reused: true };
        } else {
          const result = await execute(group);
          results[i] = result;
          records[i] = {
            passed: result.ok && result.exit === 0,
            checkpoints: group.steps.length,
            key: key ?? "",
            name: group.name,
            output: result.output,
            revision: impact?.revision ?? 0,
          };
        }
      }
    }),
  );
  const ok = results.every((r) => r.ok && r.exit === 0);
  return {
    ok,
    exit: results.some((r) => r.exit === null) ? null : ok ? 0 : 1,
    scenarios: records,
    output: results
      .map(
        (r, i) =>
          "Scenario " +
          (i + 1) +
          " · " +
          groups[i].name +
          " · " +
          (r.ok ? "pass" : "failed") +
          "\n" +
          r.output,
      )
      .join("\n"),
  } satisfies Observation;
}

// Only the already approved local static preview can use this driver. Model
// output selects visible labels, never a URL, a selector or executable code.
export async function localScenarios(
  url: string,
  chrome: string,
  signal: AbortSignal,
  steps: JourneyStep[],
  impact: Impact | undefined,
  smoke?: { quick: JourneyStep[]; fitLabels?: boolean },
) {
  if (!localPage(url)) throw Error("Expected local preview");
  const { chromium } = createRequire(import.meta.url)(
    "playwright",
  ) as typeof import("playwright");
  const { inspect, styles, replay, combinedCheck } =
    await import("./browser-batch.ts");
  const browser = await chromium.launch({
    executablePath: chrome,
    headless: true,
  });
  const stop = () => {
    void browser.close().catch(() => {});
  };
  signal.addEventListener("abort", stop, { once: true });
  try {
    signal.throwIfAborted();
    const origin = new URL(url).origin;
    const runPage = async (
      group: Scenario,
      early = false,
    ): Promise<Observation> => {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 720 },
        serviceWorkers: "block",
        acceptDownloads: false,
      });
      try {
        await context.route("**/*", (route) => {
          const req = route.request();
          return req.method() === "GET" && new URL(req.url()).origin === origin
            ? route.continue()
            : route.abort();
        });
        await context.routeWebSocket("**/*", (socket) => socket.close());
        const page = await context.newPage();
        page.setDefaultTimeout(5000);
        const errors: string[] = [];
        page.on("pageerror", (err) => errors.push(err.message.slice(0, 200)));
        await page.goto(url);
        const layouts = new Map<string, unknown>();
        async function read() {
          signal.throwIfAborted();
          const state = (await page.evaluate(
            "(" + inspect + ")()",
          )) as import("./browser-batch.ts").State;
          if (state.url !== url || typeof state.output !== "string")
            throw Error("Unexpected preview state");
          const key = JSON.stringify([
            state.panels,
            state.buttons.map((b) => [b.label, b.width, b.height]),
          ]);
          if (!layouts.has(key))
            layouts.set(key, await page.evaluate("(" + styles + ")()"));
          return state;
        }
        const click = await pointerDriver(page);
        const initial = await read();
        const press = async (index: number) => {
          await click(index);
          return read();
        };
        const result = early
          ? await combinedCheck(
              group.steps,
              initial,
              press,
              smoke?.fitLabels
                ? () =>
                    page.evaluate("(" + styles + ")()") as Promise<{
                      overflowingLabels: unknown[];
                    }>
                : undefined,
            )
          : await replay(group.steps, initial, press);
        if (!result)
          return {
            ok: false,
            exit: 1,
            output:
              "Missing or ambiguous starting control for " +
              JSON.stringify(group.steps[0]),
          };
        if (!early)
          result.output =
            result.output.replace(
              "Playwright MCP · desktop",
              "Playwright · isolated desktop",
            ) +
            "\nComputed styles, label overflow, scripts and resources " +
            JSON.stringify([...layouts.values()]);
        if (errors.length) {
          result.output += "\nPage errors " + JSON.stringify(errors);
          result.ok = false;
          result.exit = 1;
        }
        return result;
      } finally {
        await context.close();
      }
    };
    let prefix = "";
    if (smoke?.quick.length) {
      const combined = await runPage(
        { name: "Combined", steps: smoke.quick, depends: [] },
        true,
      );
      if (!combined.ok) return combined;
      prefix = combined.output;
    }
    const observed = await schedule(splitScenarios(steps), impact, runPage);
    return { ...observed, output: prefix + observed.output, journey: steps };
  } finally {
    signal.removeEventListener("abort", stop);
    await browser.close();
  }
}

// A fixed control on a static page can use a real pointer without waiting
// two animation frames on every press. Covered or disabled controls keep the
// locator's full actionability checks. Never retry a dispatched click.
export async function pointerDriver(page: import("playwright").Page) {
  const probe = await page.evaluateHandle(`(()=>{
 let hit=false;
 let pending;
 document.addEventListener("click",event=>{
   if(pending && event.isTrusted && event.composedPath().includes(pending)) hit=true;
 },true);
 return {
   prepare(index){
    pending=null; hit=false;
    const b=document.querySelectorAll("button")[index];
    if(!b || b.matches(":disabled") || b.closest('[inert],[aria-disabled="true"]'))return null;
    const r=b.getBoundingClientRect();
    const x=r.left+r.width/2,y=r.top+r.height/2;
    if(!r.width||!r.height||!b.contains(document.elementFromPoint(x,y)))return null;
    pending=b;
    return {x,y};
   },
   received(){return hit}
 }
})()`);
  let last: { x: number; y: number } | undefined;
  return async (index: number) => {
    const point = await probe.evaluate((p: any, i) => p.prepare(i), index);
    if (!point) {
      last = undefined;
      await page.locator("button").nth(index).click({ timeout: 4000 });
      return;
    }
    if (last && last.x === point.x && last.y === point.y) {
      await page.mouse.down();
      await page.mouse.up();
    } else await page.mouse.click(point.x, point.y);
    last = point;
    if (!(await probe.evaluate((p: any) => p.received())))
      throw Error("Browser did not confirm the intended button click");
  };
}
