import type { Layout } from "./understanding.ts";
import type { Page } from "playwright";
import { hash } from "./delivery/workspace.ts";

// Only semantic labels and the observed transitions leave the browser.
// No form values, URLs, markup, cookies, or network payloads in the report.
type Screen = {
  id: string;
  title: string;
  controls: string[];
  locationKey?: string;
  layout?: Layout;
  signals?: string[];
  fieldRules?: string[];
};
type Edge = { from: string; action: string; to: string };
export type JourneyMap = {
  screens: Screen[];
  transitions: Edge[];
  paths: {
    steps: string[];
    status: "observed" | "user-confirmed" | "partial";
  }[];
  limits: string[];
};
export type BrowserPrompt = (message: string) => Promise<string>;

const interactive =
  "a[href],summary,[role=tab],button[aria-expanded],button,[role=button]";
const sensitive = /@|\d{5}|password|secret|token|[a-z0-9_-]{30,}/i;
const risky =
  /\b(?:logout|log out|sign out|signout|delete|remove|destroy|submit|send|pay|buy|place order|confirm|save|reset|cancel|unsubscribe|revoke|activate|disable|enable|download|export|approve|accept|reject|purchase|transfer|checkout|publish|erase|disconnect|archive)\b/i;
const clean = (s: string) =>
  sensitive.test(s) ? "" : s.replace(/\s+/g, " ").trim().slice(0, 55);
