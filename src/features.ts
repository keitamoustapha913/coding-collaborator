import {
  describePath,
  sketch,
  layoutLines,
  layoutPreview,
  type RuleClue,
} from "./understanding.ts";
import type { Store } from "./store.ts";
import type { JourneyMap, ModuleProgress } from "./journeys.ts";
import { repository } from "./delivery/repository.ts";
import { files, hash } from "./delivery/workspace.ts";
import type { Project } from "./delivery/graph.ts";

type Repo = ReturnType<typeof repository>;
type Feature = {
  key: string;
  name: string;
  map: JourneyMap;
  scale: number;
  entry?: string;
  stamp: string;
  reused: boolean;
  cacheable: boolean;
  rules?: RuleClue[];
};
export type Area = {
  key: string;
  name: string;
  example: string;
  clues: string[];
  rules?: RuleClue[];
  layout?: string;
  outcome?: string;
  otherPaths?: number;
};
function sortedPaths(map: JourneyMap) {
  const paths = map.paths
    .slice()
    .sort(
      (a, b) =>
        Number(a.status === "partial") - Number(b.status === "partial") ||
        b.steps.length - a.steps.length,
    );
  return paths;
}
function overview(map: JourneyMap) {
  const paths = sortedPaths(map);
  const primary = paths[0] ? describePath(map, paths[0]) : undefined;
  const layout = layoutPreview((primary?.end ?? map.screens[0]).layout);
  return {
    path: primary?.route.slice(0, 170) ?? "No path confirmed",
    layout,
    outcome: primary
      ? primary.status + " · " + primary.result.slice(0, 140)
      : "No outcome observed",
    otherPaths: Math.max(0, paths.length - 1),
    alternatives: paths.slice(1, 5).map((p) => {
      const alt = describePath(map, p);
      return (
        alt.status +
        " · " +
        alt.route.slice(0, 170) +
        " · " +
        alt.result.slice(0, 140)
      );
    }),
  };
}
export function ruleId(key: string, rule: RuleClue) {
  return hash(JSON.stringify([key, rule.text, rule.source]));
}
export function reviewedRules(s: Store, id: number) {
  return new Set(
    s.db
      .prepare(
        "SELECT r.key FROM discovery_rules r JOIN notes n ON n.source=r.source JOIN messages m ON m.id=n.source WHERE m.session=? AND n.retired IS NULL",
      )
      .all(id)
      .map((row) => String(row.key)),
  );
}
export function pendingRuleCount(s: Store, id: number) {
  const rows = s.db
    .prepare(
      "SELECT data FROM discovery_modules JOIN discovery_active USING(session,run) WHERE session=?",
    )
    .all(id);
  const seen = reviewedRules(s, id);
  return new Set(
    rows
      .flatMap((r) => {
        const f = JSON.parse(String(r.data)) as Feature;
        return (f.rules ?? []).map((rule) => ruleId(f.key, rule));
      })
      .filter((key) => !seen.has(key)),
  ).size;
}

