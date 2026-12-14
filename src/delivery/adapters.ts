import { basename, extname } from "node:path";
import { guardClues } from "../rule-clues.ts";
import { hash, importCandidates } from "./workspace.ts";

export type Surface =
  | "browser"
  | "command"
  | "service"
  | "library"
  | "desktop"
  | "pipeline"
  | "text";
export type Signal = { surface: Surface; reason: string };
export type Adapter = {
  id: string;
  analyze: (path: string, body: string) => Partial<Findings> | undefined;
};
export type Findings = {
  signals: Signal[];
  commands: string[];
  symbols: string[];
  routes: string[];
  requests: string[];
  groups: string[][];
  examples: string[];
};
export type Facts = Findings & {
  adapters: string[];
  guards: ReturnType<typeof guardClues>;
  bindings: { key: string; handler: string }[];
  kind: string;
};
function base(path: string, body: string): Facts {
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
  const bindings = Array.from(
    body.matchAll(
      /<(?:button|a|summary)\b[^>]{0,500}?\bonclick\s*=\s*["'{]\s*([\w$.]+)[^>]{0,300}>([^<>]{1,80})</gi,
    ),
    (m) => ({ key: hash(m[2].trim().replace(/\s+/g, " ")), handler: m[1] }),
  );
  return {
    signals: [],
    commands: [],
    adapters: [],
    examples: [],
    guards: kind === "test" ? [] : guardClues(path, body),
    bindings,
    kind,
    symbols,
    routes,
    requests,
    groups: importCandidates(path, body),
  };
}

// These are trusted, application-side analyzers. Nothing is imported from
// the inspected workspace. File names are hints, never commands to execute.
const toolchains: Record<string, string> = {
  "cargo.toml": "cargo",
  "go.mod": "go",
  "package.json": "npm",
  "pyproject.toml": "python3",
  "pom.xml": "mvn",
  "build.gradle": "gradle",
  makefile: "make",
  gemfile: "bundle",
  "composer.json": "composer",
  "mix.exs": "mix",
  "pubspec.yaml": "dart",
  dockerfile: "docker",
  "compose.yaml": "docker",
  "docker-compose.yml": "docker",
  "cmakelists.txt": "cmake",
  "build.zig": "zig",
};
const manifests: Adapter = {
  id: "build-1",
  analyze(path, body) {
    const file = basename(path).toLowerCase();
    const tool = Object.hasOwn(toolchains, file) ? toolchains[file] : undefined;
    const commands = tool ? [tool] : [];
    const signals: Signal[] = [];
    if (/\.([cf]sproj|vbproj)$/.test(file)) commands.push("dotnet");
    if (file === "package.json") {
      try {
        const pkg = JSON.parse(body);
        if (pkg.bin)
          signals.push({ surface: "command", reason: "declared executable" });
        if (pkg.exports || pkg.types)
          signals.push({
            surface: "library",
            reason: "declared public exports",
          });
        if (pkg.dependencies?.electron || pkg.devDependencies?.electron)
          signals.push({
            surface: "desktop",
            reason: "desktop runtime dependency",
          });
      } catch {}
    }
    if (/^(?:docker-)?compose\.ya?ml$/.test(file) && /^services:/m.test(body))
      commands.push("docker");
    if (commands.length || signals.length) return { commands, signals };
  },
};
const interfaces: Adapter = {
  id: "interaction-2",
  analyze(path, body) {
    const signals: Signal[] = [],
      commands: string[] = [],
      examples: string[] = [];
    const ext = extname(path).toLowerCase();
    const interpreter = body.match(
      /^#!\s*(?:[\w/.-]*\/)?(?:env\s+)?([\w.+-]+)(?:\s|$)/,
    )?.[1];
    if (interpreter) commands.push(interpreter);
    if (
      /\b(?:process\.argv|os\.Args|argparse|sys\.argv|std::env::args|OptionParser|parse_args|ArgumentParser|getopts)\b|@ARGV\b|\$[@#1]|^\s*(?:#\s*)?usage:\s+\S/im.test(
        body,
      )
    )
      signals.push({
        surface: "command",
        reason: "arguments or usage declaration",
      });
    if (
      (/\.html?$/.test(ext) &&
        /<(?:html|main|body|h1|button|form|nav|a\s)\b/i.test(body)) ||
      /\b(?:document\.(?:querySelector|getElementById)|createRoot\(document\.)/.test(
        body,
      )
    )
      signals.push({
        surface: "browser",
        reason: "rendered markup or browser APIs",
      });
    if (
      /\b(?:QApplication|NSApplication|GtkApplication|BrowserWindow|tkinter|wxApp)\b/.test(
        body,
      )
    )
      signals.push({ surface: "desktop", reason: "desktop window API" });
    if (
      /\b(?:process\.stdin|sys\.stdin|os\.Stdin|STDIN|readLine\(\)|std::io::stdin)\b/.test(
        body,
      )
    )
      signals.push({ surface: "pipeline", reason: "standard input" });
    if (
      /^(?:\s*pub fn |\s*public (?:class|interface|static)|\s*export (?:function|class|const|type|interface)|__all__\s*=)/m.test(
        body,
      )
    )
      signals.push({ surface: "library", reason: "exported interface" });
    for (const m of body.matchAll(/(?:^|\s)(--[a-z][a-z-]{1,28})\b/gim)) {
      if (!/pass|secret|token|key|auth/i.test(m[1])) examples.push(m[1]);
      if (examples.length === 4) break;
    }
    if (interpreter && !signals.length)
      signals.push({ surface: "command", reason: "interpreter declaration" });
    if (interpreter || signals.length || examples.length)
      return { commands, signals, examples };
  },
};
const endpoints: Adapter = {
  id: "routes-1",
  analyze(_path, body) {
    const routes = Array.from(
      body.matchAll(
        /@\w+\.(?:get|put|post|patch|delete|route)\(\s*["'](\/[\w/.:{}-]{0,120})["']|\b(?:HandleFunc|Handle)\(\s*["'](\/[\w/.:{}-]{0,120})["']/g,
      ),
      (m) => m[1] ?? m[2],
    );
    const requests = Array.from(
      body.matchAll(
        /\b(?:requests|http|client)\.(?:get|post|patch|delete|put)\(\s*["'](\/[\w/.:{}-]{0,120})["']/gi,
      ),
      (m) => m[1],
    );
    if (routes.length || requests.length) return { routes, requests };
  },
};
const declarations: Adapter = {
  id: "symbols-1",
  analyze(_path, body) {
    const symbols = Array.from(
      body.matchAll(
        /^\s*(?:(?:public|pub|static|private|export|async)\s+)*(?:fn|func|fun|module|struct|trait|procedure|sub|enum|record)\s+([A-Za-z_]\w{0,79})/gim,
      ),
      (m) => m[1],
    );
    if (symbols.length) return { symbols };
  },
};
export const adapters: readonly Adapter[] = [
  manifests,
  interfaces,
  endpoints,
  declarations,
];

export function analyze(
  path: string,
  body: string,
  extensions: readonly Adapter[],
) {
  const facts = base(path, body);
  for (const adapter of extensions) {
    const result = adapter.analyze(path, body);
    if (!result) continue;
    facts.adapters.push(adapter.id);
    for (const key of [
      "commands",
      "symbols",
      "requests",
      "routes",
      "examples",
    ] as const)
      facts[key] = [...new Set([...facts[key], ...(result[key] ?? [])])];
    facts.signals.push(...(result.signals ?? []));
    facts.groups.push(...(result.groups ?? []));
  }
  if (facts.routes.length)
    facts.signals.push({ surface: "service", reason: "route declaration" });
  facts.symbols = facts.symbols.slice(0, 40);
  facts.commands = facts.commands.filter((c) => /^[\w][\w.+-]{0,48}$/.test(c));
  return facts;
}
