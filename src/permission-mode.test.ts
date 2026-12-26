import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  permissionMenu,
  permissionMode,
  automaticGrant,
} from "./delivery/permission-mode.ts";
import { executionFlags } from "./delivery/permissions.ts";
import {
  automateLocal,
  directCheck,
  fileCapability,
  folderReply,
} from "./delivery/direct-file.ts";
import {
  briefing,
  inheritPermissions,
  topics,
  remaining,
} from "./delivery/briefing.ts";
import type { Project } from "./delivery/graph.ts";

function plan(root: string) {
  const ids = ["R-001", "FINAL"];
  return {
    status: "proposed",
    session: 5,
    contract: "a",
    tasks: ids.map((id) => ({
      id,
      tools: ["browser"],
      writes: [],
      previewEntry: "index.html",
      readiness: {
        missing: [],
        available: ["browser"],
        access: { requested: ["browser"], missing: [] },
      },
    })),
    briefing: briefing(
      [
        {
          kind: "setup",
          action:
            "Before source edits, confirm you can access the selected project folder " +
            root +
            " and open local HTML files in a browser.",
          tasks: ids,
        },
        {
          kind: "later",
          action:
            "Open " +
            root +
            "/index.html directly from the project folder in your browser and confirm the headings and working controls.",
          tasks: ids,
        },
      ],
      ids,
    ),
  } as unknown as Project;
}
test("terminal permissions require live confirmation, block read only and reject stale full access", () => {
  const menu = permissionMenu();
  assert.match(menu("/permissions")!, /Ask for approval/);
  menu("2");
  assert.ok(automaticGrant("browser"));
  assert.ok(!automaticGrant("external-network"));
  menu("/permissions 3");
  menu("yes", true);
  assert.equal(permissionMode(), "Approve for me");
  menu("no");
  menu("/permissions Full Access");
  menu("yes");
  assert.equal(permissionMode(), "Full Access");
  const access = {
    profile: "full" as const,
    available: [],
    approval: [],
    missing: [],
    unconfirmed: [],
    authorized: true,
  };
  assert.match(executionFlags(access).join(" "), /danger-full-access/);
  menu("/permissions 1");
  assert.throws(() => executionFlags(access), /Recheck/);
  menu("/permissions 4");
  assert.throws(() => executionFlags(), /Read Only/);
  menu("/permissions 1");
});
test("carry approvals only for equal grant scope and document contract", () => {
  const p = plan(tmpdir());
  p.briefing!.accepted = [topics(p)[0].key];
  for (const change of [
    "",
    "grant",
    "document",
    "target",
    "service",
    "file",
    "task",
  ]) {
    const next = plan(tmpdir());
    if (change === "grant") next.tasks[0].permissions = ["local-server"];
    if (change === "document") next.contract = "changed";
    if (change === "target") next.tasks[0].previewEntry = "other.html";
    if (change === "service") next.tasks[0].tools!.push("mcp:another/tool");
    if (change === "file") next.tasks[0].writes = ["new.js"];
    if (change === "task") next.tasks[0].id = "R-002";
    inheritPermissions(p, next);
    assert.equal(next.briefing!.accepted.length, change ? 0 : 1, change);
  }
});
test("only replace matched local setup and supported direct verification, preserving human steps", async () => {
  const root = tmpdir(),
    p = plan(root);
  assert.ok(folderReply(root, "the selected project folder is " + root));
  assert.ok(
    !folderReply(root, "the selected project folder is " + root + "/other"),
  );
  const s = new AbortController().signal;
  assert.equal(await automateLocal(root, p, s, async () => false), false);
  assert.equal(await automateLocal(root + "x", p, s, async () => true), false);
  p.briefing!.manual.push({
    kind: "later",
    action: "Open index.html directly on a physical phone",
    tasks: ["FINAL"],
  });
  let probes = 0;
  assert.ok(
    await automateLocal(root, p, s, async () => {
      probes++;
      return true;
    }),
  );
  assert.equal(probes, 1);
  assert.equal(p.tasks[1].directFile?.length, 1);
  assert.equal(p.briefing!.manual.length, 1);
  assert.match(p.briefing!.manual[0].action, /phone/);
  assert.equal(remaining(p)[0].type, "permission");
});
test("local HTML uses real file navigation, styles and actions, without accepting broken resources or symlinks", async (t) => {
  const s = AbortSignal.timeout(30000);
  if (!(await fileCapability(s))) return t.skip("No local browser");
  const root = mkdtempSync(join(tmpdir(), "deliberator test "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(
    join(root, "index.html"),
    '<link rel="stylesheet" href="style.css"><h1>New</h1><input><button>Add</button><output></output><script src="main.js"></script>',
  );
  writeFileSync(join(root, "style.css"), "h1{color:rgb(10,20,30)}");
  writeFileSync(
    join(root, "main.js"),
    'document.querySelector("button").onclick=()=>document.querySelector("output").textContent=location.protocol+document.querySelector("input").value',
  );
  const steps = async () => [
    { op: "fill" as const, selector: "input", value: "Example" },
    { op: "click" as const, selector: "button", value: "" },
  ];
  const result = await directCheck(
    root,
    "index.html",
    ["working controls"],
    s,
    steps,
  );
  assert.ok(result.ok, result.output);
  assert.match(result.output, /file:Example/);
  assert.match(result.output, /rgb\(10, 20, 30\)/);
  symlinkSync(join(root, "index.html"), join(root, "bad.html"));
  assert.equal((await directCheck(root, "bad.html", [], s, steps)).ok, false);
  rmSync(join(root, "style.css"));
  assert.equal((await directCheck(root, "index.html", [], s, steps)).ok, false);
});
