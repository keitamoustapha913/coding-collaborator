import { requestGate } from "./request-gate.ts";
// Demonstrate the same direct project calls that setup preflight requires.
// Bind callback arguments at construction, before a runner can reassign names.
export const localServerExample =
  "with local_server(lambda folder, config=config: config(folder), lambda env, port, start=start: start(env,port), lambda env, build=build: build(env), required=[...]) as (env,url):";

import type { Check } from "./workspace.ts";

// The helper is installed in memory, never written to the project. Apply
// environment changes only in this process and its own children. No host
// package search, installs or additional grants.
export function runnerEnvironment(
  check: Check,
  program: string,
  roots: string[],
  scratch?: string,
  allowServer = false,
) {
  const child =
    check.runtime === "python" && /\bsubprocess\b/.test(check.script);
  const wrapped = child ? childDiagnostics(program) : program;
  if (
    check.runtime !== "python" ||
    !/^\s*(?:from\s+deliberator_runner\s+import|import\s+deliberator_runner\b)/m.test(
      check.script,
    )
  )
    return wrapped;
  const helper = `
import os,sys
${allowServer && scratch && /\bplaywright_routes\b/.test(check.script) ? "playwright_routes=" + JSON.stringify(requestGate) : ""}
from pathlib import Path
_root=Path.cwd().resolve()
_approved={Path(p).resolve() for p in ${JSON.stringify(roots)}}
_scratch=${JSON.stringify(scratch ?? "")}
def configure(env,required=()):
    values=dict(env)
    if any(not values.get(k) for k in required):
        raise RuntimeError("Missing disposable runner settings. Use the approved project configuration before login.")
    if _scratch:
        for key in ("TMPDIR","TEMP","TMP"):
            values[key]=_scratch
    paths=[]
    for entry in values.get("PYTHONPATH","").split(os.pathsep):
        if not entry: continue
        p=Path(entry).resolve()
        if p not in _approved and not p.is_relative_to(_root): continue
        if p.is_dir() and str(p) not in paths: paths.append(str(p))
    if "PYTHONPATH" in values:
        values["PYTHONPATH"]=os.pathsep.join(paths)
    os.environ.update(values)
    sys.path[:0]=[p for p in paths if p not in sys.path]
    return values

from contextlib import contextmanager
# Only an explicitly disposable runner can opt in. Keep separate snapshots
# for each actor. A fresh copy cannot carry writes back to the next check.
@contextmanager
def actor_sessions(login,identify,reset):
    from copy import deepcopy
    states={}
    active=True
    def checkout(actor):
        if not active or not isinstance(actor,str) or not actor.strip():
            raise ValueError("An active disposable test actor is required")
        if reset() is not True:
            states.clear()
            raise RuntimeError("Could not confirm isolated test data")
        for _ in range(2):
            if actor not in states:
                states[actor]=deepcopy(login(actor))
            copy=deepcopy(states[actor])
            if identify(copy)==actor: return copy
            del states[actor]
        raise RuntimeError("Disposable session identity did not match")
    try:
        yield checkout
    finally:
        active=False
        states.clear()

@contextmanager
def local_server(config,start,build=None,required=()):
    if not _scratch or not ${allowServer ? "True" : "False"}:
        raise PermissionError("Requires approved workspace-write and local-server")
    import socket,tempfile,time
    previous=dict(os.environ)
    paths=sys.path[:]
    try:
        with tempfile.TemporaryDirectory(dir=_scratch) as folder:
            original=config(Path(folder))
            env=configure(original,required)
            # Preserve the native runner's child environment. The main
            # interpreter still imports only workspace and approved roots.
            if "PYTHONPATH" in original: env["PYTHONPATH"]=original["PYTHONPATH"]
            if build is not None: build(env)
            with socket.socket() as sock:
                sock.bind(("127.0.0.1",0))
                port=sock.getsockname()[1]
            proc=start(env,port)
            try:
                deadline=time.monotonic()+10
                while True:
                    if proc.poll() is not None: raise RuntimeError("Project server exited before readiness")
                    try:
                        with socket.create_connection(("127.0.0.1",port),timeout=.25): break
                    except OSError:
                        if time.monotonic()>=deadline: raise TimeoutError("Project server did not start")
                        time.sleep(.05)
                yield env,"http://127.0.0.1:"+str(port)
            finally:
                if proc.poll() is None: proc.terminate()
                import subprocess
                try: proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait(timeout=3)
    finally:
        sys.path[:]=paths
        os.environ.clear()
        os.environ.update(previous)
`;
  return (
    "import types,sys\nm=types.ModuleType('deliberator_runner')\nexec(" +
    JSON.stringify(helper) +
    ",m.__dict__)\nsys.modules[m.__name__]=m\nexec(compile(" +
    JSON.stringify(wrapped) +
    ",'<verification>','exec'),{'__name__':'__main__'})"
  );
}

