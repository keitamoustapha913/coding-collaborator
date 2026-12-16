import { readFileSync } from "node:fs";
import { join } from "node:path";
import { content, files, hash, type Observation } from "./workspace.ts";
import type { Project } from "./graph.ts";

export function original(p: Project) {
  const raw = readFileSync(join(p.dir, "REPOSITORY.json"));
  if (p.inventoryHash && hash(raw) !== p.inventoryHash)
    throw Error("The approved inventory changed.");
  return {
    digest: hash(raw),
    entries: JSON.parse(raw.toString()).files as {
      path: string;
      digest: string | null;
    }[],
  };
}

export function bindInventory(p: Project) {
  if (!p.tasks.some((t) => t.tools?.includes("inventory"))) return;
  const { digest, entries } = original(p);
  if (entries.some((e) => !e.digest))
    throw Error(
      "Use a targeted check instead of inventory when the repository contains unindexed files.",
    );
  p.inventoryHash = digest;
}

export function audit(root: string, p: Project): Observation {
  if (!p.inventoryHash) throw Error("Missing approved inventory");
  const prior = new Map(original(p).entries.map((e) => [e.path, e.digest]));
  const allowed = new Set(p.tasks.flatMap((t) => t.writes));
  const changed: string[] = [];
  for (const path of files(root)) {
    const body = content(root, path);
    if (body === null) throw Error("Cannot inspect " + path);
    if (prior.get(path) !== hash(body)) changed.push(path);
    prior.delete(path);
  }
  changed.push(...prior.keys());
  const outside = changed.filter((path) => !allowed.has(path));
  return {
    ok: !outside.length,
    exit: outside.length ? 1 : 0,
    output: JSON.stringify({
      indexedTextChanges: changed.length,
      changed: changed.slice(0, 60),
      outsideApprovedWrites: outside.slice(0, 60),
      outsideCount: outside.length,
    }),
  };
}
