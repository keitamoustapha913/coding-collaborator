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

export function localSuitePlan(t: Task) {
  return (
    !!t.suite &&
    !t.manualBrowser &&
    !t.tools?.some(
      (x) => x.startsWith("env:") || x.startsWith("mcp:") || x === "browser",
    ) &&
    !t.services?.some(
      (s) => s.remote || s.credentials.length || s.settings.length,
    ) &&
    !t.permissions?.includes("external-network")
  );
}

export function localSuite(t: Task) {
  return (
    localSuitePlan(t) &&
    (t.permissions ?? []).every((k) => t.approvedPermissions?.includes(k))
  );
}

// Avoid hashing large trees for an optional optimization. Untracked project
// sources matter too, since two tasks can watch different parts of the app.
export function fingerprint(root: string) {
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

function suiteContext(t: Task) {
  return JSON.stringify([
    t.readiness,
    t.tools,
    t.permissions,
    t.services,
    t.runnerSettings,
  ]);
}
function stamp(
  t: Task,
  check: Check,
  snapshot: string,
  commands: NonNullable<Observation["reuse"]>["commands"],
) {
  return hash(
    JSON.stringify([
      snapshot,
      t.id,
      t.revision,
      suiteContext(t),
      t.approvedPermissions,
      check,
      commands,
    ]),
  );
}

// Bind evidence to this consumer, not just the task that launched the process.
// The controller establishes command freshness. Only a reviewer can establish
// whether those observations prove each required behavior.
export function currentReuse(root: string, t: Task) {
  const obs = t.observation;
  if (!obs?.reuse) return true;
  const access = t.readiness?.access;
  if (
    !obs.ok ||
    obs.exit !== 0 ||
    !obs.output.trim() ||
    !t.check ||
    t.check.runtime !== "command" ||
    !t.suite?.isolated ||
    t.suite.check.script !== t.check.script ||
    t.origin !== "planned" ||
    !localSuite(t) ||
    !access?.authorized ||
    access.pending?.length ||
    access.missing.length ||
    t.readiness?.missing.length
  )
    return false;
  const snapshot = fingerprint(root);
  return (
    !!snapshot &&
    obs.reuse.stamp === stamp(t, t.check, snapshot, obs.reuse.commands)
  );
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
      t.origin === "planned" &&
      !t.finding &&
      !t.failures &&
      !t.escalations &&
      !t.extraChecks?.length;
    const snapshot = share ? fingerprint(root) : undefined;
    const environment = suiteContext(t);
    const reused: NonNullable<Observation["reuse"]>["commands"] = [];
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
          reused.push({ index: output.length, owner: prior.owner });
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
    return {
      ok: true,
      exit: 0,
      output: output.join("\n"),
      ...(snapshot && reused.length
        ? {
            reuse: {
              stamp: stamp(t, check, snapshot, reused),
              commands: reused,
            },
          }
        : {}),
    };
  };
}

// A feature can have several independently reviewed requirements. Coalesce
// identical isolated programs, never their bindings, assertions or verdicts.
// The cache lives only for the current delivery run.
export function featureCaseRunner(root: string, signal: AbortSignal) {
  const cache = new Map<
    string,
    { owner: string; result: Promise<Observation> }
  >();
  return (
    task: Task,
    state: string | undefined,
    primary: Observation,
    log: (msg: string) => void,
  ) => {
    const access = task.readiness?.access;
    const context =
      state &&
      task.feature &&
      task.origin === "planned" &&
      task.suite?.isolated &&
      localSuite(task) &&
      access?.authorized &&
      !access.pending?.length &&
      !access.missing.length &&
      !task.readiness?.missing.length &&
      !task.finding &&
      !task.failures &&
      !task.escalations &&
      !task.failedAt &&
      !task.retryKey &&
      !task.tickets?.length &&
      !task.specialistReview &&
      !task.verificationIssue &&
      !task.extraChecks?.length &&
      !task.clarification &&
      !task.services?.length &&
      !task.runnerSettings?.length &&
      primary.ok &&
      primary.exit === 0 &&
      primary.output.trim() &&
      hash(
        JSON.stringify([
          state,
          task.feature,
          task.revision,
          suiteContext(task),
          task.approvedPermissions,
          task.suite.check,
        ]),
      );
    const seen = new Set<string>();
    return async (part: Check, execute: () => Promise<Observation>) => {
      signal.throwIfAborted();
      if (!context || !state || !task.suite) return execute();
      const key = hash(
        JSON.stringify([context, part.runtime, part.permissions, part.script]),
      );
      if (seen.has(key)) return execute();
      seen.add(key);
      const prior = cache.get(key);
      if (prior && prior.owner !== task.id) {
        const value = await prior.result.catch(() => undefined);
        signal.throwIfAborted();
        if (
          value?.ok &&
          value.exit === 0 &&
          value.output.trim() &&
          fingerprint(root) === state
        ) {
          // Use the same full-workspace freshness check as shared primary output.
          primary.reuse ??= {
            commands: [],
            stamp: stamp(task, task.suite.check, state, []),
          };
          log("Shared isolated feature check from " + prior.owner);
          return {
            ...value,
            output:
              "Shared isolated feature check from " +
              prior.owner +
              "\n" +
              value.output,
          };
        }
      }
      const result = execute();
      if (cache.size < 128) cache.set(key, { owner: task.id, result });
      return result;
    };
  };
}
