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
  const mandatory = p.tasks.some((t) => t.tools?.includes("inventory"));
  if (!mandatory && !p.tasks.some((t) => t.localJourney)) return;
  const { digest, entries } = original(p);
  if (!mandatory && (entries.length > 120 || entries.some((e) => !e.digest)))
    return;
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

// A controller reading is allowed only for a complete, approved inventory,
// never for arbitrary browser observations or a subset of runtime values.
export function inventoryReading(root: string, p: Project) {
  if (!p.inventoryHash) return;
  const { entries, digest } = original(p);
  if (
    !entries.length ||
    entries.some((e) => !e.digest || !/^[0-9a-f]{64}$/.test(e.digest))
  )
    return;
  const checked = audit(root, p);
  if (!checked.ok || JSON.parse(checked.output).indexedTextChanges !== 0)
    throw Error("Files changed since the approved inventory.");
  // Use the same hex representation as the post-edit audit. Full columns
  // already live in the signed-off inventory, even for large repositories.
  const ref = { inventorySHA256: digest, count: entries.length };
  if (entries.length <= 46) {
    const sorted = entries
      .slice()
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    const inline = JSON.stringify({
      indexedPaths: sorted.map((e) => e.path),
      sourceHashes: sorted.map((e) => e.digest),
    });
    if (inline.length <= 3200) return inline;
  }
  return JSON.stringify({
    indexedPaths: { ...ref, column: "files[].path" },
    sourceHashes: { ...ref, column: "files[].digest", encoding: "sha256-hex" },
  });
}
