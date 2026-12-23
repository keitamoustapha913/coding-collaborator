import { AsyncLocalStorage } from "node:async_hooks";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Scope = {
  root: string;
  session: number;
  task?: string;
  revision?: number;
  saved?: number;
  handoff?: string[];
};
export const usage = new AsyncLocalStorage<Scope>();
export function usageFile(root: string, session: number) {
  return join(root, "usage-" + session + ".jsonl");
}

// Standard short-context USD per million, checked 2026-12-13.
// https://developers.openai.com/api/docs/pricing/
export const standardPrices = {
  "gpt-6.3-astra": { input: 8, cached: 0.4, output: 40 },
  "gpt-6-luna": { input: 0.1, cached: 0.01, output: 0.5 },
};
export function estimate(
  model: string | undefined,
  tokens: Record<string, number> | undefined,
  raw = process.env.DELIBERATOR_PRICES ?? JSON.stringify(standardPrices),
  contextWindow?: number,
) {
  if (!model || !tokens || !raw) return;
  try {
    const price = JSON.parse(raw)[model];
    const {
      inputTokens: input,
      outputTokens: output,
      cachedInputTokens: cached = 0,
      cacheWriteInputTokens: write = 0,
    } = tokens;
    if (
      write ||
      // The input total can span many tool calls. A smaller model window
      // bounds every individual request even when the sum crosses the threshold.
      (input >= 272000 &&
        !(contextWindow && contextWindow > 0 && contextWindow < 272000)) ||
      cached > input ||
      ![
        input,
        output,
        cached,
        price.input,
        price.output,
        ...(cached ? [price.cached] : []),
      ].every((v) => Number.isFinite(v) && v >= 0)
    )
      return;
    return (
      ((input - cached) * price.input +
        cached * (price.cached ?? 0) +
        output * price.output) /
      1e6
    );
  } catch {
    return;
  }
}

export function meter(role: string, input: string) {
  const scope = usage.getStore();
  const start = Date.now();
  let routing:
    { model: string; effort: string | null; reason: string } | undefined;
  let tokens: Record<string, number> | undefined;
  let window: number | undefined,
    peak = 0,
    updates = 0,
    compactions = 0,
    legacy = 0;
  return {
    selected(model: string, effort: string | null, reason: string) {
      routing = { model, effort, reason };
    },
    observe(method: string, p: any) {
      if (method === "thread/tokenUsage/updated" && p.tokenUsage?.total) {
        const { total, last, modelContextWindow } = p.tokenUsage;
        tokens = total;
        window = modelContextWindow;
        peak = Math.max(peak, last?.totalTokens ?? 0);
        updates++;
      }
      if (method === "thread/compacted") legacy++;
      if (method === "item/completed" && p.item.type === "contextCompaction")
        compactions++;
    },
    finish(ok: boolean) {
      if (!scope) return;
      const { root, session, task, revision } = scope;
      const row = {
        start,
        estimatedUSD: estimate(routing?.model, tokens, undefined, window),
        pricing:
          process.env.DELIBERATOR_PRICES !== undefined
            ? "custom"
            : "OpenAI standard 2026-12-13",
        ...routing,
        ms: Date.now() - start,
        role,
        task,
        revision,
        ok,
        bytes: Buffer.byteLength(input),
        saved: scope.saved,
        handoff: scope.handoff,
        updates,
        tokens,
        window,
        peak,
        compactions: Math.max(compactions, legacy),
      };
      try {
        appendFileSync(usageFile(root, session), JSON.stringify(row) + "\n", {
          mode: 0o600,
        });
      } catch {
        console.warn("Could not save agent usage.");
      }
    },
  };
}

type Reading = {
  estimatedUSD?: number;
  pricing?: string;
  model?: string;
  effort?: string | null;
  reason?: string;
  start: number;
  ms: number;
  role: string;
  task?: string;
  revision?: number;
  ok: boolean;
  bytes: number;
  saved?: number;
  handoff?: string[];
  tokens?: Record<string, number>;
  window?: number;
  peak: number;
  compactions: number;
};

export function readings(root: string, session: number): Reading[] {
  try {
    return readFileSync(usageFile(root, session), "utf8")
      .trim()
      .split("\n")
      .flatMap((line) => {
        try {
          const row = JSON.parse(line);
          if (
            row?.model &&
            (row.pricing === undefined ||
              row.pricing === "OpenAI standard 2026-12-13") &&
            row.estimatedUSD === undefined
          ) {
            row.estimatedUSD = estimate(
              row.model,
              row.tokens,
              JSON.stringify(standardPrices),
              row.window,
            );
            row.pricing = "recalculated at OpenAI standard 2026-12-13";
          }
          return typeof row?.role === "string" ? [row] : [];
        } catch {
          return [];
        }
      });
  } catch {
    return [];
  }
}

function pressure(row: Reading) {
  return row.window ? row.peak / row.window : 0;
}

