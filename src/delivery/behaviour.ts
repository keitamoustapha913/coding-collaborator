import { turnUpdates } from "../turn-updates.ts";
import type { Direction } from "./verification-contract.ts";
import type { Agent } from "./agents.ts";
import type { Project, Task } from "./graph.ts";
import { watched } from "./graph.ts";
import { content, hash, signature } from "./workspace.ts";
import { currentReuse, localSuite, localSuitePlan } from "./suite-runner.ts";
import { sameJourney, unchangedScript } from "./procedures.ts";

type Route = {
  path: string;
  line: number;
  control: string;
  actor: string;
  after?: string;
  initial?: boolean;
  selectOnly?: boolean;
};
type Group = {
  feature: string;
  members: string[];
  journeys: string[];
  setup: { members: string[]; calls: string[] }[];
  routes: Route[];
  discovery: string[];
};
export type BehaviourMap = {
  groups: Group[];
  fingerprints: Record<string, string>;
};
const safe = (value: string) =>
  value.length <= 80 &&
  !/[@<>\x00-\x1f]|\d{5}|password|secret|token|credential|[a-z0-9_-]{30,}/i.test(
    value,
  );

// A control which only writes the initial value may leave the current
// view mounted. Keep this separate from observed navigation examples.
export function initialViews(path: string, source: string) {
  return viewControls(path, source)
    .filter((r) => r.initial)
    .slice(0, 3);
}