// A completed run becomes visible to planning in the same transaction as
// the conversation checkpoint. Interrupted runs still provide resume points.
export function exploration(
  s: Store,
  id: number,
  run: number,
  entry?: string,
  cacheable = false,
) {
  const index = repository(s, files(s.project), "").featureIndex(entry);
  const areas: Area[] = [];
  let reused = 0;
  const progress: ModuleProgress = {
    load(key) {
      const row = s.db
        .prepare(
          "SELECT data FROM discovery_modules WHERE session=? AND key=? ORDER BY run DESC LIMIT 1",
        )
        .get(id, key);
      const old: Feature | undefined = row && JSON.parse(String(row.data));
      if (
        !cacheable ||
        !old?.cacheable ||
        !old.rules ||
        old.entry !== entry ||
        index(old.map).stamp !== old.stamp
      )
        return { scale: 1 };
      if (old.map.limits.includes("Exploration limit reached"))
        return { scale: Math.min(4, old.scale * 2) };
      return {
        scale: old.scale,
        map: old.map.limits.length ? undefined : old.map,
      };
    },
    save(key, name, map, scale, cached) {
      const { stamp, resolved, links, rules } = index(map);
      const summary = overview(map);
      const record: Feature = {
        key,
        name,
        map,
        scale,
        entry,
        stamp,
        rules,
        reused: cached,
        cacheable: cacheable && resolved,
      };
      s.db
        .prepare("INSERT OR REPLACE INTO discovery_modules VALUES(?,?,?,?)")
        .run(id, run, key, JSON.stringify(record));
      if (cached) reused++;
      areas.push({
        key,
        name,
        clues: links.slice(0, 6),
        rules: rules.slice(0, 3),
        layout: summary.layout,
        outcome: summary.outcome,
        otherPaths: Math.max(0, map.paths.length - 1),
        example:
          (cached ? "Saved · " : "") +
          (map.limits.length ? "Partial · " : "") +
          summary.path,
      });
    },
  };
  return {
    progress,
    areas,
    complete(map: JourneyMap, mode: string) {
      if (!areas.length) {
        const name = map.screens[0].title;
        progress.save(
          hash(JSON.stringify([mode, name, "single"])),
          name,
          map,
          1,
          false,
        );
      }
    },
    activate() {
      // Retrying the same turn can encounter a different set of branches.
      // Keep interrupted checkpoints out of the selected map.
      const keys = new Set(areas.map((a) => a.key));
      for (const row of s.db
        .prepare("SELECT key FROM discovery_modules WHERE session=? AND run=?")
        .all(id, run)) {
        if (!keys.has(String(row.key)))
          s.db
            .prepare(
              "DELETE FROM discovery_modules WHERE session=? AND run=? AND key=?",
            )
            .run(id, run, String(row.key));
      }
      s.db
        .prepare("INSERT OR REPLACE INTO discovery_active VALUES(?,?)")
        .run(id, run);
    },
    summary: () =>
      reused
        ? reused + " of " + areas.length + " sections from saved observations."
        : "",
  };
}