// These are failures of the generated harness, never grounds for approving
// an outcome, changing a primary command or editing application sources.
export function setupProblem(check: Check, output: string) {
  if (
    !["node", "python"].includes(check.runtime) ||
    /AssertionError| != expected |permission denied|EPERM|EACCES/i.test(output)
  )
    return;
  if (
    check.runtime === "python" &&
    /TypeError: expected BaseHandler instance.*http\.cookiejar\.CookieJar/.test(
      output,
    ) &&
    /\bbuild_opener\s*\(/.test(check.script)
  )
    return "CookieJar is storage, not a handler. Pass urllib.request.HTTPCookieProcessor(jar) to build_opener. Keep a separate jar per actor, preserve login and never print cookies.";
  if (
    check.runtime === "python" &&
    /(?:os\.py"|<frozen os>"), line \d+, in __getitem__/.test(output) &&
    /KeyError: ['"][A-Za-z_][A-Za-z_0-9]*['"]/.test(output) &&
    /os\.environ\s*\[/.test(check.script) &&
    /\b(?:env|environ)\s*=/.test(check.script)
  )
    return "An environment lookup failed. Use the disposable configuration returned by the existing project runner for this case. Apply env=configure(env,required=[...]) before login and pass env to children. Never supply invented settings or print their values.";
  if (
    /Socket path too long: .*SingletonSocket/i.test(output) &&
    /TMPDIR/.test(check.script)
  )
    return "Chrome's socket path exceeded the limit. Remove nested TMPDIR overrides for browser children. Inherit the runner's temporary directory, keep disposable application data separate and preserve all checks.";
  if (
    check.runtime === "python" &&
    /ModuleNotFoundError: No module named/.test(output) &&
    (/os\.environ\.update\s*\(/.test(check.script) ||
      check.script.includes("deliberator_runner"))
  ) {
    const name =
      /ModuleNotFoundError: No module named ['"]([A-Za-z_][\w.]{0,62})['"]/.exec(
        output,
      )?.[1];
    const hint =
      name && !/password|secret|credential|token|[a-z0-9_]{30}/i.test(name)
        ? "Missing Python module " + name + ". "
        : "";
    if (name === "playwright" || name?.startsWith("playwright."))
      return (
        hint +
        "Check the declared browser driver runtime. For approved Node Playwright, launch the existing Node driver from the Python runner. No installation or new access."
      );
    return (
      hint +
      (/\bconfigure\s*\(/.test(check.script)
        ? "The script already calls configure. It activates only workspace and approved package roots. Check PYTHONPATH points to the actual module directory and configure updates sys.path before imports. If the module belongs to another task, use the approved runner or inspect its live reviewed evidence for cross-checks. Keep every independently required execution and assertion. Do not retry the same import or bypass path restrictions. No installs, new access or product edits."
        : "Updating os.environ alone does not set sys.path. Use from deliberator_runner import configure and env=configure(env) with existing project runner settings before importing the application. Use only declared package roots and workspace modules. If a dependency is available only through the approved runner, use that runner. No installs, new access or product edits.")
    );
  }
  if (
    /ERR_AMBIGUOUS_MODULE_SYNTAX|require is not defined in ES module scope/.test(
      output,
    )
  )
    return "The generated script mixes Node module formats. Use one format throughout, preserving every assertion.";
  if (
    /^(?:Invalid comparison record|No valid comparison records\.)/m.test(
      output,
    ) &&
    /deliberatorChecks|deliberator_checks/.test(check.script)
  )
    return "Report real observations via compare with short labels and JSON values. Use decimal strings for large identifiers in JavaScript. Retain every original expectation, assertion and failure.";
}

// Produce an import-only recipe from the approved command, current source
// and declared entry points. Never execute it or guess a project location.
export function requiresModuleLoader(setup: string) {
  return (
    /\bimportlib(?:\.util\b|(?![.\w]))/.test(setup) &&
    !/runpy|(?:without|avoid|do not use)\s+importlib/i.test(setup)
  );
}
export function runnerBindings(
  commands: { argv: string[] }[] | undefined,
  setup: string,
  calls: string[],
  sources: { path: string; content: string | null }[],
) {
  if (/\bimportlib\b/.test(setup) && !requiresModuleLoader(setup)) return;
  const bySpec = requiresModuleLoader(setup);
  if (
    bySpec === setup.includes("runpy.run_path") ||
    !calls.length ||
    calls.some((name) => !/^\w{1,60}$/.test(name))
  )
    return;
  const paths = new Set(
    (commands ?? []).flatMap(({ argv }) => {
      if (!/^python(?:3(?:\.\d+)?)?$/.test(argv[0])) return [];
      const file = argv[1] === "-B" ? argv[2] : argv[1];
      return file && /^[\w./-]+\.py$/.test(file) && setup.includes(file)
        ? [file]
        : [];
    }),
  );
  if (paths.size !== 1) return;
  const [file] = paths;
  const source = sources.find((s) => s.path === file)?.content;
  if (
    !source ||
    !calls.every((name) =>
      new RegExp("^def\\s+" + name + "\\s*\\(", "m").test(source),
    )
  )
    return;
  if (bySpec)
    return [
      "import importlib.util, sys",
      'runner_spec = importlib.util.spec_from_file_location("_verification_runner", ' +
        JSON.stringify(file) +
        ")",
      "runner = importlib.util.module_from_spec(runner_spec)",
      "sys.modules[runner_spec.name] = runner",
      "runner_spec.loader.exec_module(runner)",
      ...calls.map((name) => name + " = runner." + name),
    ].join("\n");
  return [
    "import runpy",
    "runner = runpy.run_path(" + JSON.stringify(file) + ")",
    ...calls.map((name) => name + " = runner[" + JSON.stringify(name) + "]"),
  ].join("\n");
}

// A CalledProcessError normally prints the entire command, often an inline
// program, hiding the captured failure. Keep the nonzero exit and expose
// only recognized failure categories and numeric source positions.
function childDiagnostics(program: string) {
  return `import subprocess as _child,sys as _sys,re as _re
try:
 exec(compile(${JSON.stringify(program)},'<verification>','exec'),{'__name__':'__main__'})
except (_child.CalledProcessError,RuntimeError) as _err:
 _failed=_err if isinstance(_err,_child.CalledProcessError) else None
 _tb=_err.__traceback__
 _line=0
 while _tb:
  if _tb.tb_frame.f_code.co_filename=='<verification>':
   _line=_tb.tb_lineno
   if isinstance(_err,RuntimeError):
    _results=[x for x in _tb.tb_frame.f_locals.values() if type(x) is _child.CompletedProcess and x.returncode]
    _failed=_results[0] if len(_results)==1 else None
  _tb=_tb.tb_next
 if _failed is None: raise
 _raw=_failed.stderr or b""
 _text=(_raw.decode("utf8","replace") if isinstance(_raw,bytes) else str(_raw))[-8192:]
 _kind=next((k for k in ("AssertionError","TimeoutError","strict mode violation","SyntaxError","ReferenceError","TypeError","ERR_MODULE_NOT_FOUND","ECONNREFUSED","TargetClosedError") if k in _text),"unclassified" if _text else "no captured stderr")
 _location=r"(?:\\.[cm]?js|\\[eval[0-9]*\\]|\\[stdin\\]|<anonymous>):([0-9]{1,6}:[0-9]{1,6})"
 _pos=_re.search(r"(?m)^[ \\t]+at [^\\n]*?"+_location,_text) or _re.search(_location,_text)
 if isinstance(_err,RuntimeError) and (_kind in ("unclassified","no captured stderr") or "AssertionError" in str(_err)): raise
 _wait=next((k for k in ("getByRole","getByText","locator","waitForResponse","waitForSelector","waitForURL") if k in _text),"") if _kind=="TimeoutError" else ""
 print("Child failure at launcher line",_line,"child exit",int(_failed.returncode),_kind,_wait,"child line "+_pos[1] if _pos else "",file=_sys.stderr)
 raise SystemExit(1)`;
}
