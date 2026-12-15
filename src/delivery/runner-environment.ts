import type { Check } from "./workspace.ts";

// The helper is installed in memory, never written to the project. Apply
// environment changes only in this process and its own children. No host
// package search, installs or additional grants.
export function runnerEnvironment(
  check: Check,
  program: string,
  roots: string[],
  scratch?: string,
) {
  if (
    check.runtime !== "python" ||
    !/^\s*(?:from\s+deliberator_runner\s+import|import\s+deliberator_runner\b)/m.test(
      check.script,
    )
  )
    return program;
  const helper = `
import os,sys
from pathlib import Path
_root=Path.cwd().resolve()
_approved={Path(p).resolve() for p in ${JSON.stringify(roots)}}
_scratch=${JSON.stringify(scratch ?? "")}
def configure(env):
    values=dict(env)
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
`;
  return (
    "import types,sys\nm=types.ModuleType('deliberator_runner')\nexec(" +
    JSON.stringify(helper) +
    ",m.__dict__)\nsys.modules[m.__name__]=m\nexec(compile(" +
    JSON.stringify(program) +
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
    /Socket path too long: .*SingletonSocket/i.test(output) &&
    /TMPDIR/.test(check.script)
  )
    return "Chrome's socket path exceeded the limit. Remove nested TMPDIR overrides for browser children. Inherit the runner's temporary directory, keep disposable application data separate and preserve all checks.";
  if (
    check.runtime === "python" &&
    /ModuleNotFoundError: No module named/.test(output) &&
    (/os\.environ\.update\s*\(/.test(check.script) ||
      check.script.includes("deliberator_runner"))
  )
    return "Updating os.environ alone does not set sys.path. Use from deliberator_runner import configure and env=configure(env) with existing project runner settings before importing the application. Use only declared package roots and workspace modules. If a dependency is available only through the approved runner, use that runner. No installs, new access or product edits.";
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
