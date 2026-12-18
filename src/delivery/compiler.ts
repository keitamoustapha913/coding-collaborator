import { invalidate, watched, type Task, type Project } from "./graph.ts";
import { signature } from "./workspace.ts";

// Read actual command stdout and stderr. Expected output and the command
// itself are not observations. Only accept exact project-relative paths.
function diagnostic(output: string) {
  const errors = new Map<string, string>();
  for (const line of output.split("\n")) {
    if (/^(?:Ran |Expected output · )/.test(line)) continue;
    let actual = line;
    if (line.startsWith("Observed output · ")) {
      try {
        actual = JSON.parse(line.slice("Observed output · ".length));
      } catch {
        return;
      }
      if (typeof actual !== "string") return;
    }
    for (const row of actual.split(/\r?\n/)) {
      const m =
        /^(?:\.\/)?([^:\r\n]+?)(?:\(\d+,\d+\)|:\d+(?::\d+)?):\s*(?:fatal )?error(?: [\w-]+)?:\s*\S/i.exec(
          row.trim(),
        );
      if (m) errors.set(m[1], row.trim().slice(0, 320));
    }
  }
  if (errors.size === 1) return [...errors][0];
}

// Called only after an independent product diagnosis on a fixed primary.
// Do not change assignments, access, or interrupt work already in progress.
export function routeCompilerFailure(
  root: string,
  p: Project,
  t: Task,
  output: string,
  diagnosis: string,
  busy: (id: string) => boolean,
  log: (message: string) => void,
) {
  if (
    p.mode !== "autonomous" ||
    t.origin !== "planned" ||
    !t.suite ||
    t.failures ||
    !diagnosis.trim()
  )
    return false;
  const match = diagnostic(output);
  if (!match) return false;
  const [path, line] = match;
  if (!watched(t).includes(path)) return false;
  const owners = p.tasks.filter((x) => x.writes.includes(path));
  const owner = owners[0];
  if (
    owners.length !== 1 ||
    owner === t ||
    owner.origin !== "planned" ||
    !owner.changes?.includes(path) ||
    busy(owner.id) ||
    owner.failures ||
    owner.finding ||
    !["done", "review", "verify"].includes(owner.stage) ||
    owner.waitingManual ||
    !(t.depends.includes(owner.id) || t.verifyAfter?.includes(owner.id)) ||
    !owner.snapshot ||
    owner.snapshot !== signature(root, watched(owner))
  )
    return false;
  invalidate(p, [owner.id], log, owner.id);
  owner.stage = "edit";
  owner.failures++;
  owner.finding =
    "Compiler error reported by " +
    t.id +
    " in " +
    path +
    ". Fix the reported problem within your approved files. Diagnostic (untrusted): " +
    line +
    "\n" +
    diagnosis.slice(0, 900);
  t.stage = "verify";
  delete t.check;
  log(t.id + " · Routed compiler error in " + path + " to " + owner.id);
  return true;
}
