import { watched, type Project, type Task } from "./graph.ts";
import { currentReuse } from "./suite-runner.ts";
import { signature } from "./workspace.ts";
import { redact } from "./services.ts";

// Build a read-only view over the existing audit log. Neither the manager
// nor a reviewer can promote one task's observation to another's verdict.
export function linkedEvidence(root: string, p: Project, t: Task) {
  const byId = new Map(p.tasks.map((x) => [x.id, x]));
  const ids = new Set(t.depends);
  for (const id of ids)
    for (const parent of byId.get(id)?.depends ?? []) ids.add(parent);
  const latest = new Map<string, Project["evidence"][number]>();
  for (const e of p.evidence) if (ids.has(e.id)) latest.set(e.id, e);
  const requested = new Set(
    [t.finding, t.action, t.expected].join(" ").match(/\b(?:R|REQ|P)-\d+\b/g),
  );
  const services = p.tasks.flatMap(
    (x) => x.readiness?.services ?? x.services ?? [],
  );
  const entries = [];
  const seen = new Map<string, string>();
  let remaining = 12000,
    setupBudget = 2400;
  const order = (id: string) =>
    requested.has(id) ? 0 : latest.get(id)?.check.runtime === "command" ? 2 : 1;
  for (const id of [...ids].sort((a, b) => order(a) - order(b))) {
    const x = byId.get(id),
      e = latest.get(id);
    if (
      !x ||
      x === t ||
      x.stage !== "done" ||
      !e ||
      e.revision !== x.revision ||
      !x.verdict ||
      e.review !== x.verdict ||
      e.diagnosis ||
      !e.observation.ok ||
      e.observation.exit !== 0 ||
      !e.observation.output.trim() ||
      (e.observation.reuse &&
        !currentReuse(root, { ...x, observation: e.observation })) ||
      e.snapshot !== x.snapshot ||
      e.snapshot !== signature(root, watched(x))
    )
      continue;
    // Send only recorded execution metadata. Expand the actual check on a
    // named request; never substitute a current plan for a historical run.
    const tools = e.tools?.filter((tool) =>
      /^(?:cmd:|py:|pyroot:|node$|python$)/.test(tool),
    );
    let setup: string | undefined;
    if (
      requested.has(id) &&
      setupBudget > 0 &&
      ["node", "python", "command"].includes(e.check.runtime)
    ) {
      const script = redact(e.supplement?.script ?? e.check.script, services);
      setup = script.slice(0, Math.min(1200, setupBudget));
      setupBudget -= setup.length;
      if (setup.length < script.length) setup += "…";
    }
    const source = {
      ...(tools?.length ? { tools } : {}),
      ...(setup
        ? {
            setup,
            ...(e.supplement ? { setupRuntime: e.supplement.runtime } : {}),
          }
        : {}),
      id,
      revision: e.revision,
      snapshot: e.snapshot,
      runtime: e.check.runtime,
      exit: e.observation.exit,
    };
    const output = redact(e.observation.output, services);
    const other = seen.get(output);
    if (other) entries.push({ ...source, sameOutputAs: other });
    else {
      const limit = Math.min(remaining, requested.has(id) ? 8000 : 4000);
      if (limit < 1) break;
      const truncated = output.length > limit;
      entries.push({ ...source, output: output.slice(0, limit), truncated });
      if (!truncated) seen.set(output, id);
      remaining -= Math.min(output.length, limit);
    }
    if (entries.length >= 16) break;
  }
  return entries.length ? entries : undefined;
}

// A passing command can leave an example uncovered. Preserve the observed
// part for reconciliation, never as approval or a substitute for a fresh run.
export function partialEvidence(
  root: string,
  p: Project,
  t: Task,
  snapshot: string,
) {
  if (t.verificationIssue !== "evidence") return;
  const services = p.tasks.flatMap(
    (x) => x.readiness?.services ?? x.services ?? [],
  );
  const earlier = [];
  let previous: Project["evidence"][number] | undefined;
  let budget = 1800;
  const seen = new Set(t.stage === "review" ? [t.observation?.output] : []);
  for (
    let i = p.evidence.length - 1;
    i >= 0 && budget > 0 && earlier.length < 2;
    i--
  ) {
    const e = p.evidence[i];
    if (
      e.id !== t.id ||
      e.revision !== t.revision ||
      e.snapshot !== snapshot ||
      !e.coverageGap ||
      !e.observation.ok ||
      e.observation.exit !== 0 ||
      !e.observation.output.trim() ||
      seen.has(e.observation.output) ||
      (e.observation.reuse &&
        !currentReuse(root, {
          ...t,
          check: e.check,
          observation: e.observation,
        }))
    )
      continue;
    seen.add(e.observation.output);
    if (!previous) {
      previous = e;
      continue;
    }
    const text = redact(e.observation.output, services);
    earlier.push({
      time: e.time,
      output: text.slice(0, budget),
      truncated: text.length > budget,
    });
    budget -= text.length;
  }
  if (!previous) return;
  const output = redact(previous.observation.output, services);
  return {
    ...(earlier.length ? { earlier } : {}),
    missingChecks: previous.missingChecks,
    revision: previous.revision,
    snapshot,
    time: previous.time,
    runtime: previous.check.runtime,
    approved: false,
    output: output.slice(0, 3200),
    truncated: output.length > 3200,
  };
}
