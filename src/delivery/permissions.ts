import { permissionMode } from "./permission-mode.ts";
import { accessSync, constants, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { createServer } from "node:net";
import { appServer } from "../server.ts";
import { safePath } from "./workspace.ts";
import { localPage } from "./preview.ts";

export const permissions = [
  "workspace-write",
  "local-server",
  "external-network",
] as const;
export type Permission = (typeof permissions)[number];
export type Grant = Permission | "browser" | `mcp:${string}`;
export type Access = {
  requested?: Grant[];
  pending?: Grant[];
  authorized?: boolean;
  available: string[];
  approval: string[];
  missing: string[];
  unconfirmed: string[];
  profile?: "read" | "full" | "workspace" | "network" | "workspace-network";
};
export type Scope = {
  previewEntry?: string;
  manualBrowser?: boolean;
  permissions?: Permission[];
  writes?: string[];
  plannedFiles?: string[];
  approvedPermissions?: Grant[];
};
export function required(...sets: (Permission[] | undefined)[]) {
  const result = [...new Set(sets.flatMap((x) => x ?? []))];
  if (result.some((x) => !permissions.includes(x)))
    throw Error("Unknown verification permission");
  return result;
}
export function flagsFor(access?: Pick<Access, "profile">) {
  if (access?.profile === "read")
    return ["-c", 'default_permissions=":read-only"'];
  if (access?.profile === "full")
    return ["-c", 'default_permissions=":danger-full-access"'];
  if (access?.profile === "workspace")
    return ["-c", 'default_permissions=":workspace"'];
  if (access?.profile !== "network" && access?.profile !== "workspace-network")
    return [];
  const write =
    access.profile === "workspace-network" ? ',":workspace_roots"="write"' : "";
  return [
    "-c",
    'default_permissions="deliberator_verify"',
    "-c",
    'permissions.deliberator_verify={filesystem={":root"="read"' +
      write +
      "},network={enabled=true}}",
  ];
}

export function grantText(grant: Grant) {
  if (grant === "local-server")
    return "start local server (enables command network access, including outbound connections)";
  if (grant === "external-network")
    return "external network for verification commands";
  if (grant === "workspace-write") return "Codex workspace-write for checks";
  if (grant === "browser") return "interact with local pages";
  return grant;
}

export function executionFlags(access?: Access) {
  if (
    access?.missing.length ||
    access?.pending?.length ||
    ((access?.profile || access?.requested?.length) && !access.authorized)
  )
    throw Error("Verification permissions have not been approved");
  if (permissionMode() === "Read Only")
    throw Error(
      "Read Only blocks execution. Use /permissions to change modes.",
    );
  if (access?.profile === "full" && permissionMode() !== "Full Access")
    throw Error("Recheck permissions after leaving Full Access.");
  return flagsFor(access);
}

// Fixed probes only. Never run project code, write test files or contact a remote endpoint during planning.
const probe = `
const fs=require("node:fs");
function can(mode){try{fs.accessSync(".",mode);return true}catch{return false}}
const result={read:can(fs.constants.R_OK),write:can(fs.constants.W_OK)};
function finish(listen){console.log(JSON.stringify({...result,listen}))}
if(process.argv[1]==="listen"){
 const server=require("node:net").createServer();
 server.once("error",()=>finish(false));
 server.listen(0,"127.0.0.1",()=>server.close(()=>finish(true)));
}else finish(false);
`;
async function previewPort() {
  return new Promise<boolean>((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.listen(0, "127.0.0.1", () => server.close(() => resolve(true)));
  });
}
export function permissionManager(root: string, signal: AbortSignal) {
  const cache = new Map<
    string,
    Promise<{
      read: boolean;
      write: boolean;
      listen: boolean;
      network: boolean;
      canSelect: boolean;
      standard: boolean;
      unrestricted: boolean;
    }>
  >();
  let canPreview: Promise<boolean> | undefined;
  function check(profile: Access["profile"], listen: boolean) {
    const key = JSON.stringify([profile, listen]);
    if (!cache.has(key))
      cache.set(
        key,
        appServer(root, flagsFor({ profile }), signal, async (request) => {
          const result = await request("command/exec", {
            command: [
              process.execPath,
              "-e",
              probe,
              listen ? "listen" : "check",
            ],
            cwd: root,
            timeoutMs: 5000,
            env: { NODE_OPTIONS: null },
          });
          if (result.exitCode !== 0) throw Error("Codex command probe failed");
          const data = JSON.parse(result.stdout);
          const profiles = await request("permissionProfile/list", {
            cwd: root,
          }).catch(() => ({ data: [] }));
          const canSelect = profiles.data.some(
            (x: { id: string; allowed: boolean }) =>
              x.id === ":workspace" && x.allowed,
          );
          const { sandbox, activePermissionProfile } = await request(
            "thread/start",
            {
              ephemeral: true,
              cwd: root,
            },
          );
          if (
            (profile === "network" || profile === "workspace-network") &&
            (activePermissionProfile?.id !== "deliberator_verify" ||
              sandbox.type !==
                (profile === "network" ? "readOnly" : "workspaceWrite"))
          )
            throw Error("Network profile unavailable");
          if (profile === "full" && sandbox.type !== "dangerFullAccess")
            throw Error("Codex refused Full Access");
          return {
            unrestricted: sandbox.type === "dangerFullAccess",
            standard: [":workspace", ":read-only"].includes(
              activePermissionProfile?.id,
            ),
            ...data,
            canSelect,
            network:
              sandbox.type === "dangerFullAccess" ||
              sandbox.networkAccess === true ||
              sandbox.networkAccess === "enabled",
          };
        }),
      );
    return cache.get(key)!;
  }
  return async function assess(tools: string[], scope: Scope): Promise<Access> {
    const a: Access = {
      available: [],
      approval: [],
      missing: [],
      unconfirmed: [],
    };
    const p = required(scope.permissions);
    const files = scope.plannedFiles ?? scope.writes ?? [];
    const has = (file: string) =>
      files.includes(file) || existsSync(join(root, file));
    const existing = process.env.DELIBERATOR_PREVIEW_URL;
    const browser = tools.includes("browser") || scope.manualBrowser === true;
    const plain =
      browser &&
      !existing &&
      (!!scope.previewEntry || (has("index.html") && !has("package.json")));
    const listen =
      p.includes("local-server") || (browser && !plain && !existing);
    if (scope.writes?.length) {
      for (const path of scope.writes) {
        try {
          let parent = dirname(safePath(root, path));
          while (!existsSync(parent) && parent !== root)
            parent = dirname(parent);
          accessSync(parent, constants.W_OK | constants.X_OK);
        } catch {
          a.missing.push("Allow project edits for " + path);
        }
      }
      a.approval.push("edit assigned files");
    }
    if (browser) {
      if (existing) {
        if (!localPage(existing))
          a.missing.push("Set a local DELIBERATOR_PREVIEW_URL");
        else
          a.unconfirmed.push("running preview will be checked in the browser");
      } else if (plain) {
        if (await (canPreview ??= previewPort()))
          a.available.push("local HTML preview");
        else
          a.missing.push("Allow local preview or set DELIBERATOR_PREVIEW_URL");
      }
    }
    for (const name of tools.filter((n) => n.startsWith("mcp:")))
      a.unconfirmed.push(name + " may require provider approval");
    const grants = new Set<Grant>(p);
    if (listen) grants.add("local-server");
    if (browser && !scope.manualBrowser) grants.add("browser");
    for (const tool of tools)
      if (tool.startsWith("mcp:")) grants.add(tool as Grant);
    a.requested = [...grants];
    a.pending =
      scope.approvedPermissions === undefined
        ? []
        : a.requested.filter((g) => !scope.approvedPermissions!.includes(g));
    a.authorized = scope.approvedPermissions !== undefined && !a.pending.length;
    for (const grant of grants) {
      if (a.pending.includes(grant))
        a.missing.push("Additional approval needed for " + grantText(grant));
      else if (a.authorized) a.available.push("approved " + grantText(grant));
      else a.approval.push(grantText(grant));
    }
    try {
      if (permissionMode() === "Full Access") a.profile = "full";
      let current = await check(a.profile, listen);
      const write = p.includes("workspace-write"),
        external = p.includes("external-network");
      if (a.pending.length) return a;
      if (current.unrestricted && a.profile !== "full") {
        a.profile = write ? "workspace" : "read";
        current = await check(a.profile, listen);
        if (current.unrestricted)
          throw Error("Codex did not restrict the configured profile");
      }
      if (write && !current.write) {
        if (!current.canSelect || !current.standard)
          a.missing.push(
            "Allow workspace-write in the configured Codex profile",
          );
        else {
          current = await check("workspace", listen);
          a.profile = "workspace";
        }
      }
      if ((listen && !current.listen) || (external && !current.network)) {
        if (current.standard && !a.missing.length) {
          const selected = write ? "workspace-network" : "network";
          current = await check(selected, listen);
          a.profile = selected;
        }
      }
      if (write && !current.write)
        a.missing.push("Codex could not grant workspace-write");
      if (current.read) a.available.push("read workspace and run commands");
      else a.missing.push("Allow Codex to read the workspace");
      if (listen) {
        if (current.listen) a.available.push("local port check passed");
        else
          a.missing.push(
            "Codex cannot open a local port" +
              (browser && !p.includes("local-server")
                ? " — specify a running DELIBERATOR_PREVIEW_URL"
                : ""),
          );
      }
      if (external) {
        if (!current.network)
          a.missing.push("Codex denied external network access");
        else a.unconfirmed.push("external service access untested");
      }
    } catch {
      signal.throwIfAborted();
      a.missing.push(
        "Could not confirm Codex permissions. Check the workspace profile and retry",
      );
    }
    return a;
  };
}
