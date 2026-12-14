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
};
export type Area = {
  key: string;
  name: string;
  example: string;
  clues: string[];
};
function example(map: JourneyMap) {
  const path = map.paths
    .slice()
    .sort((a, b) => b.steps.length - a.steps.length)[0];
  const titles = new Map(map.screens.map((s) => [s.id, s.title]));
  return (
    path?.steps
      .map((v, i) => (i % 2 ? "[" + v + "]" : titles.get(v)))
      .join(" → ")
      .slice(0, 170) || "No path confirmed"
  );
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
      const { stamp, resolved, links } = index(map);
      const record: Feature = {
        key,
        name,
        map,
        scale,
        entry,
        stamp,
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
        example:
          (cached ? "Saved · " : "") +
          (map.limits.length ? "Partial · " : "") +
          example(map),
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
  return records.map((f) => {
    const current = index(f.map);
    const decisions = notes.filter((n) => answers.get(n.source) === f.key);
    const stale = current.stamp !== f.stamp;
    const open = [...f.map.limits];
    if (stale)
      open.push("Source changed. Explore again before relying on this path.");
    if (!decisions.some((n) => n.kind === "requirement"))
      open.push("What should change?");
    if (!decisions.some((n) => n.kind === "constraint"))
      open.push("What must keep working?");
    return {
      name: f.name,
      path: example(f.map),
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
  const sections = [];
  let remaining = 2400;
  for (const f of memory
    .slice()
    .sort((a, b) => Number(!!b.notes.length) - Number(!!a.notes.length))) {
    const row = {
      ...f,
      path: f.stale ? undefined : f.path,
      clues: f.clues.slice(0, 5),
    };
    const length = JSON.stringify(row).length;
    if (length > remaining) continue;
    remaining -= length;
    sections.push(row);
  }
  return {
    unverifiedDiscovery: sections,
    omitted: memory.length - sections.length,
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
