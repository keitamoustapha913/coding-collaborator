import { createRequire } from "node:module";
import type { Node, VariableDeclaration } from "typescript";
const require = createRequire(import.meta.url);

// Inspect only the generated program. Never load a tsconfig, filesystem
// imports, ambient declarations or plugins from the project under test.
export function scopeProblem(source: string, line: (n: number) => number) {
  if (
    source.length > 48000 ||
    !/(?:\.launch\s*\(|\bnew\s+Promise\s*\()/.test(source)
  )
    return;
  try {
    const ts: typeof import("typescript") = require("typescript");
    const name = "verification.js";
    const file = ts.createSourceFile(
      name,
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    );
    const program = ts.createProgram(
      [name],
      {
        allowJs: true,
        checkJs: true,
        noResolve: true,
        noLib: true,
        noEmit: true,
        types: [],
      },
      {
        getSourceFile: (n) => (n === name ? file : undefined),
        getDefaultLibFileName: () => "",
        writeFile: () => {},
        getCurrentDirectory: () => "",
        getDirectories: () => [],
        getCanonicalFileName: (n) => n,
        useCaseSensitiveFileNames: () => true,
        getNewLine: () => "\n",
        fileExists: (n) => n === name,
        readFile: () => undefined,
      },
    );
    const declarations = new Map<string, VariableDeclaration[]>();
    function collect(node: Node) {
      if (
        ts.isVariableDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.initializer
      ) {
        const id = node.name.text;
        declarations.set(id, [...(declarations.get(id) ?? []), node]);
      }
      ts.forEachChild(node, collect);
    }
    collect(file);
    const at = (pos: number) =>
      line(file.getLineAndCharacterOfPosition(pos).line + 1);
    for (const d of program.getSemanticDiagnostics(file)) {
      if (
        d.start === undefined ||
        !d.length ||
        ![2304, 2448, 2552].includes(d.code)
      )
        continue;
      const id = source.slice(d.start, d.start + d.length);
      const vars = declarations.get(id);
      if (!vars) continue;
      if (d.code === 2448) {
        const later = vars.find(
          (v) =>
            v.getStart() > d.start! &&
            /^new\s+Promise\s*\(/.test(v.initializer!.getText(file)),
        );
        if (later)
          return (
            "Line " +
            at(d.start) +
            ": " +
            id +
            " is used before its local promise declaration on line " +
            at(later.getStart()) +
            ". Give the promise a distinct name and update its references. Preserve the earlier binding and all assertions."
          );
      } else if (
        vars.length === 1 &&
        /\.launch\s*\(/.test(vars[0].initializer!.getText(file)) &&
        /^\s*\.\s*(newPage|newContext|contexts|close)\s*\(/.test(
          source.slice(d.start + d.length),
        ) &&
        !source.includes("globalThis")
      ) {
        return (
          "Line " +
          at(d.start) +
          ": " +
          id +
          " is out of scope. The browser is local to the launch block on line " +
          at(vars[0].getStart()) +
          ". Pass it into the helper or declare the binding in shared scope and assign at launch. Preserve cleanup and assertions."
        );
      }
    }
  } catch {
    // TypeScript is a development dependency. Runtime checks remain authoritative.
  }
}
