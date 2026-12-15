import { Script } from "node:vm";
import { execute } from "./environment.ts";
import type { Check } from "./workspace.ts";
import type { Task, Project } from "./graph.ts";
import { patchProcedure, unchangedScript } from "./procedures.ts";
import type { Agent } from "./agents.ts";

// Parse generated code without loading application modules. Python syntax
// is checked by the approved interpreter through the same Codex workspace.
export async function scriptProblem(
  root: string,
  check: Check,
  t: Task,
  signal: AbortSignal,
) {
  if (check.runtime !== "python" && check.runtime !== "node") return;
  // Generated browser helpers may be embedded in a Python runner. A
  // count() snapshot does not wait for the locator to appear.
  const earlyCount =
    /assert\.(?:strictEqual|equal)\(\s*await\s+([^;\n]+?)\.count\(\)\s*,\s*1\s*\)\s*;?\s*await\s+\1\.[^;\n]*?waitFor\(/.exec(
      check.script,
    );
  if (earlyCount)
    return "A positive locator count is asserted before its readiness wait. Wait for the loaded target first, then keep the exact count assertion.";
  if (check.runtime === "node") {
    if (/^\s*import\s*(?:["'{*]|[\w$]+\s*(?:,|from\b))/m.test(check.script))
      return;
    try {
      new Script(check.script);
    } catch (e) {
      return String(e).slice(0, 240);
    }
  }
  if (check.runtime !== "python") return;
  const script = `import ast
source=${JSON.stringify(check.script)}
try:
    tree=ast.parse(source)
    compile(tree,"<check>","exec")
except SyntaxError as e:
    print("Line %s: %s" % (e.lineno,e.msg))
else:
    def definitions(n):
        if isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef)):
            yield n.name,n.lineno
        elif not isinstance(n,(ast.ClassDef,ast.Lambda)):
            for child in ast.iter_child_nodes(n):
                yield from definitions(child)
    defs=dict(definitions(tree))
    def inspect_statement(n):
        if isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef,ast.Lambda,ast.ClassDef)):
            defs.pop(getattr(n,"name",None),None)
            return
        if isinstance(n,ast.Call) and isinstance(n.func,ast.Name) and n.lineno<defs.get(n.func.id,0):
            print("Line %d calls %s before its definition. Define helpers before use."%(n.lineno,n.func.id))
        if isinstance(n,ast.Constant) and isinstance(n.value,str) and ("from deliberator_asgi import" in n.value or "import deliberator_asgi" in n.value):
            print("Line %d: the in-process ASGI helper is unavailable in child scripts. Use the runner or direct HTTP."%n.lineno)
        for child in ast.iter_child_nodes(n):
            inspect_statement(child)
    for statement in tree.body:
        inspect_statement(statement)
    print("parsed")`;
  const result = await execute(
    root,
    { runtime: "python", script },
    signal,
    t.readiness?.access,
    t.tools,
  );
  if (!result.ok || result.exit !== 0)
    throw Error("Could not check Python syntax: " + result.output.slice(-240));
  if (result.output.trim() !== "parsed")
    return (
      result.output.replace(/\nparsed$/, "").slice(0, 420) ||
      "Python preflight produced no result"
    );
}

// A bad script must not trigger an expensive primary journey just to
// discover a parse error. Repair only its bytes and check them again.
export async function preflight(
  root: string,
  t: Task,
  check: Check,
  signal: AbortSignal,
  ask: Agent,
  project: Project,
) {
  const problem = await scriptProblem(root, check, t, signal);
  if (!problem) return check;
  if (!unchangedScript(project, check.script))
    throw Error("Generated check requires redaction before repair.");
  signal.throwIfAborted();
  const result = await ask(
    "verifier",
    {
      task: { id: t.id, tools: t.tools, permissions: t.permissions },
      repairTemplate: check,
      preflight: problem,
    },
    signal,
  );
  signal.throwIfAborted();
  if (!result || Object.keys(result).some((key) => key !== "edits"))
    throw Error("Only exact script edits are permitted.");
  const fixed = patchProcedure(check, result.edits);
  const remaining = await scriptProblem(root, fixed, t, signal);
  if (remaining) throw Error(remaining);
  return fixed;
}