type Action = { label: string; index: number; target: string };
export async function inspect(page: Page, origin: string) {
  if (new URL(page.url()).origin !== origin) throw Error("Outside preview");
  const state = await page.evaluate((selector) => {
    const visible = (el: Element) =>
      el.getClientRects().length &&
      getComputedStyle(el).visibility === "visible";
    const text = (el: Element) =>
      el.getAttribute("aria-label") || (el as HTMLElement).innerText || "";
    const login = Array.from(
      document.querySelectorAll(
        "input[type=password],input[autocomplete=one-time-code]",
      ),
    ).some(visible);
    if (login) return { login, heading: "Sign-in required", items: [] };
    const h = Array.from(
      document.querySelectorAll("h1,h2,[role=heading]"),
    ).find(visible);
    const active = Array.from(
      document.querySelectorAll(
        "[role=tab][aria-selected=true],details[open] > summary,button[aria-expanded=true]",
      ),
    ).find(visible);
    const heading = [h ? text(h) : document.title, active ? text(active) : ""]
      .filter(Boolean)
      .join(" / ");
    const items = Array.from(document.querySelectorAll(selector))
      .slice(0, 100)
      .flatMap((el, index) => {
        if (!visible(el) || el.matches(":disabled,[aria-disabled=true]"))
          return [];
        const anchor = el instanceof HTMLAnchorElement;
        const link =
          anchor &&
          !el.hasAttribute("download") &&
          !el.hasAttribute("ping") &&
          (!el.target || el.target === "_self");
        const toggle =
          !anchor &&
          !el.closest("form") &&
          el.matches(
            "details:not([open]) > summary,[role=tab]:not([aria-selected=true]),button[aria-expanded=false]",
          );
        return [
          {
            label: text(el),
            index,
            allowed: link || toggle,
            target: link ? el.href : "",
            state:
              el.getAttribute("aria-selected") ??
              el.getAttribute("aria-expanded") ??
              (el.closest("details[open]") ? "open" : ""),
          },
        ];
      });
    // Measure rendered rectangles only. Never copy text from containers,
    // fields, validation messages or live regions.
    const signals: string[] = [];
    for (const [selector, label] of [
      ["[role=alert]", "Alert visible"],
      ["[role=status]", "Status visible"],
      ["dialog[open],[role=dialog]", "Dialog visible"],
      ["[aria-invalid=true]", "Field marked invalid"],
      ["[aria-busy=true]", "Loading indicator"],
      ["button:disabled,button[aria-disabled=true]", "Disabled button"],
    ])
      if (Array.from(document.querySelectorAll(selector)).some(visible))
        signals.push(label);
    const landmarks = Array.from(
      document.querySelectorAll(
        "header,nav,main,aside,footer,form,table,dialog,[role=banner],[role=navigation],[role=main],[role=complementary],[role=contentinfo],[role=dialog],[role=search]",
      ),
    ).filter(visible);
    // Some applications have no landmarks. Show the positions of their
    // headings and controls without inventing sections from CSS class names.
    const regions = (
      landmarks.length
        ? landmarks
        : Array.from(document.querySelectorAll("h1,h2," + selector))
            .slice(0, 100)
            .filter(visible)
    )
      .slice(0, 16)
      .map((el) => {
        const rect = el.getBoundingClientRect();
        const role = el.getAttribute("role") ?? "";
        const name = [
          "banner",
          "navigation",
          "main",
          "complementary",
          "contentinfo",
          "dialog",
          "search",
        ].includes(role)
          ? role
          : el.tagName.toLowerCase();
        return {
          name,
          x: Math.round(rect.left + scrollX),
          y: Math.round(rect.top + scrollY),
          w: Math.round(rect.width),
          h: Math.round(rect.height),
          controls: el.matches(selector)
            ? [text(el)]
            : Array.from(el.querySelectorAll(selector))
                .filter(visible)
                .slice(0, 5)
                .map(text),
        };
      })
      .sort((a, b) => a.y - b.y || a.x - b.x);
    const fields = Array.from(
      document.querySelectorAll<HTMLInputElement>(
        "input[type=number],input[type=range],input[required],select[required],textarea[required]",
      ),
    )
      .filter(visible)
      .slice(0, 12)
      .map((el) => ({
        label:
          el.getAttribute("aria-label") ||
          Array.from(el.labels?.[0]?.childNodes ?? [])
            .filter((n) => n.nodeType === Node.TEXT_NODE)
            .map((n) => n.textContent)
            .join(" "),
        required: el.required,
        min: el.matches("input[type=number],input[type=range]")
          ? el.getAttribute("min")
          : null,
        max: el.matches("input[type=number],input[type=range]")
          ? el.getAttribute("max")
          : null,
      }));
    return {
      login,
      heading,
      items,
      signals,
      fields,
      layout: { width: innerWidth, height: innerHeight, regions },
    };
  }, interactive);
  const controls: string[] = [],
    actions: Action[] = [];
  for (const a of state.items) {
    const label = clean(a.label);
    if (!label) continue;
    controls.push(
      label +
        (/^(?:open|true|false)$/.test(a.state) ? " (" + a.state + ")" : ""),
    );
    if (!a.allowed || risky.test(label.replace(/[-_]/g, " "))) continue;
    if (a.target) {
      let u;
      try {
        u = new URL(a.target);
        decodeURI(u.pathname + u.hash);
      } catch {
        continue;
      }
      if (
        !["http:", "https:"].includes(u.protocol) ||
        u.origin !== origin ||
        u.username ||
        u.password ||
        u.search ||
        u.href === page.url() ||
        risky.test(decodeURI(u.pathname + u.hash).replace(/[-_]/g, " "))
      )
        continue;
    }
    actions.push({ label, index: a.index, target: a.target });
  }
  const title = clean(state.heading) || "Untitled view";
  const layout = state.layout;
  for (const r of layout?.regions ?? [])
    r.controls = r.controls.map(clean).filter(Boolean);
  const fieldRules: string[] = [];
  for (const field of state.fields ?? []) {
    const label = clean(field.label);
    if (!label) continue;
    const numeric = (v: string | null) =>
      v !== null && /^-?\d{1,4}(?:\.\d{1,4})?$/.test(v);
    const checks = [
      field.required ? "required" : "",
      numeric(field.min) ? "minimum " + field.min : "",
      numeric(field.max) ? "maximum " + field.max : "",
    ].filter(Boolean);
    if (checks.length) fieldRules.push(label + " · " + checks.join(", "));
  }
  const signals = state.signals ?? [];
  const key = hash(
    JSON.stringify([
      page.url(),
      title,
      controls,
      signals,
      fieldRules,
      layout?.regions.map((r) => r.name),
    ]),
  );
  return {
    title,
    layout,
    signals,
    fieldRules,
    controls: controls.slice(0, 12),
    actions,
    key,
    login: state.login,
  };
}

export type ModuleProgress = {
  load(key: string): { map?: JourneyMap; scale: number };
  save(
    key: string,
    name: string,
    map: JourneyMap,
    scale: number,
    reused: boolean,
  ): void;
};
type Branch = {
  action: Action;
  rootKey: string;
  siblings: Set<string>;
  scale: number;
};
function appendBranch(all: JourneyMap, branch: JourneyMap) {
  const ids = new Map<string, string>();
  for (const [i, screen] of branch.screens.entries()) {
    const id = i === 0 ? all.screens[0].id : "S" + (all.screens.length + 1);
    ids.set(screen.id, id);
    if (i) all.screens.push({ ...screen, id });
  }
  for (const edge of branch.transitions)
    all.transitions.push({
      ...edge,
      from: ids.get(edge.from)!,
      to: ids.get(edge.to)!,
    });
  for (const path of branch.paths)
    all.paths.push({
      ...path,
      steps: path.steps.map((v, i) => (i % 2 ? v : ids.get(v)!)),
    });
  for (const limit of branch.limits)
    if (!all.limits.includes(limit)) all.limits.push(limit);
}

