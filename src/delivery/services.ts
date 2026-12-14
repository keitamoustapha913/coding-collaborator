import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { appServer } from "../server.ts";
import { localPage } from "./preview.ts";
import type { Permission } from "./permissions.ts";
import { safePath } from "./workspace.ts";

export type Service = {
  name: string;
  credentials: string[];
  settings: string[];
  optional: boolean;
  remote: boolean;
};
export type ServiceStatus = Service & {
  present: string[];
  missing: string[];
  unknown: string[];
};
const variable = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
function names(values: string[]) {
  if (
    !Array.isArray(values) ||
    values.some((v) => typeof v !== "string" || !variable.test(v))
  )
    throw Error(
      "Supply environment variable names only for external dependencies.",
    );
  return [...new Set(values)];
}
export function mergeServices(...lists: (Service[] | undefined)[]) {
  const map = new Map<string, Service>();
  for (const service of lists.flatMap((l) => l ?? [])) {
    const { name, optional, remote } = service;
    if (
      typeof name !== "string" ||
      !/^[_\p{L}\d][\p{L}\d ._+()-]{0,79}$/u.test(name) ||
      typeof optional !== "boolean" ||
      typeof remote !== "boolean"
    )
      throw Error("Use a short service name without URLs or access details.");
    const key = name.toLowerCase() + "-" + optional;
    const prior = map.get(key);
    const credentials = names([
      ...(prior?.credentials ?? []),
      ...names(service.credentials),
    ]);
    const settings = names([
      ...(prior?.settings ?? []),
      ...names(service.settings),
    ]).filter((n) => !credentials.includes(n));
    map.set(key, {
      name,
      credentials,
      settings,
      remote: remote || !!prior?.remote,
      optional,
    });
  }
  return [...map.values()];
}

// A configured preview is validated as loopback by the browser driver.
// Keep unrelated remote dependencies and explicit permissions intact.
export function previewScope(
  services: Service[],
  permissions: Permission[],
  url: string | undefined,
) {
  if (!url || !localPage(url)) return { services, permissions };
  const mapped = services.map((s) =>
    s.remote &&
    !s.credentials.length &&
    s.settings.length === 1 &&
    s.settings[0] === "DELIBERATOR_PREVIEW_URL"
      ? { ...s, remote: false }
      : s,
  );
  const onlyPreview =
    mapped.some((s, i) => s !== services[i]) &&
    !mapped.some((s) => s.remote || s.credentials.length);
  return {
    services: mapped,
    permissions: onlyPreview
      ? permissions.filter((x) => x !== "external-network")
      : permissions,
  };
}

