import { specialistReview } from "../routing.ts";
import { localSuite } from "./suite-runner.ts";
import { estimate, type readings } from "../usage.ts";
import type { Task } from "./graph.ts";
import { content, signature } from "./workspace.ts";

export function localRepair(root: string, t: Task, result: any) {
  const r = result.repair;
  if (
    r?.complexity !== "local" ||
    result.failure !== "product" ||
    result.uncertain ||
    !result.correction?.trim() ||
    t.stage !== "edit" ||
    t.failures !== 1 ||
    t.escalations ||
    t.origin !== "planned" ||
    t.specialistReview ||
    t.manualBrowser ||
    ((t.services?.length || t.permissions?.length) && !localSuite(t)) ||
    !t.writes.includes(r.path) ||
    (t.writes.length > 1 &&
      (result.approved !== false || !t.changes?.includes(r.path))) ||
    // Relax structural flags only. Sensitive work still needs investigation.
    ((t.writes.length > 1 || t.permissions?.length || t.services?.length) &&
      specialistReview({
        ...t,
        writes: [r.path],
        integration: undefined,
        failures: 0,
        permissions: [],
        services: [],
      })) ||
    !r.anchor?.trim() ||
    r.anchor.length > 1200
  )
    return;
  const source = content(root, r.path);
  if (
    !source ||
    !source.includes(r.anchor) ||
    source.indexOf(r.anchor) !== source.lastIndexOf(r.anchor)
  )
    return;
  return {
    path: r.path as string,
    anchor: r.anchor as string,
    correction: result.correction as string,
    replacement:
      result.approved === false &&
      typeof r.replacement === "string" &&
      r.replacement.trim() &&
      r.replacement.length <= 1200 &&
      r.replacement !== r.anchor
        ? (r.replacement as string)
        : undefined,
  };
}

export function managerCosts(rows: ReturnType<typeof readings>) {
  const byRole: Record<
    string,
    { calls: number; priced: number; estimatedUSD: number }
  > = {};
  for (const r of rows) {
    const item = (byRole[r.role] ??= { calls: 0, priced: 0, estimatedUSD: 0 });
    item.calls++;
    if (r.estimatedUSD !== undefined) {
      item.priced++;
      item.estimatedUSD += r.estimatedUSD;
    }
  }
  for (const v of Object.values(byRole))
    v.estimatedUSD = Number(v.estimatedUSD.toFixed(5));
  return byRole;
}

// Compare the same job on eligible editors only. The controller never
// downgrades the independent reviewer or removes a verification step.
export function editorQuote(input: string, prices?: string) {
  const size = {
    inputTokens: Math.ceil(Buffer.byteLength(input) / 3),
    outputTokens: 500,
  };
  const luna = estimate("gpt-6-luna", size, prices);
  const astra = estimate("gpt-6.3-astra", size, prices);
  if (luna === undefined || astra === undefined) return;
  return {
    luna,
    astra,
    model: astra < luna ? "gpt-6.3-astra" : "gpt-6-luna",
  } as const;
}

// An editor can request investigation if it needs context outside a window.
// Existing files with no usable landmarks stay intact for a general edit.
export function editorSources(
  root: string,
  paths: string[],
  steps: { path: string; anchor: string }[],
  exact = false,
  fullBytes = 12000,
) {
  return paths.map((path) => {
    const source = content(root, path);
    if (!source || (!exact && Buffer.byteLength(source) <= fullBytes))
      return { path, content: source };
    const anchors = steps.filter((s) => s.path === path).map((s) => s.anchor);
    const ranges: { start: number; end: number }[] = [];
    if (!anchors.length) return { path, content: source };
    for (const anchor of anchors) {
      const i = source.indexOf(anchor);
      if (!anchor.trim() || i < 0 || source.lastIndexOf(anchor) !== i)
        return { path, content: source };
      ranges.push({
        start: Math.max(0, i - (exact ? 360 : 950)),
        end: Math.min(source.length, i + anchor.length + (exact ? 360 : 950)),
      });
    }
    const spans: typeof ranges = [];
    for (const r of ranges.sort((a, b) => a.start - b.start)) {
      const last = spans.at(-1);
      if (last && last.end >= r.start) last.end = Math.max(last.end, r.end);
      else spans.push(r);
    }
    if (
      spans.reduce((sum, r) => sum + r.end - r.start, 0) >=
      source.length * 0.75
    )
      return { path, content: source };
    return {
      path,
      partial: true,
      fragments: spans.map(({ start, end }) => ({
        offset: start,
        text: source.slice(start, end),
      })),
    };
  });
}

// A previously applied edit is eligible only if it would restore every
// watched byte of the approved version. localRepair validates it again.
export function restoredRepair(
  root: string,
  paths: string[],
  t: Task,
  start: string,
  approved: string,
) {
  if (
    t.failures ||
    t.escalations ||
    start === approved ||
    t.writes.length !== 1
  )
    return;
  const ticket = t.tickets?.findLast(
    (x) =>
      x.status === "applied" &&
      x.snapshot === start &&
      x.verify === (t.integration?.combined ?? t.action),
  );
  const r = ticket?.repair;
  if (
    !r?.replacement ||
    r.path !== t.writes[0] ||
    !paths.includes(r.path) ||
    !r.anchor
  )
    return;
  const src = content(root, r.path);
  if (
    !src ||
    !src.includes(r.anchor) ||
    src.indexOf(r.anchor) !== src.lastIndexOf(r.anchor)
  )
    return;
  const proposed = src.replace(r.anchor, () => r.replacement!);
  if (signature(root, paths, { path: r.path, content: proposed }) !== approved)
    return;
  return {
    failure: "product",
    approved: false,
    uncertain: false,
    reason:
      "The failed check reproduced a previously repaired file state. The unique replacement restores the approved file fingerprint.",
    correction: r.correction,
    repair: { ...r, complexity: "local", replayCoversFix: true },
  };
}

// A small standalone file may have its complete approved text on record.
// Use it only to propose the single changed line for independent diagnosis.
export function lineProposal(
  root: string,
  paths: string[],
  t: Task,
  approved: string,
) {
  if (
    !t.standalone ||
    t.depends.length ||
    t.writes.length !== 1 ||
    t.failures ||
    t.escalations ||
    t.patches?.length !== 1
  )
    return;
  const [{ path, before, after }] = t.patches;
  if (
    before ||
    path !== t.writes[0] ||
    !paths.includes(path) ||
    !after ||
    signature(root, paths, { path, content: after }) !== approved
  )
    return;
  const source = content(root, path);
  if (!source) return;
  const lines = source.split("\n"),
    saved = after.split("\n");
  if (lines.length !== saved.length) return;
  const changed = lines.flatMap((line, i) => (line === saved[i] ? [] : [i]));
  if (changed.length !== 1) return;
  const i = changed[0],
    anchor = lines[i],
    replacement = saved[i];
  if (
    !anchor.trim() ||
    !replacement.trim() ||
    Math.max(anchor.length, replacement.length) > 1200 ||
    source.indexOf(anchor) !== source.lastIndexOf(anchor)
  )
    return;
  return { path, anchor, replacement };
}
