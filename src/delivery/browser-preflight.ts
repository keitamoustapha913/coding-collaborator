import { scopeProblem } from "./script-scope.ts";
import { Script } from "node:vm";
import { spawnSync } from "node:child_process";

// Part of the existing Python parser invocation. Resolve literal Node
// subprocess inputs only, without importing or calling generated code.
export const embeddedScripts = String.raw`
    import json
    bindings={}
    functions={}
    nodes=list(ast.walk(tree))
    for node in nodes:
        if isinstance(node,ast.Assign) and len(node.targets)==1 and isinstance(node.targets[0],ast.Name):
            bindings.setdefault(node.targets[0].id,[]).append(node.value)
        if isinstance(node,ast.FunctionDef):
            functions[node.name]=node
    def resolve(n,args,depth=0):
        if depth>16 or not n: raise ValueError()
        if isinstance(n,ast.Constant) and isinstance(n.value,str):
            yield [n.lineno,n.value]
        elif isinstance(n,ast.BinOp) and isinstance(n.op,ast.Add):
            yield from resolve(n.left,args,depth+1)
            yield from resolve(n.right,args,depth+1)
        elif (isinstance(n,ast.Subscript) and isinstance(n.slice,ast.Constant)
              and type(n.slice.value) is int and n.slice.value==0
              and isinstance(n.value,ast.Call) and isinstance(n.value.func,ast.Attribute)
              and n.value.func.attr=="split" and len(n.value.args)==1 and not n.value.keywords
              and isinstance(n.value.args[0],ast.Constant) and isinstance(n.value.args[0].value,str)
              and n.value.args[0].value):
            # Literal prelude extraction retains the original source location.
            base=n.value.func.value
            if isinstance(base,ast.Name):
                vals=bindings.get(base.id,[])
                if (base.id in args or len(vals)!=1 or
                    any(isinstance(v,ast.AugAssign) and getattr(v.target,"id",None)==base.id for v in nodes)):
                    raise ValueError()
                base=vals[0]
            if not isinstance(base,ast.Constant) or not isinstance(base.value,str): raise ValueError()
            yield [base.lineno,base.value.partition(n.value.args[0].value)[0]]
        elif (isinstance(n,ast.Call) and isinstance(n.func,ast.Name) and n.func.id=="repr"
              and len(n.args)==1 and not n.keywords and isinstance(n.args[0],ast.Name)):
            # Only literal tuple rows and simple assignment positions. Never
            # call a generated function or substitute an arbitrary expression.
            if "repr" in functions or "repr" in bindings: raise ValueError()
            name=n.args[0].id
            loops=[loop for loop in nodes if isinstance(loop,ast.For)
                   and isinstance(loop.target,(ast.List,ast.Tuple))
                   and isinstance(loop.iter,(ast.List,ast.Tuple))
                   and len(loop.body)==1 and isinstance(loop.body[0],ast.Expr)
                   and loop.lineno<=n.lineno<=loop.end_lineno]
            if len(loops)!=1: raise ValueError()
            loop=loops[0]
            names=[getattr(x,'id',None) for x in loop.target.elts]
            if None in names or names.count(name)!=1 or not loop.iter.elts: raise ValueError()
            left=next((expr.left for expr in nodes if isinstance(expr,ast.BinOp)
                       and isinstance(expr.op,ast.Add) and expr.right is n),None)
            if isinstance(left,ast.BinOp) and isinstance(left.op,ast.Add): left=left.right
            if not (isinstance(left,ast.Constant) and isinstance(left.value,str)
                    and left.value.rstrip().endswith(name+'=')): raise ValueError()
            for row in loop.iter.elts:
                if not isinstance(row,(ast.List,ast.Tuple)) or len(row.elts)!=len(names): raise ValueError()
                if not all(isinstance(v,ast.Constant) and isinstance(v.value,str) and v.value.isascii()
                           and v.value.isprintable() for v in row.elts): raise ValueError()
            yield [n.lineno,repr(loop.iter.elts[0].elts[names.index(name)].value)]
        elif (isinstance(n,ast.Call) and isinstance(n.func,ast.Attribute)
              and getattr(n.func.value,'id',None)=='json' and n.func.attr=='dumps'
              and len(n.args)==1 and not n.keywords and isinstance(n.args[0],ast.Name)):
            # Expand only a direct loop over literal scenario labels. No eval.
            matches=[loop for loop in nodes if isinstance(loop,ast.For)
                and getattr(loop.target,'id',None)==n.args[0].id
                and len(loop.body)==1 and isinstance(loop.body[0],ast.Expr)
                and loop.lineno<=n.lineno<=loop.end_lineno and isinstance(loop.iter,(ast.List,ast.Tuple))]
            if len(matches)!=1: raise ValueError()
            if not any(isinstance(expr,ast.BinOp) and isinstance(expr.op,ast.Add) and expr.right is n
                    and isinstance(expr.left,ast.Constant) and isinstance(expr.left.value,str)
                    and expr.left.value.strip().startswith(('const ','let ','var ')) and expr.left.value.rstrip().endswith('=')
                    for expr in nodes): raise ValueError()
            labels=matches[0].iter.elts
            if not labels or not all(isinstance(v,ast.Constant) and isinstance(v.value,str) for v in labels): raise ValueError()
            # A string literal's contents cannot introduce a JS declaration.
            yield [n.lineno,json.dumps(labels[0].value)]
        elif isinstance(n,ast.Name):
            if n.id in args:
                value,outer=args[n.id]
                yield from resolve(value,outer,depth+1)
                return
            vals=bindings.get(n.id,[])
            if not vals and n.id=="playwright_routes" and any(isinstance(v,ast.ImportFrom) and v.module=="deliberator_runner" and any(a.name==n.id and not a.asname for a in v.names) for v in tree.body):
                yield [n.lineno,"async function armRequest(){};"]
                return
            # A generated runner may extend its original literal prelude
            # once, before the top-level invocation of a forwarding helper.
            if len(vals)==2 and isinstance(vals[0],ast.Constant) and isinstance(vals[0].value,str):
                first,last=vals
                refs=[v for v in ast.walk(last) if isinstance(v,ast.Name) and v.id==n.id]
                if (len(refs)==1 and first.lineno < last.lineno < args.get(None,call.lineno)
                    and all(any(isinstance(s,ast.Assign) and s.value is val for s in tree.body) for val in vals)
                    and all(isinstance(v,(ast.Name,ast.Constant,ast.Load,ast.BinOp,ast.Add)) for v in ast.walk(last))
                    and not any(isinstance(v,ast.AugAssign) and getattr(v.target,"id",None)==n.id for v in nodes)):
                    yield from resolve(last,{**args,n.id:(first,{})},depth+1)
                    return
            if len(vals)!=1: raise ValueError()
            yield from resolve(vals[0],args,depth+1)
        else: raise ValueError()
    # Resolve at most one forwarding wrapper. Arguments belong to the
    # caller; a wrapper often passes its own same-named local to the child.
    def caller_contexts(owner,depth=0):
        if not owner or depth>1:
            yield {}
            return
        found=False
        for use in nodes:
            if not isinstance(use,ast.Call) or getattr(use.func,'id',None)!=owner.name: continue
            parent=next((f for f in functions.values() if f.lineno<use.lineno<=f.end_lineno),None)
            if parent is owner: continue
            for outer in caller_contexts(parent,depth+1):
                found=True
                values={a.arg:(v,outer) for a,v in zip(owner.args.args,use.args)}
                values[None]=outer.get(None,use.lineno)
                yield values
        if not found: yield {}
    import itertools
    budget=48000
    for call in nodes:
        if not (isinstance(call,ast.Call) and isinstance(call.func,ast.Attribute)
            and getattr(call.func.value,'id',None)=='subprocess' and call.args
            and isinstance(call.args[0],(ast.List,ast.Tuple))): continue
        argv=call.args[0].elts
        if not argv or getattr(argv[0],'value',None)!='node': continue
        if len(argv)==1: argv.append(ast.Constant(value='-'))
        if getattr(argv[1],'value',None) in ('--input-type=module','--input-type=commonjs') and len(argv)>=3: argv=[argv[0],*argv[2:]]
        flag=getattr(argv[1],'value',None)
        if flag in ('-e','--eval') and len(argv)>2: expr=argv[2]
        elif flag=='-': expr=next((k.value for k in call.keywords if k.arg=='input'),None)
        else: continue
        if expr is None: continue
        owner=next((f for f in functions.values() if f.lineno<call.lineno<=f.end_lineno),None)
        for args in itertools.islice(caller_contexts(owner),16):
            try:
                chunks=[]
                for chunk in resolve(expr,args):
                    if len(chunks)>=64: raise ValueError()
                    chunks.append(chunk)
                payload=json.dumps(chunks)
                if len(payload)>budget: break
                budget-=len(payload)
                print("node-input "+payload)
            except ValueError: pass
`;

