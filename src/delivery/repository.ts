import { analyze, adapters, type Adapter, type Facts } from "./adapters.ts";
import { capabilities, applicationGraph } from "./capabilities.ts";
import type { JourneyMap } from "../journeys.ts";
import { join, dirname } from "node:path";
import { writeFileSync } from "node:fs";
import type { Store } from "../store.ts";
import { content, hash } from "./workspace.ts";

const words = (s: string) =>
  s
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .match(/[\p{L}\d]{3,}/gu) ?? [];
export function repository(
  s: Store,
  inventory: string[],
  goal: string,
  extensions: readonly Adapter[] = adapters,
) {
  const version = hash(
    JSON.stringify(["relative-imports-v2", ...extensions.map((a) => a.id)]),
  );
  const db = s.db;
  db.exec(
    "CREATE TABLE IF NOT EXISTS repo_facts_v5(project TEXT,path TEXT,digest TEXT,facts TEXT,PRIMARY KEY(project,path))",
  );
  const old = new Map(
    db
      .prepare("SELECT path,digest,facts FROM repo_facts_v5 WHERE project=?")
      .all(s.project)
      .map((r) => [String(r.path), r]),
  );
  const put = db.prepare(
    "INSERT OR REPLACE INTO repo_facts_v5 VALUES(?,?,?,?)",
  );
  const remove = db.prepare(
    "DELETE FROM repo_facts_v5 WHERE project=? AND path=?",
  );
  const paths = new Set(inventory),
    consumers = new Map<string, string[]>(),
    terms = new Set(words(goal));
  const updates: [string, string, string][] = [];
  let parsed = 0;
  const nodes = inventory.map((path) => {
    let body: string | null = null;
    try {
      body = content(s.project, path);
    } catch {
      /* list unsupported files without their contents */
    }
    const digest = body === null ? null : hash(body);
    const cached = old.get(path);
    let facts: Facts = {
      kind: "unindexed",
      signals: [],
      commands: [],
      examples: [],
      adapters: [],
      guards: [],
      bindings: [],
      groups: [],
      requests: [],
      routes: [],
      symbols: [],
    };
    if (body !== null && digest) {
      if (cached?.digest === version + digest)
        facts = JSON.parse(String(cached.facts));
      else {
        facts = analyze(path, body, extensions);
        parsed++;
        updates.push([path, version + digest, JSON.stringify(facts)]);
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
    JSON.stringify([version, nodes.map((n) => [n.path, n.digest])]),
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
  const profile = capabilities(
    s.project,
    ranking.map((f) => byPath.get(f)!),
    goal,
  );
  const graph = (
    tasks: Parameters<typeof applicationGraph>[1] = [],
    outcomes: Parameters<typeof applicationGraph>[3] = [],
  ) => applicationGraph(nodes, tasks, handlers, outcomes);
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
    const capabilities = {
      primary: profile.primary,
      interfaces: profile.interfaces.map((i) => i.surface),
      tools: profile.commands.slice(0, 8),
    };
    let budget = 4920 - JSON.stringify(capabilities).length;
    const related = selected.flatMap((path) =>
      [
        ...(byPath.get(path)?.imports ?? []),
        ...(apiLinks.get(path) ?? []),
        ...(clients.get(path) ?? []),
        ...(consumers.get(path) ?? []),
      ].slice(0, 6),
    );
    for (const path of new Set([
      ...selected,
      ...related,
      ...profile.interfaces.map((i) => i.file),
      ...ranking,
    ])) {
      const node = byPath.get(path);
      if (!node?.digest) continue;
      const used = consumers.get(path) ?? [];
      const row = {
        path,
        ...api(path, 4),
        kind: node.kind,
        interfaces: node.signals.length
          ? node.signals.map((s) => s.surface)
          : undefined,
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
      capabilities,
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
  // Only compare digests with indexed paths. A browser label or address
  // cannot cause a new file to be opened.
  function featureIndex(entry?: string) {
    const locations = new Map<string, string[]>(),
      controls = new Map<string, { path: string; handler: string }[]>();
    const base = entry ? dirname(entry) : ".";
    const locate = (url: string, path: string) => {
      const key = hash(url);
      if (!locations.has(key)) locations.set(key, []);
      locations.get(key)!.push(path);
    };
    for (const n of indexed) {
      if (n.kind === "test") continue;
      if (n.path === entry) locate("/", n.path);
      if (base === "." || n.path.startsWith(base + "/"))
        locate(
          "/" + (base === "." ? n.path : n.path.slice(base.length + 1)),
          n.path,
        );
      for (const route of n.routes) locate(route, n.path);
      for (const b of n.bindings) {
        if (!controls.has(b.key)) controls.set(b.key, []);
        controls.get(b.key)!.push({ path: n.path, handler: b.handler });
      }
    }
    return (map: JourneyMap) => {
      const links = new Set<string>(),
        roots = new Set<string>();
      let resolved = true;
      for (const screen of map.screens) {
        const found = locations.get(screen.locationKey ?? "") ?? [];
        if (!found.length) resolved = false;
        for (const path of found) {
          roots.add(path);
          links.add(screen.title + " → " + path);
        }
        for (const control of screen.controls) {
          const label = control.replace(/ \((?:open|true|false)\)$/, "");
          for (const b of controls.get(hash(label)) ?? []) {
            if (
              found.some((f) => f.endsWith(".html")) &&
              b.path.endsWith(".html") &&
              !found.includes(b.path)
            )
              continue;
            roots.add(b.path);
            links.add(label + " → " + b.path + " → " + b.handler);
          }
        }
      }
      const rules = new Map<string, Facts["guards"][number]>();
      for (const screen of map.screens)
        for (const text of screen.fieldRules ?? [])
          rules.set(text, { text, source: screen.title + " (field settings)" });
      const paths = new Set(roots);
      for (const path of paths) {
        const n = byPath.get(path)!;
        if (!n.digest) resolved = false;
        for (const guard of n.guards)
          if (!rules.has(guard.text)) rules.set(guard.text, guard);
        for (const next of n.imports) {
          paths.add(next);
          links.add(
            path +
              " → " +
              next +
              (byPath.get(next)?.kind === "data" ? " (data)" : ""),
          );
        }
        for (const url of n.requests) {
          const targets = handlers.get(url);
          if (!targets) links.add(path + " → " + url + " → unknown");
          for (const next of targets ?? []) {
            paths.add(next);
            links.add(path + " → " + url + " → " + next);
          }
        }
        for (const symbol of n.symbols.filter((v) =>
          /^(?:validat|can[A-Z]|allow|check|calculat|is[A-Z]|enforce|require)/.test(
            v,
          ),
        ))
          links.add(path + " → " + symbol + " (possible rule)");
      }
      const files = [...paths].sort();
      return {
        rules: [...rules.values()],
        links: [...links],
        files,
        resolved,
        stamp: resolved
          ? hash(JSON.stringify(files.map((p) => [p, byPath.get(p)?.digest])))
          : fingerprint,
      };
    };
  }
  return {
    profile,
    graph,
    linkedInputs(entries: string[], allowed: Set<string>) {
      const paths = new Set(entries);
      const added: string[] = [];
      for (const path of paths) {
        for (const next of byPath.get(path)?.imports ?? []) {
          if (
            paths.has(next) ||
            !allowed.has(next) ||
            !byPath.get(next)?.digest
          )
            continue;
          paths.add(next);
          added.push(next);
        }
      }
      return added;
    },
    featureIndex,
    samples: ranking
      .filter(
        (path) =>
          path.length < 160 &&
          !/secret|credential|password|token|private|\.lock$|(?:^|\/)env\b/i.test(
            path,
          ),
      )
      .slice(0, 3)
      .map((path) => ({ path, digest: byPath.get(path)!.digest! })),
    landmarks: profile.interfaces.map((i) => {
      const f = byPath.get(i.file)!;
      return {
        ...i,
        next: [...f.imports, ...(apiLinks.get(i.file) ?? [])].slice(0, 2),
        examples: [...f.examples, ...f.routes, ...f.symbols].slice(0, 3),
      };
    }),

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
      const sources = ranking.filter(
        (path) =>
          byPath.get(path)?.kind !== "test" && !path.endsWith("package.json"),
      );
      return {
        counts,
        tests,
        connection,
        routes: [...routes].slice(0, 4),
        totalRoutes: routes.size,
        areas: (sources.length ? sources : ranking).slice(0, 3),
      };
    },
    save(
      dir: string,
      tasks: Parameters<typeof applicationGraph>[1] = [],
      outcomes: Parameters<typeof applicationGraph>[3] = [],
    ) {
      writeFileSync(
        join(dir, "APPLICATION.json"),
        JSON.stringify({ fingerprint, profile, ...graph(tasks, outcomes) }),
        { mode: 0o600 },
      );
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
