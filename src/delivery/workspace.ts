import type { Permission } from "./permissions.ts";
import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  lstatSync,
  readdirSync,
  mkdirSync,
  renameSync,
  rmSync,
  chmodSync,
} from "node:fs";
import { dirname, join, extname } from "node:path";

export const hash = (s: string | Buffer) =>
  createHash("sha256").update(s).digest("hex");
export type Edit = { path: string; before: string; after: string };
export const verificationScriptLimit = 32000;
export type Check = {
  bindings?: Record<string, string>;
  caseIds?: string[];
  runtime: "inventory" | "command" | "node" | "python" | "codex" | "manual";
  script: string;
  permissions?: Permission[];
};
export type JourneyStep = {
  scenario?: { name: string; depends: string[] };
  clicks: string[];
  output: string;
};
export type Observation = {
  captureExceeded?: true;
  launchFailure?: "missing-remount" | "scratch-probe";
  storage?: {
    newScratchSQLiteFiles: number;
    absentBeforeControllerCleanup: number;
  };
  caseProofs?: Record<string, string>;
  failedCases?: string[];
  comparisonsChecked?: number;
  reuse?: { stamp: string; commands: { index: number; owner: string }[] };
  invocation?: { cwd: "project root"; argv: string[] };
  scenarios?: import("./scenarios.ts").ScenarioResult[];
  combinedFailure?: boolean;
  journey?: JourneyStep[];
  ok: boolean;
  output: string;
  exit: number | null;
};
const excluded = new Set([
  "node_modules",
  "dist",
  "target",
  "build",
  "coverage",
  "__pycache__",
  "vendor",
]);
function valid(part: string) {
  return (
    !!part &&
    !part.startsWith(".") &&
    !excluded.has(part) &&
    !/[\\\x00-\x1f]/.test(part) &&
    !/(?:\.(?:pem|key|pfx|sqlite|db)|credentials\.json|secrets?\.\w+)$/i.test(
      part,
    )
  );
}
export function safePath(root: string, path: string) {
  let current = root;
  for (const part of path.split("/")) {
    if (!valid(part)) throw Error("Out of scope path: " + path);
    current = join(current, part);
    const st = lstatSync(current, { throwIfNoEntry: false });
    if (st?.isSymbolicLink()) throw Error("Cannot follow link: " + path);
  }
  return current;
}
export function files(root: string) {
  const paths: string[] = [];
  function walk(dir: string) {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      if (!valid(entry.name)) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      if (entry.isFile()) paths.push(path);
    }
  }
  walk("");
  return paths.sort();
}
export function content(root: string, path: string) {
  const file = safePath(root, path);
  if (!existsSync(file)) return null;
  const st = lstatSync(file);
  if (!st.isFile() || st.size > 512000)
    throw Error("Expected a text file under 512 KB: " + path);
  const bytes = readFileSync(file);
  if (bytes.includes(0)) throw Error("Binary file: " + path);
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
    bytes,
  );
}
export function packet(root: string, paths: string[], limit = 64000) {
  const entries = [];
  for (const path of new Set(paths)) {
    const value = content(root, path);
    if ((limit -= value?.length ?? 0) < 0)
      throw Error(
        "Source selection too large. Split this task or narrow its files.",
      );
    entries.push({ path, content: value });
  }
  return entries;
}
export function signature(
  root: string,
  paths: string[],
  proposed?: { path: string; content: string },
  capture?: Map<string, string | null>,
) {
  return hash(
    JSON.stringify(
      [...new Set(paths)].sort().map((p) => {
        const f = safePath(root, p);
        const stamp =
          proposed?.path === p
            ? hash(proposed.content)
            : existsSync(f)
              ? hash(readFileSync(f))
              : null;
        capture?.set(p, stamp);
        return [p, stamp];
      }),
    ),
  );
}
// Only emitted while validating the complete batch in memory, before
// creating backups or writing any files. No fuzzy matches are applied.
export class EditMatchError extends Error {}
export function applyEdits(
  root: string,
  allowed: string[],
  edits: Edit[],
  backup: string,
) {
  const changes = new Map<string, { original: string | null; next: string }>();
  for (const [index, { path, before, after }] of edits.entries()) {
    if (
      !allowed.includes(path) ||
      typeof before !== "string" ||
      typeof after !== "string" ||
      after.includes("\0")
    )
      throw Error("Unapproved edit: " + path);
    const previous = changes.get(path);
    const original = previous ? previous.original : content(root, path);
    const current = previous?.next ?? original ?? "";
    if (before === "") {
      if (current !== "")
        throw Error("Creating over an existing file: " + path);
    } else if (
      !current.includes(before) ||
      current.indexOf(before) !== current.lastIndexOf(before)
    )
      throw new EditMatchError(
        "Expected exactly one matching edit in " +
          path +
          " at replacement " +
          (index + 1) +
          (current.includes(before) ? " (ambiguous)" : " (no match)"),
      );
    changes.set(path, {
      original,
      next: before ? current.replace(before, () => after) : after,
    });
  }
  const changed = [...changes].filter(([, v]) => v.original !== v.next);
  if (!changed.length) return [];
  mkdirSync(backup, { recursive: true, mode: 0o700 });
  writeFileSync(join(backup, randomUUID() + ".json"), JSON.stringify(changed), {
    mode: 0o600,
    flag: "wx",
  });
  const temp: string[] = [];
  const applied: { file: string; original: string | null; next: string }[] = [];
  try {
    for (const [path, { next }] of changed) {
      const f = safePath(root, path);
      mkdirSync(dirname(f), { recursive: true });
      const tmp = join(dirname(f), ".deliberator-" + randomUUID());
      temp.push(tmp);
      writeFileSync(tmp, next, { flag: "wx" });
      if (existsSync(f)) chmodSync(tmp, lstatSync(f).mode & 0o777);
    }
    for (const [i, [path, { original }]] of changed.entries()) {
      if (content(root, path) !== original)
        throw Error("Changed during editing: " + path);
      const file = safePath(root, path);
      renameSync(temp[i], file);
      applied.push({ file, original, next: changed[i][1].next });
    }
  } catch (error) {
    for (const entry of applied.reverse()) {
      // Never undo a concurrent external change.
      if (readFileSync(entry.file, "utf8") !== entry.next) continue;
      if (entry.original === null) rmSync(entry.file);
      else writeFileSync(entry.file, entry.original);
    }
    throw error;
  } finally {
    for (const t of temp) rmSync(t, { force: true });
  }
  return changed.map(([p]) => p);
}