export function featureMemory(s: Store, id: number, repo: Repo) {
  const rows = s.db
    .prepare(
      "SELECT data FROM discovery_modules JOIN discovery_active USING(session,run) WHERE session=? ORDER BY discovery_modules.rowid",
    )
    .all(id);
  if (!rows.length) return [];
  const notes = s.notes(id).filter((n) => n.session === id);
  const answers = new Map(
    s.db
      .prepare(
        "SELECT source,key FROM discovery_answers JOIN messages ON messages.id=source WHERE session=?",
      )
      .all(id)
      .map((r) => [Number(r.source), String(r.key)]),
  );
  const records: Feature[] = rows.map((r) => JSON.parse(String(r.data)));
  const index = repo.featureIndex(records[0].entry);
  const reviewed = reviewedRules(s, id);
  return records.map((f) => {
    const current = index(f.map);
    const decisions = notes.filter((n) => answers.get(n.source) === f.key);
    const stale = current.stamp !== f.stamp;
    const open = [...f.map.limits];
    const pending = stale
      ? []
      : (f.rules ?? []).filter((rule) => !reviewed.has(ruleId(f.key, rule)));
    if (pending.length)
      open.push(
        pending.length +
          (pending.length === 1
            ? " possible rule left unconfirmed. Do not assume it."
            : " possible rules left unconfirmed. Do not assume them."),
      );
    if (stale)
      open.push("Source changed. Explore again before relying on this path.");
    if (!decisions.some((n) => n.kind === "requirement"))
      open.push("What should change?");
    if (!decisions.some((n) => n.kind === "constraint"))
      open.push("What must keep working?");
    return {
      name: f.name,
      ...overview(f.map),
      rules: pending.slice(0, 12),
      stale,
      open,
      notes: decisions.map((n) => n.id),
      clues: stale ? [] : current.links.slice(0, 60),
      moreLinks: stale ? 0 : Math.max(0, current.links.length - 60),
    };
  });
}
export type FeatureMemory = ReturnType<typeof featureMemory>;
export function featureHints(memory: FeatureMemory) {
  if (!memory.length) return;
  const sections = [],
    brief: string[] = [];
  // Reserve space for a map of other sections before spending the rest
  // on details. Approved notes and their sources travel separately.
  const ordered = memory
    .slice()
    .sort((a, b) => Number(!!b.notes.length) - Number(!!a.notes.length));
  const names = ordered.map((f) => f.name + (f.stale ? " (stale)" : ""));
  let remaining = 2400;
  for (const name of names) {
    const cost = JSON.stringify(name).length + 1;
    if (cost > remaining - 1800) break;
    brief.push(name);
    remaining -= cost;
  }
  let promoted = 0;
  for (const [i, f] of ordered.entries()) {
    const row = {
      name: f.name,
      notes: f.notes,
      stale: f.stale,
      open: f.open,
      path: f.stale ? undefined : f.path,
      layout: f.stale ? undefined : f.layout,
      outcome: f.stale ? undefined : f.outcome,
      otherPaths: f.stale ? undefined : f.otherPaths,
      clues: f.clues.slice(0, 5),
    };
    const reserved = i < brief.length;
    const length =
      JSON.stringify(row).length +
      1 -
      (reserved ? JSON.stringify(brief[i]).length + 1 : 0);
    if (length > remaining) continue;
    remaining -= length;
    sections.push(row);
    if (reserved) {
      brief[i] = "";
      promoted++;
    }
  }
  return {
    unverifiedDiscovery: sections,
    otherSections: brief.filter(Boolean),
    omitted: memory.length - sections.length - (brief.length - promoted),
  };
}
export function featureReport(p: Project) {
  if (!p.features?.length) return [];
  return [
    "## Application discovery at planning",
    "Earlier observations and possible code connections. See the cited notes for confirmed decisions.",
    ...p.features.flatMap((f) => {
      const ids = p.items
        .filter((i) => i.notes.some((n) => f.notes.includes(n)))
        .map((i) => i.id);
      const tasks = p.tasks.filter((t) => ids.includes(t.requirement));
      return [
        "### " + f.name,
        "    " + f.path,
        ...(f.layout ? ["    Layout · " + f.layout] : []),
        ...(f.outcome ? ["    Result · " + f.outcome] : []),
        ...(f.alternatives ?? []).map((a) => "    Other path · " + a),
        ...(f.rules ?? []).map(
          (r) => "    Unconfirmed · " + r.text + " · " + r.source,
        ),
        ...f.clues.map((c) => "    Possible · " + c),
        ...(f.moreLinks
          ? [f.moreLinks + " more possible links in the repository index."]
          : []),
        ...f.open.map((o) => "    Open · " + o),
        "Notes · " + (f.notes.map((n) => "N" + n).join(", ") || "none"),
        ...tasks.map((t) => {
          const proof = p.evidence.findLast(
            (e) =>
              e.id === t.id &&
              e.revision === t.revision &&
              e.snapshot === t.snapshot &&
              e.observation.ok,
          );
          return (
            t.requirement +
            " · " +
            t.id +
            " · " +
            (t.stage === "done" && t.verdict && proof
              ? "Verified · " + proof.time
              : "Verification pending")
          );
        }),
        ...(!tasks.length ? ["No verification assigned."] : []),
      ];
    }),
  ];
}

export function inspectSection(
  s: Store,
  id: number,
  key: string,
  topic: string,
) {
  const row = s.db
    .prepare(
      "SELECT data FROM discovery_modules JOIN discovery_active USING(session,run) WHERE session=? AND key=?",
    )
    .get(id, key);
  if (!row) return "No saved observation for this section.";
  const { map, rules } = JSON.parse(String(row.data)) as Feature;
  const paths = sortedPaths(map);
  if (topic === "layout") {
    const screen = paths[0] ? describePath(map, paths[0]).end : map.screens[0];
    const lines = sketch(screen.layout);
    return lines.length
      ? [
          "Earlier layout · " + screen.title,
          ...lines,
          ...layoutLines(screen.layout).slice(1, 6),
        ].join("\n")
      : "I could not identify page regions on this screen.";
  }
  if (topic === "rules")
    return rules?.length
      ? [
          "Possible rules from discovery",
          ...rules.slice(0, 6).map((r) => r.text + " · " + r.source),
        ].join("\n")
      : "I found no clear field limits or code checks.";
  return paths.length
    ? paths
        .slice(0, 4)
        .map((p) => {
          const step = describePath(map, p);
          return (
            step.status +
            " · " +
            step.route.slice(0, 220) +
            "\n" +
            step.result.slice(0, 160)
          );
        })
        .join("\n")
    : "I did not observe a complete path.";
}
