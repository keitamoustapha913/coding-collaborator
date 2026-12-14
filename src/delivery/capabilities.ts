import type { Facts, Surface } from "./adapters.ts";
import { accessSync, constants, statSync } from "node:fs";
import { delimiter, join } from "node:path";
export function executable(name: string, root?: string) {
  const paths = (process.env.PATH ?? "").split(delimiter).filter(Boolean);
  if (root) paths.unshift(join(root, "node_modules", ".bin"));
  for (const path of paths) {
    const file = join(path, name);
    try {
      accessSync(file, constants.X_OK);
      if (statSync(file).isFile()) return file;
    } catch {}
  }
}

type Component = Omit<Facts, "groups"> & {
  path: string;
  imports: string[];
  digest: string | null;
};
export const examples: Record<Surface, string> = {
  command:
    "Which command or input should still produce the same output and exit status?",
  service:
    "Which request should still give the same response and side effects?",
  library: "Which public call should keep the same result or error?",
  pipeline: "What input should still produce the same output or file?",
  desktop: "Which window action and visible result should stay the same?",
  browser: "What should a person still be able to do and see in the browser?",
  text: "What input or action should keep working, and what result would prove it?",
};
const intent: Record<Surface, RegExp> = {
  command: /\b(cli|terminal|command.line|console)\b/i,
  service: /\b(api|server|endpoint|backend|service)\b/i,
  library: /\b(sdk|library|package)\b/i,
  pipeline: /\b(pipeline|transform|batch|stdin)\b/i,
  desktop: /\b(desktop|native window)\b/i,
  browser: /\b(web|website|browser|frontend|webpage)\b/i,
  text: /$^/,
};
export function capabilities(root: string, ordered: Component[], goal: string) {
  const surfaces = new Map<
    Surface,
    { surface: Surface; file: string; reason: string }
  >();
  const tools = new Set<string>();
  for (const file of ordered) {
    for (const cmd of file.commands) tools.add(cmd);
    if (file.kind === "test") continue;
    for (const signal of file.signals)
      if (!surfaces.has(signal.surface))
        surfaces.set(signal.surface, { ...signal, file: file.path });
  }
  const priority = (s: Surface) =>
    (intent[s].test(goal) ? 20 : 0) +
    (s === "library" ? 0 : s === "browser" ? 3 : 2);
  const interfaces = [...surfaces.values()].sort(
    (a, b) => priority(b.surface) - priority(a.surface),
  );
  const primary = interfaces[0]?.surface ?? "text";
  const commands = [...tools].slice(0, 24).map((name) => ({
    tool: "cmd:" + name,
    available: !!executable(name, root),
  }));
  return { primary, interfaces, commands, question: examples[primary] };
}

// Static relationships remain hypotheses. Approved task associations are
// explicit and carry their own provenance, independent of file conventions.
export function applicationGraph(
  files: Component[],
  tasks: {
    id: string;
    requirement: string;
    reads: string[];
    writes: string[];
    tools?: string[];
    depends: string[];
  }[],
  handlers: Map<string, Set<string>>,
  outcomes: { id: string; notes: number[]; messages: number[] }[] = [],
) {
  const nodes = new Map<string, { id: string; kind: string }>();
  const edges: { from: string; relation: string; to: string; basis: string }[] =
    [];
  const node = (kind: string, key: string) => {
    const id = kind + ":" + key;
    nodes.set(id, { id, kind });
    return id;
  };
  function link(
    from: string,
    relation: string,
    to: string,
    basis = "static clue",
  ) {
    edges.push({ from, relation, to, basis });
  }
  for (const f of files) {
    const id = node("file", f.path);
    for (const path of f.imports)
      link(id, f.kind === "test" ? "may test" : "imports", node("file", path));
    for (const signal of f.signals)
      link(id, "suggests", node("interface", signal.surface));
    for (const cmd of f.commands)
      link(id, "may use", node("tool", "cmd:" + cmd));
    for (const route of f.routes)
      link(node("endpoint", route), "handled by", id);
    for (const url of f.requests)
      link(
        id,
        "requests",
        node("endpoint", url),
        handlers.has(url) ? "literal match" : "unresolved",
      );
    for (const rule of f.guards)
      link(id, "may enforce", node("rule", rule.source + " " + rule.text));
  }
  for (const item of outcomes) {
    const outcome = node("outcome", item.id);
    for (const id of item.notes)
      link(outcome, "cites", node("note", String(id)), "reviewed documents");
    for (const id of item.messages)
      link(
        outcome,
        "traces to",
        node("message", String(id)),
        "reviewed documents",
      );
  }
  for (const t of tasks) {
    const id = node("task", t.id);
    link(id, "addresses", node("outcome", t.requirement), "plan");
    for (const f of t.reads) link(id, "reads", node("file", f), "plan");
    for (const f of t.writes) link(id, "changes", node("file", f), "plan");
    for (const dep of t.depends)
      link(id, "depends on", node("task", dep), "plan");
    for (const tool of t.tools ?? [])
      link(id, "checks with", node("tool", tool), "plan");
  }
  return { nodes: [...nodes.values()], edges };
}