// Resolve common local imports without loading or running application code.
// Explicit plan reads remain authoritative for assets and dynamic dependencies.
export function imports(root: string, entries: string[]) {
  const seen = new Set(entries),
    todo = [...seen];
  while (todo.length) {
    const from = todo.pop()!;

    const filename = safePath(root, from);
    if (!existsSync(filename) || lstatSync(filename).size > 512000) continue;
    let body;
    try {
      body = content(root, from);
    } catch {
      continue;
    }
    if (!body) continue;
    for (const candidates of importCandidates(from, body)) {
      const next = candidates.find((c) =>
        lstatSync(safePath(root, c), { throwIfNoEntry: false })?.isFile(),
      );
      if (next && !seen.has(next)) {
        seen.add(next);
        todo.push(next);
      }
    }
  }
  return [...seen].filter((f) => !entries.includes(f));
}

export function importCandidates(from: string, body: string) {
  const groups: string[][] = [];
  const extensions = [
    extname(from),
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".mjs",
    ".cjs",
    ".py",
    ".json",
    ".css",
  ];
  const modules = [
    ...body.matchAll(
      /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\(\s*|@import\s*)["'](\.{1,2}\/[^"'\n]+)["']/g,
    ),
  ].map((m) => join(dirname(from), m[1]));
  if (/\.html?$/i.test(from)) {
    // Only local text dependencies. Never resolve external URLs or asset data.
    for (const [, ref] of body.matchAll(
      /<(?:script\b[^>]*?\ssrc|link\b[^>]*?\shref)\s*=\s*["']([^"'?#]+\.(?:[cm]?js|css))(?:[?#][^"']*)?["']/gi,
    )) {
      if (/^(?:[a-z]+:|\/\/)/i.test(ref)) continue;
      modules.push(
        ref.startsWith("/") ? ref.slice(1) : join(dirname(from), ref),
      );
    }
  }
  if (from.endsWith(".py")) {
    // Relative sibling modules can be listed together, including aliases.
    for (const [, list] of body.matchAll(
      /^[ \t]*from[ \t]+\.[ \t]+import[ \t]+(\([^)]{1,4096}\)|[^#\n]+)/gm,
    )) {
      for (const item of list
        .replace(/#[^\n]*/g, "")
        .replace(/[()]/g, "")
        .split(",")) {
        const name = item.trim().match(/^(\w+)(?:\s+as\s+\w+)?$/)?.[1];
        if (name) {
          const base = join(dirname(from), name);
          groups.push([base + ".py", join(base, "__init__.py")]);
        }
      }
    }
    for (const [, name] of body.matchAll(/^\s*(?:from|import)\s+([\w.]+)/gm)) {
      if (name.startsWith("..")) continue;
      const path = name.replace(/^\./, "").replaceAll(".", "/");
      modules.push(join(dirname(from), path), path);
    }
  }
  // Local literal file references work even when the language is unknown.
  for (const [, ref] of body.matchAll(
    /(?:^|[;\s])(?:#?include|require|load|source|import|use|from)\s*\(?\s*["']([.\w/-]{1,220})["']/gm,
  )) {
    if (ref.startsWith("/") || (!ref.startsWith(".") && !extname(ref)))
      continue;
    const local = join(dirname(from), ref);
    if (local !== from && local.split("/").every(valid)) groups.push([local]);
  }
  for (const [, name] of body.matchAll(/^\s*(?:pub\s+)?mod\s+(\w+)\s*;/gm)) {
    if (!extname(from)) continue;
    groups.push([
      join(dirname(from), name + extname(from)),
      join(dirname(from), name, "mod" + extname(from)),
    ]);
  }
  for (const mod of modules) {
    if (!mod.split("/").every(valid)) continue;
    const candidates = [
      mod,
      ...new Set(extensions.filter(Boolean).map((e) => mod + e)),
      ...extensions.map((e) => join(mod, "index" + e)),
      join(mod, "__init__.py"),
    ];
    if (mod.endsWith(".js")) candidates.push(mod.slice(0, -3) + ".ts");
    groups.push(candidates);
  }
  // Extension expansion can turn a valid module name into an excluded
  // filename. Discard those guesses before looking up any file on disk.
  return groups
    .map((group) => group.filter((path) => path.split("/").every(valid)))
    .filter((group) => group.length > 0);
}
