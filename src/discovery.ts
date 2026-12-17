import type { Sample } from "./investigation.ts";
import {
  sketch,
  layoutLines,
  layoutPreview,
  changeBetween,
} from "./understanding.ts";
import type { Area } from "./features.ts";
import {
  inspect,
  journeys,
  journeySummary,
  type BrowserPrompt,
  type JourneyMap,
  type ModuleProgress,
} from "./journeys.ts";
import { dirname } from "node:path";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { content, files, hash } from "./delivery/workspace.ts";
import { repository } from "./delivery/repository.ts";
import { localPage, preview } from "./delivery/preview.ts";
import type { Store } from "./store.ts";

export const journeyRequest = /^(explore|sign in|demonstrate)[.!]?$/i;
export type Discovery = {
  samples?: Sample[];
  preserve?: string;
  map?: string;
  step: "investigate" | "preview" | "change" | "keep" | "rule";
  ruleIndex?: number;
  summary: string;
  areas?: Area[];
  cursor?: number;
  example?: string;
  observation?: string;
  entry?: string;
  urlKey?: string;
  origin?: string;
};

export function discover(
  s: Store,
  goal: string,
  context = "hybrid",
): Discovery | undefined {
  // A working directory can contain unrelated code. In hybrid sessions only
  // index it when the discussion actually concerns work on an existing app.
  if (
    context === "conversational" ||
    /\b(?:no repository access|no tools|do not inspect (?:the |this )?(?:project|repository|codebase))\b/i.test(
      goal,
    )
  )
    return;
  if (
    context !== "repository" &&
    !/\b(?:existing|redesign|rework|refactor|modernize|modernise|codebase|repository|repo|application discovery|(?:this|current|our|my) (?:application|app|site|website|project|frontend|backend)|(?:improve|upgrade|update|modify|extend|inspect|explore|change) (?:my|our|this|the))\b/i.test(
      goal,
    )
  )
    return;
  if (!existsSync(s.project)) return;
  const inventory = files(s.project);
  if (!inventory.length) return;
  const repo = repository(s, inventory, goal);
  const { counts, areas, routes, totalRoutes, tests, connection } =
    repo.overview();
  if (!areas.length) return;
  const url = process.env.DELIBERATOR_PREVIEW_URL;
  const entry =
    repo.profile.primary !== "browser"
      ? undefined
      : inventory.includes("index.html")
        ? "index.html"
        : inventory.find((f) => /\.html?$/i.test(f));
  const canPreview = url
    ? localPage(url) && ["text", "browser"].includes(repo.profile.primary)
    : !!entry;
  const unfamiliar = repo.profile.primary === "text" && repo.samples.length > 0;
  const top = repo.landmarks[0];
  // Test names are candidate examples, never evidence that a check passed.
  let example: string | undefined;
  for (const test of tests) {
    try {
      const body = content(s.project, test);
      const title =
        body?.match(/\b(?:it|test)\(\s*["']([^"'\n]{5,100})["']/)?.[1] ??
        body?.match(/\bdef test_(\w{4,90})\(/)?.[1]?.replaceAll("_", " ");
      if (title && !/@|\d{7}|token|password|secret|[a-z0-9]{30}/i.test(title)) {
        example = title;
        break;
      }
    } catch {
      /* a file may disappear after the local index pass */
    }
  }
  const summary = [
    top
      ? "Possible " +
        top.surface +
        " interface · " +
        top.reason +
        " in " +
        top.file.slice(0, 100) +
        (top.examples.length
          ? " (" + top.examples.join(", ").slice(0, 80) + ")"
          : "")
      : "",
    "I found " +
      [
        counts.ui &&
          counts.ui +
            (counts.ui === 1 ? " interface file" : " interface files"),
        totalRoutes &&
          totalRoutes +
            (totalRoutes === 1 ? " possible route" : " possible routes"),
        counts.test &&
          counts.test + (counts.test === 1 ? " test file" : " test files"),
      ]
        .filter(Boolean)
        .join(", "),
    "Relevant files may include " +
      areas.map((p) => p.slice(0, 100)).join(", ") +
      ".",
    connection
      ? "Possible connection · " +
        connection.map((v) => v.slice(0, 100)).join(" → ")
      : routes.length
        ? "Possible routes include " + routes.join(", ") + "."
        : "",
  ]
    .filter((x) => x && x !== "I found ")
    .join("\n");
  return {
    step: canPreview ? "preview" : unfamiliar ? "investigate" : "change",
    samples: unfamiliar ? repo.samples : undefined,
    preserve: repo.profile.question,
    map: [
      ...repo.landmarks.map(
        (item) =>
          item.surface +
          " · " +
          item.file.slice(0, 90) +
          (item.next.length ? " → " + item.next.join(", ").slice(0, 140) : ""),
      ),
      ...repo.profile.commands
        .slice(0, 5)
        .map(
          (c) => c.tool.slice(4) + (c.available ? " · found" : " · missing"),
        ),
    ].join("\n"),
    entry,
    urlKey: canPreview && url ? hash(url) : undefined,
    origin: canPreview && url ? new URL(url).origin : undefined,
    summary,
    example,
  };
}
export function question(d: Discovery) {
  if (d.step === "investigate")
    return "I’m unsure how this project is used. May I ask the model to interpret file names and a few filtered lines from up to three files? Say yes or no. Nothing will run.";
  if (d.step === "preview")
    return (
      "How should I inspect " +
      (d.origin ?? d.entry) +
      "? Say yes for the opening screen or no to skip.\n“Explore” follows local links and tries tabs and panels. “Sign in” or “demonstrate” opens a private window for you. Use a local test app. Visible labels are recorded."
    );
  const area = d.areas?.[d.cursor ?? 0];
  const candidate = area?.rules?.[d.ruleIndex ?? 0];
  if (area && d.step === "rule" && candidate)
    return [
      "Section " +
        ((d.cursor ?? 0) + 1) +
        "/" +
        d.areas!.length +
        " · " +
        area.name,
      "Possible rule · " + candidate.text,
      "What should actually happen here? Give an example or say “skip section” to leave it open.",
    ].join("\n");
  if (area)
    return [
      "Section " +
        ((d.cursor ?? 0) + 1) +
        "/" +
        d.areas!.length +
        " · " +
        area.name,
      d.step === "change" ? area.example : "",
      d.step === "change" && area.layout ? area.layout : "",
      d.step === "change" && area.otherPaths
        ? "Other paths · " + area.otherPaths + " — say “show journeys”"
        : "",
      d.step === "change" && area.outcome?.includes("Appeared")
        ? area.outcome
        : "",
      d.step === "change"
        ? "What should change here? You can also say “skip section” or “skip discovery”."
        : "What must keep working here? Give an action and the result you expect, including any effects on other items." +
          (area.otherPaths ? " Include any other paths that matter." : ""),
    ]
      .filter(Boolean)
      .join("\n");
  if (d.step === "change")
    return "What should change in this project? Give one example, or say “skip discovery” to use our discussion.";
  return (
    (d.example
      ? "One existing test mentions “" + d.example + "”. I haven’t run it.\n"
      : "") +
    "What must keep working after that change? " +
    (d.preserve ?? "Describe an action and the result you expect.") +
    " Include effects on other items if relevant."
  );
}
export const skipArea = /^(?:skip (?:this )?section|next section)[.!]?$/i;
export const skipDiscovery =
  /^(?:skip discovery|use (?:our|the) discussion)[.!]?$/i;
export const discoveryHelp =
  /^(?:why|help|explain|what|how|when|where|which|who|can you|could you|i don.t understand|show me what you found|show (?:me )?(?:the )?(?:layout|journeys|rules))\b|\?$/i;
export async function inspectPage(
  d: Discovery,
  root: string,
  signal: AbortSignal,
  mode = "preview",
  prompt?: BrowserPrompt,
  report?: string,
  progress?: ModuleProgress,
  recorded?: (map: JourneyMap) => void,
) {
  const interactive = mode === "sign in" || mode === "demonstrate";
  if (interactive && !prompt)
    return "Sign-in and demonstrations need an interactive terminal and desktop.";
  const configured = process.env.DELIBERATOR_PREVIEW_URL;
  if (d.urlKey !== (configured ? hash(configured) : undefined))
    return "The preview address changed. I left it unopened.";
  let site: Awaited<ReturnType<typeof preview>>;
  let browser: import("playwright").Browser | undefined;
  const stop = () => void browser?.close().catch(() => {});
  try {
    signal.throwIfAborted();
    site = await preview(root, d.entry);
    if (!site || !localPage(site.url)) return "No local preview was available.";
    const origin = new URL(site.url).origin;
    const { chromium } = createRequire(import.meta.url)(
      "playwright",
    ) as typeof import("playwright");
    const executablePath = [
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
    ].find(existsSync);
    browser = await chromium.launch({
      executablePath,
      headless: !interactive,
      timeout: 10000,
    });
    signal.addEventListener("abort", stop, { once: true });
    signal.throwIfAborted();
    const ctx = await browser.newContext({
      serviceWorkers: "block",
      acceptDownloads: false,
    });
    let userControl = interactive;
    await ctx.routeWebSocket("**/*", (route) => route.close());
    await ctx.route("**/*", (route) => {
      const req = route.request();
      return (userControl || req.method() === "GET") &&
        new URL(req.url()).origin === origin
        ? route.continue()
        : route.abort();
    });
    const page = await ctx.newPage();
    ctx.on("page", (other) => {
      if (other !== page) void other.close().catch(() => {});
    });
    const response = await page.goto(site.url, {
      waitUntil: "domcontentloaded",
      timeout: 10000,
    });
    if (!response?.ok() || new URL(page.url()).origin !== origin)
      return "The local page did not load. Its behaviour is still unknown.";
    if (mode !== "preview") {
      let manual = false;
      if (interactive) {
        const choice = await prompt!(
          mode === "sign in"
            ? "Sign in directly in the browser. Type explore here for automatic navigation, demonstrate to show a journey, or cancel. Never enter credentials here."
            : "Use the test browser to reach the starting screen. Your actions can change data. Type ready to begin marking steps, or cancel.",
        );
        signal.throwIfAborted();
        manual =
          mode === "sign in" ? choice === "demonstrate" : choice === "ready";
        if (!manual && !(mode === "sign in" && choice === "explore"))
          return "Discovery cancelled. No journey recorded.";
        userControl = manual;
      }
      const map = await journeys(
        page,
        origin,
        signal,
        manual ? prompt : undefined,
        manual ? undefined : progress,
      );
      if (!map) return "Discovery cancelled. No journey recorded.";
      signal.throwIfAborted();
      if (report) saveReport(report, map);
      recorded?.(map);
      return journeySummary(map) + (report ? "\nJourney map · " + report : "");
    }
    const controls = page.locator(
      "h1:visible,h2:visible,button:visible,nav a:visible,[role=button]:visible",
    );
    await controls
      .first()
      .waitFor({ timeout: 2500 })
      .catch(() => {});
    const opening = await inspect(page, origin);
    if (opening.login) return "Sign-in required. I didn’t record this screen.";
    const labels = await controls.evaluateAll((els) =>
      els
        .slice(0, 12)
        .map((e) => [
          e.tagName,
          e.getAttribute("aria-label") || (e as HTMLElement).innerText || "",
        ]),
    );
    signal.throwIfAborted();
    const visible = labels
      .map(([tag, v]) => [tag, v.replace(/\s+/g, " ").trim().slice(0, 60)])
      .filter(([, v]) => v && !/@|\d{7}|token|password|secret/i.test(v));
    if (!visible.length)
      return "I couldn’t identify visible headings or controls on this page.";
    return [
      "On the opening page I saw",
      ...["Headings", "Controls"].map((k, i) => {
        const names = visible
          .filter(([tag]) => /^H/.test(tag) === (i === 0))
          .map(([, v]) => v);
        return names.length
          ? k + " · " + [...new Set(names)].slice(0, 5).join(" | ")
          : "";
      }),
      layoutPreview(opening.layout),
      "I haven’t tested these actions.",
    ]
      .filter(Boolean)
      .join("\n");
  } catch {
    signal.throwIfAborted();
    if (interactive)
      return "The private browser session ended or was unavailable. No journey recorded.";
    return "I couldn’t inspect the preview. We can still use the files and your examples.";
  } finally {
    signal.removeEventListener("abort", stop);
    await browser?.close().catch(() => {});
    site?.close();
  }
}

function saveReport(path: string, map: JourneyMap) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const names = new Map(map.screens.map((s) => [s.id, s.title]));
  const diagramText = (s: string) =>
    s
      .replace(/[^\p{L}\p{N} ._-]/gu, " ")
      .slice(0, 50)
      .trim() || "View";
  const lines = [
    "# Application discovery",
    "Observed paths describe visible changes only. User steps were marked manually. Confirm requirements separately.",
    [
      "```mermaid",
      "flowchart TD",
      ...map.screens.map((s) => s.id + '["' + diagramText(s.title) + '"]'),
      ...map.transitions.map(
        (e) => e.from + ' -->|"' + diagramText(e.action) + '"| ' + e.to,
      ),
      "```",
    ].join("\n"),
    "## Journeys",
    ...map.paths.map(
      (p, i) =>
        "    " +
        (i + 1) +
        " · " +
        p.status +
        " · " +
        p.steps
          .map((v, j) => (j % 2 ? "[" + v + "]" : v + " " + names.get(v)))
          .join(" → "),
    ),
    "## Screens",
    ...map.screens.map(
      (s) => "    " + s.id + " · " + s.title + " · " + s.controls.join(" | "),
    ),
    "## Layout and field hints",
    ...map.screens.flatMap((s) => [
      "    " + s.id + " · " + s.title,
      ...sketch(s.layout).map((line) => "    " + line),
      ...layoutLines(s.layout).map((line) => "    " + line),
      ...(s.signals ?? []).map((label) => "    " + label),
      ...(s.fieldRules ?? []).map(
        (rule) => "    Possible field rule · " + rule,
      ),
    ]),
    "## Transitions",
    ...map.transitions.map(
      (e) =>
        "    " +
        e.from +
        " → " +
        e.action +
        " → " +
        e.to +
        " · " +
        changeBetween(
          map.screens.find((s) => s.id === e.from)!,
          map.screens.find((s) => s.id === e.to)!,
        ),
    ),
    ...map.limits,
  ];
  writeFileSync(path, lines.join("\n\n") + "\n", { mode: 0o600, flag: "wx" });
}