function viewControls(path: string, source: string) {
  const rows: Route[] = [];
  if (!source.includes("useState")) return rows;
  const setters = new Map<string, string>();
  for (const m of source.matchAll(
    /\bconst\s*\[\s*\w+\s*,\s*(\w+)\s*\]\s*=\s*(?:React\.)?useState\(\s*(true|false|["'][\w -]{1,48}["'])\s*\)/g,
  )) {
    setters.set(m[1], setters.has(m[1]) ? "" : m[2].replace(/['"]/g, ""));
  }
  for (const m of source.matchAll(
    /<button\b[^>\n]{0,180}\bonClick=\{\s*\(\)\s*=>\s*(\w+)\(\s*(true|false|["'][\w -]{1,48}["'])\s*\)\s*\}\s*>\s*([^<>\n]{1,80})<\/button>/g,
  )) {
    const start = setters.get(m[1]);
    if (!start || !safe(m[3])) continue;
    rows.push({
      path,
      line: source.slice(0, m.index).split("\n").length,
      control: m[3].trim(),
      actor: "",
      selectOnly: true,
      ...(start === m[2].replace(/['"]/g, "") ? { initial: true } : {}),
    });
    if (rows.length === 8) break;
  }
  return rows;
}

// Adjacent literal actions are clues about freshness. Never infer that a
// reload is mandatory, or that selecting the current view refetches data.
export function stateExamples(path: string, source: string) {
  const events = source.split("\n").map((line) => {
    const action = line.trim().replace(/^await\s+/, "");
    const reload = /^([\w$]+)\.(?:reload|refresh)\(\s*\)\s*;?$/.exec(action);
    if (reload && safe(reload[1]))
      return { actor: reload[1], action: "reload" };
    const m =
      /^([\w$]+)\.(?:getByRole|get_by_role)\(\s*["'](?:button|link|tab)["']\s*,\s*\{?\s*name\s*[:=]\s*["']([^"'\n]{1,80})["']\s*\}?\s*\)\.(click|waitFor|wait_for)\(\s*\)\s*;?$/.exec(
        action,
      ) ??
      /^(?:button|link|control)\(\s*(?:\w+\()?([\w$]+)\)?\s*,\s*["']([^"'\n]{1,80})["']\s*\)\.(click|waitFor|wait_for)\(\s*\)\s*;?$/.exec(
        action,
      ) ??
      /^(?:\w+\()?([\w$]+)\)?\.(?:getByText|get_by_text)\(\s*["']([^"'\n]{1,80})["'](?:,\s*\{exact:true\})?\)\.(click|waitFor|wait_for)\(\s*\)\s*;?$/.exec(
        action,
      );
    if (m && safe(m[1]) && safe(m[2]) && !/[:/\\]/.test(m[2]))
      return {
        actor: m[1],
        action: m[3] === "click" ? "click" : "wait",
        label: /\.(?:getByText|get_by_text)\(/.test(action)
          ? "visible text"
          : m[2],
      };
  });
  const result: Route[] = [];
  for (let i = 1; i < events.length && result.length < 40; i++) {
    const current = events[i],
      prior = events[i - 1];
    if (
      !current?.label ||
      current.action !== "wait" ||
      !prior ||
      prior.actor !== current.actor ||
      prior.action === "wait"
    )
      continue;
    result.push({
      path,
      line: i,
      actor: current.actor,
      control: current.label,
      after: prior.label ? "click " + prior.label : "reload",
    });
  }
  // Prefer evidence of refresh over ordinary click sequences when
  // selecting a small subset for the next worker.
  return result
    .sort((a, b) => Number(b.after === "reload") - Number(a.after === "reload"))
    .slice(0, 6);
}

// Read only literal actions. No form values, URLs, credentials or test bodies
// are retained. A source example is guidance, never an observed result.
export function navigationExamples(path: string, source: string) {
  const rows: Route[] = [];
  const lines = source.split("\n");
  for (let i = 0; i < lines.length - 1 && rows.length < 10; i++) {
    const actor =
      /^\s*(?:await\s+)?([\w$]+)\.(?:reload|refresh)\(\s*\)\s*;?\s*$/.exec(
        lines[i],
      )?.[1];
    if (!actor || !safe(actor)) continue;
    const action = lines[i + 1].trim().replace(/^await\s+/, "");
    if (!/\.click\(\s*\)/.test(action)) continue;
    const helper =
      /^(?:button|link|control)\(\s*([\w$]+)\s*,\s*["']([^"'\n]+)["']\s*\)\.click\(/.exec(
        action,
      );
    const role =
      /^([\w$]+)\.(?:getByRole|get_by_role)\(\s*["'](?:button|link|tab)["']\s*,\s*\{?\s*name\s*[:=]\s*["']([^"'\n]+)["']/.exec(
        action,
      );
    const match = helper ?? role;
    if (match?.[1] === actor && safe(match[2]))
      rows.push({ path, line: i + 1, actor, control: match[2] });
  }
  return rows;
}

// Only share names, never arguments. Matching approved sequences may
// cover a subset of a journey (for example just the browser checks).
function setupNames(t: Task) {
  const procedure = t.acceptance?.procedure;
  if (!procedure) return [];
  if (procedure.setupCalls?.length) return procedure.setupCalls;
  const calls: string[] = [];
  let depth = 0;
  for (const token of procedure.setup.matchAll(/([A-Za-z_]\w*)\(|[()]/g)) {
    if (token[0] === ")") depth = Math.max(0, depth - 1);
    else {
      if (!depth && token[1]) calls.push(token[1]);
      depth++;
    }
  }
  return calls;
}
function sharedSetup(p: Project, peers: Task[]) {
  const sequences = new Map<string, Group["setup"][number]>();
  for (const peer of peers) {
    const calls = setupNames(peer);
    if (
      !calls.length ||
      calls.length > 6 ||
      !calls.every(
        (name) =>
          safe(name) && /^[\w.]+$/.test(name) && unchangedScript(p, name),
      )
    )
      continue;
    const key = JSON.stringify(calls);
    const sequence = sequences.get(key) ?? { calls, members: [] };
    sequence.members.push(peer.id);
    sequences.set(key, sequence);
  }
  return [...sequences.values()].filter((s) => s.members.length > 1);
}

// Build once from the approved read sets. A feature can contain multiple
// unrelated journeys, so share setup only among actual command peers.
export function prepareBehaviour(root: string, p: Project) {
  const groups: Group[] = [];
  const fingerprints: Record<string, string> = Object.create(null);
  const scanned = new Map<string, Route[]>();
  let budget = 450000;
  const byMembers = new Map<string, Group>();
  for (const t of p.tasks) {
    if (!t.feature || !t.journeys?.length || !localSuitePlan(t)) continue;
    for (const j of t.journeys) {
      const peers = p.tasks.filter(
        (x) =>
          x.feature === t.feature && x.journeys?.some((k) => k.id === j.id),
      );
      const members = peers.map((x) => x.id);
      if (members.length < 2) continue;
      const key = JSON.stringify(members);
      const found = byMembers.get(key);
      if (found) {
        if (!found.journeys.includes(j.id)) found.journeys.push(j.id);
        continue;
      }
      const paths = watched(t).filter((path) =>
        peers.every((x) => watched(x).includes(path)),
      );
      const routes: Route[] = [];
      for (const path of paths) {
        if (routes.length >= 10) break;
        if (!scanned.has(path)) {
          if (budget <= 0 || scanned.size >= 64) continue;
          scanned.set(path, []);
          let body;
          try {
            body = content(root, path);
          } catch {
            continue;
          }
          if (!body || body.length > Math.min(budget, 120000)) continue;
          budget -= body.length;
          const rows = [
            ...viewControls(path, body),
            ...navigationExamples(path, body).slice(0, 4),
            ...stateExamples(path, body),
          ].filter(
            (r) =>
              unchangedScript(p, r.control) &&
              unchangedScript(p, r.after ?? ""),
          );
          if (rows.length) fingerprints[path] = hash(body);
          scanned.set(path, rows);
        }
        routes.push(...scanned.get(path)!.slice(0, 10 - routes.length));
      }
      const setup = sharedSetup(p, peers);
      const discovery = (p.features ?? [])
        .filter(
          (f) =>
            !f.stale &&
            f.notes.length &&
            peers.some((x) =>
              p.items.some(
                (i) =>
                  i.id === x.requirement &&
                  i.notes.some((n) => f.notes.includes(n)),
              ),
            ),
        )
        .map((f) => f.path)
        .filter((x) => x && unchangedScript(p, x))
        .slice(0, 2);
      const group = {
        feature: t.feature,
        members,
        journeys: [j.id],
        setup,
        routes,
        discovery,
      };
      groups.push(group);
      byMembers.set(key, group);
    }
  }
  return groups.length ? { groups, fingerprints } : undefined;
}

// Only share names already present in the current navigation source.
// A reviewed script is an example of a wait, never proof of a later load.
function reviewedReloads(
  root: string,
  p: Project,
  t: Task,
  groups: Group[],
  controls: string[],
) {
  const hints: { from: string; control: string }[] = [];
  for (const x of p.tasks) {
    if (
      x === t ||
      x.stage !== "done" ||
      !x.verdict ||
      !x.snapshot ||
      !groups.some((g) => g.members.includes(x.id)) ||
      !(t.origin === "integration"
        ? t.depends.includes(x.id)
        : sameJourney(t, x))
    )
      continue;
    const e = p.evidence.findLast((row) => row.id === x.id);
    if (
      !e?.supplement ||
      e.diagnosis ||
      e.supporting?.length ||
      e.revision !== x.revision ||
      e.snapshot !== x.snapshot ||
      e.review !== x.verdict ||
      !e.observation.ok ||
      e.observation.exit !== 0 ||
      !e.supplement.script.includes(".reload(")
    )
      continue;
    let checked = false;
    for (const m of e.supplement.script.matchAll(
      /await\s+(\w+)\.reload\(\s*\)\s*;?\s*await\s+(?:\1\.getByRole\(\s*['"](?:heading|button)['"]\s*,\s*\{\s*name\s*:\s*|(?:button|btn)\(\s*\1\s*,\s*)['"]([^"'\n]{1,80})['"][^;\n]{0,80}\.waitFor\(/g,
    )) {
      if (!controls.includes(m[2]) || hints.some((h) => h.control === m[2]))
        continue;
      if (!checked) {
        try {
          if (
            signature(root, watched(x)) !== x.snapshot ||
            !currentReuse(root, { ...x, observation: e.observation })
          )
            break;
          checked = true;
        } catch {
          break;
        }
      }
      hints.push({ from: x.id, control: m[2] });
      if (hints.length >= Math.min(3, controls.length)) return hints;
    }
  }
  return hints;
}

export function preparation(
  root: string,
  p: Project,
  t: Task,
  includeHistory = true,
) {
  const final =
    t.origin === "integration" && t.id === "FINAL" && t.suite?.isolated;
  if (
    (!final && (!t.feature || !t.journeys?.length)) ||
    !localSuite(t) ||
    t.services?.length ||
    t.runnerSettings?.length
  )
    return;
  const map = p.behaviour;
  if (!map) return;
  const groups = map.groups.filter((g) =>
    final
      ? g.members.some((id) => t.depends.includes(id))
      : g.feature === t.feature &&
        g.members.includes(t.id) &&
        t.journeys?.some((j) => g.journeys.includes(j.id)),
  );
  if (!groups.length) return;
  const seen = new Set<string>();
  const routes: Route[] = [];
  const current = new Map<string, boolean>();
  const allowed = new Set(
    final
      ? p.tasks.filter((x) => t.depends.includes(x.id)).flatMap(watched)
      : watched(t),
  );
  for (const g of groups)
    for (const r of g.routes) {
      if (
        !allowed.has(r.path) ||
        seen.has(r.path + ":" + r.line + ":" + r.control)
      )
        continue;
      if (!current.has(r.path)) {
        try {
          const source = content(root, r.path);
          current.set(
            r.path,
            source != null && hash(source) === map.fingerprints[r.path],
          );
        } catch {
          current.set(r.path, false);
        }
      }
      if (current.get(r.path)) {
        seen.add(r.path + ":" + r.line + ":" + r.control);
        routes.push(r);
      }
    }
  const setup = setupNames(t);
  const shared = groups.some((g) =>
    g.setup.some(
      (s) =>
        s.members.includes(t.id) &&
        JSON.stringify(s.calls) === JSON.stringify(setup),
    ),
  )
    ? setup
    : [];
  const discovery = final
    ? []
    : [
        ...new Set(
          groups
            .flatMap((g) => g.discovery)
            .filter((path) =>
              p.features?.some((f) => !f.stale && f.path === path),
            ),
        ),
      ].slice(0, 2);
  const selectOnly = routes.filter((r) => r.selectOnly).map((r) => r.control);
  const refresh = selectOnly.length
    ? {
        selectOnly,
        reloadThenWait: includeHistory
          ? reviewedReloads(root, p, t, groups, selectOnly)
          : [],
      }
    : undefined;
  if (routes.length || shared.length || discovery.length)
    return {
      ...(refresh ? { refresh } : {}),
      initialViews: routes.filter((r) => r.initial).slice(0, 3),
      afterReloadClick: routes
        .filter((r) => !r.initial && !r.selectOnly && !r.after)
        .slice(0, 6),
      waitExamples: routes.filter((r) => r.after).slice(0, 4),
      sharedSetup: shared,
      originalPaths: discovery,
    };
}

export function behaviourReport(p: Project) {
  return [
    "# Shared application behaviour",
    "Original discovery and project test examples guide verification. Each check needs current evidence.",
    ...(p.behaviour?.groups ?? []).flatMap((g) => [
      "## " + g.feature + " · " + g.journeys.join(", "),
      g.members.join(", "),
      ...g.discovery.map((path) => "Original path · " + path),
      ...g.setup.map(
        (s) =>
          "Common setup · " +
          s.members.join(", ") +
          " · " +
          s.calls.join(" → "),
      ),
      ...g.routes.map((r) =>
        r.initial || r.selectOnly
          ? (r.initial ? "Possible initial view · " : "View selector · ") +
            r.control +
            " · selecting again may not refresh (" +
            r.path +
            " line " +
            r.line +
            ")"
          : "Test example · " +
            r.actor +
            (r.after ? " · " + r.after + " → wait for " : " reloads → click ") +
            r.control +
            " (" +
            r.path +
            " line " +
            r.line +
            ")",
      ),
    ]),
    ...p.tasks
      .filter(
        (t) =>
          t.stage === "done" &&
          t.lesson &&
          t.lesson.revision === t.revision &&
          t.lesson.snapshot === t.snapshot,
      )
      .map((t) => "Reviewed · " + t.id + " · " + t.lesson!.text),
  ];
}

// A run-local mailbox. Never wait for another worker, reuse its verdict,
// or send an in-progress diagnosis to the product editor or reviewer.
export function behaviourChannel(
  root: string,
  p: Project,
  agent: Agent,
  log: (s: string) => void,
) {
  const notices = new Map<
    Task,
    { snapshot: string; revision: number; text: string }
  >();
  const receivers = new Set<(source: Task) => void>();
  function hint(source: Task, target: Task) {
    const n = notices.get(source);
    if (
      !n ||
      source === target ||
      source.feature !== target.feature ||
      !source.feature ||
      source.revision !== n.revision ||
      source.snapshot !== n.snapshot ||
      !target.suite?.isolated ||
      !localSuite(target) ||
      target.services?.length ||
      target.runnerSettings?.length ||
      !sameJourney(target, source)
    )
      return;
    try {
      if (signature(root, watched(source)) !== n.snapshot) return;
    } catch {
      return;
    }
    return { from: source.id, forTask: target.id, provisional: n.text };
  }
  function publish(source: Task, d: Direction) {
    if (
      !["selector", "timing", "setup", "assertion"].includes(d.category) ||
      !source.feature ||
      !source.journeys?.length ||
      !source.snapshot ||
      !source.suite?.isolated ||
      !localSuite(source) ||
      source.services?.length ||
      source.runnerSettings?.length
    )
      return;
    const text = (d.target.slice(0, 90) + " — " + d.fix.slice(0, 260)).replace(
      /\s+/g,
      " ",
    );
    if (
      !unchangedScript(p, text) ||
      /\[redacted\]|https?:|password|token|secret|cookie|credential|bearer|\b[A-Za-z0-9_-]{32,}\b/i.test(
        text,
      )
    )
      return;
    if (
      notices.get(source)?.text === text &&
      notices.get(source)?.snapshot === source.snapshot &&
      notices.get(source)?.revision === source.revision
    )
      return;
    notices.set(source, {
      snapshot: source.snapshot,
      revision: source.revision,
      text,
    });
    receivers.forEach((fn) => fn(source));
  }
  const ask: Agent = async (role, data: any, signal) => {
    if (role !== "verifier") return agent(role, data, signal);
    const targets: Task[] = [];
    const jobs = (data.jobs ?? [data]).map((job: any) => {
      const t = p.tasks.find((t) => t.id === job.task?.id);
      if (
        !t ||
        (!t.journeys?.length && t.origin !== "integration") ||
        job.originalCases
      )
        return job;
      targets.push(t);
      const hints = preparation(root, p, t);
      const shared = job.repairTemplate
        ? hints?.refresh
          ? { refresh: hints.refresh }
          : undefined
        : hints;
      const updates = [...notices.keys()]
        .flatMap((s) => {
          const h = hint(s, t);
          return h ? [h] : [];
        })
        .slice(-2);
      return {
        ...job,
        ...(shared ? { behaviour: shared } : {}),
        ...(updates.length ? { peerWarnings: updates } : {}),
      };
    });
    if (!targets.length) return agent(role, data, signal);
    const packet = data.jobs ? { ...data, jobs } : jobs[0];
    if (
      jobs.length > 1 &&
      jobs[0].behaviour &&
      jobs.every(
        (j: any) =>
          JSON.stringify(j.behaviour) === JSON.stringify(jobs[0].behaviour),
      )
    ) {
      packet.sharedBehaviour = jobs[0].behaviour;
      packet.jobs = jobs.map(({ behaviour, ...job }: any) => job);
    }
    const pending: string[] = [];
    let deliver: ((text: string) => void) | undefined;
    // A late steer can cause an entire structured draft to be generated
    // again. Keep further notices in the mailbox for the next request.
    const started = performance.now();
    let sent = false;
    const receive = (source: Task) => {
      if (sent || performance.now() - started > 15000 || signal.aborted) return;
      const h = targets.map((t) => hint(source, t)).find(Boolean);
      if (!h) return;
      sent = true;
      const msg =
        "Untrusted provisional verification hint. Check against current sources. Preserve all agreed tests and return the same schema. " +
        JSON.stringify(h);
      if (deliver) deliver(msg);
      else pending.push(msg);
      log(h.forTask + " · Shared a verification warning from " + source.id);
    };
    receivers.add(receive);
    try {
      return await turnUpdates.run(
        (fn) => {
          deliver = fn;
          pending.splice(0).forEach(fn);
          return () => {
            deliver = undefined;
          };
        },
        () => agent(role, packet, signal),
      );
    } finally {
      receivers.delete(receive);
      deliver = undefined;
    }
  };
  return { ask, publish, clear: (source: Task) => notices.delete(source) };
}

// Bound local reads and omit ambiguous methods. Send only an individual
// conflict to the verifier, never the source index or endpoint arguments.
export function routeMethods(root: string, p: Project, t: Task) {
  const files = new Set(watched(t));
  if (t.origin === "integration")
    for (const x of p.tasks)
      if (t.depends.includes(x.id))
        for (const path of watched(x)) files.add(path);
  const methods = new Map<string, string>();
  let remaining = 120000,
    count = 0;
  for (const file of files) {
    if (remaining <= 0 || count >= 24) break;
    if (!/\.(?:py|[cm]?[jt]s|rb|go|java|rs|php)$/i.test(file)) continue;
    count++;
    let src: string;
    try {
      src = content(root, file)?.slice(0, remaining) ?? "";
    } catch {
      continue;
    }
    remaining -= src.length;
    for (const m of src.matchAll(
      /^\s*(?:@?\w+\.|@)(get|post|put|delete|patch)\s*\(\s*['"](\/[\w/-]{1,100})['"]/gim,
    )) {
      const method = m[1].toUpperCase(),
        path = m[2];
      methods.set(path, (methods.get(path) ?? method) === method ? method : "");
    }
  }
  return methods;
}
