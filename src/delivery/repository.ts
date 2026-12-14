import { join, dirname } from "node:path";
import { writeFileSync } from "node:fs";
import type { Store } from "../store.ts";
import { content, hash, importCandidates } from "./workspace.ts";

type Facts = {
  requests: string[];
  groups: string[][];
  symbols: string[];
  routes: string[];
  kind: string;
};
const words = (s: string) =>
  s
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .match(/[\p{L}\d]{3,}/gu) ?? [];
function parse(path: string, body: string): Facts {
  const kind = /(^|[/.])(tests?|spec|__tests__)([/.]|$)/i.test(path)
    ? "test"
    : /\.(sql|prisma)$|\b(models|migrations|schema)\b/i.test(path)
      ? "data"
      : /\.(tsx|jsx|html?|vue|svelte|css)$|\b(pages|components|views)\b/i.test(
            path,
          )
        ? "ui"
        : /\b(routes?|api|controllers?|server)\b/i.test(path)
          ? "server"
          : "source";
  const symbols = [
    ...body.matchAll(
      /^\s*(?:export\s+(?:default\s+)?)?(?:async\s+)?(?:class|function|def|interface|type|const|model|CREATE TABLE)\s+(\w+)/gim,
    ),
  ]
    .slice(0, 40)
    .map((m) => m[1]);
  const routes = [
    ...body.matchAll(
      /(?:\b(?:app|router)\.(?:get|post|put|delete|patch)\(|\bpath\s*[:=])\s*["'](\/[\w/.:{}-]{0,120})["']/gi,
    ),
  ].map((m) => m[1]);
  const requests = [
    ...new Set(
      Array.from(
        body.matchAll(
          /\b(?:fetch|axios\.(?:get|post|put|delete|patch))\(\s*["'](\/[\w/.:{}-]{0,120})["'?]/gi,
        ),
        (m) => m[1],
      ),
    ),
  ];
  return {
    kind,
    symbols,
    routes,
    requests,
    groups: importCandidates(path, body),
  };
}
export function repository(s: Store, inventory: string[], goal: string) {
  const db = s.db;
  db.exec(
    "CREATE TABLE IF NOT EXISTS repo_facts_v2(project TEXT,path TEXT,digest TEXT,facts TEXT,PRIMARY KEY(project,path))",
  );
  const old = new Map(
    db
      .prepare("SELECT path,digest,facts FROM repo_facts_v2 WHERE project=?")
      .all(s.project)
      .map((r) => [String(r.path), r]),
  );
  const put = db.prepare(
    "INSERT OR REPLACE INTO repo_facts_v2 VALUES(?,?,?,?)",
  );
  const remove = db.prepare(
    "DELETE FROM repo_facts_v2 WHERE project=? AND path=?",
  );
  const paths = new Set(inventory),
    consumers = new Map<string, string[]>(),
    terms = new Set(words(goal));
  const updates: [string, string, string][] = [];
  let parsed = 0;
  const nodes = inventory.map((path) => {
    let body: string | null = null;
    if (
      /\.(?:[cm]?[jt]sx?|py|css|html?|vue|svelte|sql|prisma|go|rs|java|rb|php)$|(^|\/)package\.json$/i.test(
        path,
      )
    )
      try {
        body = content(s.project, path);
      } catch {
        /* list unsupported files without their contents */
      }
    const digest = body === null ? null : hash(body);
    const cached = old.get(path);
    let facts: Facts = {
      kind: "unindexed",
      groups: [],
      requests: [],
      routes: [],
      symbols: [],
    };
    if (body !== null && digest) {
      if (cached?.digest === digest) facts = JSON.parse(String(cached.facts));
      else {
        facts = parse(path, body);
        parsed++;
        updates.push([path, digest, JSON.stringify(facts)]);
      }
      old.delete(path);
    }
    const { groups, ...meta } = facts;
    const imports = [
      ...new Set(groups.flatMap((g) => g.find((f) => paths.has(f)) ?? [])),
    ];
    for (const f of imports) {
      if (!consumers.has(f)) consumers.set(f, []);
      consumers.get(f)!.push(path);
    }
    return { path, digest, ...meta, imports };
  });
  if (updates.length || old.size) {
    db.exec("SAVEPOINT repo_index");
    try {
      for (const row of updates) put.run(s.project, ...row);
      for (const path of old.keys()) remove.run(s.project, path);
    } catch (error) {
      db.exec("ROLLBACK TO repo_index");
      throw error;
    } finally {
      db.exec("RELEASE repo_index");
    }
  }
  const handlers = new Map<string, Set<string>>();
  for (const n of nodes)
    for (const route of n.routes) {
      if (!handlers.has(route)) handlers.set(route, new Set());
      handlers.get(route)!.add(n.path);
    }
  const apiLinks = new Map<string, string[]>(),
    clients = new Map<string, string[]>();
  for (const n of nodes)
    for (const url of n.requests)
      for (const target of handlers.get(url) ?? []) {
        if (!apiLinks.has(n.path)) apiLinks.set(n.path, []);
        if (!clients.has(target)) clients.set(target, []);
        apiLinks.get(n.path)!.push(target);
        clients.get(target)!.push(n.path);
      }
  const api = (path: string, limit?: number) => ({
    possibleHandlers: apiLinks.get(path)?.slice(0, limit),
    possibleClients: clients.get(path)?.slice(0, limit),
  });
  const fingerprint = hash(
    JSON.stringify(nodes.map((n) => [n.path, n.digest])),
  );
  const indexed = nodes.filter((n) => n.digest);
  const byPath = new Map(nodes.map((n) => [n.path, n]));
  const ranking = indexed
    .map((n) => {
      const hits = (v: string) =>
        [...new Set(words(v))].filter((w) => terms.has(w)).length;
      return {
        path: n.path,
        score:
          8 * hits(n.path) +
          2 * hits([...n.symbols, ...n.routes].join(" ")) +
          Number(/(^|\/)(index|main|app|package|server)\./i.test(n.path)) * 5 +
          Math.min(3, consumers.get(n.path)?.length ?? 0),
      };
    })
    .sort((a, b) => b.score - a.score)
    .map((n) => n.path);
  function impact(selected: string[]) {
    const seen = new Set(selected),
      queue = [...seen];
    const tests: string[] = [];
    for (let i = 0; i < queue.length; i++) {
      const path = queue[i];
      for (const next of [
        ...(consumers.get(path) ?? []),
        ...(clients.get(path) ?? []),
      ]) {
        if (seen.has(next)) continue;
        queue.push(next);
        seen.add(next);
        if (byPath.get(next)?.kind === "test") tests.push(next);
      }
    }
    return {
      possibleDependents: queue.length - selected.length,
      examples: queue.slice(selected.length, selected.length + 5),
      relatedTests: tests.slice(0, 5),
    };
  }
  function focus(selected: string[] = []) {
    const links = [];
    let budget = 5000;
    for (const path of new Set([...selected, ...ranking])) {
      const node = byPath.get(path);
      if (!node?.digest) continue;
      const used = consumers.get(path) ?? [];
      const row = {
        path,
        ...api(path, 4),
        kind: node.kind,
        imports: node.imports.slice(0, 5),
        usedBy: used.slice(0, 5),
        totalConsumers: used.length,
        routes: node.routes.slice(0, 4),
        symbols: node.symbols.slice(0, 6),
      };
      const size = JSON.stringify(row).length;
      if (size > budget) continue;
      links.push(row);
      budget -= size;
      if (budget < 120) break;
    }
    return {
      fingerprint,
      files: nodes.length,
      indexed: indexed.length,
      links,
      scope:
        "Selected static hints only. Trace shared callers and tests, including dynamic links. Preserve existing behavior unless approved exchanges explicitly change it. Report ambiguities before editing.",
    };
  }
  const shortlist: string[] = [];
  let budget = 7000;
  for (const path of ranking) {
    if (path.length + 3 > budget) continue;
    shortlist.push(path);
    budget -= path.length + 3;
    if (budget < 6) break;
  }
  return {
    parsed,
    fingerprint,
    shortlist,
    focus,
    impact,
    overview() {
      const counts: Record<string, number> = {};
      const routes = new Set<string>();
      for (const node of indexed) {
        counts[node.kind] = (counts[node.kind] ?? 0) + 1;
        for (const route of node.routes) routes.add(route);
      }
      const tests = ranking
        .filter((path) => byPath.get(path)?.kind === "test")
        .slice(0, 4);
      const client = ranking.find((path) => apiLinks.has(path));
      const connection = client
        ? [client, apiLinks.get(client)![0]]
        : undefined;
      return {
        counts,
        tests,
        connection,
        routes: [...routes].slice(0, 4),
        totalRoutes: routes.size,
        areas: ranking
          .filter(
            (path) =>
              byPath.get(path)?.kind !== "test" &&
              !path.endsWith("package.json"),
          )
          .slice(0, 3),
      };
    },
    save(dir: string) {
      const modules = new Map<string, number>();
      for (const n of indexed) {
        const key = dirname(n.path);
        modules.set(key, (modules.get(key) ?? 0) + 1);
      }
      writeFileSync(
        join(dir, "REPOSITORY.json"),
        JSON.stringify(
          {
            fingerprint,
            modules: Object.fromEntries(modules),
            files: nodes.map((n) => ({
              ...n,
              ...api(n.path),
              usedBy: consumers.get(n.path) ?? [],
            })),
          },
          null,
          2,
        ),
        { mode: 0o600 },
      );
    },
  };
}