// A fresh thread owns each step. Adjust only future independent work.
export function capacity(rows: Reading[]) {
  const recent = rows.filter((r) => r.task).slice(-4);
  if (recent.some((r) => r.compactions || pressure(r) >= 0.7)) return 1;
  const failures = recent.filter((r) => !r.ok);
  if (failures.length) {
    // A long isolated script generation can exhaust its own deadline
    // without exhausting the context of other independent agents.
    const [failed] = failures;
    return recent.length === 4 &&
      failures.length === 1 &&
      failed.role === "verifier" &&
      failed.ms >= 240000 &&
      failed.handoff?.includes("isolateScenarios") &&
      recent.every((r) => r.tokens && r.window && r.peak && pressure(r) < 0.25)
      ? 2
      : 1;
  }
  if (
    recent.length >= 2 &&
    recent.every((r) => r.tokens && r.window && r.peak && pressure(r) < 0.25)
  )
    return 4;
  return 2;
}

// Two additional slots for model-only script authors, never commands,
// edits or approvals. A caller-specified concurrency cap remains absolute.
export function draftingCapacity(
  rows: Reading[],
  limit: number,
  explicit?: number,
) {
  const recent = rows.slice(-4);
  if (explicit || limit !== 4 || recent.length !== 4) return limit;
  return recent.every(
    (r) =>
      r.ok &&
      !r.compactions &&
      r.tokens &&
      r.window &&
      r.peak &&
      pressure(r) < 0.2,
  )
    ? 6
    : limit;
}

export function usageSummary(rows: Reading[]) {
  const measured = rows.filter((r) => r.tokens);
  const priced = rows.filter((r) => r.estimatedUSD != null);
  const cost = priced.reduce((sum, r) => sum + r.estimatedUSD!, 0);
  return (
    measured
      .reduce((n, r) => n + r.tokens!.totalTokens, 0)
      .toLocaleString("en-US") +
    " reported tokens · " +
    measured.length +
    "/" +
    rows.length +
    " calls metered · " +
    rows.reduce((n, r) => n + r.compactions, 0) +
    " compactions observed" +
    (priced.length
      ? " · API estimate $" +
        cost.toFixed(5) +
        (priced.length === rows.length
          ? ""
          : " (" + priced.length + "/" + rows.length + " calls priced)")
      : "")
  );
}

export function usageReport(rows: Reading[]) {
  const groups = Map.groupBy(rows, (r) =>
    [r.role, r.model, r.effort].filter(Boolean).join(" · "),
  );
  const pct = (r: Reading) =>
    r.window && r.peak ? (100 * pressure(r)).toFixed(1) + "%" : "—";
  return [
    "# Agent usage for this session",
    usageSummary(rows),
    "API-equivalent estimates only. Rates per million tokens from [OpenAI pricing](https://developers.openai.com/api/docs/pricing/). Rate basis · " +
      [...new Set(rows.map((r) => r.pricing ?? "unspecified"))].join(", ") +
      ". Codex subscription and credit charges may differ.",
    rows.length && rows.every((r) => r.estimatedUSD != null)
      ? "Estimated usage cost at supplied rates USD " +
        rows.reduce((sum, r) => sum + r.estimatedUSD!, 0).toFixed(5)
      : "Total cost unavailable. Some model rates or token counts are missing.",
    "Includes planning attempts and retries. Cached input is part of input. Peak is the largest reported single model request relative to its context window. Concurrent calls overlap. Missing measurements are marked —.",
    [
      "| Role | Calls | Input | Cached | Output | Total | Peak | Compactions | Agent seconds | Estimated USD |",
      "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
      ...Array.from(groups, ([role, group]) => {
        const counts = group.filter((r) => r.tokens);
        const peak = group.reduce((a, b) =>
          pressure(a) > pressure(b) ? a : b,
        );
        return (
          "| " +
          [
            role,
            group.length,
            ...[
              "inputTokens",
              "cachedInputTokens",
              "outputTokens",
              "totalTokens",
            ].map((k) =>
              counts.length
                ? counts.reduce((n, r) => n + r.tokens![k], 0)
                : "—",
            ),
            pct(peak),
            group.reduce((n, r) => n + r.compactions, 0),
            (group.reduce((n, r) => n + r.ms, 0) / 1000).toFixed(1),
            group.every((r) => r.estimatedUSD != null)
              ? group.reduce((sum, r) => sum + r.estimatedUSD!, 0).toFixed(5)
              : "—",
          ].join(" | ") +
          " |"
        );
      }),
    ].join("\n"),
    "## Handoffs in start order",
    "Payload bytes count the task data sent to Codex. Saved bytes count removed duplicate data, not token savings. Call status records delivery of a structured answer, not acceptance.",
    [
      "| Task | Revision | Role · model · reasoning | Seconds | Bytes | Saved | Tokens | Est. USD | Peak | Call | Included |",
      "|---|---:|---|---:|---:|---:|---:|---:|---:|---|---|",
      ...rows
        .toSorted((a, b) => a.start - b.start)
        .map(
          (r) =>
            "| " +
            [
              r.task ?? "Session",
              r.revision ?? "—",
              [r.role, r.model, r.effort].filter(Boolean).join(" · "),
              (r.ms / 1000).toFixed(1),
              r.bytes,
              r.saved ?? 0,
              r.tokens?.totalTokens ?? "—",
              r.estimatedUSD?.toFixed(6) ?? "—",
              pct(r),
              r.ok ? "OK" : "Failed",
              r.handoff?.join(", ") || "—",
            ].join(" | ") +
            " |",
        ),
    ].join("\n"),
  ];
}