// Supply names and source locations only. Never load a private dotenv file.
export function dependencyHints(root: string, inventory: string[]) {
  const result: { path: string; variables: string[]; packages: string[] }[] =
    [];
  let remaining = 8_000_000;
  for (const path of [
    ".env.example",
    ".env.sample",
    ".env.template",
    ...inventory.filter((p) => p.endsWith("package.json")),
    ...inventory.filter((p) =>
      /\.(?:[cm]?[jt]sx?|py|rb|go|rs|java|php|ya?ml)$/.test(p),
    ),
  ]) {
    if (result.length >= 150 || remaining <= 0) break;
    try {
      const template = path.startsWith(".env.");
      const file = template ? join(root, path) : safePath(root, path);
      const st = lstatSync(file);
      if (!st.isFile() || st.size > 512000) continue;
      remaining -= st.size;
      const body = readFileSync(file, "utf8");
      const pattern = template
        ? /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/gm
        : /(?:\b(?:process\.env|import\.meta\.env|os\.environ|ENV)(?:\.|\[\s*["'])|\b(?:getenv|Getenv|os\.environ\.get|System\.getenv|env::var)\(\s*["']|\$\{)([A-Za-z_]\w*)/g;
      const variables = [
        ...new Set(
          Array.from(body.matchAll(pattern), (m) => m[1]).filter((x) =>
            variable.test(x),
          ),
        ),
      ].slice(0, 80);
      let packages: string[] = [];
      if (path.endsWith("package.json")) {
        const pkg = JSON.parse(body);
        packages = Object.keys({
          ...pkg.dependencies,
          ...pkg.optionalDependencies,
        })
          .filter((n) => /^(@[\w.-]+\/)?[\w.-]+$/.test(n))
          .slice(0, 100);
      }
      if (variables.length || packages.length)
        result.push({ path, variables, packages });
    } catch {
      /* Unreadable sources are not evidence of a dependency. */
    }
  }
  return result;
}

export function serviceInspector(root: string, signal: AbortSignal) {
  const checked = new Map<string, boolean>();
  return async (services: Service[]): Promise<ServiceStatus[]> => {
    const vars = [
      ...new Set(services.flatMap((s) => [...s.credentials, ...s.settings])),
    ].filter((k) => !checked.has(k));
    if (vars.length) {
      // Ask the same command environment as verification. Only booleans leave the probe.
      try {
        const result = await appServer(root, [], signal, (r) =>
          r("command/exec", {
            cwd: root,
            timeoutMs: 5000,
            env: { NODE_OPTIONS: null },
            command: [
              process.execPath,
              "-e",
              "const keys=JSON.parse(process.argv[1]);console.log(JSON.stringify(keys.map(k=>!!process.env[k]?.trim())))",
              JSON.stringify(vars),
            ],
          }),
        );
        if (result.exitCode === 0) {
          const flags = JSON.parse(result.stdout);
          if (
            Array.isArray(flags) &&
            flags.length === vars.length &&
            flags.every((f) => typeof f === "boolean")
          )
            vars.forEach((v, i) => checked.set(v, flags[i]));
        }
      } catch {
        signal.throwIfAborted();
      }
    }
    return services.map((s) => {
      const keys = [...s.credentials, ...s.settings];
      return {
        ...s,
        present: keys.filter((k) => checked.get(k)),
        missing: keys.filter((k) => checked.get(k) === false),
        unknown: keys.filter((k) => !checked.has(k)),
      };
    });
  };
}
export function describeService(s: ServiceStatus) {
  const status = (k: string) =>
    k +
    (s.present.includes(k)
      ? " present"
      : s.missing.includes(k)
        ? " missing"
        : " unconfirmed");
  return [
    s.name + (s.optional ? " (optional)" : " (required)"),
    ...s.credentials.map((k) => "credential " + status(k)),
    ...s.settings.map((k) => "setting " + status(k)),
    "service access unverified",
  ].join(" · ");
}
export function redact(text: string, services: Service[]) {
  for (const key of new Set(
    services.flatMap((s) => [...s.credentials, ...s.settings]),
  )) {
    const value = process.env[key];
    if (
      value?.trim() &&
      (value.length >= 6 || services.some((s) => s.credentials.includes(key)))
    )
      text = text.replaceAll(value, "[redacted]");
  }
  return text;
}

// A self-contained browser runner can create its own local test data. Only
// explicit user confirmation can reclassify listed missing names. A passing
// observation still requires a successful execution and review.
export function confirmRunnerSettings(
  t: import("./graph.ts").Task,
  text: string,
) {
  if (!t.suite || !t.waitingForTools || t.stage !== "blocked") return false;
  const match =
    /^(?:the )?(?:test )?runner (?:supplies|provides|creates) (?:these settings: )?([a-zA-Z0-9_, ]+)\.?$/i.exec(
      text.split(" Confirmed meaning — ", 1)[0].trim(),
    );
  if (!match) return false;
  const supplied = names(match[1].split(/[, ]+/).filter(Boolean));
  const missing = new Set(
    t.readiness?.services?.filter((s) => !s.remote).flatMap((s) => s.missing),
  );
  if (
    !supplied.length ||
    supplied.some((k) => !missing.has(k) || t.tools?.includes("env:" + k))
  )
    throw Error("List only missing local runner settings by name.");
  t.services = t.services?.map((s) =>
    s.remote
      ? s
      : {
          ...s,
          settings: s.settings.filter((k) => !supplied.includes(k)),
          credentials: s.credentials.filter((k) => !supplied.includes(k)),
        },
  );
  return true;
}