export async function journeys(
  page: Page,
  origin: string,
  signal: AbortSignal,
  manual?: BrowserPrompt,
  progress?: ModuleProgress,
  branch?: Branch,
): Promise<JourneyMap | undefined> {
  const map: JourneyMap = {
    screens: [],
    transitions: [],
    paths: [],
    limits: [],
  };
  const seen = new Map<string, Screen>();
  const limit = (v: string) => {
    if (!map.limits.includes(v)) map.limits.push(v);
  };
  const read = async () => {
    signal.throwIfAborted();
    await page.waitForLoadState("domcontentloaded", { timeout: 3000 });
    await page.waitForTimeout(150);
    const state = await inspect(page, origin);
    const known = seen.get(state.key);
    const screen = known ?? {
      id: "S" + (seen.size + 1),
      title: state.title,
      locationKey: hash(decodeURIComponent(new URL(page.url()).pathname)),
      controls: state.controls,
      layout: state.layout,
      signals: state.signals,
      fieldRules: state.fieldRules,
    };
    if (!known) {
      seen.set(state.key, screen);
      map.screens.push(screen);
    }
    if (state.login) limit("Sign-in screen reached");
    return { ...state, screen, known };
  };
  await page
    .locator(
      "h1:visible,h2:visible,button:visible,a[href]:visible,input[type=password]:visible",
    )
    .first()
    .waitFor({ timeout: 2000 })
    .catch(() => {});
  const start = page.url();
  const first = await read();
  const initial = first.screen.id;
  if (branch && first.key !== branch.rootKey)
    throw Error("Opening screen changed");
  if (first.login) {
    map.paths.push({ steps: [initial], status: "partial" });
    return map;
  }
  if (manual) {
    const steps = [initial];
    let current = first;
    while (steps.length < 31 && !current.login) {
      const options = current.screen.controls.slice(0, 5);
      const answer = await manual(
        (options.length
          ? "Visible controls · " +
            options.map((v, i) => i + 1 + " " + v.slice(0, 26)).join(" | ") +
            "\n"
          : "") +
          "Use the browser. Type mark after each step, done at the outcome, or cancel. Optionally add the control number, e.g. mark 1.",
      );
      signal.throwIfAborted();
      if (answer === "cancel") return;
      const match = /^(mark|done)(?: ([1-5]))?$/.exec(answer);
      if (!match || (match[2] && !options[Number(match[2]) - 1])) continue;
      const action = match[2] ? options[Number(match[2]) - 1] : "User step";
      const next = await read();
      if (current.key !== next.key) {
        map.transitions.push({
          from: current.screen.id,
          action,
          to: next.screen.id,
        });
        steps.push(action, next.screen.id);
        current = next;
      }
      if (match[1] === "done" && steps.length > 1 && !next.login) {
        map.paths.push({ steps, status: "user-confirmed" });
        return map;
      }
      if (match[1] === "done") break;
    }
    limit("No confirmed end state recorded");
    map.paths.push({ steps, status: "partial" });
    return map;
  }
  if (progress && first.actions.length && !new URL(start).search) {
    const siblings = new Set(
      first.actions.map((a) => a.target).filter(Boolean),
    );
    const counts = new Map<string, number>();
    for (const action of first.actions) {
      signal.throwIfAborted();
      const ordinal = (counts.get(action.label) ?? 0) + 1;
      counts.set(action.label, ordinal);
      const name = action.label + (ordinal > 1 ? " (" + ordinal + ")" : "");
      const key = hash(
        JSON.stringify([
          start.slice(origin.length),
          first.title,
          name,
          action.target.slice(origin.length),
        ]),
      );
      const saved = progress.load(key);
      let part = saved.map;
      if (!part) {
        if (
          page.url() !== start ||
          (await inspect(page, origin)).key !== first.key
        )
          await page.goto(start, {
            waitUntil: "domcontentloaded",
            timeout: 3500,
          });
        part = await journeys(page, origin, signal, undefined, undefined, {
          action,
          rootKey: first.key,
          siblings,
          scale: saved.scale,
        });
        if (!part) return;
      }
      signal.throwIfAborted();
      progress.save(key, name, part, saved.scale, !!saved.map);
      appendBranch(map, part);
    }
    return map;
  }
  const queue = [{ state: first, steps: [initial] }];
  const started = Date.now();
  const scale = branch?.scale ?? 1;
  const actionLimit = 24 * scale;
  const duration = 25000 * scale;
  let clicks = 0;
  let attempts = 0;
  let currentUrl = start;
  let current = first;
  // Replay a prefix only when switching branches. Never transfer an observation
  // to another branch when the page changed during reconstruction.
  async function click(a: Action) {
    signal.throwIfAborted();
    if (clicks >= actionLimit || Date.now() - started > duration)
      throw Error("Limit");
    clicks++;
    const control = page.locator(interactive).nth(a.index);
    await control.click({ timeout: 1800 });
    return read();
  }
  outer: while (queue.length) {
    const { state, steps } = queue.shift()!;
    let extended = false;
    let failed = false;
    for (const action of state.actions) {
      if (
        branch &&
        (state === first
          ? action.index !== branch.action.index ||
            action.target !== branch.action.target ||
            action.label !== branch.action.label
          : action.target &&
            (action.target === start || branch.siblings.has(action.target)))
      )
        continue;
      signal.throwIfAborted();
      if (
        steps.length >= 10 * scale + 1 ||
        attempts >= actionLimit ||
        clicks >= actionLimit ||
        seen.size >= 12 * scale ||
        Date.now() - started > duration
      ) {
        limit("Exploration limit reached");
        map.paths.push({ steps, status: "partial" });
        break outer;
      }
      attempts++;
      try {
        if (current.key !== state.key || page.url() !== currentUrl) {
          if (new URL(start).search) {
            limit("Query-dependent path not replayed");
            failed = true;
            continue;
          }
          await page.goto(start, {
            waitUntil: "domcontentloaded",
            timeout: 3500,
          });
          current = await read();
          for (let i = 1; i < steps.length; i += 2) {
            if (current.screen.id !== steps[i - 1]) break;
            const choices = current.actions.filter((a) => a.label === steps[i]);
            if (choices.length !== 1) break;
            current = await click(choices[0]);
          }
        }
        if (current.key !== state.key) {
          failed = true;
          limit("A branch could not be reproduced");
          continue;
        }
        const fresh = await inspect(page, origin);
        const match = fresh.actions.find(
          (a) =>
            a.index === action.index &&
            a.label === action.label &&
            a.target === action.target,
        );
        if (!match || fresh.key !== state.key) {
          failed = true;
          limit("Page changed during exploration");
          continue;
        }
        const next = await click(match);
        current = next;
        currentUrl = page.url();
        if (next.key === state.key) continue;
        map.transitions.push({
          from: state.screen.id,
          action: action.label,
          to: next.screen.id,
        });
        if (!next.known) {
          extended = true;
          queue.push({
            state: next,
            steps: [...steps, action.label, next.screen.id],
          });
        }
      } catch {
        signal.throwIfAborted();
        failed = true;
        currentUrl = "";
        limit(
          clicks >= actionLimit || Date.now() - started > duration
            ? "Exploration limit reached"
            : "A control or destination was unavailable",
        );
      }
    }
    if (!extended && steps.length > 1)
      map.paths.push({
        steps,
        status: failed || state.login ? "partial" : "observed",
      });
  }
  if (branch && !map.transitions.length) limit("No visible change confirmed");
  if (map.limits.length)
    for (const pending of queue)
      map.paths.push({ steps: pending.steps, status: "partial" });
  return map;
}
export function journeySummary(map: JourneyMap) {
  const names = new Map(map.screens.map((s) => [s.id, s.title]));
  const sample = map.paths
    .slice()
    .sort(
      (a, b) =>
        Number(a.status === "partial") - Number(b.status === "partial") ||
        b.steps.length - a.steps.length,
    )[0];
  return [
    map.screens.length + " views · " + map.transitions.length + " transitions",
    sample && sample.steps.length > 1
      ? (sample.status === "user-confirmed"
          ? "You marked this journey complete"
          : sample.status === "partial"
            ? "Partial path"
            : "Observed path") +
        "\n" +
        sample.steps
          .map((v, i) => (i % 2 ? "[" + v + "]" : names.get(v)))
          .join(" → ")
          .slice(0, 440)
      : "No multi-step path confirmed.",
    ...map.limits,
    ...(map.limits.includes("Sign-in screen reached")
      ? ["Type “sign in” to continue in a fresh window."]
      : []),
    "These observations still need verification.",
  ].join("\n");
}
