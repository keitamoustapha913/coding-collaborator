import { requiresModuleLoader } from "./runner-environment.ts";
import { missingComparison, usesLibrary } from "./check-library.ts";
import { preparation, routeMethods } from "./behaviour.ts";
import { caseLayout } from "./case-layout.ts";
import { guardRepair } from "./verification-contract.ts";
import { InvalidRepair } from "./repair-lines.ts";
import { splitCases } from "./isolated.ts";
import { browserProblem, embeddedScripts } from "./browser-preflight.ts";
import { execute, prepareExecution } from "./environment.ts";
import { verificationScriptLimit, type Check } from "./workspace.ts";
import type { Task, Project } from "./graph.ts";
import {
  bindPlanningHashes,
  patchProcedure,
  unchangedScript,
} from "./procedures.ts";
import { ensureBindings, type Agent } from "./agents.ts";

// Parse generated code without loading application modules. Python syntax
// is checked by the approved interpreter through the same Codex workspace.
export async function scriptProblem(
  root: string,
  check: Check,
  t: Task,
  signal: AbortSignal,
  setupCalls: string[] | "measure-original" = [],
  controls: string[] = [],
  landing: string[] = [],
  methods?: ReadonlyMap<string, string>,
  caseImports: string[] = [],
  caseLiterals: string[] = [],
  requestHints = true,
  caseFunctions: string[] = [],
) {
  const calls = setupCalls === "measure-original" ? [] : setupCalls;
  if (check.runtime !== "python" && check.runtime !== "node")
    return calls.length
      ? "Use the approved script runtime for mandatory setup calls."
      : undefined;
  if (
    check.runtime === "python" &&
    /\bplaywright_routes\b/.test(check.script)
  ) {
    for (const m of check.script.matchAll(
      /\bawait\s+([\w$]+)\.release\(\s*["'](?:response|before|request)["']\s*\)/g,
    )) {
      const name = m[1].replaceAll("$", "\\$");
      if (
        !new RegExp("\\b" + name + "\\s*=\\s*await\\s+armRequest\\s*\\(").test(
          check.script.slice(0, m.index),
        )
      )
        continue;
      return (
        "Line " +
        check.script.slice(0, m.index).split("\n").length +
        ": armRequest selects the hold mode at creation. Never pass a mode to release(). For a held real response, arm with fourth argument 'response', inspect the result at wait(), then release() unchanged. For pre-forwarding holds, wait() sees no response and release() forwards. Keep the approved timing and assertions."
      );
    }
  }
  // Generated browser helpers may be embedded in a Python runner. A
  // count() snapshot does not wait for the locator to appear.
  const earlyCounts =
    /assert\.(?:strictEqual|equal)\(\s*await\s+([^;\n]+?)\.count\(\)\s*,\s*1\s*\)\s*;?\s*await\s+\1\.[^;\n]*?waitFor\(/g;
  // An isolated original is measured immediately. A potential race is
  // not a missing reading: execute the exact assertion and child wait.
  // Still inspect the entire program for syntax, scope and setup defects.
  if (setupCalls !== "measure-original")
    for (const match of check.script.matchAll(earlyCounts)) {
      // A child wait can serve a different purpose. A repair that already
      // waited for the parent before counting must keep the child wait too.
      const before = check.script.slice(0, match.index).trimEnd();
      const locator = match[1];
      const prior =
        /(?:^|[;\n{}])\s*await\s+([^;\n]+?)\.waitFor\(\s*(?:\{\s*state\s*:\s*["'](?:visible|attached)["']\s*\})?\s*\);?$/.exec(
          before,
        );
      if (prior && [locator, locator + ".first()"].includes(prior[1])) continue;
      return (
        "Line " +
        check.script.slice(0, match.index).split("\n").length +
        ": A positive locator count is asserted before its readiness wait. Insert a separate await on the same locator immediately before the count, e.g. await locator.first().waitFor(); Keep the exact count assertion and the later wait."
      );
    }
  if (check.runtime === "node") {
    // A conservative spelling check only. Review still checks the origin
    // and use of the helper, including for module scripts.
    const missing = calls.filter(
      (name) => !new RegExp("\\b" + name + "\\s*\\(").test(check.script),
    );
    if (missing.length)
      return "Missing required setup calls: " + missing.join(", ");
    return browserProblem(
      [[1, check.script]],
      controls,
      landing,
      methods,
      requestHints,
    );
  }
  if (check.runtime !== "python") return;
  const setup = t.acceptance?.procedure?.setup ?? "";
  const bySpec =
    calls.length && requiresModuleLoader(setup)
      ? (setup.match(/[\w./-]+\.py\b/g) ?? [])
      : [];
  const script = `import ast
source=${JSON.stringify(check.script)}
try:
    tree=ast.parse(source)
    compile(tree,"<check>","exec")
except SyntaxError as e:
    print("Line %s: %s" % (e.lineno,e.msg))
else:
    calls={getattr(n.func,"id",getattr(n.func,"attr","")) for n in ast.walk(tree) if isinstance(n,ast.Call)}
    if "connect" in calls and "sqlite3" in source and "environ" in source:
        for loop in ast.walk(tree):
            if (isinstance(loop,(ast.For,ast.comprehension)) and isinstance(loop.iter,ast.Call)
                and isinstance(loop.iter.func,ast.Attribute) and loop.iter.func.attr in ("values","items")
                and ast.dump(loop.iter.func.value)==ast.dump(ast.parse("os.environ",mode="eval").body)):
                print("Line %d: Do not enumerate process settings to locate a test database. Use the exact disposable path returned by the approved runner configuration. Keep all read-only comparisons." % loop.iter.lineno)
                break
    if "loads" in calls and "run" in calls and not (calls & {"print","compare","write","report"}):
        # A launcher returning decoded stdout to bare expression calls loses
        # every result. Look only at direct, undecorated Node wrappers.
        for fn in tree.body:
            if not isinstance(fn,ast.FunctionDef) or fn.decorator_list: continue
            ret=fn.body[-1]
            if not isinstance(ret,ast.Return) or not isinstance(ret.value,ast.Call): continue
            decoder=ret.value
            if (ast.dump(decoder.func)!=ast.dump(ast.parse("json.loads",mode="eval").body) or len(decoder.args)!=1
                or not isinstance(decoder.args[0],ast.Attribute) or decoder.args[0].attr!="stdout"): continue
            name=getattr(decoder.args[0].value,"id",None)
            if not name or not any(isinstance(v,ast.Assign) and len(v.targets)==1
                and getattr(v.targets[0],"id",None)==name and isinstance(v.value,ast.Call)
                and ast.dump(v.value.func)==ast.dump(ast.parse("subprocess.run",mode="eval").body) and v.value.args
                and isinstance(v.value.args[0],(ast.List,ast.Tuple)) and v.value.args[0].elts
                and getattr(v.value.args[0].elts[0],"value",None)=="node" for v in fn.body): continue
            uses=[n for n in ast.walk(tree) if isinstance(n,ast.Call) and getattr(n.func,"id",None)==fn.name]
            discarded={n.value for n in ast.walk(tree) if isinstance(n,ast.Expr)}
            if uses and all(n in discarded for n in uses):
                print("Line %d: Node launcher returns parsed stdout but every caller discards it. Require successful child exit and nonempty measured output. For multiple JSON lines parse each nonblank line separately, or emit one JSON array. Report the checked observations from Python without secrets. Keep all assertions." % ret.lineno)
                break
    helpers={a.asname or a.name for imp in ast.walk(tree) if isinstance(imp,ast.ImportFrom)
             and imp.module=="deliberator_checks" and not imp.level for a in imp.names if a.name=="compare"}
    direct={a.asname or a.name for imp in tree.body if isinstance(imp,ast.ImportFrom)
            and imp.module=="deliberator_checks" and not imp.level for a in imp.names if a.name=="compare"}
    for owner in tree.body:
        if not isinstance(owner,(ast.FunctionDef,ast.AsyncFunctionDef)): continue
        for node in [owner,*owner.body]:
            if not isinstance(node,(ast.FunctionDef,ast.AsyncFunctionDef)) or node.name not in direct: continue
            if node is not owner and any(isinstance(n,ast.Name) and n.id==node.name and isinstance(n.ctx,ast.Load)
                for other in tree.body if other is not owner for n in ast.walk(other)): continue
            print("Line %d: local function shadows the imported compare reporter. Rename the local assertion helper and retain real compact comparisons via the imported function. Preserve all failures."%node.lineno)
    for node in ast.walk(tree):
        if not (isinstance(node,ast.Call) and isinstance(node.func,ast.Name)
                and node.func.id in helpers and len(node.args)==3): continue
        actual,expected=node.args[1:]
        if (isinstance(actual,ast.Constant) and isinstance(expected,ast.Constant)
                or isinstance(actual,ast.Name) and isinstance(expected,ast.Name) and actual.id==expected.id):
            print("Line %d: comparison has no independent observation. Pass actual application readings and separately derived expectations, never two constants or the same variable. Retain the underlying assertions and report the measured values."%node.lineno)
            break
    # Each isolated child has the same helper definitions, but only
    # references in the Python parent can report independent comparisons.
    if helpers and not any(token in source for token in ("globals(", "locals(", "exec(", "eval(", "getattr(")):
        # A shared driver can compare deep inside a context manager or
        # coroutine. Count references outside it, including callback uses.
        functions=(ast.FunctionDef,ast.AsyncFunctionDef)
        wrappers={fn.name for fn in tree.body if isinstance(fn,functions)
                  and not fn.decorator_list and not fn.args.defaults and not fn.args.kw_defaults
                  and any(isinstance(n,ast.Call) and getattr(n.func,"id",None) in helpers
                          for stmt in fn.body for n in ast.walk(stmt))}
        if wrappers:
            refs={n.id for root in tree.body if not (isinstance(root,functions) and root.name in wrappers)
                  for n in ast.walk(root) if isinstance(n,ast.Name) and isinstance(n.ctx,ast.Load)}
            if not refs.intersection(wrappers|helpers):
                print("Unused comparison wrapper: "+", ".join(sorted(wrappers)))
    # run_path returns a namespace. A literal namespace["helper"](...)
    # invokes the same runner entry point without introducing an alias.
    imported=any(isinstance(n,ast.Import) and any(a.name=="runpy" and not a.asname for a in n.names) for n in tree.body)
    required=${JSON.stringify(calls)}
    spec_paths=${JSON.stringify(bySpec)}
    if imported and spec_paths:
        def runner_path(arg):
            if isinstance(arg,ast.Constant): return arg.value
            if (isinstance(arg,ast.Call) and getattr(arg.func,"id",None)=="str"
                and len(arg.args)==1 and not arg.keywords):
                path=arg.args[0]
                if (isinstance(path,ast.BinOp) and isinstance(path.op,ast.Div)
                    and isinstance(path.right,ast.Constant) and ast.dump(path.left)==ast.dump(ast.parse("Path.cwd()",mode="eval").body)):
                    return path.right.value
            return None
        for stmt in tree.body:
            if not isinstance(stmt,ast.Assign) or stmt.lineno!=stmt.end_lineno: continue
            expr=stmt.value
            if (isinstance(expr,ast.Call) and isinstance(expr.func,ast.Attribute)
                and expr.func.attr=="run_path" and getattr(expr.func.value,"id",None)=="runpy"
                and len(expr.args)==1 and not expr.keywords and runner_path(expr.args[0]) in spec_paths):
                print("Line %d: approved loader requires importlib.util instead of runpy.run_path. Load the same file with spec_from_file_location, module_from_spec and exec_module. Keep the approved calls and all observations."%stmt.lineno)
    if imported and required:
        # A direct call on one branch cannot validate aliased setup on another.
        # Inspect calls only within the block owning the run_path assignment.
        def scoped(node):
            for child in ast.iter_child_nodes(node):
                if not isinstance(child,(ast.FunctionDef,ast.AsyncFunctionDef,ast.Lambda,ast.ClassDef)):
                    yield child
                    yield from scoped(child)
        for block in ast.walk(tree):
            if not isinstance(block,(ast.Module,ast.FunctionDef,ast.AsyncFunctionDef)): continue
            nodes=list(scoped(block))
            runners={n.targets[0].id:n.lineno for n in nodes if isinstance(n,ast.Assign) and len(n.targets)==1
                and isinstance(n.targets[0],ast.Name) and isinstance(n.value,ast.Call)
                and isinstance(n.value.func,ast.Attribute) and n.value.func.attr=="run_path"
                and getattr(n.value.func.value,"id",None)=="runpy"}
            if not runners: continue
            for n in nodes:
                if not isinstance(n,ast.Assign) or len(n.targets)!=1: continue
                target=n.targets[0]
                pairs=[(target,n.value)]
                if isinstance(target,(ast.Tuple,ast.List)) and isinstance(n.value,(ast.Tuple,ast.List)):
                    pairs=zip(target.elts,n.value.elts)
                for name,ref in pairs:
                    if not (isinstance(name,ast.Name) and isinstance(ref,ast.Subscript) and isinstance(ref.slice,ast.Constant)): continue
                    owner=getattr(ref.value,"id",None)
                    helper=ref.slice.value
                    if owner not in runners or runners[owner]>n.lineno or helper not in required or helper==name.id: continue
                    if any(isinstance(c,ast.Call) and getattr(c.func,"id",None)==name.id and c.lineno>=n.lineno for c in nodes):
                        print("Line %s: call required runner helper %s directly on every project branch. Bind it under its approved name or call the literal namespace key, without an alias." % (n.lineno,helper))
        stores=[n.id for n in ast.walk(tree) if isinstance(n,ast.Name) and isinstance(n.ctx,ast.Store)]
        namespaces={n.targets[0].id:n.lineno for n in ast.walk(tree) if isinstance(n,ast.Assign) and len(n.targets)==1
            and isinstance(n.targets[0],ast.Name) and stores.count(n.targets[0].id)==1
            and isinstance(n.value,ast.Call) and isinstance(n.value.func,ast.Attribute)
            and n.value.func.attr=="run_path" and getattr(n.value.func.value,"id",None)=="runpy"}
        for n in ast.walk(tree):
            if isinstance(n,ast.Call) and isinstance(n.func,ast.Subscript) and isinstance(n.func.slice,ast.Constant):
                owner=getattr(n.func.value,"id",None)
                if owner in namespaces and namespaces[owner]<=n.lineno:
                    calls.add(n.func.slice.value)
    missing=[name for name in required if name not in calls]
    if missing:
        print("Missing required setup calls: "+", ".join(missing))
    last=tree.body[-1] if tree.body else None
    if (isinstance(last,ast.Assign) and isinstance(last.value,ast.Constant)
        and isinstance(last.value.value,str) and "chromium.launch(" in last.value.value
        and len(last.targets)==1 and isinstance(last.targets[0],ast.Name)
        and not any(isinstance(v,ast.Name) and isinstance(v.ctx,ast.Load)
                    and v.id==last.targets[0].id for v in ast.walk(tree))):
        print("Line %s: unused browser program. Python ends at an unread script assignment. Invoke the JavaScript entry with rejection handling inside the string. Run that program via the approved child runner with its environment, require successful exit and measured output, and clean up the server."%last.lineno)
    # Python's own symbol table distinguishes a real closure from a
    # mistaken reference to a sibling's local. Never import project code.
    if not any(token in source for token in ('exec(', 'globals(', 'locals(', 'import *')):
        import builtins,symtable
        module=symtable.symtable(source,"<check>","exec")
        visible=set(dir(builtins))|{'__file__','__name__','__package__','__spec__','__cached__','__loader__','__builtins__'}
        visible.update(s.get_name() for s in module.get_symbols() if s.is_local() or s.is_imported() or s.is_assigned() or s.is_declared_global())
        # Default arguments are evaluated in the enclosing scope. A
        # lambda parameter with the same name cannot supply its own value.
        unbound_setup=sorted(s.get_name() for s in module.get_symbols()
            if s.is_referenced() and s.get_name() in required and s.get_name() not in visible)
        if unbound_setup:
            print("Unbound runner helpers: "+", ".join(unbound_setup)+". Load the approved runner and bind its real functions before constructing callbacks. A lambda default cannot define its own input. Preserve setup order, assertions and cleanup.")
        functions_by_line={n.lineno:n for n in ast.walk(tree) if isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef))}
        def peer_scope(parent):
            peers=[c for c in parent.get_children() if c.get_lineno() in functions_by_line and c.get_name()==functions_by_line[c.get_lineno()].name]
            owners={s.get_name():child for child in peers for s in child.get_symbols() if s.is_local() and s.is_assigned()}
            for child in peers:
                node=functions_by_line[child.get_lineno()]
                for symbol in child.get_symbols():
                    name=symbol.get_name()
                    if not (symbol.is_referenced() and symbol.is_global() and name in owners and name not in visible): continue
                    use=next((v for v in ast.walk(node) if isinstance(v,ast.Name) and v.id==name and isinstance(v.ctx,ast.Load)),None)
                    if use:
                        owner=owners[name]
                        print("Line %d: %s is unavailable in %s. It is local to %s (line %d). Pass the value explicitly or initialize an independent fixture in the failing function. Keep all checks."%(use.lineno,name,child.get_name(),owner.get_name(),owner.get_lineno()))
                        return True
                if peer_scope(child): return True
        peer_scope(module)
    sibling_names=set(${JSON.stringify(caseImports)})
    sibling_functions=set(${JSON.stringify(caseFunctions)})
    sibling_literals=set(${JSON.stringify(caseLiterals)})
    import sys
    modules = set(getattr(sys,"stdlib_module_names",()))
    if sibling_names or sibling_literals or sibling_functions or modules:
        import builtins
        bound=set(dir(builtins))
        for n in ast.walk(tree):
            if isinstance(n,ast.Name) and isinstance(n.ctx,ast.Store): bound.add(n.id)
            elif isinstance(n,ast.arg): bound.add(n.arg)
            elif isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef,ast.ClassDef)): bound.add(n.name)
            elif isinstance(n,ast.alias): bound.add(n.asname or n.name.split('.')[0])
        if '*' not in bound and not any(token in source for token in ('exec(', 'globals(', 'locals(')):
            # Detect module.attribute access without importing candidate
            # modules. A local binding in any scope makes this ambiguous.
            unbound=modules-bound
            missing={}
            for n in ast.walk(tree):
                if isinstance(n,ast.Attribute) and isinstance(n.value,ast.Name) and n.value.id in unbound:
                    missing.setdefault(n.value.id,n.lineno)
            if missing:
                print("Line %d: missing standard library import for %s. Verify the intended module and add its import before use in this isolated script. Keep setup and measurements unchanged."%(min(missing.values()),", ".join(sorted(missing)[:8])))
            for n in ast.walk(tree):
                if isinstance(n,ast.Name) and isinstance(n.ctx,ast.Load) and n.id in sibling_literals-bound:
                    print("Line %d: %s is assigned a script literal in another isolated case. Move only the shared literal definition into common setup before the first case separator. Keep each invocation and assertions in its own case."%(n.lineno,n.id))
                    break
                if isinstance(n,ast.Call) and isinstance(n.func,ast.Name) and n.func.id in sibling_functions-bound:
                    print("Line %d: %s is defined only in another isolated case. Move the complete function definition to shared setup before the first case separator. Keep each invocation, assertions and cleanup in its own case."%(n.lineno,n.func.id))
                    break
                if isinstance(n,ast.Call) and isinstance(n.func,ast.Name) and n.func.id in sibling_names-bound:
                    print("Line %d: %s is imported in another isolated case. Each case runs separately. Import it in this case or in shared setup and retain all assertions."%(n.lineno,n.func.id))
                    break
    if "deliberator_asgi" in source and "json.loads" in source and any(
            isinstance(c,ast.Compare) and any(isinstance(v,ast.Constant) and v.value==500 for v in c.comparators)
            for c in ast.walk(tree)):
        for fn in ast.walk(tree):
            if not isinstance(fn,ast.AsyncFunctionDef): continue
            for get,ret in zip(fn.body,fn.body[1:]):
                if not (isinstance(get,ast.Assign) and len(get.targets)==1 and isinstance(get.targets[0],ast.Tuple)
                        and len(get.targets[0].elts)==3 and isinstance(get.value,ast.Await)
                        and isinstance(get.value.value,ast.Call) and getattr(get.value.value.func,"attr",None)=="request"
                        and isinstance(ret,ast.Return) and isinstance(ret.value,ast.Tuple)): continue
                status,headers,raw=get.targets[0].elts
                if not all(isinstance(v,ast.Name) for v in (status,headers,raw)): continue
                for item in ret.value.elts:
                    if isinstance(item,ast.IfExp) and getattr(item.test,"id",None)==raw.id: item=item.body
                    if (isinstance(item,ast.Call) and isinstance(item.func,ast.Attribute) and item.func.attr=="loads"
                            and getattr(item.func.value,"id",None)=="json" and item.args and getattr(item.args[0],"id",None)==raw.id):
                        print("Line %d: HTTP 500 may have a plain-text body. Use from deliberator_asgi import decode_body and decode_body(%s,%s) for mixed responses or explicitly validate the JSON media type before decoding. Keep all status, body and persistence checks."%(item.lineno,headers.id,raw.id))
    for n in ast.walk(tree):
        if (isinstance(n,ast.Await) and isinstance(n.value,ast.Call) and isinstance(n.value.func,(ast.Name,ast.Attribute))
                and [getattr(arg,"id",None) for arg in n.value.args]==["scope","receive","send"]
                and not n.value.keywords and ("http.request" in source or "http.response" in source)):
            print("Line %d: unbounded ASGI dispatch. Import invoke from deliberator_asgi and await invoke(%s,scope,receive,send,timeout=10) in the main interpreter. Preserve callbacks and every assertion."%(n.lineno,ast.get_source_segment(source,n.value.func)))
        if not (isinstance(n,ast.Call) and isinstance(n.func,ast.Attribute)
                and isinstance(n.func.value,ast.Name) and n.func.value.id=="asyncio"
                and n.func.attr=="wait_for" and n.args and isinstance(n.args[0],ast.Call)):
            continue
        target=n.args[0]
        if ([getattr(x,"id",None) for x in target.args]==["scope","receive","send"]
                and not target.keywords and ("http.request" in source or "http.response" in source)):
            # An unrelated sleep (often a simulated disconnect) does not
            # establish periodic worker polling for this dispatch.
            print("Line %d: raw ASGI wait can stall worker completion. Import invoke from deliberator_asgi and await invoke(%s,scope,receive,send,timeout=existing_deadline) in the main interpreter. Substitute the original timeout expression unchanged. Preserve callbacks, disconnect timing and assertions."%(n.lineno,ast.get_source_segment(source,target.func)))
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
${embeddedScripts}
    print("parsed")`;
  const result = await prepareExecution(signal, () =>
    execute(
      root,
      { runtime: "python", script },
      signal,
      t.readiness?.access,
      t.tools,
    ),
  );
  if (!result.ok || result.exit !== 0)
    throw Error("Could not check Python syntax: " + result.output.slice(-240));
  const lines = result.output.trim().split("\n");
  for (const row of lines) {
    if (row.startsWith("node-input ")) {
      const issue = browserProblem(
        JSON.parse(row.slice(11)),
        controls,
        landing,
        methods,
        requestHints,
        /\bplaywright_routes\b/.test(check.script),
      );
      if (issue) return issue;
    } else if (row !== "parsed")
      return row.slice(0, 420) || "Python preflight produced no result";
  }
  if (lines.at(-1) !== "parsed") return "Incomplete Python preflight";
}

// JavaScript in isolated runner strings can reference a helper added
// inside another case. Dynamic prelude assembly makes this advisory only.
export function siblingHelper(check: Check) {
  const cases = splitCases(check);
  if (!cases || cases.length < 2) return;
  for (const match of check.script.matchAll(
    /^[ \t]*async\s+function\s+([a-zA-Z_]\w*)\s*\(/gm,
  )) {
    const name = match[1];
    const declaration = new RegExp(
      "\\b(?:function|const|let|var)\\s+" + name + "\\b",
    );
    const use = new RegExp("\\bawait\\s+" + name + "\\s*\\(");
    const missing = cases.filter(
      (x) => !declaration.test(x.check.script) && use.test(x.check.script),
    );
    if (missing.length)
      return (
        "Line " +
        check.script.slice(0, match.index).split("\n").length +
        ": Potential isolated helper. " +
        name +
        " is declared inside a sibling, but awaited without that declaration in " +
        missing.map((x) => x.id).join(", ") +
        ". If missing, move the helper and its required constants into the common prelude exactly once. Keep all scenario calls, observations and separators in their original cases."
      );
  }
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
  requireSetup = false,
  runtimeProblem?: string,
  specialist = false,
  hashes?: Parameters<typeof bindPlanningHashes>[1],
  initialSupplement = false,
) {
  const procedure = requireSetup ? t.acceptance?.procedure : undefined;
  const calls = procedure?.setupCalls ?? [];
  const hints = preparation(root, project, t, false);
  const routes =
    project.baseline?.[t.id]?.status === "observed"
      ? (hints?.afterReloadClick ?? [])
      : [];
  const landing = hints?.initialViews?.map((x) => x.control) ?? [];
  const controls = [
    ...new Set(
      routes
        .filter((r) =>
          routes.some((other) => other !== r && other.control === r.control),
        )
        .map((r) => r.control),
    ),
  ];
  const methods = check.script.includes("waitForResponse")
    ? routeMethods(root, project, t)
    : undefined;
  const missingSetupCases: string[] = [];
  const unusedCases: string[] = [];
  function comparisonProblem(input: Check) {
    const missing = splitCases(input)
      ?.filter((part) => missingComparison(part.check))
      .map((part) => part.id);
    if (missing?.length)
      return (
        "No comparison reference in isolated cases " +
        missing.join(", ") +
        ". Each process imports compare and must report actual readings against approved expectations. Use compare(label, actual, expected) in the parent for each affected case. For child checks, capture structured observations and verify child success. Keep existing assertions and comparison reporting."
      );
  }
  async function inspect(input: Check, useHints = true, collectSetup = false) {
    try {
      input = bindPlanningHashes(input, hashes);
    } catch (error) {
      // A digest substitution cannot introduce a comparison call. Report both
      // defects together so one edit can repair the unchanged draft.
      const comparisons = comparisonProblem(input);
      return (
        (comparisons ? comparisons + " " : "") +
        String(error) +
        " Available references: " +
        (hashes ?? [])
          .map((x, i) => x.path + "=__PLAN_HASH_" + (i + 1) + "__")
          .join(", ")
          .slice(0, 1600)
      );
    }
    const hints = useHints ? controls : [],
      views = useHints ? landing : [];
    const cases = splitCases(input);
    if (!cases)
      return scriptProblem(
        root,
        input,
        t,
        signal,
        calls,
        hints,
        views,
        useHints ? methods : undefined,
        [],
        [],
        useHints,
      );
    const layout = caseLayout(input);
    if (layout) return layout.issue;
    const comparisons = comparisonProblem(input);
    if (comparisons) return comparisons;
    // Each isolated case runs as setup + body. Map its parser locations
    // back to the immutable combined script the editor actually receives.
    const lines = input.script.split("\n");
    const markers = lines.flatMap((line, index) =>
      /^(#|\/\/) __DELIBERATOR_CASE__ /.test(line) ? [index + 1] : [],
    );
    // A shared helper may be missing in several processes. Report those
    // case IDs together so one patch can fix them without touching siblings.
    const setupIssues: string[] = [];
    const unused: string[] = [];
    const caseImports =
      input.runtime === "python"
        ? [
            ...new Set(
              Array.from(
                input.script.matchAll(
                  /^from [\w.]+ import (\w+)(?: as (\w+))?[ \t]*(?:#.*)?$/gm,
                ),
                (m) => m[2] ?? m[1],
              ),
            ),
          ]
        : [];
    const caseFunctions =
      input.runtime === "python"
        ? Array.from(
            input.script.matchAll(
              /^(?:async[ \t]+)?def[ \t]+([a-zA-Z_]\w*)[ \t]*\(/gm,
            ),
            (m) => m[1],
          )
        : [];
    const caseLiterals =
      input.runtime === "python"
        ? Array.from(
            input.script.matchAll(
              /^([a-zA-Z_]\w*)[ \t]*=[ \t]*[rR]?(?:"""|'{3})/gm,
            ),
            (m) => m[1],
          )
        : [];
    for (const [i, part] of cases.entries()) {
      const issue = await scriptProblem(
        root,
        part.check,
        t,
        signal,
        calls,
        hints,
        views,
        useHints ? methods : undefined,
        caseImports,
        caseLiterals,
        useHints,
        caseFunctions,
      );
      if (issue?.startsWith("Unused comparison wrapper:")) {
        if (input === check) unusedCases.push(part.id);
        unused.push(part.id);
        continue;
      }
      if (collectSetup && issue?.startsWith("Missing required setup calls:")) {
        missingSetupCases.push(part.id);
        setupIssues.push("Case " + part.id + ": " + issue);
        continue;
      }
      if (issue && !setupIssues.length)
        return (
          "Case " +
          part.id +
          ": " +
          issue.replace(/\bLine (\d+)\b/g, (match, n) =>
            Number(n) < markers[0]
              ? match
              : "Line " + (Number(n) + markers[i] - markers[0] + 1),
          )
        );
    }
    if (setupIssues.length) return setupIssues.join("\n");
    if (unused.length)
      return (
        "Unused comparison wrapper in isolated cases " +
        unused.join(", ") +
        ". The Python parent defines the helper but never calls it. Child output alone cannot register comparisons. After verifying child success, parse its measured readings and call compare in the parent with independent expectations for each affected case. Preserve every assertion and keep working comparisons."
      );
    if (useHints) return siblingHelper(input);
  }
  let problem = runtimeProblem ?? (await inspect(check, true, true));
  // Normalize only an AST-confirmed single assignment on an unexecuted
  // draft. Keep its exact path, namespace consumers and setup calls.
  const wrongLoader =
    initialSupplement &&
    !runtimeProblem &&
    problem &&
    !project.evidence.some((e) => e.id === t.id) &&
    /^(?:Case [-.\w]+: )?Line (\d+): approved loader requires importlib\.util/.exec(
      problem,
    );
  if (
    wrongLoader &&
    !check.script.includes("_delib_loader") &&
    unchangedScript(project, check.script)
  ) {
    const lines = check.script.split("\n");
    const index = Number(wrongLoader[1]) - 1;
    const match =
      /^(\w+)\s*=\s*runpy\.run_path\(\s*((?:str\(Path\.cwd\(\)\s*\/\s*)?['"][\w./-]+\.py['"]\)?)\s*\)\s*$/.exec(
        lines[index],
      );
    if (
      match &&
      !Object.values(check.bindings ?? {}).some((v) => lines[index].includes(v))
    ) {
      const path = match[2];
      lines[index] = [
        "import importlib.util as _delib_loader, sys as _delib_loader_sys",
        '_delib_loader_spec = _delib_loader.spec_from_file_location("_delib_loader_runner", ' +
          path +
          ")",
        "_delib_loader_module = _delib_loader.module_from_spec(_delib_loader_spec)",
        "_delib_loader_sys.modules[_delib_loader_spec.name] = _delib_loader_module",
        "_delib_loader_spec.loader.exec_module(_delib_loader_module)",
        match[1] + " = vars(_delib_loader_module)",
      ].join("\n");
      const normalized = { ...check, script: lines.join("\n") };
      if (normalized.script.length <= verificationScriptLimit) {
        check = normalized;
        missingSetupCases.length = unusedCases.length = 0;
        problem = await inspect(check, true, true);
      }
    }
  }
  if (!problem) return bindPlanningHashes(check, hashes);
  if (!unchangedScript(project, check.script))
    throw Error("Generated check requires redaction before repair.");
  signal.throwIfAborted();
  // Test examples describe the original application. A changed landing
  // view can legitimately disagree. Never waive a mandatory check.
  const advisory =
    !runtimeProblem &&
    /Line \d+: (?:Reload alone waits for|Potential active view|Potential premature count\.|Potential isolated helper\.|Potential missing navigation\.|Potential stale view|Potential response mismatch\.|Potential relative request\.) /.test(
      problem,
    ) &&
    !(await inspect(check, false));
  const missingSetup =
    /^(?:Case ([-.\w]+): )?Missing required setup calls:/.exec(problem);
  // There is no working runner to restore on a brand-new supplement.
  // Never apply this to reused scaffolds, executed checks or evidence repairs.
  const untried =
    initialSupplement &&
    requireSetup &&
    !runtimeProblem &&
    !project.evidence.some((e) => e.id === t.id) &&
    (!!missingSetup ||
      problem.startsWith("No comparison reference in isolated cases ") ||
      problem.startsWith("Unused comparison wrapper in isolated cases ") ||
      /Line [0-9]+: (?:call required runner helper|unused browser program)/.test(
        problem,
      ));
  const affected = untried
    ? splitCases(check)
        ?.filter(
          (part) =>
            missingComparison(part.check) ||
            (problem.startsWith("Unused comparison wrapper") &&
              unusedCases.includes(part.id)),
        )
        .map((part) => part.id)
    : undefined;
  const missingRoutes =
    !runtimeProblem &&
    check.runtime === "python" &&
    t.approvedPermissions?.includes("local-server") &&
    /^(?:Case [-.\w]+: )?Line \d+: armRequest is not defined in this browser program\./.test(
      problem,
    ) &&
    !/\bplaywright_routes\b/.test(check.script);
  let previousFailure: string | undefined;
  for (let attempt = specialist ? 1 : 0; ; attempt++) {
    signal.throwIfAborted();
    let received = false;
    try {
      const result = await ask(
        "verifier",
        {
          task: { id: t.id, tools: t.tools, permissions: t.permissions },
          repairTemplate: check,
          preflight: missingRoutes
            ? problem +
              " Add exactly one standalone top-level line: from deliberator_runner import playwright_routes. Keep all existing import and runner lines unchanged."
            : advisory
              ? problem +
                " This is advisory. Return empty edits if the original wait is intentional or uncertain."
              : untried
                ? problem +
                  " This is an unexecuted draft with a setup defect. Add missing setup calls without deleting existing setup lines. To capture a Python child result, keep its existing subprocess.run arguments and check=True unchanged, assign the result and append capture_output=True, text=True. Keep its approved environment, helpers, runtime, case IDs and every required observation. Report measured JSON values from the parent."
                : problem,
          ...(attempt === 2 ? { guidanceNeeded: true } : {}),
          ...(specialist || previousFailure
            ? { specialistRepair: true, previousFailure }
            : {}),
          ...(calls.length
            ? { requiredSetup: { setup: procedure!.setup, calls } }
            : {}),
        },
        signal,
      );
      received = true;
      signal.throwIfAborted();
      if (!result || Object.keys(result).some((k) => k !== "edits"))
        throw new InvalidRepair("Only exact script edits are permitted.");
      if (Array.isArray(result.edits) && !result.edits.length)
        throw new InvalidRepair("No edit proposed for the original problem.");
      const fixed = patchProcedure(check, result.edits);
      guardRepair(
        check,
        fixed,
        runtimeProblem
          ? true
          : missingRoutes
            ? "routes"
            : untried && affected?.length
              ? "capture"
              : untried || (calls.length && missingSetup)
                ? "extend"
                : false,
        missingSetup?.[1]
          ? missingSetupCases.length
            ? missingSetupCases
            : [missingSetup[1]]
          : undefined,
      );
      if (
        affected?.length &&
        splitCases(fixed)?.some(
          (part) => affected.includes(part.id) && !usesLibrary(part.check),
        )
      )
        throw new InvalidRepair(
          "Keep independent comparison reporting in each affected process.",
        );
      if (fixed.bindings)
        await ensureBindings(
          Object.keys(fixed.bindings),
          fixed,
          t.suite?.check,
          t.acceptance,
          signal,
          false,
          undefined,
          t,
        );
      const remaining = await inspect(fixed);
      if (remaining) throw Error(remaining);
      return bindPlanningHashes(fixed, hashes);
    } catch (error) {
      signal.throwIfAborted();
      if (!received && !(error instanceof InvalidRepair)) throw error;
      if (advisory) return bindPlanningHashes(check, hashes);
      if (attempt >= 2)
        throw Error(
          "Original check problem: " +
            problem.slice(0, 245) +
            " | Repair failed: " +
            String(error).slice(0, 180),
          { cause: error },
        );
      previousFailure = String(error).slice(0, 400);
    }
  }
}