// An explicit heading wait at the end of one helper can conflict with
// the first action of the next. Only consider adjacent calls on one page,
// optionally separated by a passive text wait. Different headings may
// coexist, so this is advisory and never replaces an execution.
function viewTransition(source: string, line: (n: number) => number) {
  if (!source.includes("heading(")) return;
  const start = new Map<string, string>(),
    end = new Map<string, string>();
  for (const m of source.matchAll(
    /\basync function\s+(\w+)\(\s*(\w+)\s*(?:,[^()\n]*)?\)\s*\{([^\n]*(?:\n(?!\})[^\n]*)*)\n\}/g,
  )) {
    const body = m[3].trim();
    const first =
      /^await\s+heading\((\w+),\s*['"]([^'"\n]+)['"]\)\.waitFor\(\)/.exec(body);
    const last =
      /await\s+heading\((\w+),\s*['"]([^'"\n]+)['"]\)\.waitFor\(\);?$/.exec(
        body,
      );
    if (first?.[1] === m[2]) start.set(m[1], first[2]);
    if (last?.[1] === m[2] && body.includes(".click(")) end.set(m[1], last[2]);
  }
  for (const m of source.matchAll(
    /\bawait\s+(\w+)\((\w+)\)\s*;\s*(?:await\s+text\(\2,\s*['"][^'"\n]*['"]\)\.waitFor\(\);\s*)?(?:(?:const|let)\s+\w+\s*=\s*)?await\s+(\w+)\(\2\s*[,)]/g,
  )) {
    const from = end.get(m[1]),
      to = start.get(m[3]);
    if (from && to && from !== to)
      return (
        "Line " +
        line(source.slice(0, m.index).split("\n").length) +
        ": Potential missing navigation. The preceding helper ends at one heading and the next waits for a different heading on the same page. Confirm both can coexist or navigate to the required view before the second call. Preserve waits and assertions."
      );
  }
}

