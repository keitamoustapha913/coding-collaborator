import { watched, type Project, type Task } from "./graph.ts";
import { currentReuse } from "./suite-runner.ts";
import { hash, signature } from "./workspace.ts";
import { redact } from "./services.ts";

type Entry = Project["evidence"][number];
export type Support = NonNullable<Entry["supporting"]>;
const stamp = (e: Entry) =>
  hash(
    JSON.stringify([
      e.id,
      e.revision,
      e.snapshot,
      e.time,
      e.profile,
      e.permissions,
      e.tools,
      e.check,
      e.additional,
      e.supplement,
      e.observation,
    ]),
  );

// Bind a combined verdict to the exact earlier checks offered to its
// reviewer. Never infer support from proximity in the log.
export function supportingRows(
  root: string,
  p: Project,
  t: Task,
  current: Entry,
  refs = current.supporting ?? [],
) {
  const rows: Entry[] = [];
  for (const ref of refs) {
    const e = p.evidence[ref.index];
    if (
      !e ||
      e === current ||
      e.id !== current.id ||
      e.revision !== current.revision ||
      e.snapshot !== current.snapshot ||
      !e.coverageGap ||
      !e.observation.ok ||
      e.observation.exit !== 0 ||
      !e.observation.output.trim() ||
      stamp(e) !== ref.stamp ||
      !currentReuse(root, { ...t, check: e.check, observation: e.observation })
    )
      return;
    rows.push(e);
  }
  return rows.reverse();
}

// A head-only excerpt often omits the worker and teardown. Keep the
// budget bounded and mark omissions. These lines explain an execution,
// they never substitute for the result of that execution.
export function setupExcerpt(script: string, limit: number) {
  if (script.length <= limit) return script;
  const lines = script.split("\n");
  const lifecycle =
    /\b(?:TemporaryDirectory|mkdtemp|mkstemp|cleanup|rmtree|unlink|removeSync|rmSync|finally|teardown|configure|os\.environ(?:\.update)?|sqlite3\.connect|deliberator_asgi|asyncio\.run)\b/;
  const excerpts: string[] = [];
  let budget = Math.floor(limit * 0.68);
  for (let i = lines.length - 1; i >= 0 && budget > 30; i--) {
    if (!lifecycle.test(lines[i])) continue;
    const line = "\n… L" + (i + 1) + " " + lines[i].trim().slice(0, 170);
    if (line.length <= budget) {
      excerpts.unshift(line);
      budget -= line.length;
    }
  }
  const tail = excerpts.join("");
  return script.slice(0, limit - tail.length) + tail + "…";
}

