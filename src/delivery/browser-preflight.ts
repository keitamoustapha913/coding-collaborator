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
        elif isinstance(n,ast.Name):
            vals=[args[n.id]] if n.id in args else bindings.get(n.id,[])
            if len(vals)!=1: raise ValueError()
            yield from resolve(vals[0],args,depth+1)
        else: raise ValueError()
    budget=48000
    for call in nodes:
        if not (isinstance(call,ast.Call) and isinstance(call.func,ast.Attribute)
            and getattr(call.func.value,'id',None)=='subprocess' and call.args
            and isinstance(call.args[0],(ast.List,ast.Tuple))): continue
        argv=call.args[0].elts
        if len(argv)<2 or getattr(argv[0],'value',None)!='node': continue
        if getattr(argv[1],'value',None) in ('--input-type=module','--input-type=commonjs') and len(argv)>=3: argv=[argv[0],*argv[2:]]
        flag=getattr(argv[1],'value',None)
        if flag in ('-e','--eval') and len(argv)>2: expr=argv[2]
        elif flag=='-': expr=next((k.value for k in call.keywords if k.arg=='input'),None)
        else: continue
        if expr is None: continue
        owner=next((f for f in functions.values() if f.lineno<call.lineno<=f.end_lineno),None)
        inputs=[{}]
        if owner:
            inputs=[dict(zip((a.arg for a in owner.args.args),n.args)) for n in nodes
                    if isinstance(n,ast.Call) and getattr(n.func,'id',None)==owner.name] or [{}]
        for args in inputs[:16]:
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

export function browserProblem(
  parts: [number, string][],
  controls: string[] = [],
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
        n = Number(/\[stdin\]:(\d+)/.exec(result.stderr)?.[1] ?? n);
        issue = result.stderr.match(/SyntaxError:.*/)?.[0] ?? issue;
      }
    }
    if (issue) return "Line " + line(n) + ": " + issue.slice(0, 240);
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
  return reloadConflict(source, controls, line);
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