export function browserProblem(
  parts: [number, string][],
  controls: string[] = [],
  landing: string[] = [],
  methods?: ReadonlyMap<string, string>,
  requestHints = true,
  requestGate?: boolean,
) {
  const source = parts.map(([, text]) => text).join("");
  const line = (n: number) => {
    for (const [i, [start, text]] of parts.entries()) {
      const size = text.split("\n").length - 1;
      if (i === parts.length - 1 || n <= size) return start + n - 1;
      n -= size;
    }
    return n;
  };
  try {
    new Script(source);
  } catch (error) {
    let n = Number(
      /^evalmachine\.<anonymous>:(\d+)/.exec(
        (error as Error).stack ?? "",
      )?.[1] ?? 1,
    );
    let diagnostic = (error as Error).stack ?? "";
    let issue = String(error);
    if (
      /^\s*(?:import\s*(?:["'{*]|[\w$])|export\b)/m.test(source) ||
      (!/\brequire\s*\(/.test(source) && /\bawait\b/.test(source))
    ) {
      // --check only parses. No application code or inherited Node options.
      const result = spawnSync(
        process.execPath,
        ["--check", "--input-type=module"],
        { input: source, encoding: "utf8", env: {}, timeout: 3000 },
      );
      if (result.status === 0) issue = "";
      else if (result.stderr) {
        diagnostic = result.stderr;
        n = Number(/\[stdin\]:(\d+)/.exec(result.stderr)?.[1] ?? n);
        issue = result.stderr.match(/SyntaxError:.*/)?.[0] ?? issue;
      }
    }
    if (issue) {
      // A single JS line can cross several Python source fragments.
      const column = diagnostic.split("\n")[2]?.indexOf("^") ?? -1;
      let location = line(n);
      if (column >= 0) {
        let offset = source
          .split("\n")
          .slice(0, n - 1)
          .reduce((sum, s) => sum + s.length + 1, column);
        for (const [start, text] of parts) {
          if (offset < text.length) {
            location = start + text.slice(0, offset).split("\n").length - 1;
            break;
          }
          offset -= text.length;
        }
      }
      return "Line " + location + ": " + issue.slice(0, 240);
    }
  }
  // A separate API client's baseURL does not configure browser pages.
  if (
    requestHints &&
    /\bbrowser\.newPage\(\s*\)/.test(source) &&
    !/\bbrowser\.(?:newPage|newContext)\(\s*[^)\s]/.test(source)
  ) {
    const relative =
      /\b([\w$]+)\.request\.(?:get|post|put|delete|patch|fetch)\(\s*['"`]\/(?!\/)/.exec(
        source,
      );
    const pages = new Set(
      Array.from(
        source.matchAll(
          /\b([\w$]+)\s*=\s*await\s+(?:[\w$]+\.)*browser\.newPage\(\s*\)/g,
        ),
        (m) => m[1],
      ),
    );
    if (
      relative &&
      (pages.has(relative[1]) || source.includes(relative[1] + ".goto("))
    ) {
      return (
        "Line " +
        line(source.slice(0, relative.index).split("\n").length) +
        ": Potential relative request. Page navigation does not set the browser context baseURL. Use an absolute URL resolved against the approved local origin for page.request calls, or configure baseURL when creating that page. Keep all assertions."
      );
    }
  }
  // A DOM collection is not its first element. Select the intended member
  // explicitly before reading text, properties or invoking an action.
  const lookups =
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|`(?:\\[\s\S]|[^`\\])*`|\.querySelectorAll\(\s*(?:"[^"\n]*"|'[^'\n]*')\s*\)\s*\??\.(textContent|innerText|innerHTML|value|checked|disabled|click|getAttribute)\b/g;
  for (const collection of source.matchAll(lookups)) {
    if (!collection[1]) continue;
    const n = source.slice(0, collection.index).split("\n").length;
    return (
      "Line " +
      line(n) +
      ": querySelectorAll returns a collection. Match the intended element within the correct container before using " +
      collection[1] +
      ". Keep the original assertion."
    );
  }
  // Restrict the hint to the immediately consumed Playwright response.
  // Standard fetch responses really do expose a numeric .status property.
  const response =
    /\b(?:const|let|var)\s+(?:\[\s*([\w$]+)\s*\]\s*=\s*await\s+Promise\.all\(\s*\[\s*|([\w$]+)\s*=\s*await\s+)[\w$.]+\.waitForResponse\([^;\n]+;\s*([^;\n]+)/g;
  for (const match of source.matchAll(response)) {
    const name = match[1] ?? match[2];
    if (
      new RegExp(
        "\\b" + name.replaceAll("$", "\\$") + "\\.status\\b(?!\\s*\\()",
      ).test(match[3])
    )
      return (
        "Line " +
        line(
          source.slice(0, match.index + match[0].length).split("\n").length,
        ) +
        ": Playwright waitForResponse returns a Response. Use " +
        name +
        ".status() to obtain its HTTP status."
      );
  }
  // A response promise is often armed before the action and awaited
  // afterwards. Do not apply Playwright's method to fetch responses.
  for (const match of source.matchAll(
    /\bconst\s+(\w+)\s*=\s*[\w.]+\.waitForResponse\([^;\n]+;\s*await\s+[^;\n]+;\s*const\s+(\w+)\s*=\s*await\s+\1\s*;\s*return\s*\{[^;\n}]*?\b\2\.status\b(?!\s*\()/g,
  )) {
    return (
      "Line " +
      line(source.slice(0, match.index + match[0].length).split("\n").length) +
      ": Playwright waitForResponse returns a Response. Use " +
      match[2] +
      ".status() for the HTTP status. Keep fetch response properties unchanged."
    );
  }
  return (
    scopeProblem(source, line, requestGate) ??
    (methods && responseConflict(source, methods, line)) ??
    (requestHints
      ? (viewTransition(source, line) ?? earlyCount(source, line))
      : undefined) ??
    reloadConflict(source, controls, line) ??
    activeViewConflict(source, landing, line) ??
    (landing.length || controls.length
      ? parallelViewConflict(source, line)
      : undefined)
  );
}

// count() reads immediately. Warn only when a helper asserts a single
// match as its first await, then waits for content within that same locator.
function earlyCount(source: string, line: (n: number) => number) {
  if (!source.includes(".count(") || !source.includes(".waitFor(")) return;
  for (const m of source.matchAll(
    /\basync\s+function\s+\w+\s*\([^(){}]*\)\s*\{\s*(?:const\s+\w+\s*=\s*(?!await\b)[\w.]+\([^;{}\n]*\);\s*)?\w+\.(?:strictEqual|equal)\(\s*await\s+(\w+(?:\(\w+\))?)\.count\(\)\s*,\s*1\s*\);\s*([^;\n]{1,200}\.waitFor\()/g,
  )) {
    const after = m[2],
      locator = m[1];
    if (
      !after.includes("await " + locator + ".") &&
      !after.includes("(" + locator + ",")
    )
      continue;
    return (
      "Line " +
      line(
        source.slice(0, m.index! + m[0].indexOf(".count(")).split("\n").length,
      ) +
      ": Potential premature count. Playwright count() samples immediately. For asynchronously populated content wait for the intended locator before asserting the exact count. Keep the count and all timing assertions. Leave an intentional immediate reading unchanged."
    );
  }
}

// A repeated source example can flag a likely wait on the wrong page.
// Match only a literal URL path used by the same page in a click helper
// and in a reload-only helper which waits for a response.
export function reloadConflict(
  source: string,
  controls: readonly string[],
  line = (n: number) => n,
) {
  if (
    !controls.length ||
    !source.includes(".reload(") ||
    !source.includes(".waitForResponse(")
  )
    return;
  const reload = new Set<string>(),
    click = new Set<string>();
  for (const match of source.matchAll(
    /\basync\s+function\s+(\w+)\s*\(([^)]{1,130})\)\s*\{/g,
  )) {
    const args = match[2].split(",").map((a) => a.trim());
    const code = source
      .slice(match.index + match[0].length, match.index + 1000)
      .split(/\n\s*(?:async\s+)?function\s|\}\s*(?:\n|$)/, 1)[0];
    // A boolean branch may hide the fact that reload skips the very
    // click needed to trigger the awaited request. Require a literal
    // view, a known post-reload control and an explicit true caller.
    if (
      args.length === 3 &&
      args.every((a) => /^\w+(?:\s*=\s*false)?$/.test(a)) &&
      code.includes(args[0] + ".waitForResponse(") &&
      code.split(".click(").length === 2
    ) {
      const branch =
        /\bif\s*\(\s*(\w+)\s*\)\s*await\s+(\w+)\.reload\(\s*\)\s*;?\s*else\s+await\s+\w+\(\s*(\w+)\s*,\s*(\w+)\s*===?\s*['"]([\w-]+)['"]\s*\?\s*['"]([^'"\n]+)['"][^;\n]*?\.click\(/.exec(
          code,
        );
      if (
        branch &&
        branch[1] === args[2].split("=")[0].trim() &&
        branch[2] === args[0] &&
        branch[3] === args[0] &&
        branch[4] === args[1] &&
        controls.includes(branch[6]) &&
        code.indexOf(".waitForResponse(") < branch.index
      ) {
        const invocation = new RegExp(
          "\\bawait\\s+" +
            match[1] +
            "\\(\\s*\\w+\\s*,\\s*['\"]" +
            branch[5] +
            "['\"]\\s*,\\s*true\\s*\\)",
        ).exec(source);
        if (invocation)
          return (
            "Line " +
            line(source.slice(0, invocation.index).split("\n").length) +
            ": The reload branch skips " +
            JSON.stringify(branch[6]) +
            " while waiting for the selected view response. Confirm the landing page and reselect that view after reload before awaiting its response. Preserve the checks for other views."
          );
      }
    }
    if (
      args.length === 2 &&
      code.includes(args[0] + ".reload(") &&
      !code.includes(".click(") &&
      (code.includes(".waitForResponse(") || /\bresponse\s*\(/.test(code))
    )
      reload.add(match[1]);
    if (
      args.length >= 3 &&
      code.includes(".click(") &&
      !code.includes(".reload(")
    )
      click.add(match[1]);
  }
  if (!click.size || !reload.size) return;
  const pathByAction = new Map<string, Set<string>>();
  for (const m of source.matchAll(
    /\bawait\s+(\w+)\(\s*(\w+)\s*,\s*["']([^"'\n]{1,80})["']\s*,\s*["'](\/[\w./-]+)["']/g,
  )) {
    if (!click.has(m[1]) || !controls.includes(m[3])) continue;
    const key = m[2] + ":" + m[4];
    const actions = pathByAction.get(key) ?? new Set<string>();
    actions.add(m[3]);
    pathByAction.set(key, actions);
  }
  for (const m of source.matchAll(
    /\bawait\s+(\w+)\(\s*(\w+)\s*,\s*["'](\/[\w./-]+)["']\s*\)/g,
  )) {
    if (!reload.has(m[1])) continue;
    const actions = pathByAction.get(m[2] + ":" + m[3]);
    if (actions?.size !== 1) continue;
    const number = source.slice(0, m.index).split("\n").length;
    return (
      "Line " +
      line(number) +
      ": Reload alone waits for " +
      m[3] +
      " but the same page uses a click for that response. Existing journeys reload then select " +
      JSON.stringify([...actions][0]) +
      ". Check the actual landing view, wait for its response first and navigate before waiting for the target. Preserve all assertions."
    );
  }
}

// Only advise when the same newly-created page is immediately passed to
// a helper that clicks an initial-state control and expects a network load.
export function activeViewConflict(
  source: string,
  landing: readonly string[],
  line = (n: number) => n,
) {
  if (!landing.length || !source.includes(".waitForResponse(")) return;
  const factories = new Set<string>(),
    navigation = new Map<string, string>();
  for (const m of source.matchAll(
    /\basync\s+function\s+(\w+)\s*\(\s*(\w+)[^)]{0,120}\)\s*\{/g,
  )) {
    const body = source
      .slice(m.index + m[0].length, m.index + 1200)
      .split(/\n\s*\}|\basync\s+function\b/, 1)[0];
    const page = /\b(?:const|let)\s+(\w+)\s*=\s*await\s+\w+\.newPage\(/.exec(
      body,
    )?.[1];
    if (page && new RegExp("\\breturn\\s+" + page + "\\b").test(body))
      factories.add(m[1]);
    const click =
      /\bawait\s+\w+\(\s*(\w+)\s*,\s*['"][^'"\n]+['"]\s*,\s*\(\)\s*=>\s*\w+\(\s*\1\s*,\s*['"]([^'"\n]+)['"]\s*\)\.click\(/.exec(
        body,
      );
    if (
      click &&
      click[1] === m[2] &&
      landing.includes(click[2]) &&
      !body.includes(".reload(")
    )
      navigation.set(m[1], click[2]);
  }
  for (const m of source.matchAll(
    /\b(?:const|let)\s+(\w+)\s*=\s*await\s+(\w+)\([^;\n]*\)\s*;\s*await\s+(\w+)\(\s*\1\s*\)/g,
  )) {
    const control = navigation.get(m[3]);
    if (control && factories.has(m[2]))
      return (
        "Line " +
        line(source.slice(0, m.index + m[0].length).split("\n").length) +
        ": Potential active view " +
        JSON.stringify(control) +
        " immediately after entry. Its button sets the initial state. Check the visible view first. Re-selecting it may not trigger a response. Wait for loaded data or explicitly refresh when required. Preserve assertions and timing."
      );
  }
}

// For a deliberate conflict both sessions need to see the target before
// the first mutation. Refreshing after it would destroy the stale state.
export function parallelViewConflict(source: string, line = (n: number) => n) {
  if (!source.includes(".waitFor(") || !source.includes("reload(")) return;
  for (const block of source.split(/(?=\basync\s+function\s+\w+\s*\()/)) {
    const opened = new Map<string, string>();
    for (const entry of block.matchAll(
      /\b(\w+)\s*=\s*await\s+(\w+)\(\s*(\w+)\s*,\s*["']([^"'\n]{1,60})["']\s*\)/g,
    )) {
      const [, second, factory, parent, identity] = entry;
      const key = JSON.stringify([factory, parent, identity]);
      const first = opened.get(key);
      if (!first) {
        opened.set(key, second);
        continue;
      }
      if (first === second) continue;
      const tail = block.slice(
        entry.index + entry[0].length,
        entry.index + 5000,
      );
      if (!new RegExp("\\breload\\(\\s*" + first + "\\s*[,)]").test(tail))
        continue;
      const waits = new Map<string, number>();
      for (const token of tail.matchAll(
        /\b(\w+)\(\s*(\w+)\s*,\s*["']([^"'\n]{1,80})["']\s*,\s*["']([^"'\n]{1,80})["']\s*\)(\.waitFor\()?/g,
      )) {
        const [, action, page, item, control, wait] = token;
        const id = JSON.stringify([item, control]);
        if (page === first && wait) waits.set(id, token.index);
        if (page !== second || wait || action !== "click" || !waits.has(id))
          continue;
        const before = tail.slice(0, token.index);
        if (
          new RegExp(
            "\\breload\\(\\s*" +
              second +
              "\\s*[,)]|\\b" +
              second +
              "\\.reload\\(|\\(\\s*" +
              second +
              "\\s*,[^;\\n]*?\\.waitFor\\(",
          ).test(before)
        )
          continue;
        const index =
          source.indexOf(block) + entry.index + entry[0].length + token.index;
        return (
          "Line " +
          line(source.slice(0, index).split("\n").length) +
          ": Potential stale view in the second session. Check both sessions have actually rendered the target after creation and BEFORE the first change. An API read alone does not populate the screen. Keep the second view stale after that change and retain the conflict assertions."
        );
      }
    }
  }
}

// These are hints, never evidence. Limit inference to simple Playwright
// wrappers and literal routes. Dynamic calls still need real execution.
export function responseConflict(
  source: string,
  methods: ReadonlyMap<string, string>,
  line = (n: number) => n,
) {
  if (!source.includes(".waitForResponse(")) return;
  const at = (index: number) =>
    "Line " +
    line(source.slice(0, index).split("\n").length) +
    ": Potential response mismatch. ";
  for (const m of source.matchAll(
    /\bfunction\s+(\w+)\s*\(\s*(\w+)\s*,\s*\w+\s*,\s*\w+\s*=\s*['"]\w+['"]\s*,\s*(\w+)\s*\)\s*\{/g,
  )) {
    const body = source
      .slice(m.index + m[0].length)
      .split(/\n\s*\}|function\s+/, 1)[0];
    if (
      !body.includes(m[2] + ".waitForResponse(") ||
      !new RegExp(
        "if\\s*\\(\\s*" + m[3] + "\\s*\\)\\s*await\\s+" + m[3] + "\\(",
      ).test(body)
    )
      continue;
    const call = new RegExp(
      "\\bawait\\s+" +
        m[1] +
        "\\(\\s*\\w+\\s*,\\s*['\"]\\/[^'\"\\n]*['\"]\\s*\\)",
    ).exec(source);
    if (call)
      return (
        at(call.index) +
        "This wait omits the action callback. Arm the wait before triggering the request, then consume its body before navigation. Keep the existing setup and assertions."
      );
  }
  for (const waiter of source.matchAll(
    /\b(?:const|let)\s+(\w+)\s*=\s*\(\s*(\w+)\s*,\s*\w+\s*,\s*(\w+)\s*=\s*['"](\w+)['"]\s*\)\s*=>\s*\2\.waitForResponse\(([^;\n]{1,600})/g,
  )) {
    if (
      !new RegExp("\\.method\\(\\)\\s*===?\\s*" + waiter[3] + "\\b").test(
        waiter[5],
      )
    )
      continue;
    // Only flag wrappers which never forward a method. A four-argument
    // wrapper can legitimately pass a different method on each call.
    for (const wrapper of source.matchAll(
      /\bfunction\s+(\w+)\s*\(\s*(\w+)\s*,\s*(\w+)\s*,\s*\w+\s*\)\s*\{([^}]{1,400})/g,
    )) {
      if (
        !new RegExp(
          "\\b" +
            waiter[1] +
            "\\(\\s*" +
            wrapper[2] +
            "\\s*,\\s*" +
            wrapper[3] +
            "\\s*\\)",
        ).test(wrapper[4])
      )
        continue;
      const calls = new RegExp(
        "\\b" + wrapper[1] + "\\(\\s*\\w+\\s*,\\s*['\"](/[\\w/-]+)['\"]\\s*,",
        "g",
      );
      for (const call of source.matchAll(calls)) {
        const method = methods.get(call[1]);
        if (method && method !== waiter[4])
          return (
            at(call.index!) +
            wrapper[1] +
            " always waits for " +
            waiter[4].slice(0, 12) +
            " but the observed route " +
            call[1].slice(0, 100) +
            " declares " +
            method +
            ". Forward the actual method for each action. Preserve read requests, consume bodies before navigation and leave setup intact."
          );
      }
    }
  }
}