// Use only complete JSON lines and original substrings. Never normalize a
// number, key order, whitespace or escape sequence through serialization.
export function repeatedBlocks(output: string) {
  if (output.length < 2000 || output.length > 200000 || output.includes("«"))
    return;
  const spans: { start: number; end: number; text: string }[] = [];
  const counts = new Map<string, number>();
  let offset = 0;
  for (const line of output.split("\n")) {
    const base = offset;
    offset += line.length + 1;
    if (!/^\s*[[{]/.test(line)) continue;
    try {
      JSON.parse(line);
    } catch {
      continue;
    }
    const stack: number[] = [];
    for (const m of line.matchAll(/"(?:[^"\\]|\\.)*"|[[\]{}]/g)) {
      const c = m[0][0];
      if (c === '"') continue;
      if (c === "{" || c === "[") {
        stack.push(m.index);
        if (stack.length > 32) return;
        continue;
      }
      const start = stack.pop()!,
        end = m.index + 1;
      if (end - start < 72 || end - start > 4800) continue;
      const text = line.slice(start, end);
      counts.set(text, (counts.get(text) ?? 0) + 1);
      spans.push({ start: base + start, end: base + end, text });
    }
  }
  // Prefer entire repeated snapshots over nested fields. Keep once-used
  // fragments literal after overlapping ranges have been removed.
  spans.sort((a, b) => a.start - b.start);
  const selected: typeof spans = [];
  let last = 0;
  for (const s of spans)
    if (s.start >= last && counts.get(s.text)! > 1) {
      selected.push(s);
      last = s.end;
    }
  counts.clear();
  for (const s of selected) counts.set(s.text, (counts.get(s.text) ?? 0) + 1);
  const ids = new Map<string, number>();
  let body = "";
  last = 0;
  for (const s of selected) {
    if (counts.get(s.text)! < 2) continue;
    if (!ids.has(s.text)) ids.set(s.text, ids.size);
    body += output.slice(last, s.start) + "«" + ids.get(s.text) + "»";
    last = s.end;
  }
  if (!ids.size) return;
  body += output.slice(last);
  const outputBlocks = [...ids.keys()];
  const size = body.length + JSON.stringify(outputBlocks).length + 24;
  if (size + 400 >= output.length) return;
  return { body, outputBlocks, size };
}

// Build a read-only view over the existing audit log. Neither the manager
// nor a reviewer can promote one task's observation to another's verdict.
export function linkedEvidence(
  root: string,
  p: Project,
  t: Task,
  request = "",
) {
  const byId = new Map(p.tasks.map((x) => [x.id, x]));
  const ids = new Set(t.depends);
  for (const id of ids)
    for (const parent of byId.get(id)?.depends ?? []) ids.add(parent);
  const references = (value: string) => {
    const text = value.toUpperCase();
    const found = new Set(text.match(/\b(?:R|REQ|P)-\d+\b/g));
    for (const [, prefix, first, last] of text.matchAll(
      /\b(R|REQ|P)-(\d+)\s*(?:through|to|–|-)\s*\1-(\d+)\b/gi,
    ))
      for (const id of ids)
        if (
          id.startsWith(prefix + "-") &&
          Number(id.split("-")[1]) >= Number(first) &&
          Number(id.split("-")[1]) <= Number(last)
        )
          found.add(id);
    return found;
  };
  const named = references(request);
  const explicit = new Set(named);
  // These approved checks are intentionally absent from the fresh FINAL
  // scripts. Their original task is the only source of that evidence.
  const ownerOnly =
    t.origin === "integration" && t.stage === "review" && !request
      ? references(t.acceptance?.taskOnlyChecks?.join(" ") ?? "")
      : new Set<string>();
  for (const id of ownerOnly) if (ids.has(id)) named.add(id);
  const requested = references(
    [
      t.finding,
      t.action,
      t.expected,
      t.instructions,
      t.acceptance?.procedure?.timing,
      t.acceptance?.procedure?.supplement,
    ].join(" "),
  );
  // Verification peers may be mutually ordered for edits. Never traverse
  // their dependencies or wait on them. Only offer explicitly cited peers
  // that pass the same live evidence checks as prerequisites below.
  for (const id of t.verifyAfter ?? [])
    if (named.has(id) || requested.has(id)) ids.add(id);
  const latest = new Map<string, Project["evidence"][number]>();
  for (const e of p.evidence) if (ids.has(e.id)) latest.set(e.id, e);
  const services = p.tasks.flatMap(
    (x) => x.readiness?.services ?? x.services ?? [],
  );
  const entries = [];
  const seen = new Map<string, string>();
  const setupLimit =
    request && t.origin === "planned" && !t.writes.length && t.suite?.isolated
      ? 9600
      : 2400;
  let setupBudget = setupLimit;
  const order = (id: string) =>
    named.has(id)
      ? -1
      : latest.get(id)?.supporting?.length
        ? -0.5
        : requested.has(id)
          ? 0
          : latest.get(id)?.check.runtime === "command"
            ? 2
            : 1;
  const candidates = [];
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
    const support = supportingRows(root, p, x, e);
    if (!support) continue;
    const history = support.map(
      (row) =>
        "Earlier successful check (" +
        row.check.runtime +
        ", " +
        row.time +
        ", coverage incomplete)\n" +
        row.observation.output,
    );
    const output = history.length
      ? [
          ...history,
          "Follow-up check (" +
            e.check.runtime +
            ", " +
            e.time +
            ")\n" +
            e.observation.output,
        ].join("\n")
      : e.observation.output;
    candidates.push({ ...e, observation: { ...e.observation, output } });
    if (candidates.length === 16) break;
  }
  // Reserve space for every valid prerequisite, including late steps.
  // An explicit review request gives named observations first use of the
  // larger budget without starving other named requirements.
  // An aggregate explicitly comparing several reviewed owners otherwise
  // receives clipped reports, causing it to reimplement their work. Pool
  // the existing first-pass and expansion budgets for this review only.
  const aggregate =
    t.origin === "planned" &&
    t.stage === "review" &&
    !t.writes.length &&
    t.suite?.isolated &&
    t.depends.filter((id) => requested.has(id)).length >= 2;
  const reports = new Map(
    candidates.map((e) => {
      const output = redact(e.observation.output, services);
      const packed =
        t.stage === "review" && !t.writes.length
          ? repeatedBlocks(output)
          : undefined;
      return [
        e.id,
        { output, packed, size: packed?.size ?? output.length },
      ] as const;
    }),
  );
  const sizeOf = (id: string) => reports.get(id)!.size;
  if (
    aggregate &&
    (!request || candidates.reduce((n, e) => n + sizeOf(e.id), 0) <= 40000)
  )
    for (const id of t.depends) named.add(id);
  const targets = candidates.filter((e) => named.has(e.id)).length;
  const priority = ownerOnly.size > 0 && targets > 0;
  let remaining = aggregate ? 40000 : targets && !priority ? 32000 : 12000;
  // Spend small named records first so their unused shares also reach
  // larger records that happen to be earlier in dependency order.
  candidates.sort((a, b) =>
    named.has(a.id) && named.has(b.id) ? sizeOf(a.id) - sizeOf(b.id) : 0,
  );
  for (const [index, e] of candidates.entries()) {
    if (targets && index === targets)
      remaining = Math.min(
        remaining,
        Math.floor((12000 * (candidates.length - targets)) / candidates.length),
      );
    const id = e.id;
    // Send only recorded execution metadata. Expand the actual check on a
    // named request; never substitute a current plan for a historical run.
    const tools = e.tools?.filter((tool) =>
      /^(?:cmd:|py:|pyroot:|node$|python$)/.test(tool),
    );
    let setup: string | undefined;
    if (
      (aggregate && explicit.size
        ? explicit.has(id)
        : requested.has(id) || named.has(id)) &&
      setupBudget > 0 &&
      ["node", "python", "command"].includes(e.check.runtime)
    ) {
      const script = redact(e.supplement?.script ?? e.check.script, services);
      setup = setupExcerpt(
        script,
        Math.min(
          named.has(id)
            ? Math.floor(
                setupLimit /
                  (aggregate && explicit.size ? explicit.size : targets),
              )
            : 1200,
          setupBudget,
        ),
      );
      setupBudget -= setup.length;
    }
    const source = {
      ...(e.observation.storage ? { storage: e.observation.storage } : {}),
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
    const { output, packed } = reports.get(id)!;
    const other = seen.get(output);
    if (other) entries.push({ ...source, sameOutputAs: other });
    else {
      const count = (index < targets ? targets : candidates.length) - index;
      // A short follow-up can otherwise crowd the original matrix out of
      // the initial packet. Reserve a share for every other prerequisite.
      const reserve =
        priority && index < targets
          ? Math.min(6000, (candidates.length - targets) * 750)
          : 0;
      const share = Math.floor((remaining - reserve) / count);
      const limit = Math.min(
        !targets && e.supporting?.length
          ? remaining - (count - 1) * Math.min(share, 1000)
          : share,
        named.has(id)
          ? aggregate || t.stage === "review"
            ? 32000
            : 16000
          : requested.has(id) || e.supporting?.length
            ? 8000
            : 4000,
      );
      if (limit < 1) break;
      if (packed && packed.size <= limit) {
        entries.push({
          ...source,
          output: packed.body,
          outputBlocks: packed.outputBlocks,
          truncated: false,
        });
        seen.set(output, id);
        remaining -= packed.size;
        continue;
      }
      const truncated = output.length > limit;
      const marker = "\n[...truncated...]\n";
      const head = Math.floor(limit / 2);
      const excerpt =
        truncated && limit > marker.length * 2
          ? output.slice(0, head) +
            marker +
            output.slice(-(limit - head - marker.length))
          : output.slice(0, limit);
      entries.push({ ...source, output: excerpt, truncated });
      if (!truncated) seen.set(output, id);
      remaining -= Math.min(output.length, limit);
    }
  }
  return entries.length ? entries : undefined;
}

// Use only the prerequisites that passed the live revision and source
// checks above. Put explicitly requested originals first in the bounded
// pre-edit packet, ahead of the other inputs to a read-only comparison.
export function linkedOriginalIds(
  t: Task,
  linked: readonly { id: string }[] | undefined,
  request: string,
) {
  const cited = new Set(
    [
      request,
      t.acceptance?.procedure?.supplement,
      t.baselineInputs?.length ? t.acceptance?.procedure?.timing : undefined,
    ]
      .join(" ")
      .toUpperCase()
      .match(/\b(?:R|REQ|P)-\d+\b/g),
  );
  for (const c of t.acceptance?.linkedCases ?? [])
    cited.add(c.source.split(".")[0]);
  const direct = !t.writes.length && !!t.acceptance?.procedure?.supplement;
  const ids = linked?.map((e) => e.id) ?? [];
  return [
    // Explicit baseline inputs authorize original observations only.
    // They never imply a reviewed post-edit dependency.
    ...[...cited].filter(
      (id) => ids.includes(id) || t.baselineInputs?.includes(id),
    ),
    ...t.depends.filter((id) => direct && !cited.has(id) && ids.includes(id)),
  ];
}

// A passing command can leave an example uncovered. Preserve the observed
// part for reconciliation, never as approval or a substitute for a fresh run.
// When a corrected suite reports every previous line again in order,
// review the current run alone. This never approves or reuses a verdict.
function restated(t: Task, e: Entry) {
  const old = e.supplement,
    now = t.supplement,
    result = t.observation;
  if (
    t.stage !== "review" ||
    !t.suite?.isolated ||
    !result?.ok ||
    result.exit !== 0 ||
    !old?.caseIds?.length ||
    !now ||
    old.runtime !== now.runtime ||
    JSON.stringify(t.check) !== JSON.stringify(e.check) ||
    JSON.stringify(old.caseIds) !== JSON.stringify(now.caseIds) ||
    JSON.stringify(old.bindings) !== JSON.stringify(now.bindings) ||
    !old.caseIds.every(
      (id) => result.caseProofs?.[id] && e.observation.caseProofs?.[id],
    )
  )
    return false;
  const lines = result.output.split("\n");
  let index = 0;
  for (const line of e.observation.output.split("\n")) {
    while (index < lines.length && lines[index] !== line) index++;
    if (index === lines.length) return false;
    index++;
  }
  return true;
}

export function partialEvidence(
  root: string,
  p: Project,
  t: Task,
  snapshot: string,
  refs?: Support,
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
      restated(t, e) ||
      (e.observation.reuse &&
        !currentReuse(root, {
          ...t,
          check: e.check,
          observation: e.observation,
        }))
    )
      continue;
    seen.add(e.observation.output);
    if (refs && !refs.some((ref) => ref.index === i))
      refs.push({ index: i, stamp: stamp(e) });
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
  const limit = t.stage === "review" ? 8000 : 3200;
  return {
    ...(earlier.length ? { earlier } : {}),
    missingChecks: previous.missingChecks,
    revision: previous.revision,
    snapshot,
    time: previous.time,
    runtime: previous.check.runtime,
    approved: false,
    output: output.slice(0, limit),
    truncated: output.length > limit,
  };
}
