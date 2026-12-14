import { lstatSync } from "node:fs";
import { join } from "node:path";
import {
  files,
  hash,
  signature,
  type Check,
  type Observation,
} from "./workspace.ts";
import type { Task } from "./graph.ts";
import { nativeCheck } from "./environment.ts";

export function localSuite(t: Task) {
  return (
    !!t.suite &&
    !t.manualBrowser &&
    !t.tools?.some(
      (x) => x.startsWith("env:") || x.startsWith("mcp:") || x === "browser",
    ) &&
    !t.services?.some(
      (s) => s.remote || s.credentials.length || s.settings.length,
    ) &&
    (t.permissions ?? []).every(
      (x) => x !== "external-network" && t.approvedPermissions?.includes(x),
    )
  );
}

// Avoid hashing large trees for an optional optimization. Untracked project
// sources matter too, since two tasks can watch different parts of the app.
function fingerprint(root: string) {
  try {
    const paths = files(root);
    if (paths.length > 2000) return;
    let bytes = 0;
    for (const f of paths)
      if ((bytes += lstatSync(join(root, f)).size) > 32 * 1024 * 1024) return;
    return signature(root, paths);
  } catch {
    return;
  }
}

export function suiteRunner(root: string, signal: AbortSignal) {
  const cache = new Map<
    string,
    { owner: string; result: Promise<Observation> }
  >();
  return async function run(
    t: Task,
    check: Check,
    execute: (check: Check) => Promise<Observation>,
    log: (msg: string) => void,
  ): Promise<Observation> {
    const access = t.readiness?.access;
    if (
      !t.suite?.isolated ||
      !localSuite(t) ||
      !access?.authorized ||
      access.pending?.length ||
      access.missing.length ||
      t.readiness?.missing.length ||
      t.suite.check.script !== check.script ||
      check.runtime !== "command"
    )
      return execute(check);
    const commands = nativeCheck(check, t.tools)!;
    const share =
      t.origin === "planned" && !t.finding && !t.failures && !t.escalations;
    const snapshot = share ? fingerprint(root) : undefined;
    const environment = JSON.stringify([
      t.readiness,
      t.tools,
      t.permissions,
      t.services,
    ]);
    const output: string[] = [];
    // Repeating a command within a suite explicitly asks for another run.
    const seen = new Set<string>();
    for (const cmd of commands) {
      signal.throwIfAborted();
      const one = { ...check, script: JSON.stringify([cmd]) };
      const key =
        snapshot &&
        !seen.has(one.script) &&
        hash(JSON.stringify([snapshot, environment, one]));
      seen.add(one.script);
      const prior = key ? cache.get(key) : undefined;
      if (prior && prior.owner !== t.id) {
        const result = await prior.result.catch(() => undefined);
        signal.throwIfAborted();
        if (
          result?.ok &&
          result.exit === 0 &&
          result.output.trim() &&
          fingerprint(root) === snapshot
        ) {
          log("Reused isolated browser observation from " + prior.owner);
          output.push(
            "Shared observation from " + prior.owner + "\n" + result.output,
          );
          continue;
        }
      }
      const result = execute(one);
      const entry = { owner: t.id, result };
      if (key) cache.set(key, entry);
      let observed: Observation;
      try {
        observed = await result;
      } finally {
        if (key && cache.get(key) === entry) cache.delete(key);
      }
      signal.throwIfAborted();
      if (
        !observed.ok &&
        observed.exit !== null &&
        observed.exit !== 0 &&
        /\bEADDRINUSE\b|\[Errno 98\] Address already in use/i.test(
          observed.output,
        ) &&
        !/AssertionError|permission denied|EPERM/i.test(observed.output)
      ) {
        log("Temporary port conflict · retrying isolated browser command once");
        observed = await execute(one);
      }
      if (
        key &&
        observed.ok &&
        observed.exit === 0 &&
        observed.output.trim() &&
        fingerprint(root) === snapshot
      )
        cache.set(key, { owner: t.id, result: Promise.resolve(observed) });
      output.push(observed.output);
      if (!observed.ok) return { ...observed, output: output.join("\n") };
    }
    return { ok: true, exit: 0, output: output.join("\n") };
  };
}
