import { guide } from "./navigation.ts";
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  readFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
  existsSync,
  symlinkSync,
  mkdirSync,
} from "node:fs";
import { Store } from "./store.ts";
import { type Draft } from "./documents.ts";
import { type Agent } from "./delivery/agents.ts";
import { type Assignment, validate } from "./delivery/graph.ts";
import { execute } from "./delivery/environment.ts";
import { applyEdits } from "./delivery/workspace.ts";
import { plan, load } from "./delivery/plan.ts";
import { delivery, isDelivery } from "./delivery/control.ts";
import { run } from "./delivery/engine.ts";

const noop = () => {};
function setup(t: TestContext, total = 3, action?: string) {
  const dir = mkdtempSync(join(tmpdir(), "del-implementation-"));
  const root = join(dir, "app");
  mkdirSync(root);
  const s = new Store(join(dir, "state"), root);
  t.after(() => {
    s.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const id = s.start("Greet");
  const items = Array.from({ length: total }, (_, i) => ({
    id: "R-00" + (i + 1),
    text: "Print " + (i + 1),
    action: action ?? "Run command " + (i + 1),
    expected: "result " + (i + 1),
    notes: [],
    messages: [1],
  }));
  const spec = {
    items,
    overview: "Print greetings",
    example: "Run all commands",
    details: "CLI",
    steps: ["start", "print"],
  } as unknown as Draft;
  const body = items.map((i) => "## " + i.id + "\n" + i.text).join("\n");
  const source = s.log(id, "Create CLI commands");
  s.save(id, source, {
    mode: "adaptive",
    context: "hybrid",
    reply: "ok",
    notes: [],
    retire: [],
    documents: [
      { name: "SPEC", markdown: body },
      { name: "BLUEPRINT", markdown: body },
    ],
  });
  s.checkpoint(id, { phase: "saved", target: "both", spec });
  const assignments: Assignment[] = items.map((i, n) => ({
    id: i.id,
    title: i.text,
    writes: [i.id + ".js"],
    reads: [],
    depends: n === 1 ? ["R-001"] : [],
  }));
  const calls: string[] = [];
  const ask: Agent = async (role, ctx: any) => {
    const task = ctx.task;
    calls.push(role + " " + (task?.id || ""));
    switch (role) {
      case "analyst":
        return {
          files: [],
          assessment: "Small CLI",
          missing: "",
          brief:
            task?.prerequisites?.length >= 2
              ? {
                  interfaces: "Use existing dependencies",
                  preserve: "CLI output",
                  checks: task.action,
                  steps: task.writes.map((path: string) => ({
                    path,
                    anchor: "NEW",
                    change: task.expected,
                  })),
                }
              : undefined,
        };
      case "planReview":
        return {
          approved: true,
          reason: "Reviewed",
          examples: [...ctx.proposal.tasks.map((x: any) => x.id), "FINAL"].map(
            (id) => ({
              id,
              change: { action: "run " + id, expected: "greeting" },
              preserve: [{ action: "run original", expected: "original" }],
            }),
          ),
        };
      case "planner":
        return { tasks: assignments, journey: "Run the commands" };
      case "implementer":
        return {
          status: "edited",
          edits: [
            {
              path: task.writes[0],
              before:
                ctx.sources.find((f: any) => f.path === task.writes[0])
                  .content ?? "",
              after: "console.log('" + task.expected + "')\n",
            },
          ],
        };
      case "verifier":
        return {
          runtime: "node",
          script:
            task.id === "FINAL"
              ? "console.log('journey')"
              : "require('./" + task.writes[0] + "')",
        };
      case "manager":
        return { action: "ask", reason: "Need clarification" };
      default:
        return {
          approved: true,
          coverage: ["greeting observed", "original observed"],
          reason: "Observed expected output",
        };
    }
  };
  const signal = new AbortController().signal;
  const opts = { signal, ask, notify: noop, pause: () => false };
  const prepare = async (agent = ask) => plan(s, id, agent, signal, noop);
  return { s, id, root, ask, opts, calls, prepare, assignments };
}
const pass = async () => ({ ok: true, exit: 0, output: "observed" });
test("plan approval, Codex workspace outcome checks, targeted reopening, and unchanged independent evidence", async (t) => {
  const { s, id, root, prepare, opts, calls } = setup(t);
  const p = await prepare();
  await assert.rejects(run(s, p, opts), /approved/);
  assert.equal(existsSync(join(root, "R-001.js")), false);
  await delivery(s, id, "approve plan", opts);
  const first = load(s, id)!;
  assert.equal(first.status, "complete");
  assert.match(guide(s, id).line, /Step 6.*3\/3 verified/);
  assert.equal(first.evidence.length, 4);
  writeFileSync(join(root, "R-001.js"), "console.log('result 1');");
  calls.length = 0;
  await delivery(s, id, "resume implementation", opts);
  const rechecked = load(s, id)!;
  assert.equal(rechecked.status, "complete");
  assert.deepEqual(
    rechecked.evidence.slice(4).map((e) => e.id),
    ["R-001", "R-002", "FINAL"],
  );
  assert.ok(
    !calls.some((c) => c.includes("R-003") || c.includes("implementer")),
  );
  assert.match(
    readFileSync(join(p.dir, "VERIFICATION.md"), "utf8"),
    /Historical/,
  );
  assert.match(readFileSync(join(p.dir, "COMPLETION.md"), "utf8"), /3\/3/);
});
test("manager inserts a prerequisite while an unrelated branch proceeds", async (t) => {
  const { s, prepare, ask, opts, root } = setup(t);
  const p = await prepare();
  p.status = "running";
  const log: string[] = [];
  let release!: () => void;
  const wait = new Promise<void>((r) => (release = r));
  const agent: Agent = async (role, ctx: any, signal) => {
    const id = ctx.task?.id;
    log.push(role + " " + id);
    if (
      role === "implementer" &&
      id === "R-002" &&
      !existsSync(join(root, "store.js"))
    )
      return { status: "prerequisite", reason: "Needs stored data" };
    if (role === "manager") {
      release();
      return {
        action: "insert",
        reason: "Store the value first",
        task: {
          title: "Storage",
          action: "Save",
          expected: "stored",
          reads: [],
          writes: ["store.js"],
          depends: ["R-001"],
        },
      };
    }
    if (id === "R-003" && role === "implementer") await wait;
    return ask(role, ctx, signal);
  };
  await run(s, p, { ...opts, ask: agent, verify: pass });
  assert.equal(p.status, "complete");
  assert.equal(p.tasks.length, 5);
  assert.equal(log.filter((v) => v.startsWith("manager")).length, 1);
  assert.ok(log.indexOf("implementer R-003") < log.indexOf("manager R-002"));
  assert.ok(log.indexOf("reviewer P-1") < log.lastIndexOf("implementer R-002"));
  assert.deepEqual(p.tasks[1].depends, ["R-001", "P-1"]);
  assert.ok(
    readFileSync(join(p.dir, "IMPLEMENTATION.md"), "utf8").includes(
      "P_1 --> R_002",
    ),
  );
});
test("verification and review both send concrete corrections back before acceptance", async (t) => {
  const { s, prepare, opts, ask } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let checks = 0,
    reviews = 0,
    edits = 0;
  await run(s, p, {
    ...opts,
    verify: async () =>
      ++checks === 1 ? { ok: false, exit: 1, output: "Wrong output" } : pass(),
    ask: async (role, ctx: any, signal) => {
      if (role === "reviewer" && ++reviews === 1)
        return {
          approved: false,
          reason: "Incorrect formatting",
          correction: "Remove whitespace",
        };
      const result = await ask(role, ctx, signal);
      if (role === "implementer") {
        if (edits === 1) assert.match(ctx.task.correction, /Wrong output/);
        if (edits === 2) assert.match(ctx.task.correction, /Remove whitespace/);
        result.edits[0].after += "// " + ++edits;
      }
      return result;
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(checks, 4);
  assert.equal(edits, 3);
  assert.equal(reviews, 3);
});
test("blocked outcome escalates after bounded attempts and independent outcomes finish", async (t) => {
  const { s, prepare, opts, ask } = setup(t);
  const p = await prepare();
  p.status = "running";
  await run(s, p, {
    ...opts,
    verify: async (_, check) =>
      check.script.includes("R-001")
        ? { ok: false, output: "failed", exit: 1 }
        : pass(),
    ask: async (role, ctx: any, signal) => {
      if (role === "implementer" && ctx.task.correction)
        return { status: "alreadyWorks" };
      return ask(role, ctx, signal);
    },
  });
  assert.equal(p.status, "blocked");
  assert.equal(p.tasks[0].stage, "blocked");
  assert.equal(p.tasks[2].stage, "done");
  assert.equal(p.evidence.filter((e) => e.id === "R-001").length, 3);
});
test("invalid plans, unauthorized paths, symlinks and stale approvals cannot write", async (t) => {
  const { root, assignments, s, id, opts, prepare } = setup(t);
  const ids = assignments.map((a) => a.id);
  assert.throws(
    () =>
      validate(
        root,
        [{ ...assignments[0], depends: ["R-002"] }, ...assignments.slice(1)],
        ids,
      ),
    /Circular/,
  );
  assert.throws(() => validate(root, assignments.slice(1), ids));
  symlinkSync(tmpdir(), join(root, "link"));
  for (const path of ["../out", "link/out", ".git/config", "notallowed"]) {
    assert.throws(() =>
      applyEdits(
        root,
        path === "notallowed" ? [] : [path],
        [{ path, before: "", after: "oops" }],
        s.root,
      ),
    );
  }
  await prepare();
  writeFileSync(String(s.docs(id)[0].path), "new requirements");
  await assert.rejects(delivery(s, id, "approve plan", opts), /changed/);
});
test("Codex checks run in the actual project directory", async (t) => {
  const { root, opts } = setup(t);
  writeFileSync(join(root, "app.js"), "original");
  const observed = await execute(
    root,
    {
      runtime: "node",
      script:
        "console.log(process.cwd(),require('node:fs').readFileSync('app.js','utf8'))",
    },
    opts.signal,
  );
  assert.equal(observed.output, root + " original");
  assert.equal(readFileSync(join(root, "app.js"), "utf8"), "original");
});
test("local imports reopen consumers and downstream tasks without touching an independent branch", async (t) => {
  const { s, root, prepare, opts, ask } = setup(t);
  writeFileSync(join(root, "shared.js"), "module.exports=1;");
  const p = await prepare();
  p.status = "running";
  const agent: Agent = async (role, ctx: any, signal) => {
    const data = await ask(role, ctx, signal);
    if (role === "implementer" && ctx.task.id === "R-001")
      data.edits[0].after = "require('./shared');" + data.edits[0].after;
    return data;
  };
  await run(s, p, { ...opts, ask: agent, verify: pass });
  assert.deepEqual(p.tasks[0].imported, ["shared.js"]);
  writeFileSync(join(root, "shared.js"), "module.exports=2;");
  p.status = "running";
  await run(s, p, { ...opts, ask: agent, verify: pass });
  assert.deepEqual(
    p.evidence.slice(4).map((e) => e.id),
    ["R-001", "R-002", "FINAL"],
  );
});
test("approved work can pause and recover without redoing completed edits", async (t) => {
  const { s, id, prepare, opts, calls } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  await run(s, p, {
    ...opts,
    pause: () => calls.includes("implementer R-001"),
    verify: pass,
  });
  assert.equal(p.status, "paused");
  assert.equal(p.tasks[0].stage, "verify");
  const restored = load(s, id)!;
  restored.status = "running";
  await run(s, restored, { ...opts, verify: pass });
  assert.equal(restored.status, "complete");
  assert.equal(calls.filter((c) => c === "implementer R-001").length, 1);
});
test("supervised and milestone modes gate task dispatch", async (t) => {
  const { s, id, prepare, opts } = setup(t);
  await prepare();
  assert.equal(guide(s, id).stage, 4);
  assert.equal(guide(s, id).next, undefined);
  await delivery(s, id, "approve plan supervised", opts);
  assert.match(guide(s, id).line, /Step 5.*1\/3 verified.*approve next/);
  assert.deepEqual(
    load(s, id)!
      .tasks.filter((t) => t.stage === "done")
      .map((t) => t.id),
    ["R-001"],
  );
  await delivery(s, id, "approve plan milestone", opts);
  assert.equal(load(s, id)!.tasks.filter((t) => t.stage === "done").length, 3);
  assert.equal(load(s, id)!.status, "paused");
  await delivery(s, id, "approve next", opts);
  assert.equal(load(s, id)!.status, "complete");
});
test("stale edits are discarded and the implementer receives fresh code", async (t) => {
  const { s, root, prepare, opts, ask } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let calls = 0;
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, ctx: any, signal) => {
      if (role === "implementer") {
        if (++calls === 1) writeFileSync(join(root, "R-001.js"), "user edit");
        else assert.equal(ctx.sources[0].content, "user edit");
      }
      return ask(role, ctx, signal);
    },
  });
  assert.equal(calls, 2);
  assert.equal(p.status, "complete");
  assert.ok(p.events.some((e) => e.includes("Discarding stale")));
});
test("a rejected final journey routes a precise correction and rechecks integration", async (t) => {
  const { s, prepare, opts, ask } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let integrated = 0;
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, ctx: any, signal) => {
      if (role === "reviewer" && ctx.task.id === "FINAL" && ++integrated === 1)
        return {
          approved: false,
          reason: "Mismatch",
          correction: "Keep newline",
        };
      if (role === "manager")
        return { action: "correct", target: "R-001", reason: "Keep newline" };
      const result = await ask(role, ctx, signal);
      if (role === "implementer" && ctx.task.correction)
        result.edits[0].after += "//corrected";
      return result;
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(integrated, 2);
  assert.deepEqual(
    p.evidence.map((e) => e.id),
    ["R-001", "FINAL", "R-001", "FINAL"],
  );
});
test("look-ahead can inspect but cannot write before its prerequisite is approved", async (t) => {
  const { s, prepare, opts, ask, calls } = setup(t, 2);
  const p = await prepare();
  p.status = "running";
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, ctx: any, signal) => {
      if (role === "reviewer" && ctx.task.id === "R-001")
        assert.ok(calls.includes("analyst R-002"));
      if (role === "implementer" && ctx.task.id === "R-002")
        assert.equal(p.tasks[0].stage, "done");
      return ask(role, ctx, signal);
    },
  });
  assert.equal(p.status, "complete");
});
test("an ordinary follow-up preserves the reviewed pair, a revised decision stops the run", async (t) => {
  const { s, id, prepare, opts } = setup(t, 1);
  const { turn } = await import("./workflow.ts");
  const p = await prepare();
  const response = {
    reply: "Here is the detail.",
    notes: [],
    retire: [],
    mode: "adaptive",
    context: "hybrid",
  };
  await turn(s, id, "Could you explain that?", async () => response);
  assert.equal(s.flow(id).spec?.items.length, 1);
  await turn(s, id, "Change the output format", async () => ({
    ...response,
    notes: [
      {
        scope: "project",
        kind: "decision",
        text: "Change format",
        reason: "user request",
      },
    ],
  }));
  await assert.rejects(delivery(s, id, "approve plan", opts), /changed/);
  assert.equal(load(s, id)?.status, p.status);
});

test("known missing tools hold the plan by default and allow explicit partial handoff", async (t) => {
  const { s, id, prepare, assignments, opts, root, calls } = setup(t);
  assignments[0].tools = ["cmd:greeting-tool"];
  const p = await prepare();
  assert.match(
    await delivery(s, id, "show verification tools R-001", opts),
    /missing cmd:greeting-tool/,
  );
  assert.match(
    readFileSync(join(p.dir, "IMPLEMENTATION.md"), "utf8"),
    /missing cmd:greeting-tool/,
  );
  await delivery(s, id, "approve plan", opts);
  assert.equal(load(s, id)?.status, "proposed");
  assert.equal(existsSync(join(root, "R-003.js")), false);
  await delivery(s, id, "approve ready tasks only", opts);
  const first = load(s, id)!;
  assert.equal(first.status, "blocked");
  assert.equal(first.tasks[0].waitingForTools, true);
  assert.equal(first.tasks[2].stage, "done");
  assert.ok(!calls.includes("implementer R-001"));
  mkdirSync(join(root, "node_modules", ".bin"), { recursive: true });
  writeFileSync(
    join(root, "node_modules", ".bin", "greeting-tool"),
    "#!/bin/sh\nexit 0\n",
    { mode: 0o755 },
  );
  calls.length = 0;
  await delivery(s, id, "resume implementation", opts);
  assert.equal(load(s, id)?.status, "complete");
  assert.ok(
    calls.includes("implementer R-001") &&
      !calls.some((c) => c.includes("R-003")),
  );
});

test("browser outcomes and the final journey require tool evidence", async (t) => {
  const { s, prepare, opts, assignments } = setup(t, 1);
  assignments[0].writes = ["index.html"];
  const p = await prepare();
  assert.deepEqual(
    p.tasks.map((t) => t.tools),
    [["browser"], ["browser"]],
  );
  p.status = "running";
  const seen: string[] = [];
  for (const task of p.tasks)
    task.approvedPermissions = task.readiness?.access?.requested;
  await run(s, p, {
    ...opts,
    verify: async (_, check) => {
      seen.push(check.runtime);
      return pass();
    },
  });
  if (p.tasks[0].readiness?.browser) assert.deepEqual(seen, ["codex", "codex"]);
  else {
    assert.equal(p.status, "blocked");
    assert.deepEqual(seen, []);
  }
});

test("a tool identified during analysis is checked before running the verifier", async (t) => {
  const { s, prepare, opts, ask, calls } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  await run(s, p, {
    ...opts,
    ask: async (role, ctx, signal) => {
      const data = await ask(role, ctx, signal);
      if (role === "analyst")
        data.tools = ["package:deliberator-missing-package"];
      return data;
    },
  });
  assert.equal(p.tasks[0].waitingForTools, true);
  assert.ok(!calls.includes("verifier R-001"));
});

test("a missing browser observation, unrelated approval or external URL cannot establish success", async () => {
  const { evidence } = await import("./delivery/environment.ts");
  const e = evidence({
    available: ["browser", "mcp:local/inspect"],
    missing: [],
    browser: "playwright",
  });
  const pass = { status: "passed", summary: "It works" };
  const approval = (name: string, url?: string) => ({
    mode: "form",
    serverName: "playwright",
    _meta: {
      codex_approval_kind: "mcp_tool_call",
      tool_name: name,
      tool_params: { url },
    },
  });
  assert.equal(e.finish(pass).exit, null);
  assert.equal(
    e.approve(approval("browser_navigate", "http://localhost.example.com")),
    false,
  );
  assert.equal(e.approve(approval("browser_click")), false);
  const url = "http://127.0.0.1:8888/";
  assert.equal(e.approve(approval("browser_navigate", url)), true);
  const item = {
    type: "mcpToolCall",
    server: "playwright",
    tool: "browser_navigate",
    status: "completed",
    arguments: { url },
    result: { content: [{ text: "Calculate" }] },
  };
  e.onItem(item);
  assert.equal(e.approve(approval("browser_click")), true);
  assert.equal(e.approve(approval("browser_run_code")), false);
  assert.equal(e.finish(pass).exit, null);
  e.onItem({ ...item, server: "local", tool: "inspect" });
  assert.equal(e.finish(pass).ok, false);
  e.onItem({ ...item, tool: "browser_snapshot" });
  assert.equal(e.finish(pass).ok, true);
  e.onItem({ ...item, tool: "browser_click" });
  assert.equal(e.finish(pass).ok, false);
  e.onItem({ ...item, tool: "browser_find" });
  assert.equal(e.finish(pass).ok, true);
  e.onItem({ ...item, status: "failed" });
  assert.equal(e.finish(pass).ok, false);
});

test("plain HTML preview reads the real workspace and excludes unrelated files", async (t) => {
  const { preview } = await import("./delivery/preview.ts");
  const { root } = setup(t, 1);
  if (process.env.DELIBERATOR_PREVIEW_URL)
    return t.skip("custom preview URL set");
  writeFileSync(join(root, "index.html"), "<button>Add</button>");
  writeFileSync(join(root, "notes.txt"), "private");
  symlinkSync(join(root, "notes.txt"), join(root, "link.js"));
  const site = await preview(root);
  assert.ok(site);
  try {
    assert.equal(await (await fetch(site.url)).text(), "<button>Add</button>");
    writeFileSync(join(root, "index.html"), "<button>Save</button>");
    assert.equal(await (await fetch(site.url)).text(), "<button>Save</button>");
    for (const file of ["notes.txt", "link.js", ".env", "%2e%2e%2fother.js"])
      assert.equal((await fetch(site.url + file)).status, 404);
  } finally {
    site.close();
  }
});

test("a fresh baseline preview leaves the implementation and live preview intact", async (t) => {
  if (process.env.DELIBERATOR_PREVIEW_URL)
    return t.skip("custom preview URL set");
  const { preview } = await import("./delivery/preview.ts");
  const { root } = setup(t, 1);
  writeFileSync(join(root, "index.html"), "<button>New</button>");
  const live = await preview(root);
  assert.ok(live);
  t.after(() => live.close());
  const baseline = await preview(root, "index.html", "<button>Old</button>");
  assert.ok(baseline);
  t.after(() => baseline.close());
  assert.notEqual(live.url, baseline.url);
  assert.equal(
    await (await fetch(baseline.url)).text(),
    "<button>Old</button>",
  );
  assert.equal(await (await fetch(live.url)).text(), "<button>New</button>");
});

test("planning reports actual Codex permissions and keeps new write access outside the approved scope", async (t) => {
  const { root, opts, assignments, prepare, s, id } = setup(t, 1);
  assignments[0].permissions = ["workspace-write"];
  const p = await prepare();
  assert.match(
    await delivery(s, id, "recheck permissions", opts),
    /workspace-write/,
  );
  assert.equal(load(s, id)?.status, "proposed");
  const report = await delivery(s, id, "show permissions R-001", opts);
  assert.match(report, /workspace-write/);
  assert.match(report, /edit assigned files/);
  assert.equal(existsSync(join(root, "R-001.js")), false);
  const a = p.tasks[0].readiness!.access!;
  if (!a.missing.length) {
    const { environment } = await import("./delivery/environment.ts");
    await assert.rejects(
      execute(
        root,
        { runtime: "node", script: "console.log(1)" },
        opts.signal,
        a,
      ),
      /not been approved/,
    );
    const ready = await environment(root, opts.signal).inspect([], {
      permissions: ["workspace-write"],
      approvedPermissions: ["workspace-write"],
    });
    const result = await execute(
      root,
      {
        runtime: "node",
        script: "require('fs').accessSync('.',2);console.log('writable')",
      },
      opts.signal,
      ready.access,
    );
    assert.equal(result.output, "writable");
  }
  if (a.profile === "workspace") {
    const { environment } = await import("./delivery/environment.ts");
    const denied = await environment(root, opts.signal).inspect([], {
      permissions: ["workspace-write"],
      approvedPermissions: [],
    });
    assert.match(denied.access!.missing.join(), /Additional approval/);
    assert.equal(denied.access!.profile, undefined);
  }
});

test("missing preview permission pauses before edits and resumes at edit while independent work proceeds", async (t) => {
  const { root, s, prepare, opts, assignments, calls } = setup(t);
  const old = process.env.DELIBERATOR_PREVIEW_URL;
  t.after(() => {
    if (old === undefined) delete process.env.DELIBERATOR_PREVIEW_URL;
    else process.env.DELIBERATOR_PREVIEW_URL = old;
  });
  process.env.DELIBERATOR_PREVIEW_URL = "https://example.com";
  assignments[0].tools = ["browser"];
  const p = await prepare();
  assert.match(
    p.tasks[0].readiness!.access!.missing.join(),
    /local DELIBERATOR_PREVIEW_URL/,
  );
  p.status = "running";
  await run(s, p, { ...opts, verify: pass });
  assert.equal(p.tasks[0].stage, "blocked");
  assert.equal(p.tasks[0].previous, "edit");
  assert.equal(existsSync(join(root, "R-001.js")), false);
  assert.equal(p.tasks[2].stage, "done");
  for (const task of p.tasks)
    task.approvedPermissions = task.readiness?.access?.requested;
  process.env.DELIBERATOR_PREVIEW_URL = "http://localhost:5173";
  p.status = "running";
  await run(s, p, { ...opts, verify: pass });
  assert.equal(calls.filter((c) => c === "implementer R-001").length, 1);
  assert.equal(calls.filter((c) => c === "implementer R-003").length, 1);
});

test("network permission is proposed, approved per task, exercised on loopback and released", async (t) => {
  const { s, id, prepare, assignments, opts, ask, root } = setup(t, 1);
  assignments[0].permissions = [
    "local-server",
    "workspace-write",
    "external-network",
  ];
  const before = await execute(
    root,
    {
      runtime: "node",
      script: "require('fs').accessSync('.',2);console.log('writable')",
    },
    opts.signal,
  );
  const p = await prepare();
  assert.equal(p.tasks[0].approvedPermissions, undefined);
  assert.match(
    await delivery(s, id, "show permissions R-001", opts),
    /outbound connections/,
  );
  assert.equal(p.tasks[0].readiness?.access?.authorized, false);
  let refreshed = false;
  const agent: Agent = async (role, ctx: any, signal) => {
    if (role === "analyst" && ctx.task.id === "R-001") {
      refreshed =
        ctx.task.verification.access.authorized === true &&
        ctx.task.verification.access.pending.length === 0;
    }
    if (role === "verifier" && ctx.task.id === "R-001")
      return {
        runtime: "node",
        script:
          "require('fs').accessSync('.',2);const server=require('net').createServer().listen(0,'127.0.0.1',()=>server.close(()=>console.log('listened')))",
      };
    return ask(role, ctx, signal);
  };
  for (let i = 0; i < 3; i++) await delivery(s, id, "yes", opts);
  await delivery(s, id, "approve plan", { ...opts, ask: agent });
  assert.ok(refreshed, "analyst sees the approved permission scope");
  const result = load(s, id)!;
  assert.deepEqual(
    result.tasks[0].approvedPermissions,
    assignments[0].permissions,
  );
  assert.deepEqual(result.tasks[1].approvedPermissions, []);
  assert.match(
    readFileSync(join(p.dir, "VERIFICATION.md"), "utf8"),
    /Permissions granted · R-001/,
  );
  if (p.tasks[0].readiness?.access?.missing.length)
    assert.equal(result.tasks[0].stage, "blocked");
  else {
    assert.equal(result.tasks[0].observation?.output, "listened");
    assert.equal(result.status, "complete");
  }
  const after = await execute(
    root,
    {
      runtime: "node",
      script: "require('fs').accessSync('.',2);console.log('writable')",
    },
    opts.signal,
  );
  assert.equal(after.ok, before.ok);
});

test("late additional access requires an explicit approval and never applies to another branch", async (t) => {
  const { s, id, prepare, opts, ask, root, calls } = setup(t);
  await prepare();
  const agent: Agent = async (role, ctx: any, signal) => {
    const data = await ask(role, ctx, signal);
    if (role === "analyst" && ctx.task.id === "R-001")
      data.permissions = ["local-server"];
    return data;
  };
  const controls = { ...opts, ask: agent };
  assert.match(
    await delivery(s, id, "approve plan", controls),
    /approve permissions R-001/,
  );
  assert.equal(existsSync(join(root, "R-001.js")), false);
  assert.equal(load(s, id)?.tasks[2].stage, "done");
  await assert.rejects(
    delivery(s, id, "approve permissions R-003", controls),
    /No additional/,
  );
  await delivery(s, id, "resume implementation", controls);
  assert.deepEqual(load(s, id)?.tasks[0].approvedPermissions, []);
  await delivery(s, id, "approve permissions R-001", controls);
  const result = load(s, id)!;
  assert.deepEqual(result.tasks[0].approvedPermissions, ["local-server"]);
  assert.deepEqual(result.tasks[2].approvedPermissions, []);
  assert.equal(calls.filter((c) => c === "implementer R-003").length, 1);
  if (!result.tasks[0].readiness?.access?.missing.length)
    assert.equal(result.status, "complete");
  await assert.rejects(
    delivery(s, id, "approve permissions R-001", controls),
    /No additional/,
  );
});

test("a verifier cannot run a newly requested write check until its exact task is approved", async (t) => {
  const { s, id, prepare, ask, opts, calls } = setup(t, 1);
  await prepare();
  const agent: Agent = async (role, ctx: any, signal) => {
    const data = await ask(role, ctx, signal);
    if (role === "verifier" && ctx.task.id === "R-001")
      data.permissions = ["workspace-write"];
    return data;
  };
  const controls = { ...opts, ask: agent };
  await delivery(s, id, "approve plan", controls);
  const paused = load(s, id)!;
  assert.equal(paused.tasks[0].previous, "verify");
  assert.equal(paused.evidence.length, 0);
  assert.deepEqual(paused.tasks[0].readiness?.access?.pending, [
    "workspace-write",
  ]);
  await delivery(s, id, "approve permissions R-001", controls);
  const result = load(s, id)!;
  assert.equal(calls.filter((c) => c === "implementer R-001").length, 1);
  if (!result.tasks[0].readiness?.access?.missing.length) {
    assert.equal(result.status, "complete");
    assert.deepEqual(result.evidence[0].permissions, ["workspace-write"]);
    assert.deepEqual(result.evidence[1].permissions, []);
  }
});

test("service planning traces credential names without disclosing values and resumes only affected work", async (t) => {
  const { s, id, ask, prepare, root, calls, opts } = setup(t);
  const key = "DEL_TEST_PAYMENT_KEY",
    url = "DEL_TEST_PAYMENT_URL",
    value = "fictional-payment-value-987654";
  const oldKey = process.env[key],
    oldUrl = process.env[url];
  delete process.env[key];
  process.env[url] = "https://example.invalid/payments";
  t.after(() => {
    for (const [k, v] of [
      [key, oldKey],
      [url, oldUrl],
    ]) {
      if (v === undefined) delete process.env[k!];
      else process.env[k!] = v;
    }
  });
  writeFileSync(
    join(root, ".env.example"),
    key + "=template-only-example\n" + url + "=example-url",
  );
  writeFileSync(join(root, ".env"), key + "=private-file-only");
  writeFileSync(join(root, "billing.js"), "const auth = process.env." + key);
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ dependencies: { "payment-client": "1.0.0" } }),
  );
  const service = {
    name: "Payment provider",
    credentials: [key],
    settings: [url],
    optional: false,
    remote: true,
  };
  const agent: Agent = async (role, ctx: any, signal) => {
    const serialized = JSON.stringify(ctx);
    for (const secret of [
      value,
      "private-file-only",
      "template-only-example",
      process.env[url]!,
    ])
      assert.ok(!serialized.includes(secret));
    const data = await ask(role, ctx, signal);
    if (role === "analyst" && !ctx.task) {
      assert.ok(
        ctx.dependencyHints.some(
          (h: any) => h.path === "billing.js" && h.variables.includes(key),
        ),
      );
      assert.ok(
        ctx.dependencyHints.some(
          (h: any) => h.path === ".env.example" && h.variables.includes(url),
        ),
      );
      assert.ok(
        ctx.dependencyHints.some((h: any) =>
          h.packages.includes("payment-client"),
        ),
      );
      data.services = [{ ...service, requirements: ["R-001"] }];
    }
    if (role === "planner") {
      assert.deepEqual(ctx.verification.services[0].missing, [key]);
      data.tasks[2].services = [
        {
          ...service,
          name: "Optional analytics",
          optional: true,
          credentials: ["DEL_OPTIONAL_MISSING"],
        },
      ];
      data.journeyServices = [service];
    }
    return data;
  };
  const p = await prepare(agent);
  assert.match(
    await delivery(s, id, "show external dependencies R-001", opts),
    /Payment provider.*DEL_TEST_PAYMENT_KEY missing.*DEL_TEST_PAYMENT_URL present/,
  );
  assert.deepEqual(p.tasks[0].readiness?.access?.requested, [
    "external-network",
  ]);
  assert.deepEqual(p.tasks[2].readiness?.access?.requested, []);
  assert.match(
    readFileSync(join(p.dir, "IMPLEMENTATION.md"), "utf8"),
    /External dependencies/,
  );
  const controls = { ...opts, ask: agent };
  await delivery(s, id, "yes", controls);
  assert.match(await delivery(s, id, "yes", controls), /DEL_TEST_PAYMENT_KEY/);
  assert.match(
    await delivery(s, id, "approve plan", controls),
    /hasn’t started/,
  );
  await delivery(s, id, "approve ready tasks only", controls);
  const blocked = load(s, id)!;
  assert.equal(blocked.tasks[0].previous, "edit");
  assert.equal(blocked.tasks[2].stage, "done");
  assert.equal(existsSync(join(root, "R-001.js")), false);
  assert.equal(existsSync(join(root, "R-002.js")), false);
  process.env[key] = value;
  assert.match(
    await delivery(s, id, "recheck dependencies", controls),
    /DEL_TEST_PAYMENT_KEY present/,
  );
  assert.equal(load(s, id)?.status, "blocked");
  calls.length = 0;
  const resumed = load(s, id)!;
  resumed.status = "running";
  await run(s, resumed, {
    ...controls,
    verify: async () => ({ ok: true, exit: 0, output: "observed " + value }),
  });
  assert.equal(resumed.status, "complete");
  assert.ok(!calls.some((c) => c.includes("R-003")));
  assert.ok(!JSON.stringify(load(s, id)).includes(value));
  assert.match(
    readFileSync(join(p.dir, "VERIFICATION.md"), "utf8"),
    /\[redacted\]/,
  );
  for (const report of ["IMPLEMENTATION", "VERIFICATION", "COMPLETION"])
    assert.ok(
      !readFileSync(join(p.dir, report + ".md"), "utf8").includes(value),
    );
});

test("service declarations accept names only and distinguish optional dependencies", async () => {
  const { mergeServices } = await import("./delivery/services.ts");
  const item = {
    name: "Storage",
    credentials: ["BUCKET_TOKEN"],
    settings: [],
    optional: false,
    remote: true,
  };
  assert.throws(
    () => mergeServices([{ ...item, credentials: ["KEY=not-a-name"] }]),
    /variable names/,
  );
  assert.throws(
    () => mergeServices([{ ...item, name: "https://example.invalid" }]),
    /short service name/,
  );
  assert.equal(mergeServices([item], [item]).length, 1);
  assert.equal(mergeServices([item], [{ ...item, optional: true }]).length, 2);
});

test("the planner retries an unmapped service and never silently drops it", async (t) => {
  const { ask, prepare } = setup(t, 1);
  let plans = 0;
  const service = {
    name: "Mail provider",
    credentials: ["DEL_TEST_MAIL_TOKEN"],
    settings: [],
    optional: false,
    remote: true,
  };
  const p = await prepare(async (role, ctx: any, signal) => {
    const data = await ask(role, ctx, signal);
    if (role === "analyst") data.services = [{ ...service, requirements: [] }];
    if (role === "planner" && ++plans === 2) {
      assert.match(ctx.correction, /Map the identified service Mail provider/);
      data.tasks[0].services = [service];
    }
    return data;
  });
  assert.equal(plans, 2);
  assert.deepEqual(
    p.tasks[0].readiness?.services?.[0].missing,
    service.credentials,
  );
});

test("service access failures do not send the implementation agent into a repair loop", async (t) => {
  const { s, prepare, assignments, opts, calls } = setup(t, 1);
  assignments[0].services = [
    {
      name: "Inventory",
      credentials: [],
      settings: [],
      remote: false,
      optional: false,
    },
  ];
  const p = await prepare();
  p.status = "running";
  await run(s, p, {
    ...opts,
    verify: async () => ({
      ok: false,
      exit: 1,
      output: "HTTP 401 Unauthorized",
    }),
  });
  assert.equal(p.tasks[0].waitingForTools, true);
  assert.match(p.tasks[0].finding!, /Check service access/);
  assert.equal(p.tasks[0].failedAt, "verify");
  assert.equal(calls.filter((c) => c === "implementer R-001").length, 1);
});

test("guided planning answers questions, remembers a refusal and separates permission from final handoff", async (t) => {
  const { s, id, ask, assignments, opts, root } = setup(t, 1);
  assignments[0].permissions = ["workspace-write"];
  const controls = {
    ...opts,
    ask: async (role: Parameters<Agent>[0], ctx: any, signal: AbortSignal) => {
      if (role === "planningGuide")
        return { reply: "The build needs a local cache." };
      const data = await ask(role, ctx, signal);
      if (role === "planner")
        data.manual = [
          {
            kind: "administrator",
            action: "Ask your administrator to enable the test device",
            tasks: ["R-001"],
          },
        ];
      return data;
    },
  };
  const say = (text: string) => delivery(s, id, text, controls);
  assert.match(await say("plan implementation"), /May I use this access/);
  assert.equal(isDelivery("why?", load(s, id)), true);
  assert.match(await say("why?"), /local cache[\s\S]*May I use/);
  assert.match(await say("no"), /On hold/);
  assert.match(await say("approve plan"), /hasn’t started/);
  assert.match(await say("approve ready tasks only"), /hasn’t started/);
  assert.equal(existsSync(join(root, "R-001.js")), false);
  assert.match(await say("back to discussion"), /saved/);
  assert.equal(isDelivery("change my goal", load(s, id)), false);
  assert.match(await say("continue planning"), /On hold/);
  assert.match(await say("yes"), /test device/);
  assert.match(await say("approve plan"), /test device/);
  assert.match(await say("done"), /Ready to begin/);
  assert.match(await say("yes"), /approve plan/);
  const waiting = load(s, id)!;
  assert.equal(waiting.status, "proposed");
  assert.equal(waiting.tasks[0].approvedPermissions, undefined);
  assert.ok(!existsSync(join(root, "R-001.js")));
  assert.equal(waiting.briefing?.history.length, 4);
  assert.match(
    readFileSync(join(waiting.dir, "IMPLEMENTATION.md"), "utf8"),
    /local cache/,
  );
  await say("approve plan");
  assert.equal(load(s, id)?.status, "complete");
});

test("handoff rechecks previously present tools and a conversational confirmation cannot fake readiness", async (t) => {
  const { s, id, assignments, root, opts, prepare } = setup(t, 1);
  assignments[0].tools = ["cmd:demo-runtime"];
  const folder = join(root, "node_modules", ".bin");
  mkdirSync(folder, { recursive: true });
  const file = join(folder, "demo-runtime");
  const install = () =>
    writeFileSync(file, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  install();
  await prepare();
  rmSync(file);
  const say = (text: string) => delivery(s, id, text, opts);
  assert.match(await say("approve plan"), /Missing cmd:demo-runtime/);
  assert.match(await say("done"), /Missing cmd:demo-runtime/);
  assert.equal(load(s, id)?.status, "proposed");
  assert.ok(!existsSync(join(root, "R-001.js")));
  install();
  assert.match(await say("check again"), /Ready to begin/);
  await say("approve plan");
  assert.equal(load(s, id)?.status, "complete");
});

test("later human checks are acknowledged separately and never count as verification", async (t) => {
  const { s, id, prepare, opts, ask } = setup(t, 1);
  await prepare(async (role, ctx, signal) => {
    const data = await ask(role, ctx, signal);
    if (role === "planner")
      data.manual = [
        {
          kind: "later",
          action: "Inspect a printed receipt",
          tasks: ["R-001"],
        },
      ];
    return data;
  });
  const say = (text: string) => delivery(s, id, text, opts);
  assert.match(await say("continue planning"), /printed receipt/);
  assert.match(await say("done"), /printed receipt/);
  assert.equal(load(s, id)?.briefing?.accepted.length, 0);
  assert.match(await say("yes"), /ask for your help/);
  const waiting = load(s, id)!;
  assert.equal(waiting.status, "proposed");
  assert.equal(waiting.evidence.length, 0);
  assert.equal(
    waiting.briefing?.history[0].answer,
    "Possible interruption acknowledged",
  );
});

test("repeated review feedback becomes a saved conversation, never an approval or a lost draft", async (t) => {
  const { s, id, opts, ask, root } = setup(t, 1);
  let reviews = 0;
  const agent: Agent = async (role, ctx: any, signal) => {
    if (role === "planner" && reviews) {
      assert.equal(ctx.previousProposal.tasks[0].id, "R-001");
      assert.match(ctx.correction, /preview method/);
    }
    if (role === "planReview" && ++reviews <= 2)
      return {
        approved: false,
        reason: "Needs details",
        correction: "Specify the preview method",
      };
    if (role === "planningGuide") return { reply: "We need a local server." };
    return ask(role, ctx, signal);
  };
  const say = (text: string) => delivery(s, id, text, { ...opts, ask: agent });
  assert.match(
    await say("plan implementation"),
    /Review still open.*|preview method/,
  );
  assert.equal(reviews, 2);
  assert.match(await say("why?"), /local server/);
  for (const text of [
    "yes",
    "approve plan",
    "approve ready tasks only",
    "resume implementation",
  ])
    assert.match(await say(text), /Review still open/);
  assert.ok(!existsSync(join(root, "R-001.js")));
  assert.equal(load(s, id)?.status, "proposed");
  assert.match(await say("retry planning"), /Ready to begin/);
  assert.equal(reviews, 3);
  assert.equal(load(s, id)?.reviewIssue, undefined);
});

test("nested calculator preview supports manual checks, stale observations and independent review", async (t) => {
  const { s, id, assignments, opts, ask, root, calls } = setup(
    t,
    1,
    "Verify in the browser on a real phone",
  );
  writeFileSync(join(root, "package.json"), "{}");
  assignments[0].writes = ["calculator/index.html"];
  const agent: Agent = async (role, ctx: any, signal) => {
    const data = await ask(role, ctx, signal);
    if (role === "planner")
      data.browserPlan = {
        staticEntry: "calculator/index.html",
        manualTasks: ["R-001"],
        mobileTasks: ["R-001"],
      };
    if (role === "planReview") {
      assert.deepEqual(
        ctx.browserCoverage.map((x: any) => x.id),
        ["R-001", "FINAL"],
      );
      assert.ok(
        ctx.browserCoverage.every((x: any) => x.preview.includes("127.0.0.1")),
      );
      assert.ok(
        ctx.proposal.manual.some(
          (m: any) => m.kind === "setup" && m.action.includes("touchscreen"),
        ),
      );
    }
    if (role === "implementer") data.edits[0].after = "<h1>Calculator</h1>";
    return data;
  };
  const say = (text: string) => delivery(s, id, text, { ...opts, ask: agent });
  const first = await say("plan implementation");
  assert.match(first, /browser.*computer/);
  assert.match(guide(s, id).line, /Question 1\/3/);
  assert.doesNotMatch(first, /touchscreen|FINAL|R-001|\.md|localhost/);
  assert.equal(first.split("?").length, 2);
  assert.match(
    await say("show plan"),
    /R-001[\s\S]*touchscreen[\s\S]*IMPLEMENTATION.md/,
  );
  assert.equal(await say("continue planning"), first);
  const second = await say("yes, I can");
  assert.match(second, /touchscreen phone/);
  assert.match(guide(s, id).line, /Question 2\/3/);
  assert.equal(await say("continue planning"), second);
  assert.match(await say("yes"), /report what happens/);
  assert.match(await say("yes"), /Ready to begin/);
  assert.equal(load(s, id)?.briefing?.accepted.length, 4);
  assert.equal(load(s, id)?.evidence.length, 0);
  assert.match(await say("approve plan"), /manual result R-001 pass/);
  const task = load(s, id)!.tasks[0];
  assert.equal(task.waitingManual, true);
  assert.equal(await say("show checklist"), task.finding);
  const { implementation } = await import("./navigation.ts");
  const pending = load(s, id)!;
  pending.tasks[0].finding = "Manual check — " + "step ".repeat(120);
  const compact = implementation(pending).hint;
  assert.match(compact, /show checklist/);
  assert.match(compact, /manual result R-001 pass/);
  assert.ok(compact.length < 230);
  assert.equal(task.tools?.includes("browser"), false);
  const { preview } = await import("./delivery/preview.ts");
  const site = await preview(root, task.previewEntry);
  assert.ok(site);
  try {
    assert.equal(await (await fetch(site.url)).text(), "<h1>Calculator</h1>");
  } finally {
    site.close();
  }
  writeFileSync(join(root, "calculator/index.html"), "<h1>Updated</h1>");
  await say("manual result R-001 pass Firefox 800x600, I saw Calculator");
  assert.equal(load(s, id)!.evidence.length, 0);
  await say("manual result R-001 pass Firefox 800x600, I saw Updated");
  await say(
    "manual result FINAL pass Firefox 800x600 and touchscreen mobile 400x700, saw Updated",
  );
  const result = load(s, id)!;
  assert.equal(result.status, "complete");
  assert.deepEqual(
    result.evidence.map((e) => e.check.runtime),
    ["manual", "manual"],
  );
  assert.ok(!calls.some((c) => c.startsWith("verifier ")));
  assert.ok(calls.includes("reviewer R-001"));
  assert.match(
    readFileSync(join(result.dir, "VERIFICATION.md"), "utf8"),
    /Manual browser checklist/,
  );
});

test("calculator device setup is scoped separately from later manual checks, including R-014 and FINAL", async (t) => {
  const { root } = setup(t, 1);
  const { arrangeBrowsers } = await import("./delivery/browser-plan.ts");
  const { task } = await import("./delivery/graph.ts");
  const ids = ["R-001", "R-010", "R-014", "R-017", "FINAL"];
  const tasks = ids.map((id, i) =>
    task(
      {
        id,
        title: id,
        depends: [],
        reads: [],
        writes: i === 0 ? ["calculator/index.html"] : [],
      },
      id,
      [
        "calculate",
        "type on a physical keyboard",
        "open on desktop and in a browser on a physical phone",
        "inspect the application logic",
        "check everything",
      ][i],
      "expected",
      id === "FINAL" ? "integration" : "planned",
    ),
  );
  const steps: import("./delivery/briefing.ts").ManualStep[] = [];
  const coverage = arrangeBrowsers(
    root,
    tasks,
    {
      staticEntry: "calculator/index.html",
      manualTasks: ["R-001", "R-010", "R-017"],
      mobileTasks: ["R-010", "FINAL"],
    },
    steps,
  );
  assert.equal(coverage.length, 5);
  assert.ok(
    coverage.every(
      (entry) =>
        entry.method === "manual browser" &&
        entry.preview.includes("calculator"),
    ),
  );
  const targets = (name: string) =>
    steps.find((m) => m.kind === "setup" && m.action.includes(name))?.tasks;
  assert.deepEqual(targets("touchscreen"), ["R-014", "FINAL"]);
  assert.deepEqual(targets("physical keyboard"), ["R-010"]);
  assert.deepEqual(targets("developer tools"), ["R-017"]);
  assert.ok(steps.some((m) => m.kind === "later" && m.tasks.includes("R-014")));
});

test("persistent invalid draft is recoverable without exposing unsafe paths to implementation", async (t) => {
  const { s, id, opts, assignments } = setup(t, 1);
  assignments[0].writes = ["SPEC.md"];
  assert.match(
    await delivery(s, id, "plan implementation", opts),
    /Review still open/,
  );
  assert.equal(load(s, id)?.tasks.length, 0);
  assert.match(
    await delivery(s, id, "approve plan", opts),
    /Review still open/,
  );
  assignments[0].writes = ["app.js"];
  assert.match(await delivery(s, id, "retry planning", opts), /Ready to begin/);
});

test("calculator clarification survives review failure, retry and returning to the documents", async (t) => {
  const { s, id, assignments, opts, ask } = setup(
    t,
    1,
    "Verify in the browser on a real phone",
  );
  assignments[0].writes = ["calculator/index.html"];
  let failures = 2;
  const agent: Agent = async (role, ctx: any, signal) => {
    assert.notEqual(role, "planningGuide");
    const data = await ask(role, ctx, signal);
    if (role === "planner")
      data.browserPlan = {
        staticEntry: "calculator/index.html",
        manualTasks: ["R-001"],
        mobileTasks: ["R-001"],
      };
    if (role === "planReview" && ctx.feedback) {
      assert.match(ctx.feedback, /browser resolution/);
      assert.deepEqual(
        ctx.browserCoverage
          .filter((c: any) => c.responsive && !c.mobile)
          .map((c: any) => c.id),
        ["R-001", "FINAL"],
      );
      assert.deepEqual(ctx.proposal.browserPlan.mobileTasks, []);
      assert.doesNotMatch(
        JSON.stringify(ctx.proposal.manual),
        /touchscreen mobile browser|port forward/,
      );
      if (failures-- > 0)
        return { approved: false, correction: "Double-check the preview" };
    }
    return data;
  };
  const say = (text: string) => delivery(s, id, text, { ...opts, ask: agent });
  await say("plan implementation");
  assert.match(await say("yes"), /touchscreen phone/);
  assert.match(
    await say(
      "on phone means on web with browser resolution , not actual phone",
    ),
    /Review still open/,
  );
  assert.match(await say("retry planning"), /responsive mode/);
  assert.match(
    await say(
      "no, revise implementation plan: Use desktop browser responsive mode at 320 × 568 with touch emulation for all mobile checks, including final verification. Remove the physical phone setup prerequisite.",
    ),
    /responsive mode/,
  );
  const p = load(s, id)!;
  assert.equal(p.briefing?.accepted.length, 1);
  assert.ok(p.tasks.every((t) => t.action.includes("320 × 568")));
  assert.match(
    readFileSync(join(p.dir, "VERIFICATION.md"), "utf8"),
    /FINAL .*touch emulation/,
  );
  assert.match(await say("return before planning"), /saved/);
  assert.equal(guide(s, id).stage, 3);
  assert.equal(isDelivery("change the requirements", load(s, id)), false);
  assert.match(await say("continue planning"), /responsive mode/);
});

test("mobile viewport support is distinct from explicit physical-device requirements", async () => {
  const { browserPolicy, missedRevision } =
    await import("./delivery/browser-plan.ts");
  assert.match(
    browserPolicy("Responsive layout on mobile browsers at 320 × 568", [
      "Use responsive mode",
    ])!,
    /320 × 568/,
  );
  assert.equal(
    browserPolicy("Test on an actual phone with a responsive layout", []),
    undefined,
  );
  assert.throws(
    () => browserPolicy("Test on a physical phone", ["use responsive mode"]),
    /return before planning/,
  );
  const question =
    "no, revise implementation plan: Use desktop browser responsive mode";
  assert.equal(
    missedRevision({
      status: "proposed",
      briefing: { history: [{ question }] },
    } as any),
    question,
  );
});

test("read-back separates a planning revision from setup permissions and the implementation handoff", async (t) => {
  const { s, id, prepare, opts, root } = setup(t, 1);
  const { readback } = await import("./readback.ts");
  await prepare();
  const before = load(s, id)!;
  const ask = async () => ({
    summary: "Use a desktop browser at a narrow width, with simulated taps.",
    question: "",
  });
  const first = await readback(
    s,
    id,
    "Use browser emulation",
    opts.signal,
    ask,
  );
  assert.ok("reply" in first && first.reply.includes("plan only"));
  assert.deepEqual(load(s, id), before);
  const yes = await readback(s, id, "yes", opts.signal, ask);
  assert.ok(
    "prompt" in yes && yes.prompt.startsWith("revise implementation plan: "),
  );
  const start = await readback(
    s,
    id,
    "approve plan supervised",
    opts.signal,
    ask,
  );
  assert.ok("reply" in start && start.reply.includes("one task at a time"));
  assert.equal(existsSync(join(root, "R-001.js")), false);
  const approved = await readback(s, id, "yes", opts.signal, ask);
  assert.deepEqual(approved, { prompt: "approve plan supervised" });
});

test("calculator walkthrough checks keystrokes without inventing a physical keyboard prerequisite", async (t) => {
  const { root } = setup(t, 1);
  const { arrangeBrowsers } = await import("./delivery/browser-plan.ts");
  const { task } = await import("./delivery/graph.ts");
  const tasks = ["R-001", "FINAL"].map((id) =>
    task(
      { id, title: "Buttons only", reads: [], writes: [], depends: [] },
      id,
      id === "FINAL"
        ? "Send events without a physical keyboard"
        : "Try typing arithmetic using the keyboard",
      "Display unchanged",
      id === "FINAL" ? "integration" : "planned",
    ),
  );
  const manual: import("./delivery/briefing.ts").ManualStep[] = [];
  const coverage = arrangeBrowsers(
    root,
    tasks,
    {
      staticEntry: "",
      manualTasks: ["R-001", "FINAL"],
      mobileTasks: [],
      keyboardTasks: ["R-001", "FINAL"],
    },
    manual,
  );
  assert.ok(coverage.every((c) => !c.keyboard));
  assert.ok(!manual.some((m) => m.action.includes("physical keyboard")));
  assert.match(tasks[0].action, /typing arithmetic/);
});

test("adding an analyst-selected reference does not repeat analysis or lose file tracking", async (t) => {
  const { s, root, prepare, opts, ask, calls } = setup(t, 1);
  writeFileSync(join(root, "reference.js"), "// existing convention");
  const p = await prepare();
  p.status = "running";
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, ctx: any, signal) => {
      const result = await ask(role, ctx, signal);
      if (role === "analyst") return { ...result, files: ["reference.js"] };
      if (role === "implementer")
        assert.ok(
          ctx.sources.some(
            (f: any) =>
              f.path === "reference.js" &&
              f.content === "// existing convention",
          ),
        );
      return result;
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(calls.filter((c) => c === "analyst R-001").length, 1);
  assert.ok(p.tasks[0].reads.includes("reference.js"));
});

test("manager retry after a rejected automated review reruns the check before review", async (t) => {
  const { s, prepare, opts, ask, calls } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let reviews = 0,
    checks = 0;
  await run(s, p, {
    ...opts,
    verify: async () => ({
      ok: true,
      exit: 0,
      output: "observation " + ++checks,
    }),
    ask: async (role, ctx: any, signal) => {
      if (role === "reviewer" && ctx.task.id === "FINAL" && !reviews++)
        return {
          approved: false,
          reason: "Insufficient observations",
          correction: "Repeat the check",
        };
      if (role === "manager")
        return { action: "retry", reason: "Run verification again" };
      return ask(role, ctx, signal);
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(calls.filter((c) => c === "verifier FINAL").length, 2);
  assert.deepEqual(
    p.evidence.map((e) => e.observation.output),
    ["observation 1", "observation 2", "observation 3"],
  );
});

test("resolving a blocker preserves exact evidence even when the confirmation paraphrases it", async (t) => {
  const { readback } = await import("./readback.ts");
  const { s, id, prepare, opts } = setup(t, 1);
  await prepare();
  const explain = async () => ({
    summary: "Use the supplied baseline.",
    question: "",
  });
  await readback(
    s,
    id,
    "resolve FINAL: Compare with 322x98 and #111319",
    opts.signal,
    explain,
  );
  const action = await readback(s, id, "yes", opts.signal, explain);
  assert.ok("prompt" in action);
  assert.match(
    action.prompt,
    /^resolve FINAL: Compare with 322x98 and #111319/,
  );
});

test("an exclusion or a planner suggestion alone never selects a device", async (t) => {
  const { mobileChoice, browserPolicy, arrangeBrowsers } =
    await import("./delivery/browser-plan.ts");
  const { task } = await import("./delivery/graph.ts");
  const { root, assignments } = setup(t, 1);
  for (const text of [
    "No real phone",
    "No physical device or emulation",
    "Do not use responsive mode",
    "Exclude mobile checks, responsive mode and touch emulation",
  ]) {
    assert.equal(mobileChoice(text), undefined);
    assert.equal(
      browserPolicy("Responsive layout on mobile browsers", [text]),
      undefined,
    );
  }
  const work = task(
    assignments[0],
    "R-001",
    "Use a desktop browser. No real phone.",
    "OK",
  );
  const manual: import("./delivery/briefing.ts").ManualStep[] = [];
  const coverage = arrangeBrowsers(
    root,
    [work],
    { staticEntry: "", manualTasks: [work.id], mobileTasks: [work.id] },
    manual,
  );
  assert.equal(coverage[0].mobile, false);
  assert.equal(coverage[0].responsive, false);
  assert.doesNotMatch(JSON.stringify(manual), /phone|touchscreen|emulation/i);
});

test("reviewed standalone creation passes the exact brief and still checks and reviews the result", async (t) => {
  const { s, root, prepare, opts, ask, assignments, calls } = setup(t, 1);
  const instructions =
    "Create one local command. Print result 1 followed by a newline.";
  Object.assign(assignments[0], {
    standalone: true,
    instructions,
    tools: ["node"],
  });
  const p = await prepare();
  const { isolatedCreation } = await import("./delivery/engine.ts");
  const task = p.tasks[0];
  assert.equal(isolatedCreation(root, task), true);
  for (const change of [
    { reads: ["app.js"] },
    { permissions: ["workspace-write"] },
    { tools: ["browser"] },
    { depends: ["X"] },
    { instructions: "" },
    { finding: "Unexpected output" },
  ]) {
    assert.equal(
      isolatedCreation(root, { ...task, ...change } as typeof task),
      false,
    );
  }
  p.status = "running";
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, ctx: any, signal) => {
      if (role === "implementer") {
        assert.equal(ctx.task.instructions, instructions);
        assert.equal(ctx.task.expected, "result 1");
        assert.equal(ctx.sources[0].content, null);
      }
      return ask(role, ctx, signal);
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(calls.includes("analyst R-001"), false);
  assert.ok(
    calls.includes("verifier R-001") && calls.includes("reviewer R-001"),
  );
  assert.equal(isolatedCreation(root, { ...task, revision: 0 }), false);
});

test("grouped calls preserve per-file edits and verdicts and only retry the rejected check", async (t) => {
  const { s, prepare, ask, assignments, opts, root } = setup(t, 3);
  for (const a of assignments)
    Object.assign(a, {
      depends: [],
      standalone: true,
      instructions: "Write a standalone greeting",
      tools: ["node"],
    });
  const p = await prepare();
  p.status = "running";
  const groups: string[] = [];
  let corrected = 0;
  const agent: Agent = async (role, c: any, signal) => {
    if (!c.jobs) {
      if (role === "verifier" && c.task.id === "R-002") corrected++;
      return ask(role, c, signal);
    }
    groups.push(role);
    const results: any = {};
    for (const job of c.jobs) {
      const id = job.task.id;
      results[id] =
        role === "reviewer" && id === "R-002"
          ? {
              approved: false,
              failure: "evidence",
              reason: "Missing output",
              correction: "Show output",
            }
          : await ask(role, job, signal);
    }
    return results;
  };
  await run(s, p, { ...opts, ask: agent, verify: pass, concurrency: 2 });
  assert.equal(p.status, "complete");
  assert.deepEqual(groups, ["implementer", "verifier", "reviewer"]);
  assert.equal(corrected, 1);
  const { register } = await import("./delivery/knowledge.ts");
  assert.match(
    register(p, "Greeting").join("\n"),
    /R-002 · revision 1 · rechecked successfully\s+Missing output Show output/,
  );
  for (const [i, a] of assignments.entries()) {
    assert.match(
      readFileSync(join(root, a.writes[0]), "utf8"),
      new RegExp("result " + (i + 1)),
    );
    assert.equal(p.tasks[i].revision, 1);
    assert.equal(
      p.evidence.filter((e) => e.id === a.id).length,
      i === 1 ? 2 : 1,
    );
  }
});

test("fresh replay requires an approved matching predecessor and is disabled on correction", async (t) => {
  const { repeatProcedure, replayRequirements, classifyFailure } =
    await import("./delivery/engine.ts");
  const { prepare } = setup(t, 1);
  const p = await prepare();
  const [first, final] = p.tasks;
  const steps = [{ clicks: ["Open"], output: "Ready" }];
  Object.assign(first, {
    stage: "done",
    observation: { ok: true, exit: 0, output: "ok", journey: steps },
  });
  assert.equal(replayRequirements(first, p.tasks), undefined);
  final.repeatBrowserTask = first.id;
  assert.deepEqual(replayRequirements(first, p.tasks), {
    action: final.action,
    workedExample: final.expected,
    acceptance: final.acceptance,
  });
  assert.equal(repeatProcedure(final, p.tasks), undefined);
  first.verdict = "Reviewed";
  assert.deepEqual(repeatProcedure(final, p.tasks), steps);
  final.previewEntry = "other.html";
  assert.equal(repeatProcedure(final, p.tasks), undefined);
  final.previewEntry = undefined;
  classifyFailure(final, "verification", "wrong check");
  assert.equal(repeatProcedure(final, p.tasks), undefined);
  assert.equal(final.stage, "verify");
  classifyFailure(final, "evidence", "still wrong");
  assert.equal(final.stage, "manager");
  classifyFailure(first, "environment", "offline");
  assert.equal(first.waitingForTools, true);
});
test("a stale member can leave a group before its sibling requests a call", async (t) => {
  const { rendezvous } = await import("./delivery/groups.ts");
  const { prepare, opts } = setup(t, 2);
  const p = await prepare();
  const batch = rendezvous(
    p.tasks.slice(0, 2),
    async (role, data) => data,
    opts.signal,
  );
  const result = batch.call("R-001", "verifier", { one: 1 });
  await batch.leave("R-002");
  assert.deepEqual(await result, { one: 1 });
});
test("an integration editor receives the analyst's fresh instructions and only approved files", async (t) => {
  const { s, prepare, ask, assignments, opts, root } = setup(t, 3);
  assignments[2].depends = ["R-001", "R-002"];
  assignments[2].reads = ["R-001.js", "R-002.js"];
  const p = await prepare();
  p.status = "running";
  let analyses = 0,
    edits = 0;
  const agent: Agent = async (role, c: any, signal) => {
    const result = await ask(role, c, signal);
    if (c.task?.id === "R-003") {
      if (role === "analyst") {
        assert.equal(c.awaiting.length, 0);
        assert.ok(
          c.sources.find((file: any) => file.path === "R-001.js").content,
        );
        result.brief = {
          interfaces: "values",
          preserve: "output",
          checks: "run",
          steps: [
            {
              path: "R-003.js",
              anchor: "NEW",
              change: "write result " + ++analyses,
            },
          ],
        };
      }
      if (role === "implementer") {
        edits++;
        assert.equal(
          c.integrationBrief.steps[0].change,
          "write result " + edits,
        );
        if (edits === 1) writeFileSync(join(root, "R-003.js"), "// changed");
      }
    }
    return result;
  };
  await run(s, p, { ...opts, ask: agent, verify: pass });
  assert.equal(p.status, "complete");
  assert.equal(analyses, 2);
  assert.equal(edits, 2);
  assert.match(
    readFileSync(join(p.dir, "IMPLEMENTATION.md"), "utf8"),
    /Integration handoff/,
  );
});

test("knowledge is shared by ID and revision, withdrawn when files change, and saved on disk", async (t) => {
  const { knowledgeFor, sharedRules, excerpts } =
    await import("./delivery/knowledge.ts");
  const { s, prepare, ask, opts, root, id } = setup(t, 3);
  const rule = {
    decision: "Use the same greeting",
    reason: "Keep CLI consistent",
    tasks: ["R-001", "R-002"],
  };
  const p = await prepare(async (role, c, signal) => {
    const result = await ask(role, c, signal);
    if (role === "planner") result.sharedDecisions = [rule];
    return result;
  });
  assert.throws(() => sharedRules([rule], ["R-001"]));
  assert.throws(() =>
    excerpts(
      [{ path: "safe", content: "abc" }],
      [{ path: "other", anchor: "abc" }],
    ),
  );
  p.status = "running";
  await run(s, p, { ...opts, verify: pass });
  const stored = load(s, id)!;
  const [, second, third] = stored.tasks;
  assert.deepEqual(knowledgeFor(root, stored, second)?.decisions, [rule]);
  assert.equal(knowledgeFor(root, stored, second)?.facts[0].from, "R-001");
  assert.equal(knowledgeFor(root, stored, third), undefined);
  assert.match(
    readFileSync(join(p.dir, "KNOWLEDGE.md"), "utf8"),
    /Keep CLI consistent/,
  );
  writeFileSync(join(root, "R-001.js"), "changed");
  assert.deepEqual(knowledgeFor(root, stored, second)?.facts, []);
});
test("targeted question uses a checked excerpt and an uncertain review escalates without a new edit", async (t) => {
  const { s, prepare, ask, opts, root, assignments } = setup(t, 1);
  assignments[0].reads = ["helper.js"];
  writeFileSync(join(root, "helper.js"), "function greet() {}");
  const p = await prepare();
  p.status = "running";
  const log: string[] = [];
  const agent: Agent = async (role, c: any, signal) => {
    log.push(role);
    if (role === "architect") {
      assert.equal(c.sources[0].anchor, "greet()");
      assert.equal(c.inventory, undefined);
      return {
        decision: "Call greet",
        reason: "Reuse the existing helper",
        unresolved: "",
      };
    }
    const result = await ask(role, c, signal);
    if (role === "analyst")
      return {
        ...result,
        question: "Which helper?",
        references: [{ path: "helper.js", anchor: "greet()" }],
      };
    if (role === "implementer")
      assert.match(c.task.specialistDirection, /Call greet/);
    if (role === "reviewer" && c.task.id === "R-001") {
      if (!c.specialistReview)
        return { approved: true, uncertain: true, reason: "Unclear" };
      assert.equal(c.openIssue, "Unclear");
      return {
        ...result,
        lesson: "The command prints the requested greeting.",
      };
    }
    return result;
  };
  await run(s, p, { ...opts, ask: agent, verify: pass });
  assert.equal(p.status, "complete");
  assert.equal(log.filter((v) => v === "architect").length, 1);
  assert.equal(log.filter((v) => v === "implementer").length, 1);
  assert.equal(log.filter((v) => v === "reviewer").length, 3);
  assert.match(p.tasks[0].lesson!.text, /prints/);
});

test("a reported discrepancy after completion rechecks only affected results before editing", async (t) => {
  const { s, id, prepare, opts, calls, ask } = setup(t);
  await prepare();
  await delivery(s, id, "approve plan", opts);
  calls.length = 0;
  let received = false;
  await delivery(s, id, "resolve R-001: Recheck greeting punctuation", {
    ...opts,
    ask: async (role, ctx: any, signal) => {
      if (role === "verifier" && ctx.task.id === "R-001")
        received = ctx.task.clarification.includes("greeting punctuation");
      return ask(role, ctx, signal);
    },
  });
  const p = load(s, id)!;
  assert.equal(received, true);
  assert.equal(p.status, "complete");
  assert.deepEqual(
    p.evidence.slice(4).map((e) => e.id),
    ["R-001", "R-002", "FINAL"],
  );
  assert.ok(
    !calls.some((c) => c.includes("R-003") || c.includes("implementer")),
  );
});

test("only a diagnosed first product repair can reuse a failed browser sequence", async (t) => {
  const { repairProcedure } = await import("./delivery/engine.ts");
  const { prepare } = setup(t, 1);
  const task = (await prepare()).tasks[0];
  const journey = [{ clicks: ["Open"], output: "Ready" }];
  task.observation = { ok: false, exit: 1, output: "Mismatch", journey };
  task.stage = "edit";
  task.failures = 1;
  assert.equal(repairProcedure(task, "product"), undefined);
  assert.equal(repairProcedure(task, "product", false), undefined);
  assert.equal(repairProcedure(task, "product", true), journey);
  assert.equal(repairProcedure(task, "evidence", true), undefined);
  assert.equal(
    repairProcedure({ ...task, failures: 2 }, "product", true),
    undefined,
  );
  assert.equal(
    repairProcedure({ ...task, origin: "integration" }, "product", true),
    undefined,
  );
  assert.equal(
    repairProcedure({ ...task, stage: "blocked" }, "product", true),
    undefined,
  );
});

test("independent examples block approval when an existing file has no preservation case", async (t) => {
  const { root, prepare, ask } = setup(t, 1);
  writeFileSync(join(root, "R-001.js"), "console.log('original')");
  const p = await prepare(async (role, c: any, signal) => {
    const data = await ask(role, c, signal);
    if (role === "planReview") {
      assert.equal(c.sources[0].content, "console.log('original')");
      data.examples[0].preserve = [];
    }
    return data;
  });
  assert.match(p.reviewIssue!, /unchanged/);
  assert.equal(p.status, "proposed");
});

test("incomplete coverage cannot approve a changed outcome", async (t) => {
  const { s, prepare, ask, opts } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let reviews = 0;
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, c: any, signal) => {
      const data = await ask(role, c, signal);
      if (role === "reviewer" && c.task.id === "R-001" && ++reviews === 1)
        data.coverage = ["only the change"];
      return data;
    },
  });
  assert.equal(reviews, 2);
  assert.equal(p.evidence.filter((e) => e.id === "R-001").length, 1);
  assert.match(p.evidence[0].diagnosis!, /Missing observations/);
  assert.equal(p.status, "complete");
});

test("a local integration correction skips reanalysis and reuses the successful procedure with new evidence", async (t) => {
  const { s, prepare, assignments, ask, opts, root } = setup(t, 3);
  assignments[2].depends = ["R-001", "R-002"];
  const p = await prepare();
  p.status = "running";
  let analyses = 0,
    editors = 0,
    reviews = 0;
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, c: any, signal) => {
      const data = await ask(role, c, signal);
      if (c.task?.id === "R-003") {
        if (role === "analyst") analyses++;
        if (role === "reviewer" && ++reviews === 1)
          return {
            approved: false,
            failure: "product",
            reason: "format",
            correction: "Use uppercase",
            direction: {
              category: "product",
              target: "R-003.js",
              expected: "RESULT 3",
              observed: "result 3",
              why: "Incorrect capitalization",
              fix: "Use uppercase",
              preserve: "Keep the number",
              confirm: "Read RESULT 3 from output",
            },
            repair: {
              complexity: "local",
              path: "R-003.js",
              anchor: "result 3",
            },
          };
        if (role === "implementer" && ++editors === 2) {
          assert.equal(c.directRepair.anchor, "result 3");
          assert.equal(c.task.reviewDirection.preserve, "Keep the number");
          assert.ok(c.editorQuote.luna < c.editorQuote.astra);
          return {
            status: "edited",
            edits: [
              { path: "R-003.js", before: "result 3", after: "RESULT 3" },
            ],
          };
        }
      }
      return data;
    },
  });
  assert.equal(p.status, "complete", p.tasks[2].finding);
  assert.equal(analyses, 1);
  assert.equal(editors, 2);
  assert.equal(reviews, 2);
  assert.match(readFileSync(join(root, "R-003.js"), "utf8"), /RESULT 3/);
  const { repairProcedure } = await import("./delivery/engine.ts");
  const journey = [{ clicks: ["Open"], output: "ok" }];
  assert.equal(
    repairProcedure(
      {
        ...p.tasks[2],
        stage: "edit",
        failures: 1,
        observation: { ok: true, exit: 0, output: "observed", journey },
      },
      "product",
      true,
    ),
    journey,
  );
});

test("correction routing rejects ambiguous and out-of-scope targets, prices only eligible edits", async (t) => {
  const { localRepair, editorQuote } = await import("./delivery/repairs.ts");
  const { profile } = await import("./routing.ts");
  const { root, prepare } = setup(t, 1);
  const task = (await prepare()).tasks[0];
  task.stage = "edit";
  task.failures = 1;
  writeFileSync(join(root, "R-001.js"), "a a b");
  const r = {
    failure: "product",
    correction: "adjust",
    repair: { complexity: "local", path: "R-001.js", anchor: "a" },
  };
  assert.equal(localRepair(root, task, r), undefined);
  r.repair.anchor = "b";
  assert.ok(localRepair(root, task, r));
  assert.equal(
    localRepair(root, { ...task, specialistReview: true }, r),
    undefined,
  );
  r.repair.path = "other";
  assert.equal(localRepair(root, task, r), undefined);
  const quote = editorQuote(
    "edit",
    JSON.stringify({
      "gpt-6.3-astra": { input: 1, output: 1 },
      "gpt-6-luna": { input: 5, output: 4 },
    }),
  );
  assert.equal(
    profile(
      "implementer",
      JSON.stringify({ directRepair: r, editorQuote: quote }),
    ).model,
    "gpt-6-luna",
  );
  assert.equal(editorQuote("text", "{}"), undefined);
});

test("an interrupted plan review retries the same proposal only once", async (t) => {
  const { prepare, ask } = setup(t, 1);
  let plans = 0,
    reviews = 0;
  const plan = await prepare(async (role, c, signal) => {
    if (role === "planner") plans++;
    if (role === "planReview" && ++reviews === 1)
      throw Error("Codex timed out");
    return ask(role, c, signal);
  });
  assert.equal(plan.status, "proposed");
  assert.equal(plans, 1);
  assert.equal(reviews, 2);
});
test("an editor cannot widen a local correction beyond its reviewed anchor", async (t) => {
  const { s, prepare, ask, opts, root } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let first = true,
    refused = false;
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, c: any, signal) => {
      if (role === "reviewer" && first) {
        first = false;
        return {
          approved: false,
          failure: "product",
          reason: "format",
          correction: "adjust",
          repair: { complexity: "local", path: "R-001.js", anchor: "result 1" },
        };
      }
      if (c.directRepair) {
        refused = true;
        return {
          status: "edited",
          edits: [
            {
              path: "R-001.js",
              before: c.sources[0].content,
              after: "unauthorized",
            },
          ],
        };
      }
      if (refused && role === "implementer") return { status: "alreadyWorks" };
      return ask(role, c, signal);
    },
  });
  assert.ok(refused);
  assert.match(readFileSync(join(root, "R-001.js"), "utf8"), /result 1/);
});
test("an immediate verifier refusal is rewritten before execution or diagnosis", async (t) => {
  const { s, prepare, ask, opts } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let scripts = 0;
  await run(s, p, {
    ...opts,
    verify: async (_, check) => {
      assert.doesNotMatch(check.script, /throw new Error/);
      return pass();
    },
    ask: async (role, c: any, signal) => {
      assert.ok(!c.diagnosisOnly);
      if (role === "verifier" && c.task.id === "R-001") {
        if (++scripts === 1)
          return {
            runtime: "node",
            script: "throw new Error('tools unavailable')",
          };
        assert.match(c.task.correction, /controller runs it separately/);
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(scripts, 2);
  assert.equal(p.status, "complete");
  assert.equal(p.evidence.length, 2);
});

test("a named plan correction leaves unrelated assignments intact and the merged plan is reviewed", async (t) => {
  const { prepare, ask } = setup(t, 3);
  let reviews = 0,
    patches = 0;
  const plan = await prepare(async (role, c: any, signal) => {
    if (role === "planner" && c.repair) {
      patches++;
      assert.deepEqual(
        c.repair.tasks.map((x: Assignment) => x.id),
        ["R-002"],
      );
      assert.equal(c.previousProposal, undefined);
      return {
        tasks: [
          { ...c.repair.tasks[0], instructions: "Fix only the greeting" },
        ],
      };
    }
    if (role === "planReview") {
      if (++reviews === 1)
        return {
          approved: false,
          reason: "One assignment needs a correction",
          correction: "Fix the greeting",
          affectedTasks: ["R-002"],
          affectedSections: [],
        };
      assert.equal(c.proposal.tasks.length, 3);
      assert.equal(c.proposal.tasks[1].instructions, "Fix only the greeting");
      assert.match(c.priorReview.reason, /One assignment/);
    }
    return ask(role, c, signal);
  });
  assert.equal(reviews, 2);
  assert.equal(patches, 1);
  assert.equal(plan.reviewIssue, undefined);
  assert.ok(plan.tasks.every((x) => x.acceptance));
});
test("a targeted plan cannot change other tasks or permissions", async () => {
  const { mergeRepair } = await import("./delivery/plan-repair.ts");
  const plan = { tasks: [{ id: "A" }, { id: "B" }], journeyPermissions: [] };
  const scope = { ids: ["A"], fields: [] };
  assert.throws(
    () => mergeRepair(plan, scope, { tasks: [{ id: "B" }] }),
    /exactly/,
  );
  assert.throws(
    () =>
      mergeRepair(plan, scope, {
        tasks: [{ id: "A" }],
        journeyPermissions: ["workspace-write"],
      }),
    /exceeded/,
  );
  assert.deepEqual(
    mergeRepair(plan, { ids: [], fields: ["journey"] }, { journey: "run" }),
    { ...plan, journey: "run" },
  );
});
test("matching failures share a diagnostic, batch corrected scripts and still run all checks", async (t) => {
  const { s, prepare, ask, assignments, opts } = setup(t, 3);
  for (const a of assignments)
    Object.assign(a, {
      depends: [],
      standalone: true,
      instructions: "Print message",
      tools: ["node"],
    });
  const p = await prepare();
  p.status = "running";
  let diagnoses = 0,
    corrected = 0;
  const agent: Agent = async (role, c: any, signal) => {
    if (c.diagnosisOnly) {
      assert.equal(c.routineDiagnosis, true);
      diagnoses++;
      return {
        approved: false,
        reason: "Parse failed",
        failure: "verification",
        correction: "Fix syntax",
      };
    }
    if (c.jobs) {
      if (role === "verifier" && c.jobs[0].task.retryKey) corrected++;
      const result: any = {};
      for (const job of c.jobs) {
        result[job.task.id] =
          role === "verifier" && !job.task.retryKey
            ? { runtime: "node", script: "JSON.parse('invalid')" }
            : await ask(role, job, signal);
      }
      return result;
    }
    return ask(role, c, signal);
  };
  await run(s, p, { ...opts, ask: agent, concurrency: 2 });
  assert.equal(p.status, "complete");
  assert.equal(diagnoses, 1);
  assert.equal(corrected, 1);
  for (const a of assignments)
    assert.deepEqual(
      p.evidence.filter((e) => e.id === a.id).map((e) => e.observation.ok),
      [false, true],
    );
});
test("a failed product diagnosis is never reused across tasks", async () => {
  const { Diagnoses } = await import("./delivery/efficiency.ts");
  let n = 0;
  const cache = new Diagnoses();
  await Promise.all(
    [1, 2].map(() =>
      cache.get(
        "same",
        async () => ({ failure: "product", n: ++n }),
        () => assert.fail(),
      ),
    ),
  );
  assert.equal(n, 2);
});
test("the editor receives narrow source windows with unique landmarks", async (t) => {
  const { root } = setup(t, 1);
  const { editorSources } = await import("./delivery/repairs.ts");
  const path = "large.js";
  writeFileSync(
    join(root, path),
    "z".repeat(9000) + "target" + "a".repeat(9000),
  );
  const [source] = editorSources(
    root,
    [path],
    [{ path, anchor: "target" }],
    true,
  );
  assert.ok(source.partial);
  assert.ok(source.fragments![0].text.includes("target"));
  assert.ok(JSON.stringify(source).length < 1200);
});

test("missing examples are corrected by the reviewer without rebuilding the plan", async (t) => {
  const { prepare, ask, root } = setup(t, 1);
  writeFileSync(join(root, "R-001.js"), "//existing");
  let plans = 0,
    reviews = 0;
  const p = await prepare(async (role, c: any, signal) => {
    const data = await ask(role, c, signal);
    if (role === "planner") plans++;
    if (role === "planReview") {
      if (++reviews === 1) data.examples[0].preserve = [];
      else assert.match(c.priorReview.correction, /unchanged/);
    }
    return data;
  });
  assert.equal(p.reviewIssue, undefined);
  assert.equal(plans, 1);
  assert.equal(reviews, 2);
});
test("routine diagnosis uses Luna and uncertain or sensitive work gets Astra", async () => {
  const { profile } = await import("./routing.ts");
  const select = (task: object, extra = {}) =>
    profile(
      "reviewer",
      JSON.stringify({
        diagnosisOnly: true,
        routineDiagnosis: true,
        task,
        ...extra,
      }),
    ).model;
  assert.equal(select({}), "gpt-6-luna");
  assert.equal(select({}, { specialistReview: true }), "gpt-6.3-astra");
  assert.equal(select({ title: "Payment credentials" }), "gpt-6.3-astra");
  assert.equal(select({ tools: ["browser"] }), "gpt-6.3-astra");
});
test("the session monitor counts each call once and exposes partial cost coverage", async () => {
  const { costMonitor } = await import("./delivery/efficiency.ts");
  const messages: string[] = [];
  const monitor = costMonitor((m) => messages.push(m));
  const row = {
    task: "R-001",
    role: "reviewer",
    start: 0,
    ms: 1,
    ok: true,
    bytes: 5,
    tokens: { totalTokens: 100 },
    peak: 100,
    compactions: 0,
    estimatedUSD: 0.25,
  };
  const rows = [row, row, { ...row, estimatedUSD: undefined }];
  monitor(rows.slice(0, 2));
  monitor(rows);
  monitor(rows, true);
  assert.equal(messages.filter((m) => m.startsWith("Repeated")).length, 1);
  assert.match(messages.at(-1)!, /300 tokens.*0.5000.*2\/3/);
});

test("a review reports one field per example even with many inputs", async () => {
  const { coverageKeys } = await import("./delivery/agents.ts");
  const change = "Try 1, 2, 3 and 4";
  assert.deepEqual(coverageKeys({ acceptance: { change, preserve: [] } }), [
    "change",
  ]);
  assert.deepEqual(
    coverageKeys({ acceptance: { change, preserve: ["A", "B"] } }),
    ["change", "preserve1", "preserve2"],
  );
  assert.deepEqual(coverageKeys({}), []);
});

test("manager retries a malformed approval without repeating a successful check", async (t) => {
  const { s, prepare, opts, ask, calls } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let reviews = 0,
    managers = 0;
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, ctx: any, signal) => {
      if (role === "manager") {
        managers++;
        return { action: "retry", reason: "Recheck the report" };
      }
      const result = await ask(role, ctx, signal);
      if (role === "reviewer" && ctx.task.id === "R-001" && ++reviews <= 2)
        result.coverage = ["one", ""];
      return result;
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(reviews, 3);
  assert.equal(managers, 1);
  assert.equal(calls.filter((c) => c === "verifier R-001").length, 1);
  assert.equal(p.evidence.filter((e) => e.id === "R-001").length, 1);
});

test("a real evidence gap after a malformed report still requires fresh observations", async (t) => {
  const { s, prepare, opts, ask } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let reviews = 0,
    checks = 0;
  await run(s, p, {
    ...opts,
    verify: async () => ({ ok: true, exit: 0, output: "result " + ++checks }),
    ask: async (role, ctx: any, signal) => {
      const result = await ask(role, ctx, signal);
      if (role === "reviewer" && ctx.task.id === "R-001") {
        if (++reviews === 1) result.coverage = [];
        if (reviews === 2)
          return {
            approved: false,
            failure: "evidence",
            reason: "Missing input",
            correction: "Check another input",
          };
      }
      return result;
    },
  });
  assert.equal(p.status, "complete");
  assert.deepEqual(
    p.evidence.filter((e) => e.id === "R-001").map((e) => e.observation.output),
    ["result 1", "result 2"],
  );
});

test("linked edits receive a reviewed contract, a bound check plan and fresh source validation", async (t) => {
  const { s, prepare, ask, opts } = setup(t, 2);
  const contract = {
    id: "R-002",
    interfaces: "read the greeting",
    changes: "write the consumer",
    preserve: "original text",
    combined: "print the upstream greeting",
    quick: [],
  };
  const p = await prepare(async (role, c: any, signal) => {
    const result = await ask(role, c, signal);
    if (role === "planReview") {
      assert.deepEqual(c.integrationIds, ["R-002"]);
      result.integrations = [contract];
    }
    return result;
  });
  const report = () =>
    readFileSync(join(p.dir, "VERIFICATION_PLAN.md"), "utf8");
  assert.match(report(), /R-002-V1/);
  assert.match(report(), /Combined check · print the upstream greeting/);
  let validated = false;
  p.status = "running";
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, c: any, signal) => {
      const result = await ask(role, c, signal);
      if (c.task?.id === "R-002" && role === "analyst") {
        validated = c.task.integration.interfaces === "read the greeting";
        result.brief = {
          interfaces: "read the greeting",
          steps: [
            { path: "R-002.js", anchor: "NEW", change: "write the consumer" },
          ],
          preserve: "original text",
          checks: "check the output",
        };
      }
      return result;
    },
  });
  assert.ok(validated);
  assert.equal(p.status, "complete");
  assert.match(report(), /~~~~node/);
});

test("stored procedures never reuse approval or cross dependency and acceptance changes", async (t) => {
  const { procedureKey, reusableSteps, attachContracts } =
    await import("./delivery/verification-plan.ts");
  const { invalidate } = await import("./delivery/graph.ts");
  const { prepare } = setup(t, 3);
  const p = await prepare();
  const task = p.tasks[1];
  const steps = [{ clicks: ["Open"], output: "Ready" }];
  const row = {
    id: task.id,
    interfaces: "UI",
    changes: "add button",
    preserve: "labels",
    combined: "open",
    quick: steps,
  };
  assert.throws(() => attachContracts(p.tasks, []));
  assert.throws(() =>
    attachContracts(p.tasks, [
      { ...row, quick: [{ clicks: Array(65).fill("a"), output: "ok" }] },
    ]),
  );
  attachContracts(p.tasks, [row]);
  task.approvedSteps = { key: procedureKey(task), steps };
  task.stage = "done";
  task.verdict = "approved";
  task.observation = { ok: true, exit: 0, output: "ok", journey: steps };
  p.tasks[2].stage = "done";
  invalidate(p, ["R-001"], noop);
  assert.equal(task.stage, "verify");
  assert.equal(task.verdict, undefined);
  assert.equal(task.observation, undefined);
  assert.equal(p.tasks[2].stage, "done");
  assert.deepEqual(reusableSteps(task), steps);
  assert.equal(reusableSteps({ ...task, expected: "changed" }), undefined);
  assert.equal(reusableSteps({ ...task, depends: ["other"] }), undefined);
  assert.equal(reusableSteps({ ...task, finding: "fresh check" }), undefined);
});

test("browser review packets preserve mismatches and original evidence", async () => {
  const { handoff } = await import("./delivery/agents.ts");
  const original = {
    task: { analysis: "old" },
    observation: {
      ok: true,
      journey: [],
      output: 'Go → "ok" expected "ok"\nNext → "bad" expected "good"',
    },
  };
  const copy = handoff(original);
  assert.equal(
    copy.observation.output,
    'Go → "ok"\nNext → "bad" expected "good"',
  );
  assert.match(original.observation.output, /expected "ok"/);
  assert.equal(original.task.analysis, "old");
});

test("linked local HTML assets are tracked transitively without external resources", async (t) => {
  const { root } = setup(t, 1);
  const { imports } = await import("./delivery/workspace.ts");
  writeFileSync(
    join(root, "page.html"),
    '<script src="main.js?v=3"></script><link href="/style.css"><script src="https://example.org/other.js"></script>',
  );
  writeFileSync(join(root, "main.js"), 'import "./core.js"');
  for (const file of ["style.css", "core.js", "other.js"])
    writeFileSync(join(root, file), "");
  assert.deepEqual(imports(root, ["page.html"]).sort(), [
    "core.js",
    "main.js",
    "style.css",
  ]);
});

test("incomplete integration excerpts can expand once without restarting analysis", async (t) => {
  const { root, s, prepare, assignments, ask, opts } = setup(t, 3);
  assignments[2].depends = ["R-001", "R-002"];
  const path = "R-003.js",
    original = "// target\n" + " ".repeat(14000);
  writeFileSync(join(root, path), original);
  const p = await prepare();
  p.status = "running";
  let analyses = 0,
    editors = 0,
    managers = 0;
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, c: any, signal) => {
      if (c.task?.id === "R-003") {
        if (role === "manager") managers++;
        if (role === "analyst") {
          analyses++;
          const r = await ask(role, c, signal);
          r.brief.steps[0].anchor = "target";
          return r;
        }
        if (role === "implementer") {
          editors++;
          if (c.sources[0].partial)
            return { status: "blocked", reason: "Need surrounding code" };
          assert.deepEqual(c.sources, [{ path, content: original }]);
        }
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(analyses, 1);
  assert.equal(editors, 2);
  assert.equal(managers, 0);
});

test("combined browser checks fail early on a wrong result or required label fit", async () => {
  const { combinedCheck } = await import("./delivery/browser-batch.ts");
  const button = { label: "Open", width: 50, height: 25, x: 0, y: 0, index: 0 };
  const page = {
    url: "http://localhost",
    buttons: [button],
    overflow: false,
    output: "Ready",
    viewport: [800, 600],
  };
  const quick = [{ clicks: ["Open"], output: "Opened" }];
  const click = async () => ({ ...page, output: "Opened" });
  assert.equal((await combinedCheck(quick, page, click)).ok, true);
  const mismatch = await combinedCheck(quick, page, async () => page);
  assert.equal(mismatch.combinedFailure, true);
  assert.match(mismatch.output, /Ready.*expected.*Opened/);
  const fit = await combinedCheck(quick, page, click, async () => ({
    overflowingLabels: [{ label: "Open" }],
  }));
  assert.equal(fit.ok, false);
  assert.match(fit.output, /Overflowing button labels/);
  const missing = await combinedCheck(quick, { ...page, buttons: [] }, click);
  assert.equal(missing.ok, false);
});

test("an exact ticket applies once with fresh review, no second editor and a saved audit trail", async (t) => {
  const { s, prepare, root, ask, opts } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let reviews = 0,
    editors = 0;
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, c: any, signal) => {
      if (c.task?.id === "R-001") {
        if (role === "implementer") editors++;
        if (role === "reviewer" && ++reviews === 1)
          return {
            approved: false,
            failure: "product",
            reason: "format",
            correction: "Use uppercase",
            repair: {
              complexity: "local",
              path: "R-001.js",
              anchor: "result 1",
              replacement: "RESULT 1",
            },
          };
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(editors, 1);
  assert.equal(reviews, 2);
  assert.equal(p.tasks[0].tickets?.[0].status, "applied");
  assert.match(readFileSync(join(root, "R-001.js"), "utf8"), /RESULT 1/);
  assert.equal(p.evidence.filter((e) => e.id === "R-001").length, 2);
  assert.ok(
    JSON.parse(readFileSync(join(p.dir, "COMPONENTS.json"), "utf8"))[0]
      .verified,
  );
  assert.match(
    readFileSync(join(p.dir, "PERFORMANCE.md"), "utf8"),
    /exact replacement ticket/,
  );
});

test("correction registry keeps approved checks across sessions and binds them to the reviewed contract", async (t) => {
  const { s, id, prepare, opts, ask } = setup(t, 1);
  await prepare();
  await delivery(s, id, "approve plan", opts);
  const original = load(s, id)!;
  const first = original.tasks[0].check!;
  const script =
    "require('node:assert').ok(true); console.log('additional punctuation example')";
  const agent: Agent = async (role, ctx: any, signal) =>
    role === "verifier" && ctx.onlyAdditionalExample
      ? { runtime: "node", script }
      : ask(role, ctx, signal);
  await delivery(s, id, "resolve R-001: Confirm punctuation", {
    ...opts,
    ask: agent,
  });
  const p = load(s, id)!;
  assert.equal(p.status, "complete");
  assert.deepEqual(p.tasks[0].check, first);
  assert.equal(p.tasks[0].extraChecks?.[0].script, script);
  assert.match(p.tasks[0].observation!.output, /additional punctuation/);
  assert.equal(
    new Set(p.registry!.filter((x) => x.id === "R-001").map((x) => x.version))
      .size,
    2,
  );
  assert.ok(p.corrections?.[0].ended);
  assert.match(
    readFileSync(join(p.dir, "CORRECTIONS.md"), "utf8"),
    /FIX-1.*Complete/,
  );
  assert.deepEqual(
    JSON.parse(readFileSync(join(p.dir, "REGISTRY.json"), "utf8")),
    p.registry,
  );
  const { beginCorrection, correctionContext } =
    await import("./delivery/corrections.ts");
  beginCorrection(p, p.tasks[0], "Check again");
  assert.equal(
    correctionContext(p, p.tasks[0]).prior?.extras?.[0].script,
    script,
  );
  p.tasks[0].expected = "Different contract";
  assert.equal(correctionContext(p, p.tasks[0]).prior, undefined);
});

test("browser regression examples are bounded and cannot replace approved steps or claim dependencies", async () => {
  const { addition } = await import("./delivery/corrections.ts");
  const step = {
    clicks: ["@repeat(3):A"],
    output: "AAA",
    scenario: { name: "Other", depends: ["R-002"] },
  };
  assert.deepEqual(addition("FIX-1", [step]), [
    {
      clicks: ["A", "A", "A"],
      output: "AAA",
      scenario: { name: "FIX-1", depends: [] },
    },
  ]);
  assert.throws(() => addition("x", []));
  assert.throws(() =>
    addition("x", [{ ...step, clicks: ["@repeat(2001):A"] }]),
  );
  assert.throws(() => addition("x", [{ ...step, output: "" }]));
});

test("only bounded routine repairs qualify for a small review packet", async () => {
  const { local } = await import("./delivery/corrections.ts");
  const { handoff } = await import("./delivery/agents.ts");
  const task = {
    id: "R-001",
    writes: ["one.js"],
    origin: "planned" as const,
    tools: ["browser"],
    failures: 1,
    escalations: 0,
    expected: "keep result",
    instructions: "long description",
  };
  assert.ok(local(task as any));
  for (const risk of [
    { permissions: ["network"] },
    { services: [{}] },
    { origin: "integration" },
    { title: "credential migration" },
    { escalations: 1 },
    { failures: 2 },
    { writes: ["a", "b"] },
    { specialistReview: true },
  ])
    assert.equal(local({ ...task, ...risk } as any), false);
  const packet = {
    incremental: true,
    task,
    diagnosisOnly: true,
    sources: [{ path: "one.js" }, { path: "two.js" }],
  };
  assert.deepEqual(handoff(packet).sources, [{ path: "one.js" }]);
  assert.equal(handoff(packet).task.expected, "keep result");
  assert.deepEqual(
    handoff({ ...packet, specialistReview: true }).sources,
    packet.sources,
  );
});

test("linked review sees the approved prerequisite instead of an unresolved report", async (t) => {
  const { s, id, prepare, opts } = setup(t);
  await prepare();
  await delivery(s, id, "approve plan", opts);
  const p = load(s, id)!;
  const { beginCorrection, comparison, covered } =
    await import("./delivery/corrections.ts");
  beginCorrection(p, p.tasks[0], "reported symptom");
  const downstream = p.tasks[1];
  const data = comparison(p, downstream, downstream.snapshot!)!;
  assert.equal(data.originalReport, undefined);
  assert.equal(data.reviewedPrerequisite?.verdict, p.tasks[0].verdict);
  assert.equal(data.identicalFiles, true);
  const example = [{ clicks: ["Open"], output: "Ready" }];
  assert.equal(covered(example, example), true);
  assert.equal(
    covered(example, [{ clicks: ["Open"], output: "Wrong" }]),
    false,
  );
});

test("an unchanged downstream result gets an independent review before an unrelated edit", async (t) => {
  const { s, id, prepare, opts, ask, calls } = setup(t);
  await prepare();
  await delivery(s, id, "approve plan", opts);
  calls.length = 0;
  let secondOpinion = false;
  const agent: Agent = async (role, ctx: any, signal) => {
    if (role === "reviewer" && ctx.task.id === "R-002") {
      assert.equal(ctx.comparison.identicalFiles, true);
      if (!ctx.specialistReview)
        return {
          approved: false,
          failure: "product",
          reason: "Disputed reading of preserved greeting",
          correction: "Change greeting",
        };
      secondOpinion = true;
    }
    return ask(role, ctx, signal);
  };
  await delivery(s, id, "resolve R-001: Confirm punctuation", {
    ...opts,
    ask: agent,
  });
  assert.equal(load(s, id)!.status, "complete");
  assert.equal(secondOpinion, true);
  assert.ok(!calls.some((c) => c.startsWith("implementer")));
});

test("regression repair accepts an initial reading, requires a real action and escalates ambiguous examples", async () => {
  const { addition } = await import("./delivery/corrections.ts");
  const { profile } = await import("./routing.ts");
  const start = { clicks: [], output: "Ready" };
  assert.throws(() => addition("x", [start]));
  assert.equal(
    addition("x", [start, { clicks: ["Open"], output: "Opened" }]).length,
    2,
  );
  assert.match(profile("regression", "{}").model, /luna/);
  assert.match(
    profile("regression", JSON.stringify({ specialistReview: true })).model,
    /astra/,
  );
});

test("an explicit fresh-page recipe preserves the reported control sequence and literal expectation", async () => {
  const { reportedSteps } = await import("./delivery/corrections.ts");
  const labels = ["Open", "Save"];
  assert.deepEqual(
    reportedSteps(
      'On a fresh page click Open, Save. Expected output "Saved ok", observed failure.',
      labels,
    ),
    [{ clicks: labels, output: "Saved ok" }],
  );
  assert.equal(
    reportedSteps(
      "On a fresh page click Open, Delete. Expected output Gone.",
      labels,
    ),
    undefined,
  );
  assert.equal(
    reportedSteps("Click Open. Expected output Ready.", labels),
    undefined,
  );
  assert.equal(
    reportedSteps("On a fresh page click Save. Expected output 2.5.", labels),
    undefined,
  );
});

test("planning and independent review see cited exchanges while execution inherits blueprint-specific sources and checks", async (t) => {
  const { s, id, prepare, ask, opts } = setup(t, 1);
  const { contract } = await import("./delivery/plan.ts");
  const message = s.log(
    id,
    "Keep punctuation in exports.\nConfirmed meaning — Retain the final period.",
  );
  const chart = { title: "Export", steps: ["Greet", "Save"], branches: [] };
  s.save(id, message, {
    mode: "adaptive",
    context: "hybrid",
    reply: "The period remains.",
    diagram: chart,
    notes: [
      {
        kind: "implication",
        scope: "session",
        text: "Preserve punctuation",
        reason: "Consumers compare exact strings",
      },
    ],
    retire: [],
    documents: [],
  });
  const note = s.notes(id)[0].id;
  const personal = s.log(id, "Private preference");
  s.save(id, personal, {
    mode: "adaptive",
    context: "hybrid",
    reply: "Recorded",
    notes: [
      {
        kind: "preference",
        scope: "personal",
        text: "Private preference",
        reason: "For me",
      },
    ],
    retire: [],
    documents: [],
  });
  const flow = s.flow(id),
    spec = flow.spec!;
  spec.visuals = { kind: "service", connections: [], pages: [] };
  const { reviewedSources } = await import("./delivery/contract.ts");
  const answer = s.log(id, "Yes");
  const sources = reviewedSources(
    s,
    id,
    [{ ...spec.items[0], messages: [personal, answer] }],
    [],
  );
  assert.deepEqual(
    sources.map((m) => m.id),
    [answer],
  );
  assert.equal(sources[0].prompt, undefined);
  const related = reviewedSources(
    s,
    id,
    [{ ...spec.items[0], messages: [personal] }],
    [],
  );
  assert.equal(related.length, 0);
  const blueprint = {
    ...spec,
    items: [
      {
        ...spec.items[0],
        messages: [1, message],
        notes: [note],
        action: "Export it",
        expected: "Exact punctuation",
        text: "Keep the period",
      },
    ],
  };
  s.checkpoint(id, { ...flow, spec, blueprint, seal: contract(s, id) });
  s.log(id, "Unlinked later message");
  const seen: string[] = [];
  let reviews = 0,
    verifications = 0;
  const agent: Agent = async (role, ctx: any, signal) => {
    if (role === "planner" || role === "planReview") {
      seen.push(role);
      const linked = ctx.reviewedSources.find((x: any) => x.id === message);
      assert.match(linked.original, /Keep punctuation.*Confirmed meaning/s);
      assert.deepEqual(linked.discussion.diagram, chart);
      assert.equal(linked.discussion.reply, "The period remains.");
      assert.doesNotMatch(
        JSON.stringify(ctx.reviewedSources),
        /Private preference|Unlinked later/,
      );
    }
    if (role === "implementer") {
      assert.equal(ctx.reviewedSources, undefined);
      assert.equal(ctx.task.outcome.testExpected, "Exact punctuation");
      assert.ok(ctx.task.notes.some((x: any) => x.id === note));
    }
    const result = await ask(role, ctx, signal);
    if (ctx.task?.id === "R-001") {
      if (role === "verifier") {
        verifications++;
        assert.deepEqual(ctx.task.acceptance.blueprint, {
          action: "Export it",
          expected: "Exact punctuation",
        });
      }
      if (role === "reviewer" && ++reviews > 1)
        result.coverage.push("Export retained the period");
    }
    return result;
  };
  const p = await prepare(agent);
  assert.deepEqual(seen, ["planner", "planReview"]);
  assert.deepEqual(p.items[0].messages, [1, message]);
  assert.match(
    readFileSync(join(p.dir, "IMPLEMENTATION.md"), "utf8"),
    /Export it → Exact punctuation/,
  );
  p.status = "running";
  await run(s, p, { ...opts, ask: agent, verify: pass });
  assert.equal(p.status, "complete");
  assert.equal(reviews, 2);
  assert.equal(verifications, 1);
  assert.match(
    readFileSync(join(p.dir, "VERIFICATION_PLAN.md"), "utf8"),
    /R-001-V3 · Export it → Exact punctuation/,
  );
  assert.match(
    readFileSync(join(p.dir, "VERIFICATION.md"), "utf8"),
    /Export retained the period/,
  );
});

test("an identical approved blueprint example needs only one observation", async (t) => {
  const { attachExamples, exampleKeys } =
    await import("./delivery/acceptance.ts");
  const { prepare } = setup(t, 1);
  const p = await prepare();
  const task = p.tasks[0];
  const example = task.acceptance!;
  const outcome = {
    ...p.items[0],
    test: example.change.action,
    testExpected: example.change.expected,
  };
  attachExamples([task], [example], [], [outcome]);
  assert.deepEqual(exampleKeys(task.acceptance), ["change", "preserve1"]);
  outcome.testExpected += " with punctuation";
  attachExamples([task], [example], [], [outcome]);
  assert.deepEqual(exampleKeys(task.acceptance), [
    "change",
    "preserve1",
    "blueprint",
  ]);
});

test("shared checks need one observation and reuse an exact independent example", async (t) => {
  const { attachExamples, exampleKeys } =
    await import("./delivery/acceptance.ts");
  const { coverageKeys, handoff } = await import("./delivery/agents.ts");
  const { prepare } = setup(t, 1);
  const p = await prepare();
  const task = p.tasks[0],
    item = p.items[0],
    original = task.acceptance!;
  const shared = { ...item, specCheck: item.id };
  attachExamples([task], [original], [], [shared]);
  assert.deepEqual(exampleKeys(task.acceptance), [
    "change",
    "preserve1",
    "sharedCheck",
  ]);
  assert.deepEqual(
    coverageKeys(handoff({ task }).task),
    exampleKeys(task.acceptance),
  );
  attachExamples(
    [task],
    [{ ...original, change: { action: item.action, expected: item.expected } }],
    [],
    [shared],
  );
  assert.deepEqual(exampleKeys(task.acceptance), ["change", "preserve1"]);
});

test("shared blueprint approval requires evidence through planning, review and FINAL", async (t) => {
  const { s, id, prepare, opts, ask, calls } = setup(t, 1);
  const { contract } = await import("./delivery/plan.ts");
  const { handoff, coverageKeys } = await import("./delivery/agents.ts");
  const flow = s.flow(id),
    spec = flow.spec!;
  spec.visuals = { kind: "service", connections: [], pages: [] };
  const item = spec.items[0];
  const blueprint = { ...spec, items: [{ ...item, specCheck: item.id }] };
  s.checkpoint(id, { ...flow, spec, blueprint, seal: contract(s, id) });
  const p = await prepare();
  assert.equal(p.tasks[0].acceptance?.sharedCheck, item.id);
  let reviews = 0;
  p.status = "running";
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, ctx: any, signal) => {
      const result = await ask(role, ctx, signal);
      if (ctx.task?.id === item.id && role === "reviewer") {
        const packet = handoff(ctx);
        assert.equal(packet.task.action, item.action);
        assert.equal(packet.task.expected, item.expected);
        assert.equal(coverageKeys(packet.task).at(-1), "sharedCheck");
        if (++reviews > 1) result.coverage.push("Observed result 1");
      }
      if (ctx.task?.id === "FINAL") assert.equal(reviews, 2);
      return result;
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(reviews, 2);
  assert.equal(calls.filter((c) => c === "verifier R-001").length, 1);
  assert.match(
    readFileSync(join(p.dir, "VERIFICATION.md"), "utf8"),
    /Observed result 1/,
  );
});

test("correction checkpoint survives repeated timeouts and resumes without another plan", async (t) => {
  const { s, id, prepare, ask } = setup(t, 1);
  let analysis = 0,
    plans = 0,
    reviews = 0;
  const agent: Agent = async (role, c: any, signal) => {
    if (role === "analyst") analysis++;
    if (role === "planner") plans++;
    if (role === "planReview") {
      reviews++;
      if (reviews === 1)
        return { approved: true, reason: "needs examples", examples: [] };
      assert.match(c.priorReview.correction, /acceptance/);
      if (reviews < 4) throw Error("Codex timed out");
    }
    return ask(role, c, signal);
  };
  await assert.rejects(prepare(agent), /timed out/);
  assert.equal(load(s, id), undefined);
  const p = await prepare(agent);
  assert.equal(p.status, "proposed");
  assert.deepEqual([analysis, plans, reviews], [1, 1, 4]);
  assert.equal(
    s.db.prepare("select * from planning_progress").get(),
    undefined,
  );
});

test("one shared retry replaces a group of interpreter flags before any test executes", async (t) => {
  const { s, prepare, assignments, ask, opts } = setup(t, 4);
  for (const a of assignments)
    Object.assign(a, {
      depends: [],
      standalone: true,
      instructions: "Print message",
      tools: ["node"],
    });
  const p = await prepare();
  p.status = "running";
  let retries = 0;
  const agent: Agent = async (role, c: any, signal) => {
    if (!c.jobs) return ask(role, c, signal);
    const results: any = {};
    if (role === "verifier" && c.jobs[0].task.retryKey) retries++;
    for (const j of c.jobs)
      results[j.task.id] =
        role === "verifier" && !j.task.retryKey
          ? { runtime: "node", script: "-e" }
          : await ask(role, j, signal);
    return results;
  };
  await run(s, p, { ...opts, ask: agent, concurrency: 4, verify: pass });
  assert.equal(p.status, "complete");
  assert.equal(retries, 1);
  assert.equal(p.evidence.length, 5);
  assert.ok(p.evidence.every((e) => e.check.script !== "-e"));
});

test("sealed FINAL keeps the approved sequence through retries and rejects altered steps", async (t) => {
  const { repeatProcedure } = await import("./delivery/engine.ts");
  const { procedureKey } = await import("./delivery/verification-plan.ts");
  const { prepare } = setup(t, 1);
  const [source, final] = (await prepare()).tasks;
  const steps = [{ clicks: ["Open"], output: "Ready" }];
  Object.assign(source, {
    verdict: "ok",
    stage: "done",
    observation: {
      ok: true,
      exit: 0,
      output: "ok",
      journey: structuredClone(steps),
    },
    approvedSteps: { key: procedureKey(source), steps },
  });
  Object.assign(final, {
    repeatBrowserTask: source.id,
    failures: 2,
    escalations: 1,
    clarification: "repeat",
    finding: "missing evidence",
  });
  assert.deepEqual(repeatProcedure(final, [source, final]), steps);
  source.observation!.journey![0].output = "Changed";
  assert.equal(repeatProcedure(final, [source, final]), undefined);
});

test("autonomous manager redirects repeated investigation once and still requires FINAL", async (t) => {
  const { s, id, prepare, ask, opts } = setup(t, 2);
  const p = await prepare();
  p.status = "running";
  p.mode = "autonomous";
  const { usageFile } = await import("./usage.ts");
  const row = {
    task: "R-001",
    role: "analyst",
    ms: 5000,
    revision: 0,
    ok: true,
    bytes: 500,
    compactions: 0,
    tokens: { totalTokens: 300 },
  };
  const file = usageFile(s.root, id);
  writeFileSync(
    file,
    [row, row].map((r) => JSON.stringify(r)).join("\n") + "\n",
  );
  let redirects = 0;
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, ctx: any, signal) => {
      if (role === "manager") {
        redirects++;
        assert.equal(ctx.retryAlert.tokens, 600);
        assert.equal(ctx.task.id, "R-001");
        const { appendFileSync } = await import("node:fs");
        appendFileSync(file, JSON.stringify({ ...row, role }) + "\n");
        return {
          action: "inspect",
          reason: "Inspect the CLI entry point only",
        };
      }
      return ask(role, ctx, signal);
    },
  });
  assert.equal(redirects, 1);
  assert.equal(p.status, "complete");
  assert.deepEqual(
    p.tasks.map((x) => x.stage),
    ["done", "done", "done"],
  );
  assert.ok(p.evidence.some((x) => x.id === "FINAL" && x.review));
});
test("pressure is scoped to the task, correction cycle and comparable calls", async () => {
  const { retryAlert } = await import("./delivery/efficiency.ts");
  const t: any = { id: "A", revision: 2, stage: "edit", failures: 2 };
  const row: any = {
    role: "implementer",
    task: "A, B",
    revision: 0,
    ms: 19000,
    bytes: 200,
    ok: true,
    compactions: 0,
  };
  assert.equal(retryAlert(t, [row]), undefined);
  assert.equal(retryAlert(t, [row, { ...row, revision: 1 }])?.shared, true);
  assert.equal(retryAlert({ ...t, failures: 0 }, [row, row]), undefined);
  const peers = ["X", "Y", "Z"].map((task) => ({ ...row, task, ms: 12000 }));
  assert.equal(
    retryAlert(t, [...peers, { ...row, ms: 47000 }])?.cause,
    "slow retry",
  );
  assert.equal(
    retryAlert(t, [{ ...row, compactions: 1 }])?.cause,
    "context compaction",
  );
  assert.equal(
    retryAlert(t, [row, row, { ...row, task: "A", role: "manager" }]),
    undefined,
  );
});
test("identical visual instructions travel once per batch without changing saved evidence", async () => {
  const { handoff } = await import("./delivery/agents.ts");
  const shared = { description: "position ".repeat(120) };
  const original = {
    jobs: ["a", "b"].map((id) => ({
      task: { id, components: [shared, { id }] },
    })),
  };
  const out = handoff(original);
  assert.ok(JSON.stringify(out).length < JSON.stringify(original).length);
  for (const [i, j] of out.jobs.entries()) {
    assert.deepEqual(out.sharedVisuals[j.task.components[0].visualRef], shared);
    assert.deepEqual(j.task.components[1], original.jobs[i].task.components[1]);
  }
  assert.equal(original.jobs[0].task.components[0], shared);
});
test("only bounded display proposals go to Luna and final review stays independent", async () => {
  const { profile } = await import("./routing.ts");
  const { displayMismatch } = await import("./delivery/efficiency.ts");
  const obs = {
    ok: false,
    exit: 1,
    combinedFailure: true,
    output: 'A → "x" expected "y"',
  };
  assert.ok(displayMismatch(obs));
  assert.ok(
    !displayMismatch({
      ...obs,
      output: obs.output + "\nNo visible button matched",
    }),
  );
  const task = {
    origin: "planned",
    integration: { quick: [{}] },
    acceptance: { change: {} },
    tools: ["browser"],
    writes: ["view.html"],
  };
  const route = (patch = {}, extra = {}) =>
    profile(
      "reviewer",
      JSON.stringify({
        task: { ...task, ...patch },
        quickDiagnosis: true,
        diagnosisOnly: true,
        ...extra,
      }),
    ).model;
  assert.match(route(), /luna/);
  for (const patch of [
    { origin: "integration" },
    { failures: 1 },
    { permissions: ["workspace-write"] },
    { title: "Payment form" },
    { services: [{}] },
    { specialistReview: true },
  ])
    assert.match(route(patch), /astra/);
  assert.match(route({}, { specialistReview: true }), /astra/);
  assert.match(route({}, { diagnosisOnly: false }), /astra/);
});
test("manager sees repeated work across redirects without counting other revisions or earlier plans", async () => {
  const { repeatedWork } = await import("./delivery/efficiency.ts");
  const t: any = { id: "A", revision: 1 };
  const row: any = {
    task: "A",
    revision: 1,
    role: "browserVerifier",
    ms: 500,
    tokens: { totalTokens: 25 },
  };
  assert.deepEqual(
    repeatedWork(t, [
      row,
      { role: "planReview" } as any,
      row,
      { ...row, role: "manager" },
      { ...row, revision: 0 },
      { ...row, task: "B" },
      row,
    ]),
    [
      {
        role: "browserVerifier",
        calls: 2,
        elapsedMs: 1000,
        tokens: 50,
        shared: false,
      },
    ],
  );
});

test("repository map reuses unchanged facts and resolves new callers beyond the old inventory limit", async (t) => {
  const { s, root } = setup(t, 1);
  const { repository } = await import("./delivery/repository.ts");
  const { files } = await import("./delivery/workspace.ts");
  for (let i = 0; i < 2010; i++)
    writeFileSync(join(root, "a" + i + ".js"), "export const sample=1");
  writeFileSync(
    join(root, "zCheckout.tsx"),
    "import {Tax} from './tax';export function Checkout(){}",
  );
  writeFileSync(join(root, ".env"), "PRIVATE=hidden");
  symlinkSync(join(root, "zCheckout.tsx"), join(root, "shortcut.js"));
  const scan = () => repository(s, files(root), "Improve checkout");
  const first = scan();
  assert.equal(first.parsed, 2011);
  assert.ok(first.shortlist.includes("zCheckout.tsx"));
  assert.ok(JSON.stringify(first.focus()).length < 5600);
  assert.equal(scan().parsed, 0);
  writeFileSync(join(root, "tax.ts"), "export const Tax=1");
  const second = scan();
  assert.equal(second.parsed, 1);
  assert.deepEqual(second.focus(["tax.ts"]).links[0].usedBy, ["zCheckout.tsx"]);
  assert.notEqual(first.fingerprint, second.fingerprint);
  writeFileSync(join(root, "zCheckout.tsx"), "export function Checkout(){}");
  const third = scan();
  assert.equal(third.parsed, 1);
  assert.deepEqual(third.focus(["tax.ts"]).links[0].usedBy, []);
  assert.ok(
    !third.shortlist.includes(".env") &&
      !third.shortlist.includes("shortcut.js"),
  );
});
test("planning keeps the original discussion and links pre-edit observations to independent preservation evidence", async (t) => {
  const { s, root, prepare, ask, assignments, opts } = setup(t, 1);
  assignments[0].tools = ["node"];
  writeFileSync(join(root, "R-001.js"), "console.log('original')\n");
  const stages: string[] = [];
  const agent: Agent = async (role, c: any, signal) => {
    if (role === "planner" || role === "planReview") {
      assert.equal(c.repository.links[0].path, "R-001.js");
      assert.equal(c.reviewedSources[0].original, "Create CLI commands");
      stages.push(role);
    }
    if (
      role === "verifier" &&
      c.task.instructions?.startsWith("Before edits")
    ) {
      stages.push("baseline");
      return { runtime: "node", script: "require('./R-001.js')" };
    }
    if (role === "implementer") stages.push("edit");
    if (role === "reviewer" && c.task.id === "R-001") {
      assert.equal(c.originalBehaviour.status, "observed");
      assert.equal(c.originalBehaviour.evidence, "original");
      stages.push("review");
    }
    const result = await ask(role, c, signal);
    if (role === "implementer")
      result.edits[0].after += "console.log('original')\n";
    return result;
  };
  const p = await prepare(agent);
  assert.equal(p.baseline?.["R-001"].status, "pending");
  assert.ok(existsSync(join(p.dir, "REPOSITORY.json")));
  p.status = "running";
  await run(s, p, { ...opts, ask: agent });
  assert.equal(p.status, "complete");
  assert.deepEqual(stages, [
    "planner",
    "planReview",
    "baseline",
    "edit",
    "review",
  ]);
  const report = readFileSync(join(p.dir, "BASELINE.md"), "utf8");
  assert.match(report, /Before edits · observed/);
  assert.match(report, /After edits · original observed/);
});
test("baseline failures and missing access stay separate from acceptance and never recapture on resume", async (t) => {
  const { s, root, prepare, assignments, ask, opts } = setup(t, 2);
  for (const a of assignments) {
    a.tools = ["node"];
    writeFileSync(join(root, a.writes[0]), "console.log('old')");
  }
  const p = await prepare();
  p.tasks[1].manualBrowser = true;
  const { captureBaselines } = await import("./delivery/baseline.ts");
  let attempts = 0;
  const capture = () =>
    captureBaselines(root, p, ask, opts.signal, noop, noop, async () => {
      attempts++;
      return { ok: false, exit: 1, output: "original failed" };
    });
  await assert.rejects(capture(), /Approve/);
  p.status = "running";
  p.mode = "supervised";
  await capture();
  assert.equal(attempts, 0);
  assert.equal(p.baseline?.["R-001"].status, "pending");
  p.mode = "autonomous";
  await capture();
  await capture();
  assert.equal(attempts, 1);
  assert.equal(p.baseline?.["R-001"].status, "failed check");
  assert.equal(p.baseline?.["R-002"].status, "unverified");
  assert.equal(p.evidence.length, 0);
});
test("repository map links literal API clients and downstream tests and drops removed edges", async (t) => {
  const { s, root } = setup(t, 1);
  const { repository } = await import("./delivery/repository.ts");
  const { files } = await import("./delivery/workspace.ts");
  writeFileSync(join(root, "server.js"), "router.get('/api/cart', list)");
  writeFileSync(join(root, "cart.ts"), "fetch('/api/cart')");
  writeFileSync(join(root, "cart.test.ts"), "import './cart'");
  const scan = () => repository(s, files(root), "update cart");
  const repo = scan();
  assert.deepEqual(repo.focus(["cart.ts"]).links[0].possibleHandlers, [
    "server.js",
  ]);
  assert.deepEqual(repo.impact(["server.js"]), {
    possibleDependents: 2,
    examples: ["cart.ts", "cart.test.ts"],
    relatedTests: ["cart.test.ts"],
  });
  rmSync(join(root, "cart.ts"));
  assert.equal(scan().impact(["server.js"]).possibleDependents, 0);
});

test("native terminal outcome passes through planning, Codex execution and independent review", async (t) => {
  const { s, id, root, prepare, opts, ask, assignments } = setup(
    t,
    1,
    "Run the terminal command",
  );
  const before = 'BEGIN { print "original" }\n';
  mkdirSync(join(root, "odd/place"), { recursive: true });
  writeFileSync(join(root, "odd/place/greet.awk"), before);
  assignments[0].writes = ["odd/place/greet.awk"];
  assignments[0].tools = ["cmd:awk"];
  const native: Agent = async (role, ctx: any, signal) => {
    if (role === "planner")
      return {
        tasks: assignments,
        journey: "Run the terminal command",
        journeyTools: ["cmd:awk"],
      };
    if (role === "implementer")
      return {
        status: "edited",
        edits: [
          {
            path: "odd/place/greet.awk",
            before,
            after: before + 'BEGIN { print "result 1" }\n',
          },
        ],
      };
    if (role === "verifier")
      return {
        runtime: "command",
        script: JSON.stringify({
          argv: ["awk", "-f", "odd/place/greet.awk"],
          stdout: ctx.task.instructions?.startsWith("Before edits")
            ? "original\n"
            : "original\nresult 1\n",
        }),
      };
    return ask(role, ctx, signal);
  };
  const proposal = await prepare(native);
  assert.equal(readFileSync(join(root, "odd/place/greet.awk"), "utf8"), before);
  const graph = JSON.parse(
    readFileSync(join(proposal.dir, "APPLICATION.json"), "utf8"),
  );
  assert.ok(
    graph.edges.some(
      (edge: { from: string; to: string }) =>
        edge.from === "outcome:R-001" && edge.to === "message:1",
    ),
  );
  await delivery(s, id, "approve plan", { ...opts, ask: native });
  const p = load(s, id)!;
  assert.equal(p.baseline?.["R-001"].status, "observed");
  assert.equal(p.status, "complete", p.events.slice(-3).join("\n"));
  assert.deepEqual(
    p.evidence.map((e) => e.check.runtime),
    ["command", "command"],
  );
  assert.ok(
    p.evidence.every(
      (e) => e.review && e.observation.output.includes("result 1"),
    ),
  );
});
test("baseline repairs an invalid runtime once without executing it or expanding permissions", async (t) => {
  const { root, prepare, assignments, opts } = setup(t, 2);
  for (const a of assignments) {
    a.tools = ["node"];
    writeFileSync(join(root, a.writes[0]), "console.log('old')");
  }
  const p = await prepare();
  p.status = "running";
  p.mode = "autonomous";
  const { captureBaselines } = await import("./delivery/baseline.ts");
  let calls = 0,
    runs = 0;
  await captureBaselines(
    root,
    p,
    async (_role, c: any) => {
      calls++;
      if (!c.correction) return { runtime: "command", script: "{}" };
      return {
        runtime: "node",
        script: "console.log('old')",
        permissions: c.task.id === "R-001" ? [] : ["external-network"],
      };
    },
    opts.signal,
    noop,
    noop,
    async () => {
      runs++;
      return { ok: true, exit: 0, output: "old" };
    },
  );
  assert.equal(calls, 4);
  assert.equal(runs, 1);
  assert.equal(p.baseline?.["R-001"].status, "observed");
  assert.equal(p.baseline?.["R-002"].status, "unverified");
});
test("handoffs recover only scoped original content by its planning digest across repeated edits", async (t) => {
  const { root, prepare, assignments } = setup(t, 2);
  const { priorEvidence } = await import("./delivery/baseline.ts");
  const { applyEdits } = await import("./delivery/workspace.ts");
  const [a, b] = assignments.map((a) => a.writes[0]);
  writeFileSync(join(root, a), "version1");
  writeFileSync(join(root, b), "unrelated");
  const p = await prepare();
  p.baseline!["R-001"].status = "observed";
  p.baseline!["R-001"].evidence = "before run";
  for (const [before, after] of [
    ["version1", "version2"],
    ["version2", "version3"],
  ]) {
    applyEdits(root, [a], [{ path: a, before, after }], join(p.dir, "backups"));
  }
  const proof = priorEvidence(root, p, [a]);
  assert.ok(proof && "originalSources" in proof);
  assert.deepEqual(proof.originalSources, { [a]: "version1" });
  assert.deepEqual(proof.observed, [
    { id: "R-001", checkExit: 0, result: "before run" },
  ]);
  assert.equal(JSON.stringify(proof).includes("unrelated"), false);
});
test("an apparent successful Node launch with EPERM retries as direct checks without another edit", async (t) => {
  const { s, id, prepare, assignments, opts, ask, calls } = setup(t, 1);
  assignments[0].tools = ["cmd:node", "node"];
  let tries = 0;
  const agent: Agent = async (role, c: any, signal) => {
    if (role === "verifier" && c.task.id === "R-001") {
      if (!tries++)
        return {
          runtime: "node",
          script: "console.log('Error: spawnSync node EPERM')",
        };
      assert.match(c.task.correction, /direct calls/);
      return {
        runtime: "command",
        script: JSON.stringify([
          { argv: ["node", "R-001.js"], stdout: "result 1\n" },
        ]),
      };
    }
    return ask(role, c, signal);
  };
  await prepare(agent);
  await delivery(s, id, "approve plan", { ...opts, ask: agent });
  const p = load(s, id)!;
  assert.equal(p.status, "complete");
  assert.equal(tries, 2);
  assert.equal(calls.filter((x) => x === "implementer R-001").length, 1);
  assert.equal(p.evidence[0].observation.ok, false);
  assert.equal(p.evidence[1].check.runtime, "command");
});
test("autonomous mode reports interruptions separately from initial approval", async (t) => {
  const { prepare } = setup(t, 1);
  const { event, executionHistory, summary } =
    await import("./delivery/plan.ts");
  const p = await prepare();
  event(p, "Permissions granted · R-001 · browser");
  assert.deepEqual(executionHistory(p), []);
  event(p, "Execution authorized · autonomous · approved graph");
  event(p, "Implementation blocked");
  event(
    p,
    "Clarification on R-001 — discussion mentions Implementation blocked",
  );
  event(p, "Execution authorized · autonomous · approved graph");
  event(p, "Permissions granted · FINAL · workspace-write");
  assert.match(
    summary(p),
    /autonomous mode\nAfter authorization · Stops for blockers 1 · Clarifications 1 · Extra permission grants 1 · Manual result entries 0/,
  );
});

test("explicit original browser commands run once with approved local services even without separate preservation examples", async (t) => {
  const { root, prepare, assignments, opts } = setup(t, 2);
  for (const a of assignments)
    writeFileSync(join(root, a.writes[0]), "original");
  const p = await prepare();
  p.status = "running";
  p.mode = "autonomous";
  const { baselinePlan, captureBaselines } =
    await import("./delivery/baseline.ts");
  for (const x of p.tasks.slice(0, 2)) {
    x.tools = ["cmd:node"];
    x.permissions = ["workspace-write"];
    x.approvedPermissions = ["workspace-write"];
    x.services = [
      {
        name: "Local database",
        credentials: [],
        settings: [],
        remote: false,
        optional: false,
      },
    ];
    x.acceptance!.preserve = [];
    const check = {
      runtime: "command" as const,
      script: JSON.stringify([{ argv: ["node", "check.js"], stdout: "ok" }]),
    };
    x.suite = { before: check, check };
  }
  p.baseline = baselinePlan(
    root,
    p.tasks,
    assignments.flatMap((a) => a.writes),
  );
  let runs = 0;
  const capture = () =>
    captureBaselines(
      root,
      p,
      async () => {
        throw Error("unexpected model call");
      },
      opts.signal,
      noop,
      noop,
      async () => {
        runs++;
        return { ok: true, exit: 0, output: "original" };
      },
    );
  await capture();
  assert.equal(runs, 1);
  assert.equal(p.baseline["R-001"].status, "observed");
  assert.equal(p.baseline["R-002"].status, "observed");
  p.baseline = baselinePlan(
    root,
    p.tasks,
    assignments.flatMap((a) => a.writes),
  );
  p.tasks[0].approvedPermissions = [];
  p.tasks[1].services![0].remote = true;
  await capture();
  assert.equal(runs, 1);
  assert.equal(p.baseline["R-001"].status, "unverified");
  assert.equal(p.baseline["R-002"].status, "unverified");
});

test("isolated suite shares overlapping observations but runs FINAL and repairs fresh", async (t) => {
  const { root, prepare, opts } = setup(t, 2);
  const { suiteRunner } = await import("./delivery/suite-runner.ts");
  const [a, b, final] = (await prepare()).tasks;
  const runner = suiteRunner(root, opts.signal);
  const make = (...args: string[]) => ({
    runtime: "command" as const,
    script: JSON.stringify(
      args.map((name) => ({ argv: ["node", name], stdout: "ok" })),
    ),
  });
  for (const task of [a, b, final]) {
    task.suite = { isolated: true, check: make("first") };
    task.tools = ["cmd:node"];
    task.readiness = {
      available: [],
      missing: [],
      access: {
        available: [],
        approval: [],
        authorized: true,
        missing: [],
        unconfirmed: [],
      },
    };
  }
  const logs: string[] = [];
  let calls = 0;
  const exec = async () => {
    calls++;
    return pass();
  };
  const go = (x: typeof a) =>
    runner(x, x.suite!.check, exec, (m) => logs.push(m));
  const [, shared] = await Promise.all([go(a), go(b)]);
  assert.match(shared.output, /Shared observation from R-001/);
  assert.equal(calls, 1);
  b.suite!.check = make("first", "second");
  await go(b);
  assert.equal(calls, 2);
  await go(final);
  assert.equal(calls, 3);
  writeFileSync(join(root, "unrelated.ts"), "changed");
  await go(a);
  assert.equal(calls, 4);
  b.finding = "repair";
  await go(b);
  assert.equal(calls, 6);
  delete b.finding;
  b.suite!.check = make("first");
  b.readiness!.access!.profile = "workspace";
  await go(b);
  assert.equal(calls, 7);
  a.suite!.isolated = false;
  await go(a);
  assert.equal(calls, 8);
  assert.equal(logs.length, 2);
});

test("isolated suite retries a busy port once and never shares failure or bypasses permission gates", async (t) => {
  const { root, prepare, opts } = setup(t, 2);
  const { suiteRunner } = await import("./delivery/suite-runner.ts");
  const [a, b] = (await prepare()).tasks;
  const runner = suiteRunner(root, opts.signal);
  const check = {
    runtime: "command" as const,
    script: JSON.stringify([{ argv: ["node", "check"], stdout: "ok" }]),
  };
  for (const task of [a, b]) {
    task.suite = { isolated: true, check };
    task.tools = ["cmd:node"];
    task.readiness = {
      available: [],
      missing: [],
      access: {
        available: [],
        approval: [],
        authorized: true,
        missing: [],
        unconfirmed: [],
      },
    };
  }
  let calls = 0;
  const fail = async () => {
    calls++;
    return { ok: false, exit: 1, output: "EADDRINUSE" };
  };
  assert.equal((await runner(a, check, fail, noop)).ok, false);
  assert.equal(calls, 2);
  assert.equal(
    (
      await runner(
        b,
        check,
        async () =>
          ++calls === 3
            ? {
                ok: false,
                exit: 1,
                output: "[Errno 98] Address already in use",
              }
            : pass(),
        noop,
      )
    ).ok,
    true,
  );
  assert.equal(calls, 4);
  a.permissions = ["local-server"];
  await runner(a, check, fail, noop);
  assert.equal(calls, 5);
  a.permissions = [];
  await runner(
    a,
    check,
    async () => {
      throw Error("unexpected execution");
    },
    noop,
  );
});

test("one-file repair within a multi-file local suite requires a changed file and a certain diagnosis", async (t) => {
  const { root, prepare } = setup(t, 1);
  const { localRepair } = await import("./delivery/repairs.ts");
  const [x] = (await prepare()).tasks;
  x.stage = "edit";
  x.failures = 1;
  x.writes = ["a.ts", "b.ts"];
  x.changes = ["a.ts"];
  x.permissions = ["local-server"];
  x.approvedPermissions = ["local-server"];
  x.suite = { check: { runtime: "command", script: "[]" } };
  for (const path of x.writes) writeFileSync(join(root, path), "old");
  const r = {
    approved: false,
    failure: "product",
    correction: "adjust",
    repair: {
      complexity: "local",
      path: "a.ts",
      anchor: "old",
      replacement: "new",
    },
  };
  assert.equal(localRepair(root, x, r)?.replacement, "new");
  assert.equal(
    localRepair(root, { ...x, approvedPermissions: [] }, r),
    undefined,
  );
  assert.equal(
    localRepair(root, { ...x, permissions: ["external-network"] }, r),
    undefined,
  );
  assert.equal(localRepair(root, x, { ...r, uncertain: true }), undefined);
  assert.equal(
    localRepair(root, { ...x, title: "Change payment authorization" }, r),
    undefined,
  );
  r.repair.path = "b.ts";
  assert.equal(localRepair(root, x, r), undefined);
});

test("a Node module mismatch goes directly to the verifier once, without a new edit", async (t) => {
  const { s, prepare, opts, ask } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let scripts = 0,
    editors = 0,
    reviews = 0;
  await run(s, p, {
    ...opts,
    ask: async (role, input: any, signal) => {
      if (input.task?.id === "R-001") {
        if (role === "implementer") editors++;
        if (role === "reviewer") reviews++;
        if (role === "verifier" && ++scripts === 1)
          return {
            runtime: "node",
            script: "import fs from 'node:fs'; require('./R-001.js')",
          };
      }
      return ask(role, input, signal);
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(editors, 1);
  assert.equal(scripts, 2);
  assert.equal(reviews, 1);
  assert.match(p.evidence[0].observation.output, /require is not defined/);
  assert.equal(p.evidence[1].observation.ok, true);
});

test("delivery reviews every shared observation and runs the final command independently", async (t) => {
  const { s, prepare, opts, calls } = setup(t, 2);
  const p = await prepare();
  p.status = "running";
  for (const x of p.tasks) {
    x.stage = "verify";
    x.tools = ["cmd:node"];
    x.suite = {
      isolated: true,
      check: {
        runtime: "command",
        script: JSON.stringify([{ argv: ["node", "check.js"], stdout: "ok" }]),
      },
    };
  }
  let executions = 0;
  await run(s, p, {
    ...opts,
    verify: async () => {
      executions++;
      return pass();
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(executions, 2);
  assert.equal(p.evidence.length, 3);
  assert.match(
    p.evidence[1].observation.output,
    /Shared observation from R-001/,
  );
  assert.doesNotMatch(p.evidence[2].observation.output, /Shared observation/);
  assert.deepEqual(
    calls.filter((c) => c.startsWith("reviewer ")),
    ["reviewer R-001", "reviewer R-002", "reviewer FINAL"],
  );
});

test("the correct original observation survives the six-result handoff limit", async (t) => {
  const { root, prepare } = setup(t, 1);
  const p = await prepare();
  const { priorEvidence } = await import("./delivery/baseline.ts");
  p.baseline = Object.fromEntries(
    Array.from({ length: 8 }, (_, i) => [
      "task" + i,
      {
        files: ["common.ts"],
        snapshot: "v",
        status: "observed",
        evidence: "original " + i,
      },
    ]),
  );
  const result = priorEvidence(root, p, ["common.ts"], "task7");
  assert.equal(result?.observed.length, 6);
  assert.equal(result?.observed[0].result, "original 7");
});

test("early dependent checks prioritize cited originals before the six-record cutoff", async (t) => {
  const { prepare } = setup(t, 1);
  const x = (await prepare()).tasks[0];
  const { linkedOriginalIds } = await import("./delivery/evidence.ts");
  const depends = ["R-001", "R-002", "R-003", "R-004", "R-005", "R-006"];
  const task = {
    ...x,
    writes: [],
    depends,
    acceptance: {
      ...x.acceptance!,
      linkedCases: [],
      procedure: { ...sampleProcedure, supplement: "Compare R-006 and R-003" },
    },
  };
  const rows = depends.map((id) => ({ id }));
  const writer = {
    ...task,
    writes: ["client.ts"],
    depends: [],
    baselineInputs: ["R-003", "R-005"],
  };
  assert.deepEqual(linkedOriginalIds(writer, undefined, ""), ["R-003"]);
  assert.deepEqual(
    linkedOriginalIds(writer, undefined, "Check R-005 and R-009"),
    ["R-005", "R-003"],
  );
  const timed = {
    ...writer,
    acceptance: {
      ...writer.acceptance,
      procedure: {
        ...sampleProcedure,
        supplement: "",
        timing: "Require R-005 and R-009 before edits.",
      },
    },
  };
  assert.deepEqual(linkedOriginalIds(timed, undefined, ""), ["R-005"]);
  const early = linkedOriginalIds(task, rows, "");
  assert.deepEqual(early, [
    "R-006",
    "R-003",
    "R-001",
    "R-002",
    "R-004",
    "R-005",
  ]);
  assert.deepEqual(linkedOriginalIds(task, rows.toReversed(), ""), early);
  assert.deepEqual(
    linkedOriginalIds(task, rows.slice(0, 2), ""),
    depends.slice(0, 2),
  );
});

test("linked evidence binds approved transitive results to live files, redacts and deduplicates", async (t) => {
  const { s, root, prepare, opts } = setup(t, 3);
  const p = await prepare();
  p.status = "running";
  await run(s, p, { ...opts, verify: pass });
  const { linkedEvidence } = await import("./delivery/evidence.ts");
  const [a, b, c, final] = p.tasks;
  c.depends = [b.id];
  const { linkedOriginalIds } = await import("./delivery/evidence.ts");
  const dependent = {
    ...c,
    writes: [],
    acceptance: {
      ...c.acceptance!,
      procedure: {
        ...sampleProcedure,
        supplement: "Compare with the earlier results",
      },
    },
  };
  assert.deepEqual(
    linkedOriginalIds(dependent, linkedEvidence(root, p, c), ""),
    [b.id],
  );
  assert.deepEqual(
    linkedOriginalIds(
      dependent,
      linkedEvidence(root, p, c),
      "Compare " + a.id + ".preserve1",
    ),
    [a.id, b.id],
  );
  assert.deepEqual(
    linkedOriginalIds(dependent, linkedEvidence(root, p, c), a.id + "0"),
    [b.id],
  );
  assert.deepEqual(
    linkedEvidence(root, p, c)?.map((e) => e.id),
    [b.id, a.id],
  );
  assert.equal(linkedEvidence(root, p, a), undefined);
  const peer = { ...dependent, depends: [], verifyAfter: [a.id, b.id] };
  assert.equal(linkedEvidence(root, p, peer), undefined);
  assert.deepEqual(
    linkedEvidence(root, p, peer, a.id)?.map((e) => e.id),
    [a.id],
  );
  peer.acceptance.procedure.supplement = "Link " + a.id + " for stored records";
  assert.deepEqual(
    linkedEvidence(root, p, peer)?.map((e) => e.id),
    [a.id],
  );
  assert.equal(
    linkedEvidence(root, p, { ...peer, verifyAfter: [b.id] }),
    undefined,
  );
  peer.acceptance.procedure.supplement = "";
  peer.acceptance.procedure.timing =
    "Inspect current " +
    b.id +
    " results after running the registered commands";
  assert.deepEqual(
    linkedEvidence(root, p, peer)?.map((e) => e.id),
    [b.id],
  );
  peer.acceptance.procedure.timing = "Inspect " + a.id;
  const entries = linkedEvidence(root, p, final)!;
  assert.equal(entries.length, 3);
  assert.deepEqual(entries[1], {
    id: b.id,
    runtime: "node",
    revision: b.revision,
    snapshot: b.snapshot,
    exit: 0,
    sameOutputAs: a.id,
  });
  const row = p.evidence.find((e) => e.id === a.id)!;
  row.observation.output = "fake-setting " + "x".repeat(9000);
  process.env.DEL_TEST_FIELD = "fake-setting";
  t.after(() => {
    delete process.env.DEL_TEST_FIELD;
  });
  a.services = [
    {
      name: "test",
      settings: ["DEL_TEST_FIELD"],
      credentials: [],
      optional: false,
      remote: false,
    },
  ];
  delete a.readiness;
  const e = linkedEvidence(root, p, final)![0];
  assert.ok(
    "output" in e &&
      e.truncated &&
      e.output.startsWith("[redacted]") &&
      e.output.length === 4000,
  );
  b.revision++;
  c.stage = "blocked";
  writeFileSync(join(root, a.writes[0]), "stale");
  assert.equal(linkedEvidence(root, p, peer), undefined);
  assert.equal(linkedEvidence(root, p, final), undefined);
  assert.deepEqual(
    linkedOriginalIds(dependent, linkedEvidence(root, p, c), a.id),
    [],
  );
});

test("review requests can fetch omitted prerequisite observations without repeating FINAL", async (t) => {
  const { s, prepare, opts, ask } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let checks = 0,
    reviews = 0;
  await run(s, p, {
    ...opts,
    verify: async () => ({
      ok: true,
      exit: 0,
      output:
        ++checks === 1 ? "x".repeat(4500) + " row snapshots" : "final run",
    }),
    ask: async (role, input: any, signal) => {
      if (role === "reviewer" && input.task.id === "FINAL") {
        const [e] = input.task.linkedEvidence;
        assert.equal(input.observation.output, "final run");
        if (!reviews++)
          return {
            approved: false,
            failure: "evidence",
            reason: "Need R-001 row snapshots",
            correction: "Include missing R-001 output",
          };
        assert.match(e.output, /row snapshots$/);
      }
      return ask(role, input, signal);
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(reviews, 2);
  assert.equal(checks, 2);
});

test("an evidence-only manager correction cannot reopen reviewed code", async (t) => {
  const { s, prepare, opts, ask, calls } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let reviews = 0,
    managers = 0;
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, input: any, signal) => {
      if (role === "reviewer" && input.task.id === "FINAL" && reviews++ < 2)
        return {
          approved: false,
          failure: "evidence",
          reason: "missing comparison",
          correction: "include the result",
        };
      if (role === "manager") {
        managers++;
        assert.equal(input.task.verificationIssue, "evidence");
        assert.equal(input.task.linkedEvidence[0].output, "observed");
        return {
          action: "correct",
          target: "R-001",
          reason: "reopen the prerequisite",
        };
      }
      return ask(role, input, signal);
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(managers, 1);
  assert.equal(calls.filter((c) => c === "implementer R-001").length, 1);
  assert.equal(p.evidence.filter((e) => e.id === "R-001").length, 1);
  assert.equal(p.evidence.filter((e) => e.id === "FINAL").length, 3);
});

test("planning repairs literal tool placeholders and advisory analysis cannot restore them", async (t) => {
  const { s, prepare, opts, ask, calls } = setup(t, 1);
  const agent: Agent = async (role, c: any, signal) => {
    const result = await ask(role, c, signal);
    if (role === "planner" && !c.correction)
      return {
        ...result,
        tasks: result.tasks.map((x: any) => ({
          ...x,
          tools: ["cmd:executable"],
        })),
      };
    if (role === "analyst")
      return { ...result, tools: ["cmd:executable", "node"] };
    return result;
  };
  const p = await prepare(agent);
  assert.equal(calls.filter((c) => c === "planner ").length, 2);
  assert.equal(p.reviewIssue, undefined);
  p.status = "running";
  await run(s, p, { ...opts, ask: agent, verify: pass });
  assert.equal(p.status, "complete");
  assert.deepEqual(p.tasks[0].tools, ["node"]);
});

test("planning probes declared Python modules without importing project files", async (t) => {
  const { root, opts } = setup(t, 1);
  const { environment, needs } = await import("./delivery/environment.ts");
  writeFileSync(
    join(root, "missing_del_test.py"),
    "raise Exception('not a global module')",
  );
  const result = await environment(root, opts.signal).inspect([
    "python",
    "py:sqlite3",
    "py:missing_del_test",
  ]);
  assert.ok(result.available.includes("py:sqlite3"));
  assert.deepEqual(result.missing, ["py:missing_del_test"]);
  assert.throws(() => needs(["py:../bad"]));
  assert.throws(() => needs(["cmd:executable"]));
});

test("coverage retries keep complementary results separate from the current check", async (t) => {
  const { s, prepare, opts, ask } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let checks = 0,
    reviews = 0;
  await run(s, p, {
    ...opts,
    verify: async () => ({
      ok: true,
      exit: 0,
      output: ["browser", "database", "final"][checks++],
    }),
    ask: async (role, input: any, signal) => {
      if (role === "reviewer" && input.task.id === "R-001") {
        if (!reviews++)
          return {
            approved: false,
            reason: "missing rows",
            failure: "evidence",
            correction: "verify database too",
          };
        assert.equal(input.task.partialEvidence.approved, false);
        assert.equal(input.task.partialEvidence.output, "browser");
        assert.equal(input.observation.output, "database");
      }
      if (role === "reviewer" && input.task.id === "FINAL") {
        assert.equal(input.task.partialEvidence, undefined);
        assert.equal(input.observation.output, "final");
      }
      return ask(role, input, signal);
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(reviews, 2);
  assert.equal(checks, 3);
});

test("an unavailable optional Python client retries verification only", async (t) => {
  const { s, prepare, opts, ask, calls } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let scripts = 0;
  await run(s, p, {
    ...opts,
    ask: async (role, input: any, signal) => {
      if (role === "verifier" && input.task.id === "R-001" && !scripts++)
        return {
          runtime: "python",
          script:
            "import sys\nraise RuntimeError('client requires the optional_client package to be installed.')",
        };
      return ask(role, input, signal);
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(scripts, 2);
  assert.equal(calls.filter((c) => c === "implementer R-001").length, 1);
  assert.ok(p.events.some((e) => e.includes("unavailable optional client")));
});

test("a manager-directed prerequisite fix rechecks the existing dependent without a second edit brief", async (t) => {
  const { s, prepare, opts, ask, calls } = setup(t, 2);
  const p = await prepare();
  p.status = "running";
  let corrected = false;
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, input: any, signal) => {
      if (role === "reviewer" && input.task.id === "R-002" && !corrected)
        return {
          approved: false,
          uncertain: true,
          failure: "unclear",
          reason: "First output needs a newline",
          correction: "Inspect prerequisite",
        };
      if (role === "manager") {
        corrected = true;
        return {
          action: "correct",
          target: "R-001",
          reason: "Fix the first output",
        };
      }
      const result = await ask(role, input, signal);
      if (role === "implementer" && corrected)
        result.edits[0].after += "//fixed";
      return result;
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(calls.filter((c) => c === "implementer R-001").length, 2);
  assert.equal(calls.filter((c) => c === "implementer R-002").length, 1);
  assert.equal(calls.filter((c) => c === "analyst R-002").length, 1);
  assert.deepEqual(
    p.evidence.map((e) => e.id),
    ["R-001", "R-002", "R-001", "R-002", "FINAL"],
  );
});

test("an unavailable declared Python module holds approval before the first edit", async (t) => {
  const { s, id, prepare, assignments, root, opts } = setup(t, 1);
  assignments[0].tools = ["python", "py:missing_del_test"];
  await prepare();
  const reply = await delivery(s, id, "approve plan", opts);
  assert.match(reply, /missing_del_test/i);
  assert.equal(load(s, id)?.status, "proposed");
  assert.ok(!existsSync(join(root, "R-001.js")));
});

test("approved module directories reach real Python checks and bounded ASGI responses only for their task", async (t) => {
  const { root, opts } = setup(t, 1);
  const { environment, needs } = await import("./delivery/environment.ts");
  const path = join(root, "..", "shared");
  mkdirSync(path);
  writeFileSync(join(path, "demo_dep.py"), "value=42");
  const manager = environment(root, opts.signal);
  const tools = ["python", "pyroot:../shared", "py:demo_dep"];
  const planned = await manager.inspect(tools);
  assert.deepEqual(planned.missing, []);
  assert.ok(planned.pythonPath);
  assert.match(
    (
      await manager.inspect(tools, { pythonPath: "/other/python3" })
    ).missing.join(),
    /interpreter changed/,
  );
  assert.deepEqual((await manager.inspect(["py:demo_dep"])).missing, [
    "py:demo_dep",
  ]);
  assert.throws(() => needs(["pyroot:../../elsewhere"]));
  symlinkSync(path, join(root, "link"));
  await assert.rejects(manager.inspect(["pyroot:link"]), /link/);
  const result = await execute(
    root,
    {
      runtime: "python",
      script:
        "from deliberator_asgi import request\nimport asyncio,demo_dep\nasync def app(scope,receive,send):\n assert scope['query_string']==b'q=42' and (await receive())['body']==b'example'\n await send(dict(type='http.response.start',status=201))\n await send(dict(type='http.response.body',body=b'hello',more_body=True))\n await send(dict(type='http.response.body',body=b' world'))\n assert (await receive())['type']=='http.disconnect'\nassert asyncio.run(request(app,'POST','/?q='+str(demo_dep.value),b'example'))==(201,[],b'hello world')\nprint('checked')",
    },
    opts.signal,
    undefined,
    tools,
  );
  assert.equal(result.output, "checked");
  rmSync(path, { recursive: true });
  assert.ok(
    (await manager.inspect(tools)).missing.includes("pyroot:../shared"),
  );
});
test("approved inventory audits use no agent-generated script or extra grants and detect scope drift", async (t) => {
  const { s, root, prepare, opts, assignments, calls } = setup(t, 2);
  Object.assign(assignments[1], { writes: [], tools: ["inventory"] });
  const p = await prepare();
  p.status = "running";
  await run(s, p, { ...opts, verify: pass });
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-6)));
  assert.ok(
    !calls.includes("analyst R-002") && !calls.includes("verifier R-002"),
  );
  assert.ok(calls.includes("reviewer R-002"));
  assert.deepEqual(p.tasks[1].permissions, []);
  assert.match(p.tasks[1].observation!.output, /R-001.js/);
  writeFileSync(join(root, "surprise.txt"), "unplanned");
  const { audit } = await import("./delivery/inventory.ts");
  assert.equal(audit(root, p).ok, false);
});
test("completed reviewed edge cases carry into the next plan as separate required evidence", async (t) => {
  const { s, prepare, opts, ask } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  const example = {
    action: "Run with no arguments",
    expected: "usage displayed",
  };
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, input: any, signal) => {
      const r = await ask(role, input, signal);
      if (role === "reviewer")
        r.regressions = [
          { ...example, observed: "observed" },
          { ...example, action: "not exercised", observed: "unseen case" },
        ];
      return r;
    },
  });
  assert.equal(p.status, "complete");
  assert.deepEqual(p.tasks[0].regressions, [example]);
  const { relevantCases } = await import("./delivery/regressions.ts");
  assert.equal(
    relevantCases(s, [{ ...p.tasks[0], writes: ["other.js"] }]).length,
    0,
  );
  const isolated = new Store(s.root, join(s.project, "other"));
  try {
    assert.equal(relevantCases(isolated, p.tasks).length, 0);
  } finally {
    isolated.db.close();
  }
  const next = await prepare();
  assert.deepEqual(next.tasks[0].acceptance?.preserve.at(-1), example);
  next.status = "running";
  await run(s, next, { ...opts, verify: pass });
  assert.notEqual(
    next.status,
    "complete",
    "two coverage entries cannot prove three examples",
  );
});
test("a timed out generated check gets one replacement without editing the product", async (t) => {
  const { s, prepare, opts, ask, calls } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let count = 0;
  await run(s, p, {
    ...opts,
    ask: async (role, input: any, signal) => {
      const r = await ask(role, input, signal);
      if (role === "verifier" && input.task.correction)
        r.script += "\n// bounded";
      return r;
    },
    verify: async () =>
      count++ === 0 ? { exit: 124, ok: false, output: "timeout" } : pass(),
  });
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-6)));
  assert.equal(calls.filter((x) => x === "implementer R-001").length, 1);
  assert.equal(count, 3);
});

test("approved temporary baseline uses copied sources and supplies setup but never a verdict", async (t) => {
  const { s, root, prepare, assignments, opts, ask } = setup(t, 1);
  const name = assignments[0].writes[0];
  writeFileSync(join(root, name), "console.log('old')");
  assignments[0].permissions = ["workspace-write"];
  assignments[0].tools = ["python", "pyroot:../deps", "py:demo_dep"];
  mkdirSync(join(root, "../deps"));
  writeFileSync(join(root, "../deps/demo_dep.py"), "value=42");
  const p = await prepare();
  p.status = "running";
  p.mode = "autonomous";
  const task = p.tasks[0];
  task.approvedPermissions = ["workspace-write"];
  const { captureBaselines } = await import("./delivery/baseline.ts");
  const script =
    "import tempfile,demo_dep,pathlib\nassert demo_dep.value==42\nassert 'old' in pathlib.Path('R-001.js').read_text()\nwith tempfile.NamedTemporaryFile() as f: print('original value',demo_dep.value)";
  let attempts = 0;
  await captureBaselines(
    root,
    p,
    async (_role, data: any) => {
      attempts++;
      assert.deepEqual(data.task.permissions, ["workspace-write"]);
      return {
        runtime: "python",
        permissions: ["workspace-write"],
        script: data.correction ? script : "import missing_demo_helper",
      };
    },
    opts.signal,
    noop,
    noop,
  );
  const b = p.baseline!["R-001"];
  assert.equal(b.status, "observed", b.evidence);
  assert.equal(attempts, 2);
  assert.equal(b.evidence, "original value 42");
  assert.equal(b.exampleScript?.script, script);
  let fresh = 0,
    reviewed = false;
  await run(s, p, {
    ...opts,
    verify: async () => {
      fresh++;
      return pass();
    },
    ask: async (role, data: any, signal) => {
      if (role === "verifier" && data.task.id === "R-001")
        assert.equal(data.setupExample.script, script);
      if (role === "reviewer" && data.task.id === "R-001") {
        reviewed = true;
        assert.equal(data.observation.output, "observed");
      }
      return ask(role, data, signal);
    },
  });
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-6)));
  assert.equal(fresh, 2);
  assert.ok(reviewed);
});
test("unapproved baseline writes are refused and changed copies cannot supply setup", async (t) => {
  const { root, prepare, assignments, opts } = setup(t, 2);
  for (const a of assignments) {
    a.tools = ["node"];
    a.permissions = ["workspace-write"];
    writeFileSync(join(root, a.writes[0]), "original");
  }
  const p = await prepare();
  p.status = "running";
  p.mode = "autonomous";
  p.tasks[1].approvedPermissions = ["workspace-write"];
  const { captureBaselines } = await import("./delivery/baseline.ts");
  let calls = 0,
    copy = "";
  await captureBaselines(
    root,
    p,
    async () => {
      calls++;
      return { runtime: "node", script: "console.log('test')" };
    },
    opts.signal,
    noop,
    noop,
    async (cwd) => {
      copy = cwd;
      writeFileSync(join(cwd, assignments[1].writes[0]), "changed");
      return pass();
    },
  );
  assert.equal(calls, 1);
  assert.ok(copy && copy !== root && !existsSync(copy));
  assert.equal(
    readFileSync(join(root, assignments[1].writes[0]), "utf8"),
    "original",
  );
  for (const b of Object.values(p.baseline!)) {
    assert.equal(b.status, "unverified");
    assert.equal(b.exampleScript, undefined);
  }
});

test("matching project suites share review input and require separate approvals and fresh FINAL", async (t) => {
  const { s, root, prepare, assignments, opts, ask } = setup(t, 2);
  writeFileSync(join(root, "common.js"), "//" + "x".repeat(9000));
  for (const a of assignments)
    Object.assign(a, {
      depends: [],
      writes: [],
      reads: ["common.js"],
      tools: ["cmd:node"],
    });
  const p = await prepare();
  p.mode = "autonomous";
  p.status = "running";
  for (const x of p.tasks) {
    x.tools = ["cmd:node"];
    x.suite = {
      isolated: true,
      check: {
        runtime: "command",
        script: JSON.stringify([
          { argv: ["node", "common.js"], stdout: "suite passed\n" },
        ]),
      },
    };
  }
  const { handoff } = await import("./delivery/agents.ts");
  let shared = 0,
    final = 0,
    individual = 0;
  await run(s, p, {
    ...opts,
    concurrency: 3,
    verify: async () => ({ ok: true, exit: 0, output: "suite passed" }),
    ask: async (role, data: any, signal) => {
      if (data.jobs) {
        assert.equal(role, "reviewer");
        shared++;
        const compact = handoff(data);
        assert.ok(JSON.stringify(compact).length < JSON.stringify(data).length);
        const results: any = {};
        for (const j of compact.jobs) {
          assert.equal(
            compact.sharedReviewData[j.sources[0].content.reviewRef],
            readFileSync(join(root, "common.js"), "utf8"),
          );
          results[j.task.id] = await ask(role, j, signal);
          if (j.task.id === "R-002") results[j.task.id].coverage = [];
        }
        return results;
      }
      if (role === "reviewer") {
        if (data.task.id === "FINAL") final++;
        else individual++;
      }
      return ask(role, data, signal);
    },
  });
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-8)));
  assert.equal(shared, 1);
  assert.equal(individual, 1);
  assert.equal(final, 1);
  assert.equal(p.evidence.length, 3);
});

test("plan handoffs deduplicate exact file lists without touching the agreement or partial matches", async () => {
  const { handoff } = await import("./delivery/agents.ts");
  const paths = Array.from({ length: 20 }, (_, i) => "module/file" + i + ".ts");
  const input = {
    project: {
      outcomes: [{ action: "edit one row", expected: "one updated" }],
    },
    reviewedSources: [{ original: "Keep the other rows unchanged" }],
    proposal: {
      tasks: [
        { reads: paths },
        { reads: [...paths] },
        { reads: paths.toReversed() },
      ],
    },
  };
  const result = handoff(input);
  assert.deepEqual(result.project, input.project);
  assert.deepEqual(result.reviewedSources, input.reviewedSources);
  assert.deepEqual(result.proposal.tasks[2].reads, paths.toReversed());
  for (const t of result.proposal.tasks.slice(0, 2))
    assert.deepEqual(result.sharedReadSets[t.reads.readSet], paths);
  assert.deepEqual(input.proposal.tasks[0].reads, paths);
});
test("shared review preserves exact evidence and splits large requests without truncation", async (t) => {
  const { prepare, opts } = setup(t, 2);
  const { handoff } = await import("./delivery/agents.ts");
  const { rendezvous, groupFor } = await import("./delivery/groups.ts");
  const tasks = (await prepare()).tasks.slice(0, 2);
  const common = "x".repeat(900);
  const jobs = tasks.map((task) => ({
    task: {
      id: task.id,
      linkedEvidence: [
        { id: "a", output: common },
        { id: "b", output: common + task.id },
      ],
    },
    observation: { ok: true, output: common },
    sources: [{ path: "a", content: common }],
  }));
  const input = handoff({ jobs });
  for (const j of input.jobs) {
    assert.equal(
      input.sharedReviewData[j.observation.output.reviewRef],
      common,
    );
    assert.equal(
      input.sharedReviewData[j.task.linkedEvidence[0].output.reviewRef],
      common,
    );
    assert.equal(j.task.linkedEvidence[1].output, common + j.task.id);
  }
  assert.equal(jobs[0].observation.output, common);
  for (const task of tasks)
    Object.assign(task, {
      stage: "review",
      depends: [],
      writes: [],
      tools: ["cmd:node"],
      snapshot: "x",
      readiness: { missing: [], access: { authorized: true, missing: [] } },
      suite: { isolated: true, check: { runtime: "command", script: "abc" } },
      check: { runtime: "command", script: "abc" },
      observation: { ok: true, exit: 0, output: common },
    });
  assert.equal(groupFor(tasks[0], tasks).length, 2);
  for (const patch of [
    { stage: "verify" },
    { snapshot: "new" },
    { origin: "integration" },
    { finding: "retry" },
    { permissions: ["external-network"] },
    { observation: { ok: false } },
    { specialistReview: true },
  ]) {
    assert.equal(
      groupFor(tasks[0], [
        tasks[0],
        { ...tasks[1], ...patch } as (typeof tasks)[0],
      ]).length,
      1,
    );
  }
  let calls = 0;
  const batch = rendezvous(
    tasks,
    async (_role, data: any) => {
      calls++;
      assert.equal(data.sources[0].content.length, 65000);
      return data.task.id;
    },
    opts.signal,
  );
  const answers = await Promise.all(
    jobs.map((j) =>
      batch.call(j.task.id, "reviewer", {
        ...j,
        sources: [{ path: "a", content: "x".repeat(65000) }],
      }),
    ),
  );
  assert.equal(calls, 2);
  assert.deepEqual(
    answers,
    tasks.map((t) => t.id),
  );
});

test("plan review fetches missing inventoried sources for the targeted repair and independent recheck", async (t) => {
  const { root, prepare, ask } = setup(t, 1);
  mkdirSync(join(root, "model"));
  writeFileSync(join(root, "model/tables.sql"), "create table items(id int);");
  writeFileSync(join(root, "runner.mjs"), "console.log('done')");
  writeFileSync(join(root, "secret.json"), "never send");
  symlinkSync(join(root, "secret.json"), join(root, "link.txt"));
  let reviews = 0,
    repairs = 0;
  const result = await prepare(async (role, c: any, signal) => {
    if (role === "planReview" && ++reviews === 1)
      return {
        approved: false,
        reason: "Read model/tables.sql.",
        missingFiles: ["runner.mjs", "../outside", "link.txt", "secret.json"],
        correction: "Check the data model",
        affectedTasks: ["R-001"],
        affectedSections: [],
      };
    if (role === "planReview" || (role === "planner" && c.repair)) {
      assert.deepEqual(c.sources.map((x: any) => x.path).sort(), [
        "model/tables.sql",
        "runner.mjs",
      ]);
      assert.match(JSON.stringify(c.sources), /create table/);
      if (role === "planner") {
        repairs++;
        return { tasks: c.repair.tasks };
      }
    }
    return ask(role, c, signal);
  });
  assert.equal(result.reviewIssue, undefined);
  assert.equal(reviews, 2);
  assert.equal(repairs, 1);
});
test("project checks survive fresh history, bind approval and require separate post-edit coverage", async (t) => {
  const { root, prepare, s, opts, ask } = setup(t, 1);
  const { verifyContract } = await import("./delivery/plan.ts");
  const { exampleKeys } = await import("./delivery/acceptance.ts");
  const { applyCases, relevantCases } =
    await import("./delivery/regressions.ts");
  mkdirSync(join(root, ".deliberator"));
  const file = join(root, ".deliberator", "regressions.json");
  const entry = {
    file: "R-001.js",
    action: "Run with a very long input",
    expected: "Graceful rejection",
  };
  writeFileSync(file, JSON.stringify([entry, { ...entry, file: "other.ts" }]));
  let seen = false;
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "planReview") {
      assert.equal(c.regressions.length, 1);
      seen = true;
    }
    return ask(role, c, signal);
  });
  assert.ok(seen);
  const a = p.tasks[0].acceptance!;
  assert.equal(a.regressions?.[0].action, entry.action);
  assert.equal(a.preserve.length, 1);
  assert.deepEqual(exampleKeys(a), ["change", "preserve1", "regression1"]);
  const cases = relevantCases(s, p.tasks);
  assert.throws(
    () =>
      applyCases(p.tasks, cases, [
        { key: cases[0].key, requirement: "R-001", reason: "skip" },
      ]),
    /required/,
  );
  p.status = "running";
  await run(s, p, { ...opts, verify: pass });
  assert.notEqual(p.status, "complete");
  writeFileSync(file, "[]");
  assert.throws(() => verifyContract(s, p), /changed/);
  rmSync(file);
  symlinkSync(join(root, "other"), file);
  assert.throws(() => relevantCases(s, p.tasks), /Invalid project/);
});
test("a sharing dispute uses the controller proof and cannot grant approval or bypass FINAL", async (t) => {
  const { s, prepare, opts, ask } = setup(t, 2);
  const p = await prepare();
  p.status = "running";
  for (const x of p.tasks) {
    x.stage = "verify";
    x.tools = ["cmd:node"];
    x.suite = {
      isolated: true,
      check: {
        runtime: "command",
        script: JSON.stringify([{ argv: ["node", "check.js"], stdout: "ok" }]),
      },
    };
  }
  let calls = 0,
    appeals = 0,
    final = 0;
  await run(s, p, {
    ...opts,
    verify: async () => {
      calls++;
      return pass();
    },
    ask: async (role, c: any, signal) => {
      if (role === "reviewer" && c.task.id === "FINAL") {
        final++;
        assert.equal(c.observation.reuse, undefined);
      }
      if (role === "reviewer" && c.task.id === "R-002") {
        assert.equal(c.observation.reuse.commands[0].owner, "R-001");
        if (!c.specialistReview)
          return {
            approved: false,
            failure: "evidence",
            reason: "Shared observation",
            correction: "Run again",
          };
        appeals++;
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(calls, 2);
  assert.equal(appeals, 1);
  assert.equal(final, 1);
  const { currentReuse } = await import("./delivery/suite-runner.ts");
  const task = p.tasks[1];
  assert.ok(currentReuse(s.project, task));
  task.revision++;
  assert.equal(currentReuse(s.project, task), false);
  task.revision--;
  writeFileSync(join(s.project, "different.js"), "changed");
  assert.equal(currentReuse(s.project, task), false);
});
test("temporary storage is probed under approved access and removed after verifier failure", async (t) => {
  const { root, opts } = setup(t, 1);
  const { environment, withCheckDirectory } =
    await import("./delivery/environment.ts");
  const manager = environment(root, opts.signal);
  const denied = await manager.inspect(["python"], {
    permissions: ["workspace-write"],
    approvedPermissions: [],
  });
  let started = false;
  await assert.rejects(
    withCheckDirectory(
      root,
      opts.signal,
      denied.access,
      ["python"],
      async () => {
        started = true;
        return pass();
      },
    ),
    /approved/,
  );
  assert.equal(started, false);
  const ok = await manager.inspect(["python"], {
    permissions: ["workspace-write"],
    approvedPermissions: ["workspace-write"],
  });
  let folder = "";
  await assert.rejects(
    withCheckDirectory(
      root,
      opts.signal,
      ok.access,
      ["python"],
      async (run) => {
        const result = await run({
          runtime: "python",
          script:
            "import tempfile,os\nwith tempfile.TemporaryDirectory() as d: print(os.path.dirname(d))",
        });
        folder = result.output;
        assert.equal(result.ok, true);
        throw Error("stop verifier");
      },
    ),
    /stop verifier/,
  );
  assert.ok(folder.startsWith(join(root, ".deliberator-check-")));
  assert.equal(existsSync(folder), false);
});
test("a missing file discovered during the second plan review gets one bounded repair", async (t) => {
  const { root, prepare, ask } = setup(t, 1);
  writeFileSync(join(root, "model.txt"), "exact rules");
  let calls = 0;
  const plan = await prepare(async (role, c: any, signal) => {
    if (role === "planReview") {
      calls++;
      if (calls < 3)
        return {
          approved: false,
          reason: "Insufficient evidence",
          correction: "Recheck constraints",
          missingFiles: calls === 2 ? ["model.txt"] : [],
        };
      assert.equal(
        c.sources.find((f: any) => f.path === "model.txt").content,
        "exact rules",
      );
    }
    return ask(role, c, signal);
  });
  assert.equal(calls, 3);
  assert.equal(plan.reviewIssue, undefined);
});

test("source-backed local runner settings get fresh readiness and independent review without replanning", async (t) => {
  const { root, ask, prepare, s } = setup(t, 1);
  const anchor = "fixture.env.DEL_TEST_DATA = temporaryDirectory()";
  writeFileSync(join(root, "runner.js"), anchor);
  let plans = 0,
    reviews = 0;
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "analyst")
      return {
        ...(await ask(role, c, signal)),
        files: ["runner.js"],
        services: [
          {
            name: "Local data",
            requirements: ["R-001"],
            remote: false,
            optional: false,
            settings: ["DEL_TEST_DATA"],
            credentials: [],
          },
        ],
      };
    if (role === "planner") plans++;
    if (role === "planReview") {
      const profile = c.verificationPlan[0].readiness;
      if (!reviews++) {
        assert.ok(profile.missing.includes("Local data configuration"));
        return {
          approved: false,
          reason: "runner creates data",
          runnerSettings: [
            {
              service: "Local data",
              tasks: ["R-001"],
              path: "runner.js",
              setting: "DEL_TEST_DATA",
              anchor,
            },
          ],
        };
      }
      assert.equal(c.runnerSettings[0].line, 1);
      assert.deepEqual(profile.services, []);
      assert.ok(!profile.missing.includes("Local data configuration"));
    }
    return ask(role, c, signal);
  });
  assert.equal(p.reviewIssue, undefined);
  assert.deepEqual([plans, reviews], [1, 2]);
  assert.deepEqual(p.approved, []);
  const { verifyContract } = await import("./delivery/plan.ts");
  writeFileSync(join(root, "runner.js"), "// no longer configured");
  assert.throws(() => verifyContract(s, p), /fresh implementation plan/);
});

test("runner settings cannot bypass credentials, remote services, explicit requirements or absent proof", async (t) => {
  const { prepare } = setup(t, 1);
  const { reconcileSettings } = await import("./delivery/runner-settings.ts");
  const task = (await prepare()).tasks[0];
  const anchor = "settings.DATA = makeTemp()";
  const claim = {
    service: "Store",
    tasks: [task.id],
    path: "check.ts",
    setting: "DATA",
    anchor,
  };
  for (const kind of [
    "credential",
    "remote",
    "explicit",
    "missing",
    "edited",
  ]) {
    task.services = [
      {
        name: "Store",
        remote: kind === "remote",
        optional: false,
        settings: ["DATA"],
        credentials: kind === "credential" ? ["DATA"] : [],
      },
    ];
    task.tools = kind === "explicit" ? ["env:DATA"] : [];
    task.readiness!.services = [
      { ...task.services[0], present: [], unknown: [], missing: ["DATA"] },
    ];
    assert.deepEqual(
      reconcileSettings(
        [task],
        [{ path: claim.path, content: kind === "missing" ? "" : anchor }],
        [{ ...claim, anchor: kind === "edited" ? "unknown" : anchor }],
      ),
      [],
    );
    assert.deepEqual(task.services[0].settings, ["DATA"]);
  }
});

test("planning retries reload retrieved files and reuse unchanged analysis without retaining the verdict", async (t) => {
  const { prepare, root, ask } = setup(t, 1);
  const file = join(root, "rules.md");
  writeFileSync(file, "old");
  let analyses = 0,
    reviews = 0;
  const agent: Agent = async (role, c: any, signal) => {
    if (role === "analyst") analyses++;
    if (role === "planReview" && ++reviews <= 2)
      return {
        approved: false,
        reason: "check",
        correction: "review behavior",
        missingFiles: ["rules.md"],
      };
    if ((role === "planner" || role === "planReview") && reviews >= 2)
      assert.equal(
        c.sources.find((s: any) => s.path === "rules.md").content,
        "old",
      );
    return ask(role, c, signal);
  };
  assert.ok((await prepare(agent)).reviewIssue);
  assert.equal((await prepare(agent)).reviewIssue, undefined);
  assert.deepEqual([analyses, reviews], [1, 3]);
  writeFileSync(file, "new");
  await prepare(async (role, c: any, signal) => {
    if (role === "planReview")
      assert.equal(
        c.sources.find((s: any) => s.path === "rules.md").content,
        "new",
      );
    return ask(role, c, signal);
  });
});

test("linked review retrieves a named prerequisite's real setup without another execution", async (t) => {
  const { s, prepare, ask, opts } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let reviews = 0,
    checks = 0;
  await run(s, p, {
    ...opts,
    verify: async () => {
      checks++;
      return pass();
    },
    ask: async (role, c: any, signal) => {
      if (role === "reviewer" && c.task.id === "FINAL") {
        const row = c.task.linkedEvidence[0];
        if (!reviews++) {
          assert.equal(row.setup, undefined);
          return {
            approved: false,
            reason: "missing setup",
            failure: "evidence",
            correction: "inspect R-001 setup",
          };
        }
        assert.equal(row.setup, "require('./R-001.js')");
        assert.ok(c.specialistReview);
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete");
  assert.deepEqual([reviews, checks], [2, 2]);
});

test("targeted verification rejects an identical incomplete check and keeps earlier observations for review", async (t) => {
  const { s, prepare, ask, opts } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let reviews = 0,
    requests = 0;
  const scripts: string[] = [];
  const gap = {
    key: "preserve1",
    observe: "Inspect the original greeting after reload",
  };
  await run(s, p, {
    ...opts,
    verify: async (_, check) => {
      scripts.push(check.script);
      return { ok: true, exit: 0, output: check.script };
    },
    ask: async (role, c: any, signal) => {
      if (role === "reviewer" && c.task.id === "R-001") {
        if (!reviews++)
          return {
            approved: false,
            failure: "evidence",
            reason: "need reload",
            correction: gap.observe,
            missingChecks: [gap, { key: "other", observe: "unrelated" }],
          };
        assert.match(c.task.partialEvidence.output, /require/);
        assert.match(c.observation.output, /reload/);
      }
      if (role === "verifier" && c.task.id === "R-001" && requests++) {
        assert.deepEqual(c.task.partialEvidence.missingChecks, [gap]);
        if (c.repeatedProcedure)
          return { runtime: "node", script: "console.log('reload')" };
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete");
  assert.equal(requests, 3);
  assert.deepEqual(scripts, [
    "require('./R-001.js')",
    "console.log('reload')",
    "console.log('journey')",
  ]);
});

test("a reviewer cannot approve with outstanding observations and FINAL still runs independently", async (t) => {
  const { s, prepare, ask, opts } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let reviews = 0,
    checks = 0;
  await run(s, p, {
    ...opts,
    verify: async () => {
      checks++;
      return pass();
    },
    ask: async (role, c: any, signal) => {
      const result = await ask(role, c, signal);
      if (role === "reviewer" && c.task.id === "R-001" && !reviews++)
        return {
          ...result,
          missingChecks: [{ key: "change", observe: "check greeting" }],
        };
      return result;
    },
  });
  assert.equal(p.status, "complete");
  assert.deepEqual([reviews, checks], [2, 2]);
});

test("supplemental evidence stays bounded and excludes other revisions, stale shared observations and duplicates", async (t) => {
  const { s, root, prepare, opts } = setup(t, 1);
  const { partialEvidence } = await import("./delivery/evidence.ts");
  const p = await prepare();
  p.status = "running";
  await run(s, p, { ...opts, verify: pass });
  const a = p.tasks[0],
    row = p.evidence[0];
  a.verificationIssue = "evidence";
  a.stage = "verify";
  for (const output of [
    "first",
    "second",
    "third",
    "third",
    "fourth",
    "stale",
    "changed",
  ]) {
    p.evidence.push({
      ...row,
      coverageGap: true,
      revision: row.revision + Number(output === "changed"),
      observation: {
        ...row.observation,
        output,
        reuse:
          output === "stale" ? { stamp: "obsolete", commands: [] } : undefined,
      },
    });
  }
  const part = partialEvidence(root, p, a, a.snapshot!)!;
  assert.equal(part.output, "fourth");
  assert.deepEqual(
    part.earlier?.map((x) => x.output),
    ["third", "second"],
  );
  assert.equal(partialEvidence(root, p, a, "other"), undefined);
  const check = { runtime: "node" as const, script: "run()", caseIds: ["one"] };
  const observation = {
    ok: true,
    exit: 0,
    output: "alpha\nalpha\nomega",
    caseProofs: { one: "first" },
  };
  const current = {
    ...a,
    stage: "review" as const,
    suite: { isolated: true, check: row.check },
    check: row.check,
    supplement: check,
    observation: {
      ...observation,
      output: "alpha\nextra\nalpha\nomega",
      caseProofs: { one: "second" },
    },
  };
  const prior = {
    ...p,
    evidence: [{ ...row, coverageGap: true, supplement: check, observation }],
  };
  const read = () => partialEvidence(root, prior, current, a.snapshot!);
  assert.equal(read(), undefined);
  for (const output of ["alpha\nextra\nomega", "omega\nalpha\nalpha"]) {
    current.observation.output = output;
    assert.equal(read()?.output, observation.output);
  }
  current.observation.output = "alpha\nextra\nalpha\nomega";
  current.observation.caseProofs.one = "";
  assert.equal(read()?.output, observation.output);
});

const sampleProcedure = {
  actors: "First reader and second reader",
  setup: "Start with a fresh project",
  timing:
    "Wait for the first operation to finish before checking the second view",
  supplement: "Observe the second view after refresh",
};
test("pre-edit checks use original examples and keep new assertions for post-edit verification", async (t) => {
  const { root, prepare, assignments, ask, opts } = setup(t, 1);
  const a = assignments[0];
  a.tools = ["node"];
  writeFileSync(join(root, a.writes[0]), "original");
  const p = await prepare(async (role, c: any, signal) => {
    const r = await ask(role, c, signal);
    if (role === "planReview") {
      const row = r.examples[0];
      row.procedure = { ...sampleProcedure, supplement: "" };
      row.preserve = [
        {
          action: "Read after new action",
          expected: "still readable",
          before: { action: "Read original", expected: "readable" },
        },
        { action: "After new action", expected: "saved", before: null },
      ];
    }
    return r;
  });
  const { captureBaselines } = await import("./delivery/baseline.ts");
  p.status = "running";
  let calls = 0;
  await captureBaselines(
    root,
    p,
    async (_, c: any) => {
      calls++;
      assert.deepEqual(c.task.acceptance.preserve, [
        { action: "Read original", expected: "readable" },
      ]);
      return { runtime: "node", script: "console.log('readable')" };
    },
    opts.signal,
    noop,
    noop,
    pass,
  );
  assert.equal(calls, 1);
  assert.equal(p.baseline?.[a.id].status, "observed");
  assert.equal(p.tasks[0].acceptance?.preserve.length, 2);
  assert.match(
    readFileSync(join(p.dir, "VERIFICATION_PLAN.md"), "utf8"),
    /Wait for the first operation/,
  );
});

test("original inventory has a real pre-edit observation and refuses drift even inside permitted writes", async (t) => {
  const { root, prepare, assignments, opts } = setup(t, 2);
  const file = assignments[0].writes[0];
  writeFileSync(join(root, file), "old");
  Object.assign(assignments[1], { writes: [], tools: ["inventory"] });
  const p = await prepare();
  p.status = "running";
  const { captureBaselines } = await import("./delivery/baseline.ts");
  const capture = () =>
    captureBaselines(
      root,
      p,
      async () => {
        throw Error("unexpected model call");
      },
      opts.signal,
      noop,
      noop,
    );
  await capture();
  const b = p.baseline!["R-002"];
  assert.equal(b.status, "observed");
  assert.equal(JSON.parse(b.evidence!).indexedTextChanges, 0);
  b.status = "pending";
  writeFileSync(join(root, file), "changed");
  await capture();
  assert.equal(b.status, "unverified");
  assert.match(b.evidence!, /changed/);
});

test("supplemented suites collect both checks before one review, replay fresh and keep FINAL independent", async (t) => {
  const { s, root, prepare, assignments, opts, ask } = setup(t, 1);
  const { invalidate } = await import("./delivery/graph.ts");
  const { reusableSupplement } = await import("./delivery/procedures.ts");
  writeFileSync(join(root, "runner.js"), "console.log('normal')");
  Object.assign(assignments[0], {
    writes: [],
    reads: ["runner.js"],
    tools: ["cmd:node"],
  });
  const p = await prepare();
  p.status = "running";
  for (const x of p.tasks) {
    x.tools = ["cmd:node"];
    x.acceptance!.procedure = { ...sampleProcedure };
    x.suite = {
      isolated: true,
      check: {
        runtime: "command",
        script: JSON.stringify([
          { argv: ["node", "runner.js"], stdout: "normal\n" },
        ]),
      },
    };
  }
  delete p.baseline;
  let generated = 0,
    reviews = 0;
  const scripts: string[] = [];
  const executeRun = () =>
    run(s, p, {
      ...opts,
      verify: async (_, check) => {
        scripts.push(check.runtime);
        return {
          ok: true,
          exit: 0,
          output: check.runtime === "command" ? "normal" : "second view",
        };
      },
      ask: async (role, c: any, signal) => {
        if (role === "verifier") {
          generated++;
          assert.equal(c.supplementFor.runtime, "command");
          if (c.task.id === "FINAL")
            assert.match(c.procedureHints[0].setup, /second view/);
          return {
            runtime: "node",
            script:
              "console.log('second view'.replace('private','[redacted]'))",
            permissions: [],
          };
        }
        if (role === "reviewer") {
          reviews++;
          assert.equal(c.script.runtime, "command");
          assert.equal(c.supplement.runtime, "node");
          assert.match(c.observation.output, /normal[\s\S]*second view/);
        }
        return ask(role, c, signal);
      },
    });
  await executeRun();
  assert.equal(p.status, "complete");
  assert.deepEqual([generated, reviews], [2, 2]);
  invalidate(p, ["R-001"], noop);
  p.status = "running";
  await executeRun();
  assert.equal(p.status, "complete");
  assert.deepEqual([generated, reviews], [2, 4]);
  assert.deepEqual(scripts, Array(4).fill(["command", "node"]).flat());
  const a = p.tasks[0];
  assert.match(reusableSupplement(p, a)!.script, /\[redacted\]/);
  const { rememberSupplement, repairTemplate, repairStamp, productCheckDraft } =
    await import("./delivery/procedures.ts");
  const e = p.evidence.findLast((row) => row.id === a.id)!;
  assert.ok(e.repairKey);
  const { sealComponent, replayCheck } =
    await import("./delivery/procedures.ts");
  for (const size of [24001, 32000, 32001]) {
    const project = structuredClone(p);
    const source = project.tasks[0];
    const record = project.evidence.findLast((r) => r.id === source.id)!;
    project.tasks.at(-1)!.acceptance!.procedure!.replayScripts = [source.id];
    source.supplement!.script = source.supplement!.script.padEnd(size);
    record.supplement = structuredClone(source.supplement);
    record.repairKey = repairStamp(project, source, source.supplement!);
    rememberSupplement(project, source);
    sealComponent(project, source);
    assert.equal(
      replayCheck(root, project, source)?.script.length,
      size <= 32000 ? size : undefined,
    );
  }
  const unknown = { ...p, evidence: [] };
  const copy = structuredClone(a);
  rememberSupplement(unknown, copy);
  assert.equal(copy.approvedSupplement, undefined);
  const service = {
    name: "fixture",
    settings: ["DELIBERATOR_TEST_REDACTION"],
    credentials: [],
    remote: false,
    optional: true,
  };
  const scoped = { ...p, tasks: [...p.tasks, { ...a, services: [service] }] };
  t.after(() => {
    delete process.env.DELIBERATOR_TEST_REDACTION;
  });
  process.env.DELIBERATOR_TEST_REDACTION = "second view";
  assert.equal(reusableSupplement(scoped, a), undefined);
  assert.equal(repairStamp(scoped, a, a.supplement!), undefined);
  const review = structuredClone(e);
  review.direction = {
    category: "product",
    target: "display",
    expected: "aligned",
    observed: "shifted",
    why: "feedback displaced control",
    fix: "wrap feedback",
    preserve: "retry",
    confirm: "measure position",
  };
  review.diagnosis = "check alignment";
  review.review = "alignment needs correction";
  const prior = { ...p, evidence: [review] };
  const draft = productCheckDraft(prior, a, e.snapshot);
  assert.ok(draft);
  draft.base.script = "edited";
  assert.notEqual(review.supplement?.script, "edited");
  assert.equal(productCheckDraft(prior, a, "stale"), undefined);
  assert.equal(
    productCheckDraft(prior, { ...a, revision: a.revision + 1 }, e.snapshot),
    undefined,
  );
  assert.equal(
    productCheckDraft({ ...scoped, evidence: [review] }, a, e.snapshot),
    undefined,
  );
  review.direction.category = "coverage";
  assert.equal(productCheckDraft(prior, a, e.snapshot), undefined);
  review.direction.category = "product";
  review.observation.ok = false;
  assert.equal(productCheckDraft(prior, a, e.snapshot), undefined);
  e.diagnosis = "check";
  const issue = {
    ...a,
    verificationIssue: "verification" as const,
    finding: "check",
  };
  assert.equal(repairTemplate(scoped, issue, e.snapshot), undefined);
  assert.ok(repairTemplate(p, issue, e.snapshot));
  e.supplement = { ...e.supplement!, script: "console.log('[redacted]')" };
  assert.equal(repairTemplate(p, issue, e.snapshot), undefined);
  assert.equal(
    reusableSupplement(p, { ...a, permissions: ["workspace-write"] }),
    undefined,
  );
  assert.equal(
    reusableSupplement(p, { ...a, tools: ["cmd:python3"] }),
    undefined,
  );
  assert.equal(
    reusableSupplement(p, { ...a, expected: "different" }),
    undefined,
  );
  assert.equal(
    reusableSupplement(p, { ...a, finding: "incorrect probe" }),
    undefined,
  );
});

test("FINAL reruns an explicitly linked isolated supplement, never its result or verdict", async (t) => {
  const { s, prepare, assignments, opts, ask } = setup(t, 1);
  Object.assign(assignments[0], { writes: [], tools: ["cmd:node"] });
  const p = await prepare();
  p.status = "running";
  for (const x of p.tasks) {
    x.tools = ["cmd:node"];
    x.suite = {
      isolated: true,
      check: {
        runtime: "command",
        script: JSON.stringify([
          { argv: ["node", "check.js"], stdout: "common\n" },
        ]),
      },
    };
  }
  const { attachExamples } = await import("./delivery/acceptance.ts");
  const rows = p.tasks.map((x) => ({
    ...x.acceptance!,
    procedure:
      x.origin === "planned"
        ? sampleProcedure
        : { ...sampleProcedure, supplement: "", repeatFrom: "R-001" },
  }));
  attachExamples(p.tasks, rows, []);
  let scripts = 0,
    executed = 0,
    reviews = 0;
  await run(s, p, {
    ...opts,
    verify: async (_, check) => ({
      ok: true,
      exit: 0,
      output:
        check.runtime === "command" ? "common" : "observation " + ++executed,
    }),
    ask: async (role, c: any, signal) => {
      if (role === "verifier") {
        scripts++;
        return { runtime: "node", script: "console.log('fresh')" };
      }
      if (role === "reviewer") {
        reviews++;
        assert.match(
          c.observation.output,
          new RegExp("observation " + reviews + "$"),
        );
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete");
  assert.deepEqual([scripts, executed, reviews], [1, 2, 2]);
  p.tasks[1].suite!.isolated = false;
  assert.throws(() => attachExamples(p.tasks, rows, []), /identical isolated/);
});

test("supplement failures block approval and a second attempt cannot expand permissions", async (t) => {
  const { s, prepare, assignments, opts, ask } = setup(t, 1);
  Object.assign(assignments[0], { writes: [], tools: ["cmd:node"] });
  const p = await prepare();
  p.status = "running";
  const a = p.tasks[0];
  a.suite = {
    isolated: true,
    check: {
      runtime: "command",
      script: JSON.stringify([
        { argv: ["node", "-e", "console.log('common')"], stdout: "common\n" },
      ]),
    },
  };
  a.acceptance!.procedure = sampleProcedure;
  let requests = 0,
    reviews = 0;
  await run(s, p, {
    ...opts,
    ask: async (role, c: any, signal) => {
      if (role === "verifier")
        return {
          runtime: "node",
          script: requests
            ? "console.log('unapproved')"
            : "throw Error('supplement failed')",
          permissions: requests++ ? ["external-network"] : [],
        };
      if (role === "reviewer") {
        reviews++;
        assert.ok(c.diagnosisOnly);
        assert.match(c.observation.output, /supplement failed/);
        return {
          approved: false,
          reason: "check failed",
          failure: "verification",
          correction: "repair test",
        };
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "blocked");
  assert.deepEqual([requests, reviews], [2, 1]);
  assert.equal(p.evidence.length, 1);
  assert.match(p.evidence[0].observation.output, /supplement failed/);
  assert.equal(a.approvedSupplement, undefined);
  assert.equal(a.verdict, undefined);
});

test("planning requests an original suite command before allowing an existing-behavior check", async (t) => {
  const { root, prepare, ask, assignments } = setup(t, 1);
  writeFileSync(join(root, "runner.js"), "console.log('old')");
  Object.assign(assignments[0], {
    writes: [],
    reads: ["runner.js"],
    tools: ["cmd:node"],
  });
  const old = { argv: ["node", "runner.js"], stdout: "old\n" };
  let drafts = 0,
    reviews = 0;
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "planner") {
      drafts++;
      const browserPlan = {
        suites: [
          {
            tasks: ["R-001"],
            isolated: true,
            before: drafts === 1 ? [] : [old],
            checks: [old],
          },
        ],
      };
      if (c.repair) {
        assert.deepEqual(c.repair.fields, ["browserPlan"]);
        return { browserPlan };
      }
      return { tasks: assignments, journey: "run all", browserPlan };
    }
    const result = await ask(role, c, signal);
    if (role === "planReview") {
      reviews++;
      result.examples[0].procedure = { ...sampleProcedure, supplement: "" };
    }
    return result;
  });
  assert.equal(p.reviewIssue, undefined);
  assert.deepEqual([drafts, reviews], [2, 2]);
  assert.match(p.tasks[0].suite!.before!.script, /runner.js/);
});

test("specific missing FINAL observation goes directly to verification and still needs independent approval", async (t) => {
  const { s, prepare, ask, opts } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let reviews = 0,
    checks = 0;
  await run(s, p, {
    ...opts,
    verify: async () => ({ ok: true, exit: 0, output: "result " + ++checks }),
    ask: async (role, c: any, signal) => {
      if (role === "reviewer" && c.task.id === "FINAL") {
        if (!reviews++)
          return {
            approved: false,
            reason: "missing final observation for R-001",
            failure: "evidence",
            correction: "inspect after reload",
            missingChecks: [{ key: "change", observe: "reload and inspect" }],
          };
        assert.equal(c.observation.output, "result 3");
        assert.equal(c.task.partialEvidence.output, "result 2");
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete");
  assert.deepEqual([reviews, checks], [2, 3]);
});

test("FINAL repairs just the rejected supplement and replays all checks without manager approval", async (t) => {
  const { s, prepare, assignments, opts, ask, root, calls } = setup(t, 1);
  writeFileSync(join(root, "runner.js"), "console.log('normal')");
  Object.assign(assignments[0], {
    writes: [],
    reads: ["runner.js"],
    tools: ["cmd:node"],
  });
  const p = await prepare();
  delete p.baseline;
  p.status = "running";
  for (const x of p.tasks) {
    x.tools = ["cmd:node"];
    x.suite = {
      isolated: true,
      check: {
        runtime: "command",
        script: JSON.stringify([
          { argv: ["node", "runner.js"], stdout: "normal\n" },
        ]),
      },
    };
  }
  const final = p.tasks.at(-1)!;
  final.acceptance!.procedure = sampleProcedure;
  let reviews = 0,
    focused = 0,
    full = 0;
  await run(s, p, {
    ...opts,
    ask: async (role, c: any, signal) => {
      if (role === "verifier" && c.task.id === "FINAL") {
        if (!reviews)
          return {
            runtime: "node",
            permissions: [],
            script:
              "console.log('keep'.replace('private','[redacted]')); console.log('first')",
          };
        assert.match(c.task.correction, /observe/);
        if (c.focusedRepair) {
          focused++;
          assert.equal(c.sources, undefined);
          assert.deepEqual(c.task.acceptance, final.acceptance);
          assert.match(c.repairTemplate.script, /\[redacted\]/);
          return { edits: [] };
        }
        full++;
        assert.ok(c.sources.length);
        assert.match(c.repairTemplate.script, /keep/);
        return {
          edits: [
            {
              before: reviews === 1 ? "'first'" : "'second'",
              after: reviews === 1 ? "'second'" : "'third'",
            },
          ],
        };
      }
      if (role === "reviewer" && c.task.id === "FINAL") {
        const expected = ["first", "second", "third"][reviews++];
        assert.match(c.observation.output, /normal/);
        assert.ok(c.observation.output.includes("keep\n" + expected));
        if (reviews < 3)
          return {
            approved: false,
            failure: "verification",
            reason: "missing event",
            correction: "observe phase " + (reviews + 1),
          };
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", final.finding);
  assert.equal(reviews, 3);
  assert.deepEqual([focused, full], [1, 2]);
  assert.equal(
    calls.some((c) => c.startsWith("manager")),
    false,
  );
  const logs = p.evidence.filter((e) => e.id === "FINAL");
  assert.equal(logs.length, 3);
  assert.equal(logs.filter((e) => e.directFix).length, 2);
  assert.match(logs[0].supplement!.script, /first/);
  assert.match(logs[2].supplement!.script, /third/);
  assert.ok(
    logs.every(
      (e) =>
        e.check.script === final.suite!.check.script &&
        !e.observation.reuse?.commands.some((c) => c.owner !== e.id),
    ),
  );
  const { repairTemplate, directVerificationFix } =
    await import("./delivery/procedures.ts");
  p.evidence.pop();
  final.verificationIssue = "verification";
  final.finding = "repeat";
  assert.ok(repairTemplate(p, final, logs[1].snapshot));
  assert.equal(repairTemplate(p, final, "new snapshot"), undefined);
  const rejected = {
    approved: false,
    failure: "verification",
    reason: "missing",
    correction: "observe phase 2",
  };
  assert.equal(
    directVerificationFix(p, final, logs[1].snapshot, rejected),
    false,
  );
  assert.equal(
    directVerificationFix(p, final, logs[1].snapshot, {
      ...rejected,
      uncertain: true,
      correction: "new",
    }),
    false,
  );
  p.evidence.push({ ...logs[1], directFix: "last allowed fix" });
  assert.equal(
    directVerificationFix(p, final, logs[1].snapshot, {
      ...rejected,
      correction: "fourth distinct correction",
    }),
    false,
  );
  final.approvedPermissions = ["external-network"];
  assert.equal(repairTemplate(p, final, logs[1].snapshot), undefined);
});

test("procedure edits require unique independent anchors and preserve grants", async () => {
  const { patchProcedure } = await import("./delivery/procedures.ts");
  const check = {
    runtime: "node" as const,
    script: "one one two three",
    permissions: [],
  };
  const edit = (before: string, after = "fixed") => ({ before, after });
  for (const edits of [
    [],
    [edit("one")],
    [edit("missing")],
    [edit("two three"), edit("three")],
    [edit("two", "two")],
  ])
    assert.throws(() => patchProcedure(check, edits));
  assert.deepEqual(
    patchProcedure(check, [edit("two", "$&"), edit("three", "two")]),
    { ...check, script: "one one $& two" },
  );
});

test("review report compression preserves timing, repeated events, errors and source evidence", async () => {
  const { handoff } = await import("./delivery/agents.ts");
  const event = "event ".repeat(20);
  const output = [
    ...Array(90).fill(event),
    "final detail",
    "error: original cause",
  ].join("\n");
  const ctx = {
    task: { id: "FINAL" },
    supplement: { script: "test" },
    observation: { ok: false, exit: 1, output },
    diagnosisOnly: true,
  };
  const compressed = handoff(ctx);
  const lines = compressed.observation.output.reportLines;
  assert.equal(
    lines
      .map((x: any) =>
        typeof x === "number" ? compressed.reportDictionary[x] : x,
      )
      .join("\n"),
    output,
  );
  assert.equal(ctx.observation.output, output);
  assert.ok(JSON.stringify(compressed).length < output.length / 4);
});

test("long verification output preserves late evidence and refuses an incomplete capture", async (t) => {
  const { root, opts } = setup(t);
  const check = (length: number) =>
    execute(
      root,
      {
        runtime: "node",
        script:
          "console.log('x'.repeat(" +
          length +
          "));console.log('last observation');console.error('diagnostic detail')",
      },
      opts.signal,
    );
  const complete = await check(12000);
  assert.ok(complete.ok);
  assert.match(complete.output, /last observation\s+diagnostic detail$/);
  const clipped = await check(90000);
  assert.equal(clipped.ok, false);
  assert.equal(clipped.captureExceeded, true);
  assert.match(clipped.output, /capture limit/);
  assert.match(clipped.output, /diagnostic detail/);
});

test("failed supplement reviews share exact inputs and keep the error and provenance separate", async () => {
  const { handoff } = await import("./delivery/agents.ts");
  const script = { runtime: "node", script: "sample ".repeat(100) };
  const output = "prior event ".repeat(50);
  const review = {
    task: {
      id: "FINAL",
      partialEvidence: { output, approved: false },
      linkedEvidence: [{ id: "A", output }],
    },
    diagnosisOnly: true,
    script,
    supplement: { runtime: "node", script: "different" },
    additionalChecks: [script],
    observation: { ok: false, exit: 1, output: "error" },
  };
  const data = handoff(review);
  assert.equal(data.observation.output, "error");
  assert.equal(data.task.partialEvidence.approved, false);
  assert.equal(data.task.linkedEvidence[0].id, "A");
  assert.equal(
    data.sharedReviewData[data.task.partialEvidence.output.reviewRef],
    output,
  );
  assert.equal(
    data.task.partialEvidence.output.reviewRef,
    data.task.linkedEvidence[0].output.reviewRef,
  );
  assert.deepEqual(review.script, script);
  assert.ok(JSON.stringify(data).length < JSON.stringify(review).length);
});

test("large compatible reviews share exact data only when the compact pair saves enough", async (t) => {
  const { prepare, opts } = setup(t, 2);
  const { rendezvous } = await import("./delivery/groups.ts");
  const { handoff } = await import("./delivery/agents.ts");
  const tasks = (await prepare()).tasks.slice(0, 2);
  for (const x of tasks)
    x.suite = { isolated: true, check: { runtime: "command", script: "abc" } };
  for (const [same, unique, expected] of [
    [30000, 19000, 1],
    [10000, 30000, 2],
    [24000, 30000, 2],
  ]) {
    let count = 0;
    const batch = rendezvous(
      tasks,
      async (_role, data: any) => {
        count++;
        if (!data.jobs) return data.task.id;
        const compact = handoff(data);
        for (const j of compact.jobs) {
          assert.equal(
            compact.sharedReviewData[j.sources[0].content.reviewRef].length,
            same,
          );
          assert.equal(j.observation.output.length, unique);
        }
        return Object.fromEntries(
          data.jobs.map((j: any) => [j.task.id, j.task.id]),
        );
      },
      opts.signal,
    );
    const results = await Promise.all(
      tasks.map((x, i) =>
        batch.call(x.id, "reviewer", {
          task: { id: x.id },
          sources: [{ content: "x".repeat(same) }],
          observation: { ok: true, output: String(i).repeat(unique) },
        }),
      ),
    );
    assert.deepEqual(
      results,
      tasks.map((x) => x.id),
    );
    assert.equal(count, expected);
  }
});

test("a focused verification correction runs the amended script without another source request", async (t) => {
  const { s, prepare, assignments, opts, ask, root } = setup(t, 1);
  writeFileSync(join(root, "runner.js"), "console.log('normal')");
  Object.assign(assignments[0], {
    writes: [],
    reads: ["runner.js"],
    tools: ["cmd:node"],
  });
  const p = await prepare();
  delete p.baseline;
  p.status = "running";
  for (const x of p.tasks) {
    x.tools = ["cmd:node"];
    x.suite = {
      isolated: true,
      check: {
        runtime: "command",
        script: JSON.stringify([
          { argv: ["node", "runner.js"], stdout: "normal\n" },
        ]),
      },
    };
  }
  p.tasks[0].acceptance!.procedure = sampleProcedure;
  let requests = 0,
    reviews = 0;
  await run(s, p, {
    ...opts,
    ask: async (role, c: any, signal) => {
      if (role === "verifier" && c.task.id === "R-001") {
        if (!requests++)
          return {
            runtime: "node",
            permissions: [],
            script: "console.log('first')",
          };
        assert.equal(c.focusedRepair, true);
        assert.equal(c.sources, undefined);
        assert.equal(c.missingChecks[0].key, "change");
        return { edits: [{ before: "'first'", after: "'second'" }] };
      }
      if (role === "reviewer" && c.task.id === "R-001") {
        assert.ok(c.sources.length);
        assert.match(c.observation.output, /normal/);
        if (!reviews++)
          return {
            approved: false,
            failure: "evidence",
            reason: "Missing follow-up",
            correction: "Inspect second step",
            missingChecks: [{ key: "change", observe: "second step" }],
          };
        assert.match(c.observation.output, /second/);
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", p.tasks[0].finding);
  assert.deepEqual([requests, reviews], [2, 2]);
});

test("an isolated supplemental import failure retries once with approved setup and fresh review", async (t) => {
  const { s, prepare, assignments, opts, ask, root } = setup(t, 1);
  writeFileSync(join(root, "runner.js"), "console.log('normal')");
  Object.assign(assignments[0], {
    writes: [],
    reads: ["runner.js"],
    tools: ["cmd:node"],
  });
  const p = await prepare();
  delete p.baseline;
  p.status = "running";
  for (const x of p.tasks) {
    x.tools = ["cmd:node"];
    x.suite = {
      isolated: true,
      check: {
        runtime: "command",
        script: JSON.stringify([
          { argv: ["node", "runner.js"], stdout: "normal\n" },
        ]),
      },
    };
  }
  const first = p.tasks[0];
  first.acceptance!.procedure = sampleProcedure;
  // A previous unrelated manager intervention must not consume this recovery.
  first.escalations = 1;
  let calls = 0,
    reviews = 0;
  const bad = "require('missing_local_fixture_module')";
  await run(s, p, {
    ...opts,
    ask: async (role, c: any, signal) => {
      if (role === "verifier" && c.task.id === first.id) {
        if (!calls++) return { runtime: "node", permissions: [], script: bad };
        assert.equal(c.repairTemplate.script, bad);
        assert.ok(c.sources.length);
        return { edits: [{ before: bad, after: "require('./runner.js')" }] };
      }
      if (role === "reviewer" && c.task.id === first.id) {
        reviews++;
        assert.match(c.observation.output, /normal[\s\S]*normal/);
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", first.finding);
  assert.deepEqual([calls, reviews], [2, 1]);
  assert.match(p.evidence[0].diagnosis!, /runner/);
  const { runnerRetry, procedureHints } =
    await import("./delivery/procedures.ts");
  const failure = "ModuleNotFoundError: No module named 'unknown'";
  const py = {
    ...first,
    supplement: { runtime: "python" as const, script: "import unknown" },
    failures: 0,
  };
  assert.ok(runnerRetry(py, failure));
  assert.equal(runnerRetry({ ...py, failures: 1 }, failure), undefined);
  assert.equal(
    runnerRetry({ ...py, tools: ["py:unknown"] }, failure),
    undefined,
  );
  assert.equal(
    runnerRetry({ ...py, readiness: undefined }, failure),
    undefined,
  );
  assert.equal(procedureHints(root, p, p.tasks[1])?.[0].matchingRunner, true);
});

test("aggregate review keeps complete live observations when expanding only requested setup", async (t) => {
  const { s, root, prepare, opts } = setup(t, 4);
  const p = await prepare();
  p.status = "running";
  await run(s, p, { ...opts, verify: pass });
  const { linkedEvidence } = await import("./delivery/evidence.ts");
  const [a, b, c, x] = p.tasks;
  const task = {
    ...x,
    stage: "review" as const,
    writes: [],
    depends: [a.id, b.id, c.id],
    instructions: "Inspect R-001 R-002 R-003",
    suite: { isolated: true, check: x.check! },
  };
  for (const [i, t] of [a, b, c].entries()) {
    const e = p.evidence.findLast((row) => row.id === t.id)!;
    e.observation.output = t.id + "x".repeat([15000, 10000, 11000][i]);
    e.check.script = "setup".repeat(900);
  }
  for (const request of ["", "R-001"]) {
    const rows = linkedEvidence(root, p, task, request)!;
    assert.equal(rows.length, 3);
    assert.ok(rows.every((r) => "output" in r && !r.truncated));
    if (request)
      assert.ok(rows.find((r) => r.id === a.id)!.setup!.length > 4000);
  }
  const pair = {
    ...task,
    depends: [a.id, b.id],
    instructions: "Compare R-001 and R-002",
  };
  const report = p.evidence.findLast((row) => row.id === a.id)!.observation;
  report.output = "a".repeat(9400) + "middle evidence" + "z".repeat(9400);
  for (const request of ["", a.id]) {
    const rows = linkedEvidence(root, p, pair, request)!;
    assert.equal(rows.length, 2);
    assert.ok(rows.every((r) => "output" in r && !r.truncated));
  }
  const block = JSON.stringify({ value: 'escaped " } [' + "x".repeat(500) });
  const large = Array.from(
    { length: 68 },
    (_, i) =>
      '{"step":' +
      i +
      ',"reading":' +
      block +
      ',"id":9007199254740993,"raw":1.00}',
  ).join("\n");
  report.output = large;
  for (const request of ["", a.id]) {
    const row = linkedEvidence(root, p, pair, request)!.find(
      (x) => x.id === a.id,
    )!;
    assert.ok("outputBlocks" in row && row.outputBlocks && !row.truncated);
    assert.deepEqual(row.outputBlocks, [block]);
    assert.equal(
      row.output.replace(/«(\d+)»/g, (_, n) => row.outputBlocks![Number(n)]),
      large,
    );
    assert.equal(report.output, large);
  }
  report.output = large + "«0»";
  assert.ok(
    linkedEvidence(root, p, pair, a.id)!.some(
      (row) => "output" in row && row.truncated && !("outputBlocks" in row),
    ),
  );
  report.output = "a".repeat(39000);
  const final = {
    ...task,
    id: "FINAL",
    origin: "integration" as const,
    acceptance: {
      ...task.acceptance!,
      taskOnlyChecks: [c.id + ".regression1"],
    },
  };
  const priority = linkedEvidence(root, p, final)!;
  assert.equal(priority[0].id, c.id);
  assert.equal(priority.length, 3);
  assert.ok(
    priority.reduce((n, r) => n + ("output" in r ? r.output.length : 0), 0) <=
      12000,
  );
  assert.equal(linkedEvidence(root, p, final, b.id)![0].id, b.id);
  const record = p.evidence.findLast((row) => row.id === c.id)!.observation;
  const previous = record.output;
  record.output = "y".repeat(6800) + "terminal observation";
  const first = linkedEvidence(root, p, final)![0];
  assert.ok(
    "output" in first && !first.truncated && first.output === record.output,
  );
  record.output = previous;
  const expanded = linkedEvidence(root, p, pair, a.id)!;
  assert.ok(
    expanded.reduce((n, r) => n + ("output" in r ? r.output.length : 0), 0) <=
      40000,
  );
  assert.ok(expanded.some((r) => "output" in r && r.truncated));
  assert.ok(
    linkedEvidence(root, p, { ...task, stage: "verify" })!.some(
      (r) => "output" in r && r.truncated,
    ),
  );
});

test("review expands named ranges from missing observations without repeating checks", async (t) => {
  const { s, prepare, opts, ask } = setup(t, 4);
  const p = await prepare();
  p.status = "running";
  let checks = 0,
    reviews = 0;
  await run(s, p, {
    ...opts,
    verify: async () => ({
      ...(await pass()),
      output: String(++checks) + "z".repeat(checks <= 2 ? 11000 : 4000) + "end",
    }),
    ask: async (role, c: any, signal) => {
      if (role === "reviewer" && c.task.id === "FINAL") {
        const rows = c.task.linkedEvidence;
        assert.equal(rows.length, 4);
        if (!reviews++) {
          assert.ok(
            rows.every((r: any) => r.truncated && r.output.endsWith("end")),
          );
          return {
            approved: false,
            failure: "evidence",
            reason: "Need complete values",
            correction: "Read the omitted values",
            missingChecks: [
              { key: "change", observe: "Inspect R-001 through R-004" },
            ],
          };
        }
        assert.ok(c.specialistReview);
        assert.ok(
          rows.every(
            (r: any) =>
              !r.truncated &&
              r.output.length === (Number(r.output[0]) <= 2 ? 11004 : 4004),
          ),
        );
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", p.tasks.at(-1)?.finding);
  assert.deepEqual([reviews, checks], [2, 5]);
});

test("a missing supplemental observation goes directly to full sources when the original evidence is needed", async (t) => {
  const { s, prepare, opts, ask } = setup(t, 2);
  const p = await prepare();
  p.status = "running";
  delete p.baseline;
  for (const x of p.tasks) {
    x.stage = "verify";
    x.tools = ["cmd:node"];
    x.suite = {
      isolated: true,
      check: {
        runtime: "command",
        script: JSON.stringify([{ argv: ["node", "check.js"], stdout: "ok" }]),
      },
    };
  }
  p.tasks[1].acceptance!.procedure = sampleProcedure;
  let reviews = 0,
    scripts = 0,
    final = 0;
  await run(s, p, {
    ...opts,
    verify: async (_, check) => ({
      ...(await pass()),
      output: check.runtime === "command" ? "ok" : check.script,
    }),
    ask: async (role, c: any, signal) => {
      if (role === "verifier" && c.task.id === "R-002") {
        if (!scripts++)
          return {
            runtime: "node",
            permissions: [],
            script: "console.log('first')",
          };
        assert.ok(c.sources);
        assert.equal(c.focusedRepair, undefined);
        return { edits: [{ before: "'first'", after: "'second'" }] };
      }
      if (role === "reviewer" && c.task.id === "R-002") {
        if (!reviews) assert.ok(c.observation.reuse);
        else assert.equal(c.observation.reuse, undefined);
        assert.ok(!c.specialistReview);
        if (!reviews++)
          return {
            approved: false,
            reason: "The supplemental observation is missing",
            failure: "evidence",
            correction: "Compare original sources",
            missingChecks: [
              { key: "change", observe: "Compare against original evidence" },
            ],
          };
        assert.match(c.observation.output, /second/);
      }
      if (role === "reviewer" && c.task.id === "FINAL") {
        final++;
        assert.equal(c.observation.reuse, undefined);
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", p.tasks[1].finding);
  assert.deepEqual([reviews, scripts, final], [2, 2, 1]);
});

test("supplemental hash references resolve only to recorded planning fingerprints", async () => {
  const { bindPlanningHashes } = await import("./delivery/procedures.ts");
  const path = "src/view.ts",
    digest = "abcdef12".repeat(8);
  const check = {
    runtime: "python" as const,
    script: "expected='__PLAN_SHA256(src/view.ts)__'",
  };
  assert.equal(
    bindPlanningHashes(check, [{ path, digest }]).script,
    "expected='" + digest + "'",
  );
  assert.throws(
    () => bindPlanningHashes(check, [{ path: "view.ts", digest }]),
    /exact path/,
  );
  assert.throws(
    () => bindPlanningHashes(check, [{ path, digest: "bad" }]),
    /exact path/,
  );
  assert.throws(
    () =>
      bindPlanningHashes({ ...check, runtime: "command" }, [{ path, digest }]),
    /supplement/,
  );
  assert.throws(
    () =>
      bindPlanningHashes({ ...check, script: check.script.repeat(600) }, [
        { path, digest },
      ]),
    /oversized/,
  );
});

test("planning exposes reviewed ancestors only for read-only dependent checks", async (t) => {
  const { prepare, assignments, ask } = setup(t, 4);
  assignments[2].depends = ["R-002"];
  assignments[2].writes = [];
  assignments[2].reads = ["R-002.js"];
  let inspected = false;
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "planReview") {
      inspected = true;
      assert.deepEqual(
        c.verificationPlan.map((x: any) => x.reviewedPrerequisites),
        [undefined, undefined, ["R-002", "R-001"], undefined, undefined],
      );
      assert.deepEqual(
        c.verificationPlan.map((x: any) => x.comparisonOnlyCandidates),
        [
          undefined,
          undefined,
          [
            { id: "R-001", scope: "independent" },
            { id: "R-002", scope: "independent" },
          ],
          undefined,
          undefined,
        ],
      );
    }
    return ask(role, c, signal);
  });
  assert.ok(inspected);
  assert.equal(p.reviewIssue, undefined);
});

test("integrated suite waits for backend edits while independent checks continue", async (t) => {
  const { s, root, prepare, assignments, ask, opts } = setup(t, 3);
  assignments[1].depends = [];
  assignments[0].reads = [assignments[1].writes[0]];
  assignments[0].tools = ["cmd:node"];
  const p = await prepare(async (role, c: any, signal) => {
    const response = await ask(role, c, signal);
    if (role === "planner")
      response.browserPlan = {
        suites: [
          {
            tasks: ["R-001"],
            isolated: true,
            permissions: [],
            before: [],
            checks: [{ argv: ["node", "R-002.js"], stdout: "result 2\n" }],
          },
        ],
      };
    if (role === "planReview")
      assert.deepEqual(c.verificationPlan[0].verifyAfter, ["R-002"]);
    return response;
  });
  assert.equal(p.reviewIssue, undefined);
  const { ready } = await import("./delivery/graph.ts");
  const [ui, backend, other] = p.tasks;
  assert.deepEqual(ui.depends, []);
  assert.deepEqual(ui.verifyAfter, [backend.id]);
  ui.stage = "verify";
  backend.stage = "edit";
  assert.deepEqual(
    new Set(ready(p.tasks, new Set()).map((x) => x.id)),
    new Set([backend.id, other.id]),
  );
  backend.stage = "blocked";
  assert.deepEqual(
    ready(p.tasks, new Set()).map((x) => x.id),
    [other.id],
  );
  ui.stage = backend.stage = "analyze";
  delete p.baseline;
  p.status = "running";
  let checked = 0;
  await run(s, p, {
    ...opts,
    concurrency: 1,
    ask: async (role, c: any, signal) => {
      if (role === "reviewer" && c.task.id === ui.id) {
        checked++;
        assert.ok(existsSync(join(root, backend.writes[0])));
        assert.match(c.observation.output, /result 2/);
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", p.tasks.map((x) => x.finding).join(" "));
  assert.equal(checked, 1);
  assert.ok(p.evidence.every((e) => e.observation.ok));
});

test("verification edges allow parallel construction and reject indirect deadlocks", async (t) => {
  const { root, assignments: a } = setup(t, 3);
  const { ready, task } = await import("./delivery/graph.ts");
  const ids = a.map((x) => x.id);
  a[1].depends = [];
  a[0].verifyAfter = [a[1].id];
  a[1].verifyAfter = [a[0].id];
  validate(root, a, ids);
  const tasks = a.map((x) => task(x, x.id, "do", "done"));
  assert.equal(ready(tasks, new Set()).length, 3);
  tasks[0].stage = tasks[1].stage = "verify";
  assert.equal(ready(tasks, new Set()).length, 3);
  a[1].depends = [a[2].id];
  a[2].depends = [a[0].id];
  assert.throws(() => validate(root, a, ids), /Circular verification/);
  a[0].verifyAfter = ["unknown"];
  assert.throws(() => validate(root, a, ids), /Invalid verification/);
});

test("fixed primary failure redirects to an unfinished writer before retry, never edits the command", async (t) => {
  const { s, prepare, assignments, opts, ask } = setup(t, 2);
  assignments[1].depends = [];
  const p = await prepare();
  delete p.baseline;
  p.status = "running";
  const [ui, backend] = p.tasks;
  ui.stage = "verify";
  ui.tools = ["cmd:node"];
  ui.suite = {
    isolated: true,
    check: {
      runtime: "command",
      script: JSON.stringify([
        { argv: ["node", "run.js"], stdout: "ready", exit: 0 },
      ]),
    },
  };
  ui.acceptance!.procedure = sampleProcedure;
  let checks = 0,
    managers = 0,
    extras = 0;
  await run(s, p, {
    ...opts,
    concurrency: 1,
    verify: async (_, check) => {
      if (check.runtime === "command") {
        checks++;
        assert.equal(check.script, ui.suite?.check.script);
        if (!backend.changes?.length)
          return { ok: false, exit: 1, output: "needs backend" };
      }
      if (check.script.includes("extra")) extras++;
      return pass();
    },
    ask: async (role, c: any, signal) => {
      if (c.task?.id === ui.id) {
        if (role === "verifier")
          return {
            runtime: "node",
            script: "console.log('extra')",
            permissions: [],
          };
        if (role === "reviewer" && c.diagnosisOnly)
          return {
            approved: false,
            reason: "Backend not ready",
            failure: "verification",
            correction: "Wait for the backend",
          };
        if (role === "manager") {
          managers++;
          assert.ok(c.primaryFailed && c.task.fixedPrimary);
          return {
            action: "reuse",
            target: backend.id,
            reason: "Wait for the approved writer",
          };
        }
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", p.tasks.map((x) => x.finding).join(" "));
  assert.deepEqual([checks, managers, extras], [2, 1, 1]);
  assert.deepEqual(ui.verifyAfter, [backend.id]);
  assert.deepEqual(ui.depends, []);
});

test("a missing verification library targets just its assignment and the full plan is rechecked", async (t) => {
  const { prepare, assignments, ask } = setup(t, 2);
  const missing = "py:absent_optional_fixture";
  assignments[0].tools = ["python", missing];
  let reviews = 0,
    repairs = 0;
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "planner" && c.repair) {
      repairs++;
      assert.deepEqual(c.repair.ids, ["R-001"]);
      return {
        tasks: [
          {
            ...c.repair.tasks[0],
            tools: ["python"],
            instructions: "Exercise all cases with standard library",
          },
        ],
      };
    }
    if (role === "planReview") {
      assert.deepEqual(c.proposal.tasks[1], assignments[1]);
      if (!reviews++) {
        assert.deepEqual(c.missingLibraries, [{ tool: missing, id: "R-001" }]);
        return {
          approved: false,
          correction: "Use the standard library instead of " + missing,
          reason: "Optional helper unavailable",
        };
      }
      assert.deepEqual(c.missingLibraries, []);
    }
    return ask(role, c, signal);
  });
  assert.deepEqual([reviews, repairs], [2, 1]);
  assert.equal(p.reviewIssue, undefined);
  assert.equal(p.status, "proposed");
  assert.deepEqual(p.tasks[0].tools, ["python"]);
  assert.deepEqual(p.approved, []);
});

test("unchanged failing primary gets a bounded retry without regenerating the unused supplement", async (t) => {
  const { s, prepare, opts, ask } = setup(t, 1);
  const p = await prepare();
  delete p.baseline;
  p.status = "running";
  const ui = p.tasks[0];
  ui.stage = "verify";
  ui.tools = ["cmd:node"];
  ui.suite = {
    isolated: true,
    check: {
      runtime: "command",
      script: JSON.stringify([
        { argv: ["node", "runner.js"], stdout: "ready" },
      ]),
    },
  };
  ui.acceptance!.procedure = sampleProcedure;
  let checks = 0,
    proposals = 0;
  await run(s, p, {
    ...opts,
    verify: async (_, check) => {
      checks++;
      assert.equal(check.runtime, "command");
      return { ok: false, exit: 1, output: "Runner is not ready" };
    },
    ask: async (role, c: any, signal) => {
      if (role === "verifier") {
        proposals++;
        return {
          runtime: "node",
          script: "console.log('later')",
          permissions: [],
        };
      }
      if (role === "reviewer")
        return {
          approved: false,
          reason: "Runner unavailable",
          failure: "verification",
          correction: "Retry",
        };
      if (role === "manager")
        return { action: "retry", reason: "Retry the primary" };
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "blocked");
  assert.match(ui.finding!, /fixed command failed twice/);
  assert.deepEqual([checks, proposals], [2, 1]);
  assert.equal(ui.verdict, undefined);
});

test("a named tool revision preserves other work and can resolve a new scoped finding", async (t) => {
  const { s, id, prepare, assignments, ask, opts } = setup(t, 3);
  assignments[0].tools = ["python", "py:unavailable_test_helper"];
  const original = await prepare();
  assert.ok(original.tasks[0].readiness?.missing.length);
  let reviews = 0,
    repairs = 0;
  const agent: Agent = async (role, c: any, signal) => {
    if (role === "planner") {
      repairs++;
      assert.deepEqual(c.repair.ids, ["R-00" + repairs]);
      return {
        tasks: [
          {
            ...c.repair.tasks[0],
            instructions: "Preserve all examples " + repairs,
            tools: repairs === 1 ? ["python"] : ["node"],
          },
        ],
      };
    }
    if (role === "planReview") {
      reviews++;
      assert.equal(c.proposal.tasks.length, 3);
      assert.deepEqual(c.proposal.tasks[0].tools, ["python"]);
      if (reviews < 3)
        return {
          approved: false,
          affectedTasks: ["R-00" + (reviews + 1)],
          correction: "Confirm the original example " + reviews,
          reason: "More detail required",
        };
    }
    return ask(role, c, signal);
  };
  const updated = await plan(
    s,
    id,
    agent,
    opts.signal,
    noop,
    "Remove py:unavailable_test_helper and use the standard library instead",
  );
  assert.equal(updated.reviewIssue, undefined);
  assert.equal(updated.status, "proposed");
  assert.deepEqual([repairs, reviews], [3, 3]);
  assert.ok(updated.tasks.slice(0, 3).every((x) => x.acceptance));
});

test("compatible original examples share one check with separate retained observations before editing", async (t) => {
  const { s, root, prepare, ask, assignments, opts } = setup(t, 2);
  writeFileSync(join(root, "before.js"), "console.log('old')");
  for (const a of assignments)
    Object.assign(a, { reads: ["before.js"], tools: ["cmd:node"] });
  const p = await prepare(async (role, c: any, signal) => {
    const result = await ask(role, c, signal);
    if (role === "planner") {
      const commands = [{ argv: ["node", "before.js"], stdout: "old\n" }];
      result.browserPlan = {
        suites: [
          {
            tasks: assignments.map((a) => a.id),
            isolated: true,
            before: commands,
            checks: commands,
            permissions: [],
          },
        ],
      };
    }
    if (role === "planReview")
      for (const e of result.examples) {
        if (e.id === "FINAL") continue;
        e.preserve[0].before = {
          action: "Inspect original " + e.id,
          expected: "Before",
        };
        e.procedure = {
          ...sampleProcedure,
          supplement: "",
          originalChecks: ["preserve1"],
        };
      }
    return result;
  });
  assert.equal(p.reviewIssue, undefined);
  p.status = "running";
  const { captureBaselines, priorEvidence, baselineReport } =
    await import("./delivery/baseline.ts");
  let proposals = 0;
  const agent: Agent = async (role, c: any, signal) => {
    if (role === "verifier" && c.originalCases) {
      proposals++;
      assert.deepEqual(
        c.originalCases.map((x: any) => x.id),
        ["R-001.preserve1", "R-002.preserve1"],
      );
      assert.equal(c.sources.length, 1);
      assert.ok(!existsSync(join(root, "R-001.js")));
      return {
        runtime: "node",
        permissions: [],
        script: `const source=require("fs").readFileSync("before.js","utf8");console.log(JSON.stringify({"R-001.preserve1":source,"R-002.preserve1":String(source.length)}))`,
      };
    }
    return ask(role, c, signal);
  };
  const capture = () =>
    captureBaselines(root, p, agent, opts.signal, noop, noop);
  await capture();
  await capture();
  assert.equal(proposals, 1);
  assert.deepEqual(p.baseline!["R-001"].originals, {
    "R-001.preserve1": "console.log('old')",
  });
  assert.match(baselineReport(p).join("\n"), /R-002.preserve1 · 18/);
  const own = priorEvidence(root, p, ["before.js"], "R-002")!;
  assert.deepEqual(own.observed[0].originals, { "R-002.preserve1": "18" });
  assert.equal(own.observed[1].originals, undefined);
  const related = priorEvidence(root, p, ["different.js"], "R-003", ["R-002"])!;
  assert.deepEqual(
    related.observed.map((x) => x.id),
    ["R-002"],
  );
  assert.deepEqual(related.observed[0].originals, { "R-002.preserve1": "18" });
  const commands = {
    ...p,
    baseline: {
      "R-002": {
        ...p.baseline!["R-002"],
        originals: undefined,
        evidence: "Before command exited 0",
      },
    },
  };
  assert.equal(
    priorEvidence(root, commands, ["different.js"], "R-003", ["R-002"])!
      .observed[0].result,
    "Before command exited 0",
  );
  assert.equal(
    priorEvidence(root, commands, ["different.js"], "R-003")!.observed.length,
    0,
  );
  assert.ok(
    priorEvidence(root, p, ["before.js"], "FINAL")!.observed.every(
      (x) => x.originals,
    ),
  );
  assert.equal(p.tasks[0].verdict, undefined);
  assert.equal(p.evidence.length, 0);
});

test("original checks reject incomplete, unauthorized, stale and post-edit-only observations", async (t) => {
  const { root, opts, prepare, assignments } = setup(t, 1);
  writeFileSync(join(root, "a.js"), "original");
  assignments[0].reads = ["a.js"];
  const p = await prepare();
  p.status = "running";
  const x = p.tasks[0],
    b = p.baseline![x.id];
  const { validateProcedure } = await import("./delivery/procedures.ts");
  const { captureBaselines } = await import("./delivery/baseline.ts");
  const check = {
    runtime: "command" as const,
    script: JSON.stringify([{ argv: ["node", "a.js"], stdout: "observed" }]),
  };
  x.tools = ["cmd:node"];
  x.suite = { isolated: true, before: check, check };
  const procedure = { ...sampleProcedure, originalChecks: ["preserve1"] };
  x.acceptance!.preserve[0].before = null;
  assert.throws(() => validateProcedure(procedure, x), /originalChecks/);
  x.acceptance!.preserve[0].before = { action: "original", expected: "before" };
  x.acceptance!.procedure = validateProcedure(procedure, x);
  let proposals = 0;
  const attempt = async (grant: boolean, stale: boolean) => {
    b.status = "pending";
    await captureBaselines(
      root,
      p,
      async () => {
        proposals++;
        return {
          runtime: "node",
          script: "console.log('result')",
          permissions: grant ? ["workspace-write"] : [],
        };
      },
      opts.signal,
      noop,
      noop,
      async (_, step) => {
        if (step.runtime === "node") {
          assert.equal(grant, false);
          if (stale) writeFileSync(join(root, "a.js"), "changed");
          return {
            ok: true,
            exit: 0,
            output: stale ? '{"R-001.preserve1":"wrong"}' : "{}",
          };
        }
        return pass();
      },
    );
    assert.equal(b.originals, undefined);
  };
  await attempt(true, false);
  assert.match(b.originalIssue!, /approved/);
  await attempt(false, false);
  assert.match(b.originalIssue!, /Incomplete/);
  await attempt(false, true);
  assert.match(b.originalIssue!, /changed/);
  assert.equal(proposals, 3);
});

test("preflight catches setup and readiness mistakes without running the proposed application code", async (t) => {
  const { root, opts, prepare } = setup(t, 1);
  const p = await prepare(),
    x = p.tasks[0];
  x.tools = ["cmd:python3", "cmd:node"];
  const { scriptProblem, preflight } =
    await import("./delivery/check-preflight.ts");
  const problem = (script: string) =>
    scriptProblem(root, { runtime: "python", script }, x, opts.signal);
  assert.match(
    (await problem("if True:\n    render()\n    def render(): pass"))!,
    /before its definition/,
  );
  assert.match(
    (await problem('child="from deliberator_asgi import request"'))!,
    /child scripts/,
  );
  assert.equal(
    await problem(
      "from deliberator_asgi import request\nraise Exception('must not run')",
    ),
    undefined,
  );
  assert.match((await problem("if True"))!, /Line 1/);
  const early =
    "assert.equal(await row(p,t).count(),1);\n await row(p,t).getByText(text).waitFor();";
  assert.match((await problem('browser="""' + early + '"""'))!, /readiness/);
  const measure = (script: string) =>
    scriptProblem(
      root,
      { runtime: "node", script },
      x,
      opts.signal,
      "measure-original",
    );
  const original = "async function inspect(){" + early + "}";
  assert.equal(await measure(original), undefined);
  assert.match((await measure(original + "\nif ("))!, /Line|SyntaxError/);
  const program =
    "async function run(){const browser=await chromium.launch({})}";
  const unused = "script=r'" + program + "'";
  assert.match((await problem(unused))!, /unused browser program/);
  assert.equal(await problem(unused + "\nprint(len(script))"), undefined);
  const { scopeProblem } = await import("./delivery/script-scope.ts");
  assert.match(
    scopeProblem(program, (n) => n)!,
    /only defined/,
  );
  assert.equal(
    scopeProblem(program + ";run().catch(fail)", (n) => n),
    undefined,
  );
  assert.equal(
    scopeProblem("run();" + program, (n) => n),
    undefined,
  );
  const repaired = "await row(p,t).first().waitFor();\n" + early;
  assert.equal(await problem('browser="""\n' + repaired + '"""'), undefined);
  for (const prefix of [
    "await other.waitFor();",
    "await row(p,t).waitFor({state:'hidden'});",
    repaired,
  ])
    assert.match(
      (await problem('browser="""\n' + prefix + "\n" + early + '"""'))!,
      /readiness/,
    );
  assert.equal(
    await problem(
      'browser="""await row(p,t).waitFor();\nassert.equal(await row(p,t).count(),1);"""',
    ),
    undefined,
  );
  const script = {
    runtime: "node" as const,
    script: "console.log(",
    permissions: [],
  };
  const fixed = await preflight(
    root,
    x,
    script,
    opts.signal,
    async (role, c: any) => {
      assert.equal(role, "verifier");
      assert.ok(c.preflight);
      assert.equal(c.sources, undefined);
      return { edits: [{ before: "log(", after: "log('ok')" }] };
    },
    p,
  );
  assert.deepEqual(fixed, { ...script, script: "console.log('ok')" });
  await assert.rejects(
    preflight(
      root,
      x,
      script,
      opts.signal,
      async () => ({ edits: [{ before: "log(", after: "log((" }] }),
      p,
    ),
    /SyntaxError/,
  );
});

test("FINAL preparation requires the complete acceptance checklist and cannot grant a verdict", async () => {
  const { finalChecklist, checkFinalSteps } =
    await import("./delivery/agents.ts");
  const sample = { action: "run", expected: "ok" };
  const task = {
    origin: "integration",
    acceptance: {
      id: "FINAL",
      change: sample,
      preserve: [sample, { ...sample, before: null }],
      blueprint: sample,
      sharedCheck: "literal",
      regressions: [sample],
    },
  };
  const keys = finalChecklist({ task, supplementFor: {} })!;
  assert.deepEqual(keys, [
    "change",
    "preserve1",
    "preserve2",
    "sharedCheck",
    "blueprint",
    "regression1",
    "supplement",
  ]);
  const answers = Object.fromEntries(keys.map((k) => [k, "observe " + k]));
  checkFinalSteps(keys, answers);
  delete answers.preserve1;
  assert.throws(() => checkFinalSteps(keys, answers), /every final example/);
  assert.equal(finalChecklist({ task, repairTemplate: {} }), undefined);
  assert.equal(
    finalChecklist({ task: { ...task, origin: "planned" } }),
    undefined,
  );
});

test("preflight repairs a generated supplement before the first primary execution and still requires independent review", async (t) => {
  const { s, prepare, opts, ask } = setup(t, 1);
  const p = await prepare();
  delete p.baseline;
  p.status = "running";
  const x = p.tasks[0];
  x.stage = "verify";
  x.tools = ["cmd:node"];
  x.suite = {
    isolated: true,
    check: {
      runtime: "command",
      script: JSON.stringify([{ argv: ["node", "run.js"], stdout: "ready" }]),
    },
  };
  x.acceptance!.procedure = sampleProcedure;
  const order: string[] = [];
  await run(s, p, {
    ...opts,
    verify: async (_, check) => {
      order.push(check.runtime);
      if (check.runtime === "node" && order.length === 3)
        assert.equal(check.script, "console.log('fixed')");
      return pass();
    },
    ask: async (role, c: any, signal) => {
      if (role === "verifier" && c.task.id === x.id) {
        if (c.preflight) {
          order.push("repair");
          return { edits: [{ before: "log(", after: "log('fixed')" }] };
        }
        return { runtime: "node", permissions: [], script: "console.log(" };
      }
      if (role === "reviewer") order.push("review " + c.task.id);
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", x.finding);
  assert.deepEqual(order.slice(0, 4), [
    "repair",
    "command",
    "node",
    "review R-001",
  ]);
  assert.equal(order.at(-1), "review FINAL");
});

test("first editor receives only its own bounded successful original readings", async (t) => {
  const { root, prepare, assignments } = setup(t, 2);
  const a = assignments[0];
  writeFileSync(join(root, a.writes[0]), "original");
  const p = await prepare();
  const { editorOriginal } = await import("./delivery/baseline.ts");
  const task = p.tasks[0],
    b = p.baseline![task.id];
  b.originals = {
    "R-001.preserve1": "empty while waiting",
    "R-002.preserve1": "unrelated",
  };
  assert.equal(editorOriginal(p, task), undefined);
  b.status = "observed";
  assert.deepEqual(editorOriginal(p, task), {
    preserve1: "empty while waiting",
  });
  b.originals["R-001.preserve1"] = "X".repeat(1601);
  assert.equal(editorOriginal(p, task), undefined);
  b.evidence = "first output";
  assert.deepEqual(editorOriginal(p, task), { observed: "first output" });
  b.status = "unverified";
  assert.equal(editorOriginal(p, task), undefined);
});

test("approved setup and final checkpoints survive delivery and require fresh case coverage", async (t) => {
  const { root, s, prepare, assignments, ask, opts } = setup(t, 1);
  writeFileSync(join(root, "runner.js"), "exports.fixture=()=>42");
  Object.assign(assignments[0], { reads: ["runner.js"], tools: ["node"] });
  let repairs = 0,
    reviewed = false;
  const agent: Agent = async (role, c: any, signal) => {
    if (role === "verifier" && c.preflight) {
      repairs++;
      assert.deepEqual(c.requiredSetup.calls, ["fixture"]);
      assert.match(c.preflight, /Missing required setup/);
      return {
        edits: [
          {
            before: "const value=0",
            after: "const value=require('./runner').fixture()",
          },
        ],
      };
    }
    const result = await ask(role, c, signal);
    if (role === "planReview") {
      result.examples[0].procedure = {
        ...sampleProcedure,
        supplement: "",
        setup: "Use runner.js fixture()",
        setupCalls: ["fixture"],
      };
      result.examples[1].procedure = {
        ...sampleProcedure,
        supplement: "",
        repeatCases: ["R-001"],
        checkpoints: [
          "Wait for commit, inspect state before releasing the response",
        ],
      };
    }
    if (
      role === "verifier" &&
      c.task.id === "R-001" &&
      !c.task.instructions?.startsWith("Before edits")
    ) {
      result.script =
        "const value=0; if(value!==42) throw Error('missing setup');console.log(value);require('./R-001.js')";
    }
    if (role === "reviewer" && c.task.id === "FINAL") {
      reviewed = true;
      assert.equal(c.task.acceptance.linkedCases[1].source, "R-001.preserve1");
      result.coverage.push("held", "new", "original");
    }
    return result;
  };
  const p = await prepare(agent);
  assert.equal(p.reviewIssue, undefined);
  const doc = readFileSync(join(p.dir, "VERIFICATION_PLAN.md"), "utf8");
  assert.match(doc, /Required setup call · fixture/);
  assert.match(doc, /linked2 · R-001.preserve1/);
  assert.match(doc, /checkpoint1 · Wait for commit/);
  p.status = "running";
  await run(s, p, { ...opts, ask: agent });
  assert.equal(repairs, 1);
  assert.ok(reviewed);
  assert.equal(p.status, "complete");
  assert.match(
    p.evidence.find((e) => e.id === "R-001")!.observation.output,
    /42/,
  );
});

test("linked FINAL checks include regressions and blueprint without copying earlier verdicts", async (t) => {
  const { prepare } = setup(t, 1);
  const p = await prepare();
  const [x, last] = p.tasks;
  const { linkFinalCases, exampleKeys } =
    await import("./delivery/acceptance.ts");
  const { validateProcedure } = await import("./delivery/procedures.ts");
  const { finalChecklist, checkFinalSteps } =
    await import("./delivery/agents.ts");
  const a = x.acceptance!;
  a.blueprint = { action: "after reload", expected: "stable" };
  a.regressions = [{ action: "invalid value", expected: "unchanged" }];
  x.verdict = "never copy";
  last.acceptance!.procedure = {
    ...sampleProcedure,
    supplement: "",
    repeatCases: [x.id],
    checkpoints: ["observe during hold", "observe after release"],
  };
  linkFinalCases(p.tasks);
  linkFinalCases(p.tasks);
  assert.equal(last.acceptance!.linkedCases?.length, 4);
  assert.doesNotMatch(JSON.stringify(last.acceptance), /never copy/);
  const keys = finalChecklist({ task: last })!;
  assert.deepEqual(keys, exampleKeys(last.acceptance));
  assert.deepEqual(keys.slice(-6), [
    "checkpoint1",
    "checkpoint2",
    "linked1",
    "linked2",
    "linked3",
    "linked4",
  ]);
  assert.throws(
    () =>
      checkFinalSteps(
        keys,
        Object.fromEntries(keys.slice(0, -1).map((k) => [k, k])),
      ),
    /every final example/,
  );
  const steps = Object.fromEntries(
    keys.map((k) => [
      k,
      k.startsWith("checkpoint")
        ? { trigger: "submit", when: "after commit", observe: "pending" }
        : "inspect",
    ]),
  );
  checkFinalSteps(keys, steps);
  assert.throws(
    () =>
      checkFinalSteps(keys, {
        ...steps,
        checkpoint1: { trigger: "submit", when: "", observe: "pending" },
      }),
    /every final example/,
  );
  assert.throws(
    () =>
      validateProcedure(
        { ...sampleProcedure, supplement: "", checkpoints: ["x"] },
        x,
      ),
    /FINAL/,
  );
  assert.throws(
    () =>
      validateProcedure(
        { ...sampleProcedure, supplement: "", setupCalls: ["unknown"] },
        x,
      ),
    /helper/,
  );
  last.acceptance!.procedure.repeatCases = ["R-999"];
  assert.throws(() => linkFinalCases(p.tasks), /planned prerequisites/);
});

test("setup preflight distinguishes a Python call from a string or comment", async (t) => {
  const { prepare, root, opts } = setup(t, 1);
  const p = await prepare(),
    x = p.tasks[0];
  x.tools = ["python"];
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  const check = (script: string) =>
    scriptProblem(root, { runtime: "python", script }, x, opts.signal, [
      "fixture",
    ]);
  assert.match(
    (await check('# fixture()\nprint("fixture()")'))!,
    /Missing required setup calls: fixture/,
  );
  assert.equal(await check("runner.fixture()"), undefined);
});

test("ASGI dispatch catches raw deadlines and bounds reusable custom callbacks", async (t) => {
  const { root, opts, prepare } = setup(t, 1);
  const x = (await prepare()).tasks[0];
  x.tools = ["python"];
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  const { customAsgi } = await import("./delivery/asgi.ts");
  const raw =
    'import asyncio\nasync def demo():\n event="http.request"\n await asyncio.wait_for(app(scope, receive, send),timeout=10)';
  const direct = raw.replace(
    "asyncio.wait_for(app(scope, receive, send),timeout=10)",
    "handler(scope, receive, send)",
  );
  const inspect = (script: string) =>
    scriptProblem(root, { runtime: "python", script }, x, opts.signal);
  const bound = direct.replace("handler(", "self.app(");
  assert.ok(customAsgi(bound));
  assert.match((await inspect(bound))!, /invoke\(self\.app,scope,receive,send/);
  assert.equal(
    await inspect(bound.replace("self.app(", "invoke(self.app,")),
    undefined,
  );
  assert.ok(customAsgi(direct));
  assert.match((await inspect(direct))!, /invoke\(handler,scope,receive,send/);
  assert.equal(
    await inspect(
      direct.replace(
        "handler(scope, receive, send)",
        "invoke(handler,scope,receive,send,timeout=10)",
      ),
    ),
    undefined,
  );
  assert.equal(
    await inspect(direct.replace("http.request", "other")),
    undefined,
  );
  assert.ok(customAsgi(raw));
  const delayed = raw
    .replace(
      " await asyncio.wait_for",
      " async def receive():\n  await asyncio.sleep(10)\n  return {'type':'http.disconnect'}\n await asyncio.wait_for",
    )
    .replace("app(scope", "self.app(scope");
  assert.match(
    (await inspect(delayed))!,
    /invoke\(self\.app,scope,receive,send/,
  );
  assert.equal(
    await inspect(
      delayed.replace(
        "asyncio.wait_for(self.app(scope, receive, send),timeout=10)",
        "invoke(self.app,scope,receive,send,timeout=10)",
      ),
    ),
    undefined,
  );
  assert.match(
    (await scriptProblem(
      root,
      { runtime: "python", script: raw },
      x,
      opts.signal,
    ))!,
    /invoke/,
  );
  assert.equal(
    await scriptProblem(
      root,
      { runtime: "python", script: raw.replace("http.request", "other") },
      x,
      opts.signal,
    ),
    undefined,
  );
  const script = `import asyncio
from deliberator_asgi import invoke
async def worker(scope,receive,send):
    return await asyncio.to_thread(lambda: 42)
async def stuck(scope,receive,send):
    await asyncio.Event().wait()
async def main():
    for _ in range(5):
        assert await invoke(worker,{},None,None)==42
    try: await invoke(stuck,{},None,None,timeout=.05)
    except asyncio.TimeoutError: pass
    else: raise AssertionError('missing deadline')
    assert len(asyncio.all_tasks())==1
    print('bounded')
asyncio.run(main())`;
  const r = await execute(
    root,
    { runtime: "python", script },
    opts.signal,
    undefined,
    x.tools,
  );
  assert.equal(r.output, "bounded");
});

test("shared preservation is planned before review and reused only on matching post-edit suites", async (t) => {
  const { root, prepare, ask, assignments, opts } = setup(t, 2);
  writeFileSync(join(root, "runner.js"), "console.log('old')");
  for (const a of assignments)
    Object.assign(a, {
      writes: [],
      reads: ["runner.js"],
      tools: ["cmd:node"],
      depends: [],
    });
  const old = { argv: ["node", "runner.js"], stdout: "old\n" };
  const added = { argv: ["node", "runner.js", "more"], stdout: "old\n" };
  let shared = false;
  const p = await prepare(async (role, c: any, signal) => {
    const result = await ask(role, c, signal);
    if (role === "planner") {
      result.journeyTools = ["cmd:node"];
      result.browserPlan = {
        staticEntry: "",
        manualTasks: [],
        mobileTasks: [],
        suites: [
          { tasks: ["R-001"], before: [old], checks: [added], isolated: true },
          {
            tasks: ["R-002", "FINAL"],
            before: [old],
            checks: [old],
            isolated: true,
          },
        ],
      };
    }
    if (role === "planReview")
      shared = c.verificationPlan[0].sharedAfter?.[0].peer === "R-002";
    return result;
  });
  assert.equal(p.reviewIssue, undefined);
  assert.ok(shared);
  assert.match(
    readFileSync(join(p.dir, "VERIFICATION_PLAN.md"), "utf8"),
    /Post-edit preservation/,
  );
  const { suiteRunner } = await import("./delivery/suite-runner.ts");
  const runSuite = suiteRunner(root, opts.signal);
  const { environment } = await import("./delivery/environment.ts");
  const manager = environment(root, opts.signal);
  for (const x of p.tasks) {
    x.approvedPermissions = [];
    x.readiness = await manager.inspect(x.tools!, {
      permissions: x.permissions,
      approvedPermissions: [],
    });
  }
  let calls = 0;
  const exercise = async (x: (typeof p.tasks)[number]) =>
    runSuite(
      x,
      x.suite!.check,
      async () => {
        calls++;
        return pass();
      },
      noop,
    );
  await exercise(p.tasks[1]);
  assert.equal((await exercise(p.tasks[0])).reuse?.commands[0].owner, "R-002");
  assert.equal(calls, 2);
  assert.equal((await exercise(p.tasks[2])).reuse, undefined);
  assert.equal(calls, 3);
});

test("post-edit sharing rejects conflicts, missing FINAL confirmation and dissimilar environments", async (t) => {
  const { prepare } = setup(t, 2);
  const { sharePreservation } = await import("./delivery/browser-plan.ts");
  const { tasks } = await prepare();
  const command = (name: string, stdout = "ok") => ({
    runtime: "command" as const,
    script: JSON.stringify([{ argv: ["node", name], stdout }]),
  });
  for (const x of tasks) {
    x.tools = ["cmd:node"];
    x.suite = { isolated: true, before: command("old"), check: command("old") };
  }
  const first = tasks[0].suite!;
  first.check = command("new");
  tasks[2].suite!.check = command("old", "changed");
  sharePreservation(tasks);
  assert.equal(first.sharedAfter, undefined);
  tasks[2].suite!.check = command("old");
  tasks[1].runnerSettings = [{ setting: "a", path: "runner.js", line: 1 }];
  sharePreservation(tasks);
  assert.equal(first.sharedAfter, undefined);
  delete tasks[1].runnerSettings;
  sharePreservation(tasks);
  sharePreservation(tasks);
  assert.equal(JSON.parse(first.check.script).length, 2);
});

test("read-only dependent reruns a sealed standalone prerequisite before its own checks", async (t) => {
  const { s, root, prepare, assignments, ask, opts } = setup(t, 2);
  assignments[0].tools = ["node"];
  Object.assign(assignments[1], {
    writes: [],
    reads: ["R-001.js"],
    tools: ["node", "cmd:node"],
  });
  const p = await prepare();
  p.status = "running";
  const [owner, consumer] = p.tasks;
  for (const x of [owner, consumer]) {
    x.permissions = ["workspace-write"];
    x.approvedPermissions = ["workspace-write"];
  }
  consumer.suite = {
    isolated: true,
    check: {
      runtime: "command",
      script: JSON.stringify([
        { argv: ["node", "R-001.js"], stdout: "result 1\n" },
      ]),
    },
  };
  const {
    selectReplays,
    standaloneOptions,
    validateProcedure,
    finalComponents,
  } = await import("./delivery/procedures.ts");
  const { exampleShape } = await import("./delivery/agents.ts");
  const allowed = standaloneOptions(p.tasks, consumer);
  assert.deepEqual(allowed, [owner.id]);
  const shape = exampleShape(
    [owner.id, consumer.id],
    [],
    [owner.id, consumer.id, "FINAL"],
    { [consumer.id]: allowed },
  );
  assert.deepEqual(
    (shape.examples.properties as any)[consumer.id].properties.procedure
      .properties.repeatCases.items.enum,
    allowed,
  );
  assert.equal(
    (shape.examples.properties as any)[consumer.id].properties.procedure
      .properties.repeatCases.maxItems,
    1,
  );
  const replayOnly = {
    ...sampleProcedure,
    supplement: "",
    repeatCases: [owner.id],
  };
  assert.deepEqual(validateProcedure(replayOnly, consumer).repeatCases, [
    owner.id,
  ]);
  assert.throws(
    () => validateProcedure(replayOnly, { ...consumer, depends: [] }),
    /direct prerequisites/,
  );
  consumer.acceptance!.procedure = validateProcedure(
    { ...sampleProcedure, repeatCases: [owner.id] },
    consumer,
  );
  selectReplays(p.tasks);
  assert.deepEqual(consumer.acceptance!.procedure.replayScripts, [owner.id]);
  assert.deepEqual(
    standaloneOptions(p.tasks, { ...consumer, writes: ["other.js"] }),
    [],
  );
  assert.deepEqual(
    standaloneOptions(p.tasks, { ...consumer, tools: ["cmd:node"] }),
    [],
  );
  assert.deepEqual(
    standaloneOptions(p.tasks, { ...consumer, depends: [] }),
    [],
  );
  let count = 0,
    reviewed = false;
  await run(s, p, {
    ...opts,
    verify: async (_, c) => {
      if (c.script.includes("owner-check"))
        return { ok: true, exit: 0, output: "observed-" + ++count };
      return pass();
    },
    ask: async (role, c: any, signal) => {
      const response = await ask(role, c, signal);
      if (role === "verifier" && c.task.id === owner.id)
        response.script = "console.log('owner-check')";
      if (c.task?.id === consumer.id) {
        if (role === "verifier") {
          assert.equal(c.freshComponents[0].id, owner.id);
          assert.deepEqual(c.prerequisiteReview, {
            primaryCommands: "controller",
            freshScript: owner.id,
            candidateOwners: [],
          });
          response.script = "console.log('distinct')";
        }
        if (role === "reviewer") {
          assert.match(c.observation.output, /observed-2/);
          assert.doesNotMatch(c.observation.output, /observed-1/);
          if (!c.replaySources)
            return {
              approved: false,
              failure: "evidence",
              reason: "Need the actual prerequisite assertion",
              expandOnRejection: [owner.id],
              missingChecks: [
                {
                  key: "change",
                  observe: "Inspect the replayed setup and assertion",
                },
              ],
            };
          assert.deepEqual(c.replaySources, [
            {
              id: owner.id,
              digest: c.freshComponents[0].digest,
              script: "console.log('owner-check')",
            },
          ]);
          reviewed = true;
        }
      }
      return response;
    },
  });
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-6)));
  assert.equal(count, 2);
  assert.ok(reviewed);
  assert.equal(finalComponents(root, p, consumer).length, 1);
  owner.check!.script += " ";
  assert.equal(finalComponents(root, p, consumer).length, 0);
});
test("FINAL reruns an approved local component independently without regenerating or copying its evidence", async (t) => {
  const { s, root, prepare, ask, opts, assignments } = setup(t, 1);
  assignments[0].tools = ["node"];
  const p = await prepare();
  p.status = "running";
  const { hash } = await import("./delivery/workspace.ts");
  p.inventoryHash = hash(readFileSync(join(p.dir, "REPOSITORY.json")));
  const [x, last] = p.tasks;
  last.tools = ["cmd:node", "node"];
  last.suite = {
    isolated: true,
    check: {
      runtime: "command",
      script: JSON.stringify([
        { argv: ["node", "R-001.js"], stdout: "result 1\n" },
      ]),
    },
  };
  last.acceptance!.procedure = {
    ...sampleProcedure,
    repeatCases: [x.id],
    replayScripts: [x.id],
  };
  const { linkFinalCases } = await import("./delivery/acceptance.ts");
  linkFinalCases(p.tasks);
  let requested = false;
  let backend = 0,
    reviewed = false,
    offered = false;
  await run(s, p, {
    ...opts,
    verify: async (_, c) => {
      if (c.runtime === "command") return pass();
      if (c.script.includes("component"))
        return { ok: true, exit: 0, output: "fresh-" + ++backend };
      return { ok: true, exit: 0, output: "extra" };
    },
    ask: async (role, c: any, signal) => {
      const r = await ask(role, c, signal);
      if (role === "verifier") {
        if (c.task.id === x.id) r.script = "console.log('component')";
        else {
          offered = c.freshInventory && c.freshComponents?.[0]?.id === x.id;
          r.script = "console.log('extra')";
        }
      }
      if (role === "reviewer" && c.task.id === "FINAL") {
        if (!requested) {
          requested = true;
          assert.equal(c.replaySources, undefined);
          return {
            approved: false,
            failure: "evidence",
            reason: "Inspect omitted replay assertions",
            expandOnRejection: [x.id],
            missingChecks: [
              { key: "change", observe: "Inspect the fresh replay assertion" },
            ],
          };
        }
        assert.deepEqual(c.replaySources, [
          {
            id: x.id,
            digest: hash("console.log('component')"),
            script: "console.log('component')",
          },
        ]);
        reviewed =
          c.observation.output.includes("Fresh controller inventory") &&
          c.observation.output.includes("fresh-2") &&
          !c.observation.output.includes("fresh-1");
        r.coverage.push("fresh-2", "fresh-2");
      }
      return r;
    },
  });
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-6)));
  assert.ok(offered);
  assert.ok(reviewed);
  assert.equal(backend, 2);
  assert.equal(p.evidence.at(-1)?.components?.[0].id, x.id);
  assert.equal(last.approvedSupplement, undefined);
  const { finalComponents } = await import("./delivery/procedures.ts");
  assert.equal(finalComponents(root, p, last).length, 1);
  // Short plans can contain multiple separate, substantial scripts too.
  const copy = structuredClone(p);
  const final = copy.tasks.at(-1)!;
  const { sealComponent, replayLimits } =
    await import("./delivery/procedures.ts");
  const sources = [1, 2, 3].map((n) => ({
    ...structuredClone(x),
    id: "R-00" + n,
    check: {
      ...x.check!,
      script: "//" + "x".repeat(12500) + "\n" + x.check!.script,
    },
  }));
  copy.tasks = [...sources, final];
  const ids = sources.map((s) => s.id);
  final.depends = ids;
  const contract = final.acceptance!.procedure!;
  contract.repeatCases = ids;
  contract.replayScripts = ids;
  const evidence = p.evidence.find((e) => e.id === x.id)!;
  copy.evidence = sources.map((s) => ({
    ...structuredClone(evidence),
    id: s.id,
    check: structuredClone(s.check),
  }));
  for (const s of sources) sealComponent(copy, s);
  assert.deepEqual(
    finalComponents(root, copy, final).map((c) => c.id),
    ids,
  );
  sources[2].check.script += " ";
  assert.equal(finalComponents(root, copy, final).length, 2);
  contract.replayScripts = Array(replayLimits.maxMatrices + 1).fill(x.id);
  assert.deepEqual(finalComponents(root, copy, final), []);
  // If the first script stops qualifying after approval, a later one must
  // move into the generated sequence too, even if it is still current.
  const proc = last.acceptance!.procedure!;
  proc.repeatCases = ["R-000", x.id];
  proc.replayScripts = ["R-000", x.id];
  assert.deepEqual(finalComponents(root, p, last), []);
  proc.repeatCases = [x.id];
  proc.replayScripts = [x.id];
  assert.equal(finalComponents(root, p, last).length, 1);
  const original = x.check!.script;
  x.check!.script += " ";
  assert.equal(finalComponents(root, p, last).length, 0);
  x.check!.script = original;
  last.tools = ["cmd:node"];
  assert.equal(finalComponents(root, p, last).length, 0);
  last.tools.push("node");
  writeFileSync(join(root, x.writes[0]), "changed");
  assert.equal(finalComponents(root, p, last).length, 0);
});

test("failed fresh FINAL component cannot pass using earlier evidence or run a dependent supplement", async (t) => {
  const { s, prepare, ask, opts, assignments } = setup(t, 1);
  assignments[0].tools = ["node"];
  const p = await prepare();
  p.status = "running";
  const [x, last] = p.tasks;
  last.tools = ["cmd:node", "node"];
  last.suite = {
    isolated: true,
    check: {
      runtime: "command",
      script: JSON.stringify([
        { argv: ["node", "R-001.js"], stdout: "result 1\n" },
      ]),
    },
  };
  const { validateProcedure } = await import("./delivery/procedures.ts");
  assert.throws(
    () =>
      validateProcedure({ ...sampleProcedure, replayScripts: [x.id] }, last),
    /subset/,
  );
  last.acceptance!.procedure = validateProcedure(
    { ...sampleProcedure, repeatCases: [x.id], replayScripts: [x.id] },
    last,
  );
  const { linkFinalCases } = await import("./delivery/acceptance.ts");
  linkFinalCases(p.tasks);
  let times = 0,
    extra = false;
  await run(s, p, {
    ...opts,
    pause: () => times >= 2,
    verify: async (_, c) => {
      if (c.runtime === "command") return pass();
      if (c.script.includes("component")) {
        if (++times === 1) return pass();
        return { ok: false, exit: 1, output: "component assertion failed" };
      }
      extra = true;
      return pass();
    },
    ask: async (role, c: any, signal) => {
      const r = await ask(role, c, signal);
      if (role === "verifier")
        r.script =
          c.task.id === x.id
            ? "console.log('component')"
            : "console.log('extra')";
      return r;
    },
  });
  assert.equal(times, 2);
  assert.equal(extra, false);
  assert.notEqual(p.status, "complete");
  assert.equal(p.evidence.at(-1)?.components?.[0].executed, true);
  assert.match(
    p.evidence.at(-1)!.observation.output,
    /component assertion failed/,
  );
  assert.equal(p.evidence.at(-1)?.observation.ok, false);
});

test("independent cases use fresh temporary data and retry only matching successful siblings", async (t) => {
  const { root, opts, prepare } = setup(t, 1);
  const { packCases, splitCases, isolatedRunner } =
    await import("./delivery/isolated.ts");
  const { preflight } = await import("./delivery/check-preflight.ts");
  const { execute, environment } = await import("./delivery/environment.ts");
  const p = await prepare();
  const { access } = await environment(root, opts.signal).inspect(["node"], {
    permissions: ["workspace-write"],
    approvedPermissions: ["workspace-write"],
  });
  const shared = {
    runtime: "node" as const,
    permissions: ["workspace-write" as const],
    script: `const fs=require('node:fs');const file=process.env.TMPDIR+'/db';fs.writeFileSync(file,'empty',{flag:'wx'});`,
  };
  const rows = [
    { id: "first", body: "const result=1; console.log(result)" },
    {
      id: "second",
      body: "const result=2; console.log(result);process.exit(1)",
    },
  ];
  const script = packCases(shared, rows);
  assert.throws(
    () =>
      splitCases({
        ...script,
        script: script.script.replace("CASE__ first", "CASE__ other"),
      }),
    /rename/,
  );
  assert.throws(
    () => packCases(shared, rows, ["first", "missing"]),
    /exact ID/,
  );
  await preflight(
    root,
    p.tasks[0],
    script,
    opts.signal,
    async () => assert.fail("individually valid declarations"),
    p,
  );
  const run = isolatedRunner();
  let calls = 0;
  const exec = (c: import("./delivery/workspace.ts").Check) => {
    calls++;
    return execute(root, c, opts.signal, access, ["node"]);
  };
  const failed = await run(script, exec, opts.signal, "same");
  assert.equal(failed.ok, false);
  assert.equal(failed.exit, 1, failed.output);
  const repaired = {
    ...script,
    script: script.script.replace("process.exit(1)", ""),
  };
  const result = await run(repaired, exec, opts.signal, "same");
  assert.equal(result.ok, true, result.output);
  assert.match(result.output, /retained/);
  assert.equal(calls, 3);
  const final = await run(repaired, exec, opts.signal);
  assert.equal(final.ok, true, final.output);
  assert.equal(calls, 5);
  let count = 0;
  const simulate = async (c: import("./delivery/workspace.ts").Check) => {
    count++;
    return {
      ok: !c.script.includes("exit"),
      exit: c.script.includes("exit") ? 1 : 0,
      output: "value",
    };
  };
  await run(script, simulate, opts.signal, "old");
  await run(script, simulate, opts.signal, "new");
  await run(
    { ...repaired, script: "// changed setup\n" + repaired.script },
    simulate,
    opts.signal,
    "new",
  );
  assert.equal(count, 6);
});

test("original cases persist real successes, discard failed output and request only missing IDs", async (t) => {
  const { root, opts, prepare, assignments } = setup(t, 1);
  writeFileSync(join(root, "a.js"), "original");
  assignments[0].reads = ["a.js"];
  const p = await prepare();
  p.status = "running";
  const x = p.tasks[0],
    b = p.baseline![x.id];
  const { packCases } = await import("./delivery/isolated.ts");
  const { captureBaselines } = await import("./delivery/baseline.ts");
  const check = {
    runtime: "command" as const,
    script: JSON.stringify([{ argv: ["node", "a.js"], stdout: "observed" }]),
  };
  x.tools = ["cmd:node"];
  x.suite = { isolated: true, before: check, check };
  x.acceptance!.preserve = ["a", "b"].map((action) => ({
    action,
    expected: "keep",
    before: { action, expected: "before" },
  }));
  x.acceptance!.procedure = {
    ...sampleProcedure,
    originalChecks: ["preserve1", "preserve2"],
  };
  const requests: string[][] = [];
  const first = x.id + ".preserve1",
    second = x.id + ".preserve2";
  const agent: Agent = async (_role, data: any) => {
    const ids = data.originalCases.map((c: any) => c.id);
    requests.push(ids);
    if (requests.length === 2)
      assert.deepEqual(b.originals, { [first]: "real" });
    return packCases(
      { runtime: "node", script: "" },
      ids.map((id: string) => ({
        id,
        body: "console.log(" + JSON.stringify(id) + ")",
      })),
    );
  };
  await captureBaselines(
    root,
    p,
    agent,
    opts.signal,
    noop,
    noop,
    async (_, step) => {
      if (step.runtime === "command") return pass();
      const id = step.script.includes(first) ? first : second;
      const ok = id === first || requests.length > 1;
      return {
        ok,
        exit: ok ? 0 : 1,
        output: JSON.stringify({ [id]: ok ? "real" : "invalid" }),
      };
    },
  );
  assert.deepEqual(requests, [[first, second], [second]]);
  assert.deepEqual(b.originals, { [first]: "real", [second]: "real" });
  assert.equal(b.originalIssue, undefined);
  assert.equal(x.verdict, undefined);
});

test("planning separates FINAL fields, catches conflicting results and selects only eligible linked scripts", async (t) => {
  const { prepare } = setup(t, 2);
  const { acceptanceSchema } = await import("./delivery/agents.ts");
  const { validateAssignments } = await import("./delivery/browser-plan.ts");
  const { selectReplays } = await import("./delivery/procedures.ts");
  const { tasks } = await prepare();
  const [a, b, f] = tasks;
  const [planned, final] = (acceptanceSchema([a.id, b.id]) as any).items.anyOf;
  assert.deepEqual(planned.properties.id.enum, [a.id, b.id]);
  assert.equal(planned.properties.procedure.properties.checkpoints, undefined);
  assert.equal(final.properties.procedure.properties.originalChecks, undefined);
  const suite = (stdout: string) => ({
    isolated: true,
    check: {
      runtime: "command" as const,
      script: JSON.stringify([{ argv: ["node", "app.js"], stdout }]),
    },
  });
  for (const task of tasks) {
    task.tools = ["cmd:node"];
    task.permissions = ["workspace-write"];
    task.suite = suite("ok");
    task.acceptance!.procedure = { ...sampleProcedure, supplement: "observe" };
  }
  b.suite = suite("different");
  assert.throws(() => validateAssignments(tasks), /R-001 and R-002/);
  b.suite = suite("ok");
  validateAssignments(tasks);
  b.permissions!.push("external-network");
  f.acceptance!.procedure!.repeatCases = [a.id, b.id];
  selectReplays(tasks);
  assert.deepEqual(f.acceptance!.procedure!.replayScripts, [a.id]);
  assert.equal(
    f.approvedPermissions?.includes("workspace-write") ?? false,
    false,
  );
});

test("repair within delivery retains a passing case and still requires independent review", async (t) => {
  const { s, prepare, assignments, opts, ask, root } = setup(t, 1);
  const { packCases } = await import("./delivery/isolated.ts");
  writeFileSync(join(root, "runner.js"), "console.log('normal')");
  Object.assign(assignments[0], {
    writes: [],
    reads: ["runner.js"],
    tools: ["cmd:node"],
  });
  const p = await prepare();
  delete p.baseline;
  p.status = "running";
  for (const x of p.tasks) {
    x.tools = ["cmd:node"];
    x.suite = {
      isolated: true,
      check: {
        runtime: "command",
        script: JSON.stringify([
          { argv: ["node", "runner.js"], stdout: "normal\n" },
        ]),
      },
    };
  }
  const first = p.tasks[0];
  first.permissions = ["workspace-write"];
  first.approvedPermissions = ["workspace-write"];
  first.acceptance!.procedure = sampleProcedure;
  let proposals = 0,
    reviews = 0;
  const bad = "require('missing_local_fixture_module')";
  await run(s, p, {
    ...opts,
    ask: async (role, c: any, signal) => {
      if (role === "verifier" && c.task.id === first.id) {
        if (!proposals++) {
          assert.equal(c.isolateScenarios, true);
          return packCases({ runtime: "node", permissions: [], script: "" }, [
            { id: "working", body: "console.log('original reading')" },
            { id: "broken", body: bad },
          ]);
        }
        assert.deepEqual(c.repairTemplate.caseIds, ["working", "broken"]);
        return { edits: [{ before: bad, after: "require('./runner.js')" }] };
      }
      if (role === "reviewer" && c.task.id === first.id) {
        reviews++;
        assert.match(
          c.observation.output,
          /working .*retained[\s\S]*original reading[\s\S]*broken[\s\S]*normal/,
        );
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", first.finding);
  assert.deepEqual([proposals, reviews], [2, 1]);
});

test("compact reports preserve repeated label order and distinguish changed actual values", async () => {
  const { compareReadings, liveComparisons } =
    await import("./delivery/check-library.ts");
  const line = (n: number) =>
    "@@deliberator.compare " + JSON.stringify(["same label", n, n]);
  const lines = Array.from({ length: 500 }, (_, i) => line(i % 2));
  const result = compareReadings({
    ok: true,
    exit: 0,
    output: lines.join("\n"),
  });
  assert.equal(result.comparisonsChecked, 500);
  assert.equal(liveComparisons(result)?.length, 500);
  assert.match(
    result.output,
    /^#1 .*actual 0 = expected\n#2 .*actual 1 = expected\n= #1\n= #2/,
  );
  assert.equal(result.output.split("\n").length, 500);
});

test("large repeated comparisons retain each label, independent mismatches and bounded output", async (t) => {
  const { root, opts } = setup(t, 1);
  const read = (tail: string) =>
    execute(
      root,
      {
        runtime: "node",
        script:
          "const {compare}=globalThis.deliberatorChecks;const state='a'.repeat(1200); for(let i=0;i<40;i++)compare('row '+i,state,state.slice());" +
          tail,
      },
      opts.signal,
      undefined,
      ["node"],
    );
  const ok = await read("");
  assert.ok(ok.ok);
  assert.equal(ok.comparisonsChecked, 40);
  assert.match(ok.output, /row 39.*same as comparison 1/);
  assert.ok(ok.output.length < 5000);
  const changed = await read("compare('last',state,'different')");
  assert.equal(changed.ok, false);
  assert.match(changed.output, /last.*!= expected/);
  const clipped = await read("console.log('b'.repeat(80000))");
  assert.equal(clipped.ok, false);
  assert.equal(clipped.captureExceeded, true);
  assert.match(clipped.output, /capture limit/);
});

test("runner compares Python and Node readings independently and fails closed on empty, unsafe or mismatching data", async (t) => {
  const { root, opts } = setup(t, 1);
  const { compareReadings } = await import("./delivery/check-library.ts");
  const invalid = await execute(
    root,
    {
      runtime: "node",
      script:
        "globalThis.deliberatorChecks.compare('missing await',Promise.resolve(2),{})",
    },
    opts.signal,
    undefined,
    ["node"],
  );
  assert.equal(invalid.ok, false);
  for (const runtime of ["python", "node"] as const) {
    const start =
      runtime === "python"
        ? "from deliberator_checks import compare, until\nx=until(lambda: 2,lambda n:n>1)\n"
        : "const {compare,until}=globalThis.deliberatorChecks; (async()=>{const x=await until(()=>2,n=>n>1);";
    const end = runtime === "python" ? "" : "})()";
    const check = async (expr: string) =>
      execute(
        root,
        { runtime, script: start + expr + end },
        opts.signal,
        undefined,
        [runtime],
      );
    const ok = await check('compare("books", {"n":x}, {"n":2})');
    assert.equal(ok.ok, true, ok.output);
    assert.equal(ok.comparisonsChecked, 1);
    assert.match(ok.output, /actual .* = expected/);
    const mismatch = await check('compare("books",x,3)');
    assert.equal(mismatch.ok, false);
    assert.match(mismatch.output, /actual 2 != expected 3/);
    assert.equal(
      (
        await check(
          runtime === "python" ? "print('passed')" : "console.log('passed')",
        )
      ).ok,
      false,
    );
  }
  for (const output of [
    "@@deliberator.compare bad",
    '@@deliberator.compare ["x",9007199254740993,9007199254740992]',
    '@@deliberator.compare ["x",1,2]\n@@deliberator.compare ["y",1,1]',
  ])
    assert.equal(compareReadings({ output, exit: 0, ok: true }).ok, false);
});

async function localReviewFixture(t: TestContext) {
  const ctx = setup(t, 1);
  writeFileSync(
    join(ctx.root, "fixture.js"),
    "//" + "x".repeat(4000) + "\nconsole.log('ok')",
  );
  Object.assign(ctx.assignments[0], {
    writes: [],
    reads: ["fixture.js"],
    tools: ["cmd:node"],
  });
  const p = await ctx.prepare();
  delete p.baseline;
  p.status = "running";
  const x = p.tasks[0];
  x.stage = "verify";
  x.permissions = ["workspace-write"];
  x.approvedPermissions = ["workspace-write"];
  x.suite = {
    isolated: true,
    check: {
      runtime: "command",
      script: JSON.stringify([
        { argv: ["node", "fixture.js"], stdout: "ok\n" },
      ]),
    },
  };
  x.acceptance!.procedure = sampleProcedure;
  return { ...ctx, p, x };
}
test("a local checked review goes to Luna and uncertainty restores full Astra review before acceptance", async (t) => {
  const { s, p, x, opts, ask } = await localReviewFixture(t);
  const { profile } = await import("./routing.ts");
  const { handoff } = await import("./delivery/agents.ts");
  const { localFirst } = await import("./delivery/review-scope.ts");
  const models: string[] = [];
  await run(s, p, {
    ...opts,
    ask: async (role, c: any, signal) => {
      if (role === "verifier" && c.task.id === x.id)
        return {
          runtime: "node",
          script:
            "globalThis.deliberatorChecks.compare('size',require('fs').statSync('fixture.js').size>4000,true)",
        };
      if (role === "reviewer") {
        models.push(profile(role, JSON.stringify(handoff(c))).model);
        if (c.task.id === x.id) {
          assert.ok(c.sources[0].content.length > 4000);
          assert.equal(c.observation.comparisonsChecked, 1);
          if (models.length === 1) {
            assert.equal(c.localFirst, true);
            for (const extra of [
              { specialistReview: true },
              { title: "Update payments" },
              { notes: ["Check credentials"] },
              { services: [{}] },
            ])
              assert.equal(localFirst(x, { ...c.task, ...extra }), false);
            return {
              approved: true,
              uncertain: true,
              reason: "Unsure",
              coverage: ["a", "b"],
            };
          }
          assert.equal(c.specialistReview, true);
        }
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", x.finding);
  assert.deepEqual(models, ["gpt-6-luna", "gpt-6.3-astra", "gpt-6.3-astra"]);
});

for (const kind of ["supplemental", "standalone"])
  test(
    "specialist sees corrected " +
      kind +
      " evidence without resending reviewed files and can restore all sources",
    async (t) => {
      const { s, p, x, opts, ask } = await localReviewFixture(t);
      if (kind === "standalone") {
        delete x.suite;
        x.tools = ["node"];
      }
      x.specialistReview = true;
      const sizes: number[] = [];
      let writes = 0;
      await run(s, p, {
        ...opts,
        ask: async (role, c: any, signal) => {
          if (role === "verifier" && c.task.id === x.id) {
            if (!writes++)
              return { runtime: "node", script: "console.log('first')" };
            if (kind === "standalone" && !c.repairTemplate)
              return { runtime: "node", script: "console.log('second')" };
            return { edits: [{ before: "'first'", after: "'second'" }] };
          }
          if (role === "reviewer" && c.task.id === x.id) {
            sizes.push(c.sources.length);
            if (sizes.length === 1)
              return {
                approved: false,
                sourceComplete: true,
                reason: "Missing additional reading",
                failure: "evidence",
                correction: "Add another observation",
                missingChecks: [
                  { key: "change", observe: "Show the second value" },
                ],
              };
            if (sizes.length === 2) {
              assert.deepEqual(c.priorSourceReview.unchanged, ["fixture.js"]);
              assert.match(c.observation.output, /second/);
              return {
                approved: false,
                uncertain: true,
                reason: "Show the full file",
                failure: "unclear",
              };
            }
            assert.equal(c.priorSourceReview, undefined);
          }
          return ask(role, c, signal);
        },
      });
      assert.equal(p.status, "complete", x.finding);
      assert.deepEqual(sizes, [1, 0, 1]);
      assert.equal(writes, 2);
    },
  );

test("approved setup can be referenced without copying a previous case or result, and stale references fail", async (t) => {
  const { s, p, x, opts, ask, root } = await localReviewFixture(t);
  const { packCases } = await import("./delivery/isolated.ts");
  const { procedureHints, expandSetup } =
    await import("./delivery/procedures.ts");
  const f = p.tasks.at(-1)!;
  f.tools = x.tools;
  f.permissions = x.permissions;
  f.approvedPermissions = x.approvedPermissions;
  f.suite = structuredClone(x.suite);
  f.acceptance!.procedure = { ...sampleProcedure };
  const prelude =
    "const read=()=>require('fs').statSync('fixture.js').size;\n//" +
    "a".repeat(340);
  let token = "";
  await run(s, p, {
    ...opts,
    ask: async (role, c: any, signal) => {
      if (role === "verifier") {
        if (c.task.id === x.id)
          return packCases({ runtime: "node", script: prelude }, [
            { id: "first", body: "console.log('earlier',read())" },
          ]);
        const hint = c.procedureHints[0];
        assert.equal(hint.setup, prelude);
        token = hint.setupRef;
        return packCases({ runtime: "node", script: token }, [
          { id: "final", body: "console.log('fresh',read())" },
        ]);
      }
      if (role === "reviewer" && c.task.id === "FINAL") {
        assert.ok(c.supplement.script.includes(prelude));
        assert.doesNotMatch(c.supplement.script, /earlier|DELIBERATOR_SETUP/);
        assert.match(c.observation.output, /fresh 40/);
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", f.finding);
  assert.ok(token);
  const reference = packCases({ runtime: "node", script: token }, [
    { id: "next", body: "console.log(read())" },
  ]);
  assert.ok(
    expandSetup(reference, procedureHints(root, p, f)).script.includes(prelude),
  );
  writeFileSync(join(root, "fixture.js"), "changed");
  assert.throws(
    () => expandSetup(reference, procedureHints(root, p, f)),
    /current offered/,
  );
});

test("command proof shrinks exact matches only, preserving provenance and late supplemental failures", async () => {
  const { handoff } = await import("./delivery/agents.ts");
  const argv = ["node", "app.js"],
    stdout = "example ".repeat(120) + "\n";
  const input = {
    task: { id: "R-002" },
    script: { runtime: "command", script: JSON.stringify([{ argv, stdout }]) },
    observation: {
      ok: true,
      exit: 0,
      reuse: { commands: [{ index: 0, owner: "R-001" }] },
      output:
        "Shared observation from R-001\nRan " +
        JSON.stringify(argv) +
        " · exit 0\nObserved output · " +
        JSON.stringify(stdout) +
        "\nExpected output · " +
        JSON.stringify(stdout) +
        "\nSupplemental observations:\nlate observation",
    },
  };
  const result = handoff(input);
  assert.match(
    result.observation.output,
    /matched all 1 commands[\s\S]*late observation/,
  );
  assert.deepEqual(result.observation.reuse, input.observation.reuse);
  assert.deepEqual(result.script, input.script);
  assert.match(input.observation.output, /Observed output/);
  for (const output of [
    input.observation.output.replace("example", "bad"),
    input.observation.output.replace("R-001", "R-003"),
    input.observation.output.replace("exit 0", "exit 1"),
  ])
    assert.equal(
      handoff({ ...input, observation: { ...input.observation, output } })
        .observation.output,
      output,
    );
});

test("focused source review invalidates on changed evidence, approvals, acceptance, notes and sensitive work", async (t) => {
  const { p, x, root, opts } = await localReviewFixture(t);
  const { sourceKey, focusedSources } =
    await import("./delivery/review-scope.ts");
  const { environment } = await import("./delivery/environment.ts");
  x.readiness = await environment(root, opts.signal).inspect(x.tools!, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  x.check = x.suite!.check;
  x.supplement = { runtime: "node", script: "console.log('new')" };
  x.snapshot = "same";
  x.observation = await pass();
  x.verificationIssue = "evidence";
  const key = sourceKey(p, x, "same", {});
  assert.ok(key);
  const previous = {
    id: x.id,
    revision: x.revision,
    snapshot: x.snapshot,
    time: "before",
    observation: await pass(),
    check: x.check,
    supplement: { ...x.supplement, script: "console.log('old')" },
    review: "Source checked",
    diagnosis: "missing row",
    missingChecks: [{ key: "change", observe: "show row" }],
    sourceReviewKey: key,
    coverageGap: true,
  };
  const files = [
    { path: "helper.js", content: "x".repeat(3000) },
    { path: "product.js", content: "changed" },
  ];
  assert.deepEqual(
    focusedSources(previous, key, { ...x, writes: ["product.js"] }, files)
      ?.sources,
    [files[1]],
  );
  assert.equal(
    focusedSources({ ...previous, snapshot: "prior" }, key, x, files),
    undefined,
  );
  assert.equal(
    focusedSources({ ...previous, missingChecks: [] }, key, x, files),
    undefined,
  );
  assert.notEqual(sourceKey(p, x, "changed", {}), key);
  assert.notEqual(
    sourceKey(p, x, "same", { linkedEvidence: ["different"] }),
    key,
  );
  assert.notEqual(
    sourceKey(p, { ...x, approvedPermissions: [] }, "same", {}),
    key,
  );
  assert.notEqual(
    sourceKey(
      p,
      { ...x, acceptance: { ...x.acceptance!, preserve: [] } },
      "same",
      {},
    ),
    key,
  );
  assert.equal(
    sourceKey(p, x, "same", { notes: ["authentication"] }),
    undefined,
  );
  assert.equal(
    sourceKey(p, { ...x, origin: "integration" }, "same", {}),
    undefined,
  );
});

test("linked review carries the successful earlier matrix and its follow-up, invalidating stale records", async (t) => {
  const { s, root, prepare, opts, ask } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  const matrix = "before\n" + "x".repeat(6800) + "\nlast conflict checked";
  let checks = 0,
    reviews = 0;
  await run(s, p, {
    ...opts,
    verify: async () => ({
      ok: true,
      exit: 0,
      output: [matrix, "login snapshots", "fresh FINAL"][checks++],
    }),
    ask: async (role, input: any, signal) => {
      if (role === "verifier" && input.task.id === "R-001" && reviews)
        return { runtime: "node", script: "console.log(123)" };
      if (role === "reviewer" && input.task.id === "R-001") {
        if (!reviews++)
          return {
            approved: false,
            reason: "missing snapshots",
            failure: "evidence",
            correction: "add login snapshots",
            missingChecks: [{ key: "change", observe: "login snapshots" }],
          };
        assert.equal(input.task.partialEvidence.output, matrix);
        assert.equal(input.observation.output, "login snapshots");
      }
      if (role === "reviewer" && input.task.id === "FINAL") {
        assert.equal(input.observation.output, "fresh FINAL");
        assert.match(
          input.task.linkedEvidence[0].output,
          /last conflict checked[\s\S]*login snapshots/,
        );
      }
      return ask(role, input, signal);
    },
  });
  assert.equal(
    p.status,
    "complete",
    JSON.stringify(p.events.slice(-7)).slice(-1300),
  );
  const { linkedEvidence } = await import("./delivery/evidence.ts");
  const copy = JSON.parse(JSON.stringify(p));
  const final = copy.tasks.at(-1);
  assert.equal(copy.evidence[1].supporting.length, 1);
  const linked = linkedEvidence(root, copy, final, "R-001")?.[0];
  assert.ok(linked && "output" in linked && linked.output.includes(matrix));
  copy.evidence[0].observation.output = "edited";
  assert.equal(linkedEvidence(root, copy, final), undefined);
  assert.equal(checks, 3);
});

test("case shape requires a first case or all named originals, and escalates only a failed Luna repair", async () => {
  const { assembleCases, caseFields } = await import("./delivery/agents.ts");
  const { profile } = await import("./routing.ts");
  assert.deepEqual((caseFields(["a", "b"]) as any).originalBodies.required, [
    "a",
    "b",
  ]);
  assert.ok(caseFields().firstCase);
  const draft = {
    runtime: "python" as const,
    permissions: [],
    sharedSetup: "x=1",
    firstCase: { id: "a", body: "" },
    otherCases: [],
  };
  const roles: string[] = [];
  const check = await assembleCases(
    draft,
    undefined,
    async (original, problem, specialistRepair) => {
      assert.equal(original, draft);
      roles.push(
        profile(
          "verifier",
          JSON.stringify({
            caseFormatRepair: true,
            specialistRepair,
            task: { failures: 3 },
          }),
        ).model,
      );
      return {
        ...draft,
        runtime: "node",
        permissions: ["external-network"],
        firstCase: { id: "a", body: specialistRepair ? "print(x)" : "" },
      };
    },
  );
  assert.deepEqual(roles, ["gpt-6-luna", "gpt-6-luna"]);
  assert.equal(check.runtime, "python");
  assert.deepEqual(check.permissions, []);
  assert.deepEqual(check.caseIds, ["a"]);
  let tries = 0;
  await assert.rejects(
    assembleCases(draft, undefined, async () => {
      tries++;
      return draft;
    }),
  );
  assert.equal(tries, 3);
  const named = await assembleCases(
    { ...draft, originalBodies: { b: "print(2)", a: "print(1)" } },
    ["a", "b"],
    async () => assert.fail(),
  );
  assert.deepEqual(named.caseIds, ["a", "b"]);
});

test("Python runner activates project configuration with a fresh temp directory and exact large IDs", async (t) => {
  const { root, opts } = setup(t, 1);
  const { environment } = await import("./delivery/environment.ts");
  mkdirSync(join(root, "modules"));
  writeFileSync(join(root, "modules", "fixture_mod.py"), "value=42");
  const tools = ["python"];
  const { access } = await environment(root, opts.signal).inspect(tools, {
    permissions: ["workspace-write"],
    approvedPermissions: ["workspace-write"],
  });
  const script = `import os
from deliberator_runner import configure
from deliberator_checks import compare
from deliberator_asgi import invoke
initial=os.environ["TMPDIR"]
settings=configure(dict(os.environ,PYTHONPATH=os.path.abspath("modules"),TMPDIR=initial+"/nested",TEST_CONFIG="ready"))
import fixture_mod
assert os.environ["TEST_CONFIG"]=="ready" and initial==settings["TMPDIR"]==os.environ["TMPDIR"]
compare("data",fixture_mod.value,42)
compare("ID",[9223372036854775808,-9223372036854775809],[9223372036854775808,-9223372036854775809])`;
  const check = (script: string) =>
    execute(root, { runtime: "python", script }, opts.signal, access, tools);
  const result = await check(script);
  assert.equal(result.ok, true, result.output);
  assert.equal(result.comparisonsChecked, 2);
  assert.match(result.output, /-9223372036854775809/);
  const mismatch = await check(
    script.replace("9223372036854775808", "9223372036854775809"),
  );
  assert.equal(mismatch.ok, false);
  assert.match(mismatch.output, / != expected/);
});

test("known browser setup errors stay with Luna on retry, with fresh review", async (t) => {
  const { s, p, x, opts, ask } = await localReviewFixture(t);
  const { profile } = await import("./routing.ts");
  const { setupProblem } = await import("./delivery/runner-environment.ts");
  const script = "console.log('TMPDIR=long')";
  const fail = "Socket path too long: /temporary/SingletonSocket";
  assert.equal(setupProblem({ runtime: "command", script }, fail), undefined);
  assert.equal(
    setupProblem({ runtime: "node", script }, "AssertionError " + fail),
    undefined,
  );
  const routes: string[] = [];
  let runs = 0,
    reviewed = 0;
  await run(s, p, {
    ...opts,
    verify: async (_, c) => {
      if (c.runtime === "node" && c.script.includes("TMPDIR")) {
        runs++;
        if (runs < 3) return { ok: false, exit: 1, output: fail };
      }
      return pass();
    },
    ask: async (role, c: any, signal) => {
      if (role === "verifier" && c.task.id === x.id) {
        if (!c.repairTemplate) return { runtime: "node", script };
        routes.push(profile(role, JSON.stringify(c)).model);
        return {
          edits: [
            {
              before: runs === 1 ? "long" : "short",
              after: runs === 1 ? "short" : "inherited",
            },
          ],
        };
      }
      if (role === "reviewer" && c.task.id === x.id) reviewed++;
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", x.finding);
  assert.deepEqual(routes, ["gpt-6-luna", "gpt-6-luna"]);
  assert.equal(runs, 3);
  assert.equal(reviewed, 1);
});

test("preflight retries invalid edits with Luna high using the original check and keeps permissions", async (t) => {
  const { root, opts, prepare } = setup(t, 1),
    p = await prepare();
  const { profile } = await import("./routing.ts");
  const { preflight } = await import("./delivery/check-preflight.ts");
  const routes: string[] = [];
  const check = {
    runtime: "node" as const,
    permissions: [],
    script: "console.log(",
  };
  const fixed = await preflight(
    root,
    p.tasks[0],
    check,
    opts.signal,
    async (role, c: any) => {
      routes.push(profile(role, JSON.stringify(c)).model);
      assert.deepEqual(c.repairTemplate, check);
      if (!c.specialistRepair)
        return { edits: [{ before: "log(", after: "log((" }] };
      assert.match(c.previousFailure, /SyntaxError/);
      return { edits: [{ before: "log(", after: "log('ready')" }] };
    },
    p,
  );
  assert.deepEqual(routes, ["gpt-6-luna", "gpt-6-luna"]);
  assert.deepEqual(fixed, { ...check, script: "console.log('ready')" });
});

test("in-process Python import failure repairs only the generated check and reruns it before review", async (t) => {
  const { s, root, prepare, opts, ask, assignments } = setup(t, 1);
  mkdirSync(join(root, "modules"));
  writeFileSync(join(root, "modules", "local_d17.py"), "value=42");
  Object.assign(assignments[0], {
    writes: [],
    reads: ["modules/local_d17.py"],
    tools: ["python"],
  });
  const p = await prepare();
  delete p.baseline;
  p.status = "running";
  const x = p.tasks[0];
  x.stage = "verify";
  let fixes = 0,
    reviews = 0;
  const script =
    "import os\nenv=dict(os.environ,PYTHONPATH=os.path.abspath('missing'))\nos.environ.update(env)\nimport local_d17\nprint(local_d17.value)";
  await run(s, p, {
    ...opts,
    ask: async (role, c: any, signal) => {
      if (role === "verifier" && c.task.id === x.id) {
        if (!c.repairTemplate)
          return { runtime: "python", permissions: [], script };
        fixes++;
        assert.match(c.preflight, /sys.path/);
        if (fixes === 2) {
          assert.equal(c.specialistRepair, true);
          return {
            edits: [
              { before: "abspath('missing')", after: "abspath('modules')" },
            ],
          };
        }
        assert.ok(!c.specialistRepair);
        return {
          edits: [
            {
              before: "os.environ.update(env)",
              after: "from deliberator_runner import configure\nconfigure(env)",
            },
          ],
        };
      }
      if (role === "reviewer" && c.task.id === x.id) {
        reviews++;
        assert.match(c.observation.output, /42/);
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", x.finding);
  assert.equal(fixes, 2);
  assert.equal(reviews, 1);
  assert.equal(p.evidence[0].observation.ok, false);
  assert.equal(p.evidence[1].observation.ok, false);
  assert.equal(p.evidence[2].observation.ok, true);
});

test("inventory review includes prerequisite edits without unrelated files or grants", async (t) => {
  const { assignments } = setup(t, 4);
  const { auditAssignments } = await import("./delivery/plan-repair.ts");
  const [a, b, , audit] = assignments;
  Object.assign(a, { writes: ["a.ts"] });
  Object.assign(b, { writes: ["b.py"] });
  Object.assign(audit, {
    tools: ["inventory"],
    reads: [],
    writes: [],
    depends: [a.id, b.id],
    permissions: ["workspace-write"],
  });
  const result = auditAssignments(assignments);
  assert.deepEqual(result[3].reads, ["a.ts", "b.py"]);
  assert.deepEqual(result[3].permissions, []);
  assert.equal(auditAssignments(result)[3], result[3]);
});

test("inventory planning removes unused grants and repairs only the conflicting task before review", async (t) => {
  const { assignments, prepare, ask } = setup(t, 3);
  Object.assign(assignments[0], {
    writes: [],
    tools: ["inventory"],
    permissions: ["workspace-write", "local-server"],
  });
  Object.assign(assignments[1], { tools: ["inventory", "node"] });
  let repairs = 0,
    reviews = 0;
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "planner" && c.repair) {
      assert.deepEqual(c.repair.ids, ["R-002"]);
      assert.match(c.correction, /R-002.*inventory/);
      repairs++;
      return { tasks: [{ ...assignments[1], tools: ["node"] }] };
    }
    if (role === "planReview") {
      reviews++;
      assert.deepEqual(c.proposal.tasks[0].permissions, []);
      assert.deepEqual(c.proposal.tasks[1].tools, ["node"]);
    }
    return ask(role, c, signal);
  });
  assert.deepEqual([repairs, reviews], [1, 1]);
  assert.deepEqual(p.tasks[0].permissions, []);
  assert.equal(p.tasks.length, 4);
  assert.deepEqual(p.approved, []);
});

test("inventory conflicts include suite ownership and FINAL and repeated invalid answers remain locked", async (t) => {
  const { auditAssignments, AuditConflict } =
    await import("./delivery/plan-repair.ts");
  const { prepare, assignments, ask } = setup(t, 1);
  Object.assign(assignments[0], { writes: [], tools: ["inventory"] });
  assert.throws(
    () =>
      auditAssignments(assignments, ["inventory"], {
        suites: [{ tasks: ["R-001"] }],
      }),
    (e) => {
      assert.ok(e instanceof AuditConflict);
      assert.deepEqual(e.scope, {
        ids: ["R-001"],
        fields: ["journeyTools", "journeyPermissions", "browserPlan"],
      });
      return true;
    },
  );
  assignments[0].tools = ["inventory", "node"];
  let tries = 0;
  const p = await prepare(async (role, c: any, s) => {
    if (role === "planner" && ++tries > 1) return { tasks: assignments };
    if (role === "planReview") assert.fail("invalid proposal reached review");
    return ask(role, c, s);
  });
  assert.equal(tries, 2);
  assert.equal(p.tasks.length, 0);
  assert.match(p.reviewIssue!, /R-001/);
});

test("numbered repairs distinguish repeated lines, restrict visibility and reject overlaps or case changes", async () => {
  const { repairLines } = await import("./delivery/repair-lines.ts");
  const part = "print('same')";
  const before =
    part +
    "\n" +
    "# padding\n".repeat(300) +
    "# __DELIBERATOR_CASE__ abc\ndef read_status():\n    " +
    part;
  const { packet, resolve } = repairLines(before, "Fix read_status", true);
  assert.ok(packet.partial && packet.numberedScript.length < 500);
  assert.deepEqual(packet.suggestedLines, [303]);
  const replace = { first: 304, last: 304, replacement: "    print('fixed')" };
  assert.equal(
    resolve([replace])[0].after,
    before.slice(0, -part.length) + "print('fixed')",
  );
  const context = { first: 303, last: 303, replacement: "def read_status():" };
  assert.deepEqual(resolve([context, replace], true), resolve([replace]));
  assert.deepEqual(resolve([context]), []);
  assert.deepEqual(resolve([context, context, replace]), []);
  assert.throws(
    () =>
      resolve([{ ...replace, replacement: "# __DELIBERATOR_CASE__ x" }], true),
    /lines 304–304/,
  );
  for (const invalid of [
    [replace, replace],
    [{ ...replace, first: 1, last: 1 }],
    [{ ...replace, first: 302 }],
    [{ ...replace, last: 320 }],
    [{ ...replace, replacement: "# __DELIBERATOR_CASE__ x" }],
  ])
    assert.deepEqual(resolve(invalid), []);
  assert.equal(
    repairLines(before, "Fix read_status", false).packet.partial,
    false,
  );
});

test("local server helper validates disposable settings before start, shares login with children and cleans up", async (t) => {
  const { root, opts } = setup(t, 1);
  const { environment } = await import("./delivery/environment.ts");
  const tools = ["python"];
  const runScript = async (
    permissions: ("workspace-write" | "local-server")[],
    script: string,
  ) => {
    const { access } = await environment(root, opts.signal).inspect(tools, {
      permissions,
      approvedPermissions: permissions,
    });
    return execute(
      root,
      { runtime: "python", permissions, script },
      opts.signal,
      access,
      tools,
    );
  };
  const { localServerExample } =
    await import("./delivery/runner-environment.ts");
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  const script = `import os,sys,subprocess
from urllib.request import urlopen
from deliberator_runner import local_server
def config(folder):
    return dict(os.environ,TEST_ACCOUNT="temporary",DATA=str(folder),PYTHONPATH=os.path.abspath(".."))
def build(env):
    assert os.environ["TEST_ACCOUNT"]==env["TEST_ACCOUNT"]
    assert env["PYTHONPATH"]==os.path.abspath("..")
    assert env["PYTHONPATH"] not in sys.path and env["PYTHONPATH"] not in os.environ["PYTHONPATH"]
    open(env["DATA"]+"/ready","w").write("ready")
def start(env,port):
    return subprocess.Popen([sys.executable,"-m","http.server",str(port),"--bind","127.0.0.1"],cwd=env["DATA"],env=env,stderr=subprocess.DEVNULL)
${localServerExample.replace("[...]", '["TEST_ACCOUNT"]')}
    assert urlopen(url+"/ready",timeout=3).read()==b"ready"
    subprocess.run([sys.executable,"-c","import os; assert os.environ['TEST_ACCOUNT']=='temporary'"],check=True,env=env)
assert not os.path.exists(env["DATA"]) and "TEST_ACCOUNT" not in os.environ
print("clean")`;
  const task = { tools } as import("./delivery/graph.ts").Task;
  assert.equal(
    await scriptProblem(
      root,
      { runtime: "python", script },
      task,
      opts.signal,
      ["config", "start", "build"],
    ),
    undefined,
  );
  const result = await runScript(["workspace-write", "local-server"], script);
  assert.equal(result.ok, true, result.output);
  assert.equal(result.output.trim(), "clean");
  const denied = await runScript(["workspace-write"], script);
  assert.equal(denied.ok, false);
  assert.match(denied.output, /Requires approved/);
  const missing = await runScript(
    ["workspace-write", "local-server"],
    script.replace('required=["TEST_ACCOUNT"]', 'required=["UNKNOWN_SETTING"]'),
  );
  assert.equal(missing.ok, false);
  assert.match(missing.output, /Missing disposable runner settings/);
});

test("specific case gaps route to repair without overriding disputes about the shared run", async () => {
  const { namesBoundCases } = await import("./delivery/review-scope.ts");
  const check: import("./delivery/workspace.ts").Check = {
    runtime: "python",
    script: "pass",
    caseIds: ["S1", "S2"],
    bindings: { edge1: "case:S1", edge2: "case:S2" },
  };
  const gaps = [
    { key: "edge1", observe: "S1: capture status" },
    { key: "edge2", observe: "Inspect S2 after refresh" },
  ];
  assert.ok(namesBoundCases(check, gaps, "missing observations"));
  for (const issue of [
    "shared command",
    "disputed output",
    "primary check incomplete",
  ])
    assert.ok(!namesBoundCases(check, gaps, issue));
  for (const observe of ["S2", "S1 then S2", "S10", "capture status"])
    assert.ok(!namesBoundCases(check, [{ key: "edge1", observe }], ""));
  assert.ok(!namesBoundCases(check, [], ""));
});

test("primary confirmations are restricted to reviewed unchanged checks and disputed observations restore full review", async (t) => {
  const { s, p, x, opts, ask } = await localReviewFixture(t);
  x.specialistReview = true;
  let reviews = 0;
  await run(s, p, {
    ...opts,
    ask: async (role, c: any, signal) => {
      if (role === "verifier" && c.task.id === x.id)
        return c.repairTemplate
          ? { edits: [{ before: "'first'", after: "'second'" }] }
          : { runtime: "node", script: "console.log('first')" };
      if (role === "reviewer" && c.task.id === x.id) {
        reviews++;
        if (reviews === 1)
          return {
            approved: false,
            sourceComplete: true,
            confirmedPrimary: ["change", "preserve1", "bogus"],
            coverage: ["unconfirmed", "primary ok"],
            reason: "Need more supplemental evidence",
            failure: "evidence",
            correction: "Show second value",
            missingChecks: [{ key: "change", observe: "second value" }],
          };
        if (reviews === 2) {
          assert.deepEqual(c.priorSourceReview.confirmed, {
            preserve1: "primary ok",
          });
          assert.match(c.observation.output, /second/);
          return {
            approved: false,
            uncertain: true,
            failure: "unclear",
            reason: "Need sources",
          };
        }
        assert.equal(c.priorSourceReview, undefined);
        assert.equal(c.sources.length, 1);
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(reviews, 3);
  assert.equal(p.status, "complete");
  const { focusedSources } = await import("./delivery/review-scope.ts");
  const previous = p.evidence.find((e) => e.id === x.id)!;
  const task = {
    ...x,
    verificationIssue: "evidence" as const,
    observation: {
      ...x.observation!,
      output: "different primary\nSupplemental observations:\nsecond",
    },
  };
  assert.equal(
    focusedSources(previous, previous.sourceReviewKey, task, [
      { path: "fixture.js", content: "x".repeat(3000) },
    ])?.priorSourceReview.confirmed,
    undefined,
  );
});

test("only runner environment lookup failures receive login setup guidance", async () => {
  const { setupProblem } = await import("./delivery/runner-environment.ts");
  const check = {
    runtime: "python" as const,
    script: 'env=config(path)\nprint(len(os.environ["ACCOUNT"]))',
  };
  const key = "KeyError: 'ACCOUNT'";
  const trace =
    'File "/usr/lib/python3.10/os.py", line 680, in __getitem__\n' + key;
  assert.match(setupProblem(check, trace)!, /disposable configuration/);
  const configured = {
    ...check,
    script:
      "from deliberator_runner import configure\nenv=configure(config(path))",
  };
  const absent = "ModuleNotFoundError: No module named 'unavailable'";
  assert.match(setupProblem(configured, absent)!, /already calls configure/);
  assert.equal(
    setupProblem(configured, absent + "\nAssertionError"),
    undefined,
  );
  assert.equal(setupProblem(check, key), undefined);
  assert.equal(setupProblem(check, trace + "\nAssertionError"), undefined);
  assert.equal(setupProblem(check, trace + "\npermission denied"), undefined);
});

test("read-only command reviews follow verified prerequisites without relaxing sensitive or complex checks", async (t) => {
  const { x } = await localReviewFixture(t);
  const { evidenceOnly } = await import("./delivery/review-scope.ts");
  const { profile } = await import("./routing.ts");
  const { handoff } = await import("./delivery/agents.ts");
  const { environment } = await import("./delivery/environment.ts");
  const root = mkdtempSync(join(tmpdir(), "review-route-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  x.readiness = await environment(root, new AbortController().signal).inspect(
    x.tools!,
    { permissions: x.permissions, approvedPermissions: x.approvedPermissions },
  );
  x.depends = ["A", "B"];
  x.services = [
    {
      name: "Local store",
      settings: [],
      credentials: [],
      remote: false,
      optional: false,
    },
  ];
  x.check = x.suite!.check;
  x.observation = {
    ok: true,
    exit: 0,
    output:
      'Ran ["node","fixture.js"] · exit 0\nObserved output · "ok\\n"\nExpected output · "ok\\n"',
  };
  const task = {
    ...x,
    notes: [{ scope: "session", text: "Keep the displayed order" }],
    linkedEvidence: x.depends.map((id) => ({
      id,
      exit: 0,
      output: "observed",
    })),
    prerequisites: x.depends.map((id) => ({ id, stage: "done" })),
  };
  const job = {
    task,
    script: x.check,
    observation: x.observation,
    evidenceOnly: true,
    localFirst: true,
  };
  const model = (input: any) =>
    profile("reviewer", JSON.stringify(handoff(input))).model;
  assert.equal(evidenceOnly(x, task), true);
  assert.equal(model(job), "gpt-6-luna");
  for (const change of [
    { specialistReview: true },
    { id: "FINAL" },
    { origin: "integration" },
    { writes: ["app.js"] },
    { expected: "Change account permissions" },
    { title: "Verify session expiry" },
    { notes: [{ scope: "session", text: "Review passwords" }] },
    { services: [{ ...x.services[0], remote: true }] },
    { services: [{ ...x.services[0], credentials: ["API_KEY"] }] },
    { permissions: ["external-network"] },
    { tools: ["mcp:app/control"] },
    { integration: { combined: "connect services" } },
    { failures: 1 },
    { escalations: 1 },
  ]) {
    assert.equal(
      evidenceOnly(x, { ...task, ...change }),
      false,
      JSON.stringify(change),
    );
    assert.equal(
      model({ ...job, task: { ...task, ...change } }),
      "gpt-6.3-astra",
      JSON.stringify(change),
    );
  }
  assert.equal(model({ ...job, specialistReview: true }), "gpt-6.3-astra");
  assert.equal(
    model({
      jobs: [job, { ...job, task: { ...task, title: "Verify payment" } }],
    }),
    "gpt-6.3-astra",
  );
  assert.equal(evidenceOnly(x, { ...task, linkedEvidence: [] }), false);
  assert.equal(
    evidenceOnly(
      { ...x, observation: { ...x.observation, output: "success" } },
      task,
    ),
    false,
  );
  assert.equal(
    evidenceOnly({ ...x, observation: { ...x.observation, exit: 1 } }, task),
    false,
  );
  assert.equal(evidenceOnly({ ...x, approvedPermissions: [] }, task), false);
});

test("read-only inventory requires complete original sources, exact scope and no extra grants", async (t) => {
  const { assignments, prepare, root, opts } = setup(t, 1);
  const { evidenceOnly } = await import("./delivery/review-scope.ts");
  const { environment } = await import("./delivery/environment.ts");
  writeFileSync(join(root, "entry.js"), "const a=1");
  Object.assign(assignments[0], {
    writes: [],
    reads: ["entry.js"],
    tools: ["inventory"],
  });
  const x = (await prepare()).tasks[0];
  x.check = {
    runtime: "inventory",
    script: "Compare indexed files with approved writes",
  };
  x.readiness = await environment(root, opts.signal).inspect(x.tools!, {
    approvedPermissions: [],
  });
  const report = {
    indexedTextChanges: 1,
    changed: ["entry.js"],
    outsideApprovedWrites: [],
    outsideCount: 0,
  };
  x.observation = { ok: true, exit: 0, output: JSON.stringify(report) };
  const task = {
    ...x,
    preEdit: { originalSources: { "entry.js": "const a=0" } },
  };
  assert.equal(evidenceOnly(x, task), true);
  assert.equal(evidenceOnly(x, { ...task, preEdit: {} }), false);
  assert.equal(
    evidenceOnly({ ...x, permissions: ["workspace-write"] }, task),
    false,
  );
  for (const change of [
    { outsideCount: 1 },
    { indexedTextChanges: 2 },
    { changed: ["other.js"] },
  ]) {
    assert.equal(
      evidenceOnly(
        {
          ...x,
          observation: {
            ...x.observation,
            output: JSON.stringify({ ...report, ...change }),
          },
        },
        task,
      ),
      false,
    );
  }
});

test("read-only review escalates missing coverage and unavailable reviewers with full evidence before FINAL", async (t) => {
  for (const failure of ["incomplete", "unavailable", "none"]) {
    const { s, p, x, opts, ask } = await localReviewFixture(t);
    delete x.acceptance!.procedure;
    const { profile } = await import("./routing.ts");
    const { handoff } = await import("./delivery/agents.ts");
    const routes: string[] = [];
    await run(s, p, {
      ...opts,
      ask: async (role, c: any, signal) => {
        if (role === "reviewer") {
          routes.push(profile(role, JSON.stringify(handoff(c))).model);
          if (routes.length === 1) {
            assert.equal(c.evidenceOnly, true);
            if (failure === "unavailable") throw Error("unavailable");
            if (failure === "none")
              return {
                approved: true,
                reason: "Read the exact output",
                uncertain: false,
                coverage: ["output was ok", "original still ok"],
              };
            return {
              approved: true,
              reason: "checked",
              uncertain: false,
              coverage: ["one"],
            };
          }
          assert.equal(c.evidenceOnly, undefined);
          if (c.task.id === x.id) {
            assert.ok(c.sources[0].content.length > 4000);
            assert.equal(c.specialistReview, true);
            assert.match(c.observation.output, /Observed output/);
          } else assert.equal(c.task.id, "FINAL");
        }
        return ask(role, c, signal);
      },
    });
    assert.equal(p.status, "complete", x.finding);
    assert.deepEqual(
      routes,
      failure === "none"
        ? ["gpt-6-luna", "gpt-6.3-astra"]
        : ["gpt-6-luna", "gpt-6.3-astra", "gpt-6.3-astra"],
    );
  }
});

test("command records are shared only on exact evidence matches without dropping owners or mismatches", async () => {
  const { handoff } = await import("./delivery/agents.ts");
  const argv = ["node", "run.js"],
    stdout = "observed ".repeat(50);
  const record =
    "Ran " +
    JSON.stringify(argv) +
    " · exit 0\nObserved output · " +
    JSON.stringify(stdout) +
    "\nExpected output · " +
    JSON.stringify(stdout);
  const previous =
    "Shared observation from A\n" +
    record +
    "\nSupplemental observations:\nunique evidence";
  const input = {
    task: {
      linkedEvidence: [
        { id: "A", output: previous },
        { id: "B", output: record.replace("exit 0", "exit 1") },
      ],
    },
    script: { runtime: "command", script: JSON.stringify([{ argv, stdout }]) },
    observation: { ok: true, exit: 0, output: record },
  };
  const compact = handoff(input);
  assert.match(
    compact.task.linkedEvidence[0].output,
    /from A\nSame argv.*#1\nSupplemental observations:\nunique evidence/,
  );
  assert.match(compact.task.linkedEvidence[1].output, /exit 1/);
  assert.equal(input.task.linkedEvidence[0].output, previous);
  assert.ok(JSON.stringify(compact).length < JSON.stringify(input).length);
});

test("inventory and planner retry once without repeating completed stages or approving a plan", async (t) => {
  const { prepare, ask } = setup(t, 1);
  const attempts: string[] = [];
  const p = await prepare(async (role, c, signal) => {
    const first = !attempts.includes(role);
    attempts.push(role);
    if (first && role !== "planReview") throw Error("Codex disconnected");
    return ask(role, c, signal);
  });
  assert.deepEqual(attempts, [
    "analyst",
    "analyst",
    "planner",
    "planner",
    "planReview",
  ]);
  assert.equal(p.status, "proposed");
  assert.deepEqual(p.approved, []);
});

test("plan review binds original checks by example position only on eligible suites", async () => {
  const { acceptanceSchema, bindOriginalChecks } =
    await import("./delivery/agents.ts");
  const [ordinary, eligible, final] = (
    acceptanceSchema(["A", "B"], ["B"]) as any
  ).items.anyOf;
  assert.deepEqual(ordinary.properties.id.enum, ["A"]);
  assert.deepEqual(eligible.properties.id.enum, ["B"]);
  const capture = (row: any) =>
    row.properties.preserve.items.properties.before.anyOf[0].properties
      .captureOriginal;
  assert.equal(capture(ordinary), undefined);
  assert.equal(capture(final), undefined);
  assert.equal(capture(eligible).type, "boolean");
  const before = { action: "sign in", expected: "denied" };
  const row = {
    id: "B",
    procedure: {} as any,
    preserve: [
      { before: null },
      { before: { ...before, captureOriginal: false } },
      { before: { ...before, captureOriginal: true } },
    ],
  };
  bindOriginalChecks([row], ["B"]);
  assert.deepEqual(row.procedure.originalChecks, ["preserve3"]);
  assert.deepEqual(row.preserve, [{ before: null }, { before }, { before }]);
  assert.throws(() => bindOriginalChecks([row], ["B"]), /Missing original/);
});

test("preflight maps isolated parser lines to the original script and preserves the cause when all bounded repairs fail", async (t) => {
  const { root, opts, prepare } = setup(t, 1),
    p = await prepare();
  const { preflight } = await import("./delivery/check-preflight.ts");
  const { repairLines } = await import("./delivery/repair-lines.ts");
  const check = {
    runtime: "node" as const,
    permissions: [],
    caseIds: ["first", "second"],
    script: [
      "const x=1;",
      "// __DELIBERATOR_CASE__ first",
      "// " + "a".repeat(3000),
      "console.log(x)",
      "// __DELIBERATOR_CASE__ second",
      "const broken = ;",
    ].join("\n"),
  };
  const calls: string[] = [];
  await assert.rejects(
    preflight(
      root,
      p.tasks.at(-1)!,
      check,
      opts.signal,
      async (_, c: any) => {
        calls.push(c.preflight);
        assert.match(c.preflight, /Case second: Line 6: SyntaxError/);
        if (c.specialistRepair)
          assert.match(c.previousFailure, /No edit proposed/);
        return { edits: [] };
      },
      p,
    ),
    /Original check problem: Case second: Line 6: SyntaxError.*No edit proposed/,
  );
  assert.equal(calls.length, 3);
  const lines = repairLines(check.script, calls[0], true);
  assert.deepEqual(lines.packet.suggestedLines, [6]);
  assert.throws(
    () => lines.resolve([{ first: 5, last: 6, replacement: "x" }], true),
    /separators/,
  );
  const correct = await preflight(
    root,
    p.tasks.at(-1)!,
    check,
    opts.signal,
    async () => ({
      edits: lines.resolve(
        [{ first: 6, last: 6, replacement: "const broken = x;" }],
        true,
      ),
    }),
    p,
  );
  assert.equal(correct.script, check.script.replace("= ;", "= x;"));
});

test("feature execution shares investigation edits and verification with separate reviews and selective reopening", async (t) => {
  const { s, root, prepare, assignments, ask, opts } = setup(t, 3);
  const shared = "const label='hello';\n".repeat(45);
  writeFileSync(join(root, "common.txt"), shared);
  for (const [i, a] of assignments.entries())
    Object.assign(a, {
      depends: [],
      feature: i === 2 ? "History" : "Greeting",
      reads: ["common.txt"],
      instructions: "Implement this command",
      tools: ["node"],
    });
  const p = await prepare();
  assert.match(
    readFileSync(join(p.dir, "IMPLEMENTATION.md"), "utf8"),
    /Greeting · 0\/2 verified/,
  );
  const { handoff } = await import("./delivery/agents.ts");
  const batches: string[] = [];
  const agent: Agent = async (role, c: any, signal) => {
    if (!c.jobs) return ask(role, c, signal);
    assert.deepEqual(c.jobs.map((x: any) => x.task.id).sort(), [
      "R-001",
      "R-002",
    ]);
    const packed = handoff(c);
    assert.equal(packed.featureSources[0].content, shared);
    assert.ok(
      packed.jobs.every(
        (j: any) =>
          j.sources.find((src: any) => src.path === "common.txt")
            .featureSource === 0,
      ),
    );
    batches.push(role);
    return Object.fromEntries(
      await Promise.all(
        c.jobs.map(async (j: any) => [j.task.id, await ask(role, j, signal)]),
      ),
    );
  };
  p.status = "running";
  await run(s, p, { ...opts, verify: pass, ask: agent, concurrency: 2 });
  assert.equal(
    p.status,
    "complete",
    JSON.stringify(p.tasks.map((t) => t.finding)),
  );
  assert.deepEqual(batches, ["analyst", "implementer", "verifier"]);
  assert.equal(p.evidence.length, 4);
  assert.match(
    readFileSync(join(p.dir, "IMPLEMENTATION.md"), "utf8"),
    /Greeting · 2\/2 verified/,
  );
  assert.ok(existsSync(join(p.dir, "PROCEDURES.md")));
  const { invalidate } = await import("./delivery/graph.ts");
  p.tasks[2].verifyAfter = ["R-001"];
  invalidate(p, ["R-001"], noop);
  assert.deepEqual(
    p.tasks.map((t) => t.stage),
    ["verify", "done", "verify", "verify"],
  );
});

test("feature batches separate conflicting files, unrelated features and follow-up questions", async (t) => {
  const { prepare, opts } = setup(t, 3);
  const p = await prepare();
  const { groupFor, rendezvous } = await import("./delivery/groups.ts");
  const [a, b, c] = p.tasks;
  for (const x of [a, b, c])
    Object.assign(x, {
      feature: "Catalog",
      depends: [],
      instructions: "Do this",
      tools: ["node"],
      reads: [],
    });
  c.feature = "Other";
  b.reads = [a.writes[0]];
  assert.deepEqual(groupFor(a, [a, b, c]), [a]);
  b.reads = [];
  assert.deepEqual(groupFor(a, [a, b, c]), [a, b]);
  const group = rendezvous(
    [a, b],
    async (role, ctx: any) => (ctx.jobs ? { [a.id]: 1, [b.id]: 2 } : role),
    opts.signal,
  );
  assert.deepEqual(
    await Promise.all([
      group.call(a.id, "analyst", { task: a }),
      group.call(b.id, "analyst", { task: b }),
    ]),
    [1, 2],
  );
  assert.equal(await group.call(a.id, "architect", { task: a }), "architect");
});

test("warm verification keeps one local server and browser with fresh contexts, scoped actor state and cold FINAL", async (t) => {
  const { root, opts } = setup(t, 1);
  const { VerificationEnvironment } =
    await import("./delivery/verification-environment.ts");
  const { playWalk, driver } = await import("./delivery/walkthrough.ts");
  const previous = process.env.DELIBERATOR_PREVIEW_URL;
  delete process.env.DELIBERATOR_PREVIEW_URL;
  const pool = new VerificationEnvironment(opts.signal);
  t.after(async () => {
    await pool.close();
    if (previous === undefined) delete process.env.DELIBERATOR_PREVIEW_URL;
    else process.env.DELIBERATOR_PREVIEW_URL = previous;
  });
  writeFileSync(
    join(root, "index.html"),
    `<button onclick="localStorage.actor='Member';location.reload()">Demo</button>
 <button onclick="localStorage.dirty='yes'">Mark</button><h1></h1>
 <script>document.querySelector("h1").textContent=localStorage.actor||"Welcome";
 if(localStorage.dirty)document.body.append("DIRTY")</script>`,
  );
  const [site, second] = await Promise.all([pool.site(root), pool.site(root)]);
  assert.ok(site && second && site.url === second.url);
  process.env.DELIBERATOR_PREVIEW_URL = site.url;
  const chrome = driver();
  if (!chrome) return t.skip("No local browser installed");
  const browser = await pool.browser(chrome);
  let contexts = 0;
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (opts) => {
    contexts++;
    return newContext(opts);
  };
  const r = {
    access: { authorized: true, requested: ["browser"], missing: [] },
  } as any;
  const open = { op: "open" as const, target: "" };
  const start = {
    actor: "Member",
    steps: [open, { op: "click" as const, target: "Demo" }],
  };
  const initial = await playWalk(
    { start, steps: [open, { op: "click", target: "Mark" }], before: [] },
    r,
    opts.signal,
    pool,
    "one",
  );
  assert.ok(initial.ok, initial.output);
  const clean = await playWalk(
    { start, steps: [open], before: [] },
    r,
    opts.signal,
    pool,
    "one",
  );
  assert.ok(clean.ok, clean.output);
  assert.doesNotMatch(clean.output, /DIRTY/);
  assert.equal(contexts, 3);
  assert.equal(browser.contexts().length, 0);
  assert.equal(
    (
      await playWalk(
        { start, steps: [open], before: [] },
        r,
        opts.signal,
        pool,
        "two",
      )
    ).ok,
    true,
  );
  assert.equal(contexts, 5);
  assert.equal(
    (await playWalk({ start, steps: [open], before: [] }, r, opts.signal)).ok,
    true,
  );
  assert.equal(contexts, 5);
  assert.equal(
    (
      await playWalk({ steps: [open], before: [] }, r, opts.signal, pool, "two")
    ).output.includes("Welcome"),
    true,
  );
  // Simulate an expired login in the next restored context only.
  let expired = false;
  browser.newContext = async (options) => {
    contexts++;
    if (options?.storageState && !expired) {
      expired = true;
      return newContext({ ...options, storageState: undefined });
    }
    return newContext(options);
  };
  const recovered = await playWalk(
    { start, steps: [open], before: [] },
    r,
    opts.signal,
    pool,
    "two",
  );
  assert.ok(recovered.ok, recovered.output);
  assert.equal(expired, true);
  assert.equal(contexts, 9);
  assert.equal(browser.contexts().length, 0);
  await pool.close();
  assert.equal(browser.isConnected(), false);
  await assert.rejects(fetch(site.url));
  await assert.rejects(pool.site(root), /closed/);
});

test("feature procedure runs without another generation while each outcome and FINAL get independent evidence", async (t) => {
  const { s, root, prepare, assignments, opts, ask } = setup(t, 2);
  writeFileSync(join(root, "runner.js"), "console.log('normal')");
  for (const a of assignments)
    Object.assign(a, {
      feature: "Dashboard",
      writes: [],
      reads: ["runner.js"],
      depends: [],
      tools: ["cmd:node"],
    });
  const p = await prepare();
  delete p.baseline;
  p.status = "running";
  for (const x of p.tasks) {
    x.tools = ["cmd:node"];
    x.action = "Run the same two views";
    x.expected = "normal and second view";
    x.acceptance!.change.action = x.action;
    x.acceptance!.procedure = { ...sampleProcedure };
    x.suite = {
      isolated: true,
      check: {
        runtime: "command",
        script: JSON.stringify([
          { argv: ["node", "runner.js"], stdout: "normal\n" },
        ]),
      },
    };
  }
  const generated: string[] = [],
    reviews: string[] = [];
  await run(s, p, {
    ...opts,
    concurrency: 1,
    ask: async (role, c: any, signal) => {
      if (role === "verifier") {
        generated.push(c.task.id);
        return {
          runtime: "node",
          script: "console.log('second view')",
          permissions: [],
        };
      }
      if (role === "reviewer") {
        reviews.push(c.task.id);
        assert.match(c.observation.output, /normal[\s\S]*second view/);
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(
    p.status,
    "complete",
    JSON.stringify(p.tasks.map((t) => t.finding)),
  );
  assert.deepEqual(generated, ["R-001", "FINAL"]);
  assert.deepEqual(reviews, ["R-001", "R-002", "FINAL"]);
  assert.equal(p.evidence.length, 3);
  assert.ok(
    p.events.some((e) =>
      e.includes("Running reviewed feature procedure from R-001"),
    ),
  );
  const { groupFor } = await import("./delivery/groups.ts");
  const [left, right] = structuredClone(p.tasks);
  for (const x of [left, right]) {
    x.stage = "verify";
    delete x.approvedSupplement;
    delete x.check;
  }
  assert.deepEqual(groupFor(left, [left, right]), [left, right]);
  right.readiness!.access!.authorized = false;
  assert.deepEqual(groupFor(left, [left, right]), [left]);
  right.readiness!.access!.authorized = true;
  right.suite!.check.script = "different";
  assert.deepEqual(groupFor(left, [left, right]), [left]);
  const { featureProcedure } = await import("./delivery/procedures.ts");
  const [a, b] = p.tasks;
  assert.equal(featureProcedure(root, p, b)?.owner, a.id);
  assert.equal(
    featureProcedure(root, p, { ...b, expected: "another expectation" }),
    undefined,
  );
  assert.equal(
    featureProcedure(root, p, { ...b, feature: "other" }),
    undefined,
  );
  assert.equal(
    featureProcedure(root, p, {
      ...b,
      approvedPermissions: ["workspace-write"],
    }),
    undefined,
  );
  writeFileSync(join(root, "runner.js"), "console.log('changed')");
  assert.equal(featureProcedure(root, p, b), undefined);
});

test("disposable runner sessions check identity, isolate actor data and require successful resets", async (t) => {
  const { root, opts } = setup(t, 1);
  const result = await execute(
    root,
    {
      runtime: "python",
      permissions: [],
      script: `from deliberator_runner import actor_sessions
logins=[]
def login(actor):
    logins.append(actor)
    return dict(actor=actor,items=[])
with actor_sessions(login,lambda state:state['actor'],lambda:True) as checkout:
    checkout('A')['items'].append(1)
    assert checkout('A')['items']==[]
    assert checkout('B')['actor']=='B'
assert logins==['A','B']
try: checkout('A')
except ValueError: pass
else: raise AssertionError('stale checkout')
for identify,reset in [(lambda s:'wrong',lambda:True),(lambda s:s['actor'],lambda:False)]:
    try:
        with actor_sessions(login,identify,reset) as get: get('A')
    except RuntimeError: pass
    else: raise AssertionError('unsafe reuse')
print("isolated")`,
    },
    opts.signal,
    undefined,
    ["python"],
  );
  assert.equal(result.ok, true, result.output);
  assert.equal(result.output.trim(), "isolated");
});

test("edited product runs its approved primary before supplement generation and stops on build failure", async (t) => {
  for (const fail of [true, false]) {
    const { s, p, x, opts, ask } = await localReviewFixture(t);
    x.changes = ["fixture.js"];
    x.writes = ["fixture.js"];
    const order: string[] = [];
    await run(s, p, {
      ...opts,
      verify: async (_, check) => {
        if (check.runtime === "command") {
          order.push("primary");
          if (fail)
            return { ok: false, exit: 1, output: "Build error in fixture.js" };
        } else order.push("extra");
        return pass();
      },
      ask: async (role, c: any, signal) => {
        if (c.task?.id === x.id) {
          if (role === "verifier") {
            order.push("design");
            return { runtime: "node", script: "console.log('another view')" };
          }
          if (role === "reviewer" && fail)
            return {
              approved: false,
              reason: "Build error",
              failure: "verification",
              correction: "Inspect build",
            };
          if (role === "manager")
            return { action: "ask", reason: "Check build setup" };
        }
        return ask(role, c, signal);
      },
    });
    if (fail) {
      assert.ok(p.evidence[0].primaryKey);
      assert.equal(p.evidence[0].supplement, undefined);
      assert.ok(!order.includes("design"));
      assert.notEqual(p.status, "complete");
    } else {
      assert.equal(p.status, "complete", x.finding);
      assert.deepEqual(order.slice(0, 3), ["primary", "design", "extra"]);
      assert.equal(order.filter((k) => k === "primary").length, 1);
    }
  }
});

test("case repair keeps setup and the named case and returns specific rejected range feedback", async () => {
  const { repairLines } = await import("./delivery/repair-lines.ts");
  const script =
    "setup()\n# __DELIBERATOR_CASE__ Retry\nretry()\n# __DELIBERATOR_CASE__ Other\n" +
    "other()\n".repeat(500);
  const lines = repairLines(script, "Correct Retry only", true);
  assert.equal(lines.packet.partial, true);
  assert.match(lines.packet.numberedScript, /setup\(\)/);
  assert.doesNotMatch(lines.packet.numberedScript, /other\(/);
  for (const n of [2, 5])
    assert.match(
      lines.proposal([{ first: n, last: n, replacement: "bad" }])
        .repairFeedback!,
      new RegExp("Line " + n),
    );
  assert.equal(
    lines.proposal([{ first: 3, last: 3, replacement: "retry(2)" }]).edits[0]
      .after,
    script.replace("retry()", "retry(2)"),
  );
  assert.equal(
    repairLines(script, "Correct Retry", false).packet.partial,
    false,
  );
});

test("substantial exact sharing fits two feature verification requests without clipping separate criteria", async (t) => {
  const { x, opts } = await localReviewFixture(t);
  const { handoff } = await import("./delivery/agents.ts");
  const { rendezvous } = await import("./delivery/groups.ts");
  x.feature = "Browse";
  const y = { ...x, id: "R-002" };
  const shared = "m".repeat(32000);
  const jobs = [x, y].map((a) => ({
    task: {
      id: a.id,
      feature: a.feature,
      preEdit: { originalSources: { common: shared } },
      acceptance: { change: { expected: a.id.repeat(3000) } },
    },
    supplementFor: x.suite!.check,
  }));
  const packet = handoff({ jobs });
  const size = JSON.stringify(packet).length;
  assert.ok(size > 56000 && size <= 80000);
  assert.equal(
    packet.sharedReviewData[
      packet.jobs[0].task.preEdit.originalSources.reviewRef
    ].common,
    shared,
  );
  assert.notDeepEqual(
    packet.jobs[0].task.acceptance,
    packet.jobs[1].task.acceptance,
  );
  for (const split of [false, true]) {
    let calls = 0;
    const batch = rendezvous(
      [x, y],
      async (_, c: any) => {
        calls++;
        return c.jobs
          ? { [x.id]: "left", [y.id]: "right" }
          : c.task.id === x.id
            ? "left"
            : "right";
      },
      opts.signal,
    );
    const requests = structuredClone(jobs);
    if (split) requests[1].task.preEdit.originalSources.common += "changed";
    assert.deepEqual(
      await Promise.all(
        requests.map((j) => batch.call(j.task.id, "verifier", j)),
      ),
      ["left", "right"],
    );
    assert.equal(calls, split ? 2 : 1);
  }
});

test("correction review references only identical readings and retains changed and removed evidence", async () => {
  const { handoff } = await import("./delivery/agents.ts");
  const same = Array.from({ length: 110 }, (_, i) => "observed " + i);
  const old = [...same, "previous", "removed", "tail"].join("\n");
  const current = [...same, "corrected", "tail"].join("\n");
  const request = {
    task: {
      id: "R-001",
      origin: "planned",
      verificationIssue: "evidence",
      partialEvidence: {
        approved: false,
        output: old,
        missingChecks: [{ key: "change", observe: "corrected" }],
      },
    },
    observation: { ok: true, exit: 0, output: current },
    supplement: { script: "read()" },
  };
  const result = handoff(request);
  assert.equal(result.correctionDelta, true);
  assert.deepEqual(result.task.partialEvidence.output, {
    sameOpeningLines: 110,
    previousMiddle: ["previous", "removed"],
    sameClosingLines: 1,
    freshMiddleCount: 1,
  });
  assert.equal(result.observation.output, current);
  const final = handoff({
    ...request,
    task: {
      ...request.task,
      origin: "integration",
      id: "FINAL",
      partialEvidence: {
        ...request.task.partialEvidence,
        snapshot: "current",
        revision: 1,
      },
    },
  });
  assert.equal(final.correctionDelta, true);
  assert.equal(final.observation.output, current);
  const delta = final.task.partialEvidence.output;
  const fresh = final.observation.output.split("\n");
  assert.equal(
    [
      ...fresh.slice(0, delta.sameOpeningLines),
      ...delta.previousMiddle,
      ...fresh.slice(fresh.length - delta.sameClosingLines),
    ].join("\n"),
    old,
  );
  assert.equal(final.priorSourceReview, undefined);
  const confirmed = { preserve1: "previously verified" };
  const corrected = handoff({
    ...request,
    priorSourceReview: { confirmed },
    task: {
      ...request.task,
      id: "FINAL",
      origin: "integration",
      partialEvidence: {
        ...request.task.partialEvidence,
        snapshot: "current",
        revision: 1,
      },
    },
  });
  assert.equal(corrected.correctionDelta, true);
  assert.deepEqual(corrected.task.partialEvidence.output, delta);
  assert.equal(corrected.observation.output, current);
  assert.deepEqual(corrected.priorSourceReview.confirmed, confirmed);
  assert.equal(request.task.partialEvidence.output, old);
  assert.equal(
    handoff({ ...request, openIssue: "restore" }).correctionDelta,
    undefined,
  );
  assert.equal(
    handoff({ ...request, task: { ...request.task, origin: "integration" } })
      .correctionDelta,
    undefined,
  );
});

test("failed numbered correction gives Luna precise feedback without another manager round", async (t) => {
  const { s, p, x, opts, ask } = await localReviewFixture(t);
  const { repairLines } = await import("./delivery/repair-lines.ts");
  const script = "console.log('first')";
  let repairs = 0,
    reviews = 0,
    managers = 0;
  await run(s, p, {
    ...opts,
    ask: async (role, c: any, signal) => {
      if (role === "manager") managers++;
      if (role === "verifier" && c.task.id === x.id) {
        if (!c.repairTemplate) return { runtime: "node", script };
        repairs++;
        assert.equal(c.repairTemplate.script, script);
        const lines = repairLines(script, "show second", false);
        if (repairs === 1)
          return lines.proposal([
            { first: 2, last: 2, replacement: "invalid" },
          ]);
        assert.equal(c.specialistRepair, true);
        assert.match(c.repairFeedback, /2–2/);
        return lines.proposal([
          { first: 1, last: 1, replacement: "console.log('second')" },
        ]);
      }
      if (role === "reviewer" && c.task.id === x.id) {
        if (!reviews++)
          return {
            approved: false,
            failure: "evidence",
            reason: "Missing follow-up",
            correction: "Inspect second step",
            missingChecks: [{ key: "change", observe: "second step" }],
          };
        assert.match(c.observation.output, /second/);
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", x.finding);
  assert.deepEqual([repairs, reviews, managers], [2, 2, 0]);
});

test("workspace changes during extra test design prevent reuse of the earlier command", async (t) => {
  const { s, p, x, opts, ask, root } = await localReviewFixture(t);
  x.changes = ["fixture.js"];
  x.writes = ["fixture.js"];
  let primary = 0;
  await run(s, p, {
    ...opts,
    verify: async (_, check) => {
      if (check.runtime === "command")
        return { ok: true, exit: 0, output: "round " + ++primary };
      return pass();
    },
    ask: async (role, c: any, signal) => {
      if (role === "verifier" && c.task.id === x.id) {
        writeFileSync(join(root, "unwatched.js"), "// another edit");
        return { runtime: "node", script: "console.log('extra')" };
      }
      if (role === "reviewer" && c.task.id === x.id)
        assert.match(c.observation.output, /round 2/);
      return ask(role, c, signal);
    },
  });
  assert.equal(primary, 2);
  assert.equal(p.status, "complete", x.finding);
});

test("missing originals hold only affected writes, escalate, then resume after independent work", async (t) => {
  const { root, prepare, assignments, opts, s, ask } = setup(t, 3);
  const { packCases } = await import("./delivery/isolated.ts");
  const { baselineGate, originalReading } =
    await import("./delivery/original-checks.ts");
  const { profile } = await import("./routing.ts");
  writeFileSync(join(root, "input.js"), "original");
  assignments[0].reads = ["input.js"];
  const p = await prepare();
  p.status = "running";
  const [x, , independent] = p.tasks;
  const check = {
    runtime: "command" as const,
    script: JSON.stringify([
      { argv: ["node", "input.js"], stdout: "observed" },
    ]),
  };
  x.tools = ["cmd:node"];
  x.suite = { isolated: true, before: check, check };
  x.acceptance!.preserve[0].before = { action: "read", expected: "original" };
  x.acceptance!.procedure = {
    ...sampleProcedure,
    originalChecks: ["preserve1"],
  };
  const key = x.id + ".preserve1";
  const requests: string[] = [];
  let recovered = false;
  const agent: Agent = async (role, c: any, signal) => {
    if (!c.originalCases) return ask(role, c, signal);
    if (recovered) assert.match(c.previousFailure, /R-001\.preserve1/);
    requests.push(profile(role, JSON.stringify(c)).model);
    return packCases({ runtime: "node", script: "" }, [
      { id: key, body: "console.log('read')" },
    ]);
  };
  const options = {
    ...opts,
    ask: agent,
    verify: async (_: string, c: any) => {
      if (c.script.includes("'read'"))
        return {
          ok: true,
          exit: 0,
          output: JSON.stringify({
            [key]: recovered ? { count: 0, visible: false } : {},
          }),
        };
      return pass();
    },
  };
  await run(s, p, options);
  assert.deepEqual(requests, ["gpt-6-luna", "gpt-6-luna", "gpt-6-luna"]);
  assert.equal(p.status, "blocked");
  assert.equal(independent.stage, "done");
  assert.equal(existsSync(join(root, x.writes[0])), false);
  assert.deepEqual(baselineGate(p)({ ...independent, writes: ["input.js"] }), [
    key,
  ]);
  assert.equal(originalReading({ x: Number.MAX_SAFE_INTEGER + 1 }), undefined);
  assert.equal(originalReading([null, " "]), undefined);
  recovered = true;
  p.status = "running";
  const { captureBaselines } = await import("./delivery/baseline.ts");
  await captureBaselines(
    root,
    p,
    agent,
    opts.signal,
    noop,
    noop,
    options.verify,
  );
  assert.equal(
    p.baseline![x.id].originals?.[key],
    '{"count":0,"visible":false}',
  );
  assert.deepEqual(baselineGate(p)(x), []);
});

test("embedded browser preflight checks literal Node inputs and preserves fetch semantics", async (t) => {
  const { root, prepare, opts } = setup(t, 1);
  const x = (await prepare()).tasks[0];
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  x.tools = ["python"];
  const inspect = (script: string) =>
    scriptProblem(root, { runtime: "python", script }, x, opts.signal);
  const runner = (body: string) => `import subprocess
pre=r"""const {chromium}=require('playwright');
"""
def run(body):
    js=pre+"(async()=>{"+body+"})();"
    subprocess.run(["node","-"],input=js,text=True)
run(r"""
${body}
""")`;
  const pairs = `import subprocess
js="async function cleanup(){if(d)try{await d.close()}finally{await close()};else await close()}"
def run(body):
    source=js+";"+body
    subprocess.run(["node"], input=source, text=True)
for sourceName,target in [('left','right'),('right','left')]:
    run('const sourceName='+repr(sourceName)+',target='+repr(target)+';')`;
  assert.match((await inspect(pairs))!, /Line 2.*else/);
  assert.equal(await inspect(pairs.replace(";else", "else")), undefined);
  assert.equal(await inspect(pairs.replace("'left'", "dynamic()")), undefined);
  const bad =
    "const [r]=await Promise.all([page.waitForResponse('url'),click()]);\nreturn r.status;";
  assert.match((await inspect(runner(bad)))!, /Line 9.*status\(\)/);
  assert.equal(
    await inspect(runner(bad.replace("r.status", "r.status()"))),
    undefined,
  );
  assert.equal(
    await inspect(runner("const r=await fetch(url); return r.status;")),
    undefined,
  );
  assert.match(
    (await inspect(`import subprocess
js="""const x=require("x");
await x()"""
subprocess.run(["node","-e",js])`))!,
    /Line 3.*await/,
  );
  const { browserProblem } = await import("./delivery/browser-preflight.ts");
  assert.equal(
    browserProblem([[1, "import x from 'missing'; await x();"]]),
    undefined,
  );
  assert.match(
    browserProblem([[1, "import x from 'missing'; const a=;"]])!,
    /SyntaxError/,
  );
});

test("bound inventory supplies small-project references and local repairs use only approved digests", async (t) => {
  const { root, prepare, opts } = setup(t, 1);
  const { priorEvidence } = await import("./delivery/baseline.ts");
  const { preflight } = await import("./delivery/check-preflight.ts");
  const { hash } = await import("./delivery/workspace.ts");
  const { audit } = await import("./delivery/inventory.ts");
  writeFileSync(join(root, "index.html"), "original");
  const p = await prepare();
  p.baseline ??= {};
  const map = join(p.dir, "REPOSITORY.json");
  p.inventoryHash = hash(readFileSync(map));
  const evidence = priorEvidence(root, p, [], undefined, [], true)!;
  assert.ok("planningHashes" in evidence);
  const records = evidence.planningHashes;
  assert.deepEqual(records, [{ path: "index.html", digest: hash("original") }]);
  const check = {
    runtime: "node" as const,
    script: "console.log('__PLAN_HASH_2__')",
  };
  const fixed = await preflight(
    root,
    p.tasks[0],
    check,
    opts.signal,
    async (_, job: any) => {
      assert.match(job.preflight, /index.html=__PLAN_HASH_1__/);
      return {
        edits: [{ before: "__PLAN_HASH_2__", after: "__PLAN_HASH_1__" }],
      };
    },
    p,
    false,
    undefined,
    false,
    records,
  );
  assert.equal(fixed.script, "console.log('" + hash("original") + "')");
  writeFileSync(join(root, "index.html"), "changed");
  assert.equal(audit(root, p).ok, false);
  writeFileSync(map, "{}");
  assert.throws(() => audit(root, p), /inventory changed/);
  assert.equal("planningHashes" in priorEvidence(root, p, [])!, false);
});

test("FINAL schedules plain local scripts only for explicitly repeated work and keeps other examples", async (t) => {
  const { prepare } = setup(t, 2);
  const { tasks } = await prepare();
  const [a, b, f] = tasks;
  const { selectReplays } = await import("./delivery/procedures.ts");
  const { finalChecklist } = await import("./delivery/agents.ts");
  for (const x of tasks) {
    x.tools = ["python", "cmd:python3"];
    x.permissions = ["workspace-write"];
  }
  f.suite = {
    isolated: true,
    check: {
      runtime: "command",
      script: JSON.stringify([{ argv: ["python3", "run.py"], stdout: "ok" }]),
    },
  };
  f.acceptance!.procedure = { ...sampleProcedure, repeatCases: [a.id] };
  f.acceptance!.linkedCases = [a, b].map((x) => ({
    source: x.id + ".change",
    action: x.action,
    expected: x.expected,
  }));
  selectReplays(tasks);
  assert.deepEqual(f.acceptance!.procedure.replayScripts, [a.id]);
  const all = finalChecklist({ task: f, supplementFor: {} })!;
  assert.ok(all.includes("linked1") && all.includes("linked2"));
  assert.deepEqual(
    finalChecklist({
      task: f,
      supplementFor: {},
      freshComponents: [{ id: a.id, linked: ["linked1", "linked2"] }],
    }),
    all.filter((k) => k !== "linked1"),
  );
});

test("supervised approval can collect a dependent original without approving its edits", async (t) => {
  const { root, prepare, assignments, opts, s, id } = setup(t, 3);
  writeFileSync(join(root, "R-001.js"), "console.log('old')");
  assignments[1].reads = ["R-001.js"];
  const p = await prepare();
  const [writer, reader] = p.tasks;
  const check = {
    runtime: "command" as const,
    script: JSON.stringify([{ argv: ["node", "R-001.js"], stdout: "old\n" }]),
  };
  reader.tools = ["cmd:node"];
  reader.suite = { isolated: true, before: check, check };
  p.mode = "supervised";
  p.approved = [writer.id];
  p.status = "running";
  await run(s, p, opts);
  assert.equal(p.status, "blocked");
  assert.match(guide(s, id).line, /approve R-002/);
  assert.equal(
    readFileSync(join(root, "R-001.js"), "utf8"),
    "console.log('old')",
  );
  await delivery(s, id, "approve R-002", opts);
  const updated = load(s, id)!;
  assert.equal(updated.baseline![reader.id].status, "observed");
  assert.deepEqual(updated.approved, [writer.id]);
  assert.equal(updated.tasks[1].stage, "analyze");
});

test("approved planning examples include boundary checks and bind to concrete locations", async (t) => {
  const { prepare } = setup(t, 1);
  const p = await prepare();
  const { attachExamples, exampleKeys, linkFinalCases } =
    await import("./delivery/acceptance.ts");
  const { requiredBindings, validateBindings } =
    await import("./delivery/verification-contract.ts");
  const { verificationPlan } = await import("./delivery/verification-plan.ts");
  const { packCases } = await import("./delivery/isolated.ts");
  const [x, last] = p.tasks;
  const edge = {
    action: "Attempt an update owned by another user",
    expected: "Conflict with no changes",
  };
  attachExamples([x], [{ ...x.acceptance!, edgeCases: [edge] }], []);
  assert.ok(exampleKeys(x.acceptance).includes("edge1"));
  assert.match(verificationPlan(p).toString(), /R-001.edge1/);
  assert.throws(
    () =>
      attachExamples([x], [{ ...x.acceptance!, edgeCases: [edge, edge] }], []),
    /distinct/,
  );
  last.acceptance!.procedure = { ...sampleProcedure, repeatCases: [x.id] };
  linkFinalCases(p.tasks);
  assert.ok(
    last.acceptance!.linkedCases?.some((l) => l.source === x.id + ".edge1"),
  );
  const primary = {
    runtime: "command" as const,
    script: JSON.stringify([{ argv: ["node", "check.js"], stdout: "ok" }]),
  };
  const keys = requiredBindings({ task: x, supplementFor: primary });
  const script = packCases({ runtime: "node", script: "" }, [
    { id: "boundary", body: "console.log(actual)" },
  ]);
  const bindings = Object.fromEntries(
    keys.map((k) => [k, k === "change" ? "primary:1" : "case:boundary"]),
  );
  assert.doesNotThrow(() =>
    validateBindings(keys, { ...script, bindings }, primary),
  );
  assert.throws(
    () =>
      validateBindings(
        keys,
        { ...script, bindings: { ...bindings, edge1: "primary:1" } },
        primary,
        { ...x.acceptance!, edgeCases: [{ ...edge, needsSupplement: true }] },
      ),
    /edge1/,
  );
  for (const bad of [
    "",
    "case:missing",
    "primary:2",
    "command:1",
    "madeUp()",
  ]) {
    assert.throws(
      () =>
        validateBindings(
          keys,
          { ...script, bindings: { ...bindings, edge1: bad } },
          primary,
        ),
      /edge1/,
    );
  }
  assert.throws(
    () =>
      validateBindings(
        keys,
        { ...script, bindings: { ...bindings, supplement: "primary:1" } },
        primary,
      ),
    /supplement/,
  );
});

test("separate verification findings get separate repair budgets and reset on revision", async (t) => {
  const { prepare } = setup(t, 1);
  const { classifyFailure } = await import("./delivery/engine.ts");
  const { checkDirection } =
    await import("./delivery/verification-contract.ts");
  const { invalidate } = await import("./delivery/graph.ts");
  const { profile } = await import("./routing.ts");
  const p = await prepare(),
    x = p.tasks[0];
  const d = checkDirection({
    category: "coverage",
    target: "row",
    observed: "one button",
    expected: "zero",
    why: "missing action count",
    fix: "measure count",
    preserve: "original runner",
    confirm: "show zero",
  });
  assert.throws(() => checkDirection({ ...d, confirm: " " }), /incomplete/i);
  classifyFailure(x, "evidence", "check row", d, ["preserve1"]);
  classifyFailure(x, "verification", "wrong locator", {
    ...d,
    category: "selector",
  });
  assert.equal(x.stage, "verify");
  assert.equal(x.verificationRepair?.count, 1);
  const model = () =>
    profile(
      "verifier",
      JSON.stringify({
        task: x,
        focusedRepair: true,
        repairTemplate: { script: "a" },
      }),
    );
  assert.equal(model().effort, "medium");
  for (const n of [2, 3, 4]) {
    classifyFailure(
      x,
      "evidence",
      "rewritten " + n,
      { ...d, target: "rephrased " + n },
      ["preserve1"],
    );
    assert.equal(x.verificationRepair?.count, n);
    assert.equal(model().model, "gpt-6-luna");
    assert.equal(model().effort, "high");
    assert.equal(x.stage, n >= 3 ? "manager" : "verify");
  }
  assert.equal(profile("repairAdvice", "{}").model, "gpt-6.3-astra");
  invalidate(p, [x.id], noop);
  assert.equal(x.verificationAttempts, undefined);
  assert.equal(x.verificationRepair, undefined);
});

test("reject unrelated runner changes and passing-case edits while allowing a scoped fix", async () => {
  const { guardRepair } = await import("./delivery/verification-contract.ts");
  const { packCases } = await import("./delivery/isolated.ts");
  const check = packCases(
    {
      runtime: "python",
      script: "env = config(folder)\nserver = start(env,port)",
    },
    [
      { id: "one", body: "print(first)" },
      { id: "two", body: "print(second)" },
    ],
  );
  const edit = (before: string, after: string) => ({
    ...check,
    script: check.script.replace(before, after),
  });
  const routes = "from deliberator_runner import playwright_routes\n";
  const loaded = edit("env =", routes + "env =");
  guardRepair(check, loaded, "routes");
  assert.throws(() => guardRepair(check, loaded));
  for (const extra of [
    routes,
    "env = config(other)\n",
    "from deliberator_runner import other\n",
  ])
    assert.throws(() =>
      guardRepair(check, edit("env =", routes + extra + "env ="), "routes"),
    );
  assert.doesNotThrow(() =>
    guardRepair(
      check,
      edit("server =", "env['CHECK_EXTRA'] = '1' if extra else '0'\nserver ="),
    ),
  );
  assert.throws(
    () =>
      guardRepair(
        check,
        edit("server =", "env['PYTHONPATH'] = folder\nserver ="),
      ),
    /runner configuration/,
  );
  const changed = edit("server =", "env = configure(env)\nserver =");
  const { requestedOrdering, caseRepairScope } =
    await import("./delivery/case-layout.ts");
  const order = requestedOrdering(
    check,
    "3. Mark one and two # @after-others as their first body lines.",
  );
  assert.deepEqual(order, ["one", "two"]);
  assert.deepEqual(
    caseRepairScope(check, ["two"], order)?.prefixAfterOthersOnly,
    ["one"],
  );
  const marked = edit("print(first)", "# @after-others\nprint(first)");
  guardRepair(check, marked, false, ["two"], order);
  assert.throws(() => guardRepair(check, marked, false, ["two"]), /passing/);
  assert.throws(
    () =>
      guardRepair(
        check,
        edit("print(first)", "# @after-others\nprint(fake)"),
        false,
        ["two"],
        order,
      ),
    /passing/,
  );
  assert.deepEqual(requestedOrdering(check, "Mark one // @after-others"), []);
  assert.throws(() => guardRepair(check, changed), /runner configuration/);
  assert.doesNotThrow(() => guardRepair(check, changed, true));
  assert.throws(
    () => guardRepair(check, edit("first", "other"), false, ["two"]),
    /passing isolated.*one at original line 4/,
  );
  assert.doesNotThrow(() =>
    guardRepair(check, edit("second", "second.value"), false, ["two"]),
  );
  assert.throws(
    () =>
      guardRepair(check, { ...check, permissions: ["workspace-write"] }, true),
    /permissions/,
  );
});

test("FINAL browser-only correction replays the approved backend afresh on both attempts", async (t) => {
  const { s, prepare, assignments, opts, ask } = setup(t, 1);
  assignments[0].tools = ["node"];
  const p = await prepare();
  p.status = "running";
  const [x, last] = p.tasks;
  last.tools = ["cmd:node", "node"];
  last.suite = {
    isolated: true,
    check: {
      runtime: "command",
      script: JSON.stringify([
        { argv: ["node", "R-001.js"], stdout: "result 1\n" },
      ]),
    },
  };
  last.acceptance!.procedure = {
    ...sampleProcedure,
    repeatCases: [x.id],
    replayScripts: [x.id],
  };
  const { linkFinalCases } = await import("./delivery/acceptance.ts");
  linkFinalCases(p.tasks);
  let repairs = 0;
  const direction = {
    category: "selector",
    target: "page heading",
    expected: "one heading",
    observed: "two matches",
    why: "button and heading share text",
    fix: "choose heading",
    preserve: "keep backend checks",
    confirm: "one heading",
  };
  await run(s, p, {
    ...opts,
    ask: async (role, c: any, signal) => {
      if (role === "verifier") {
        if (c.task.id === x.id)
          return {
            runtime: "node",
            script: "console.log('backend-'+Date.now())",
          };
        if (!c.repairTemplate)
          return {
            runtime: "node",
            script:
              "if ('ambiguous'!=='heading')throw Error('strict mode violation');console.log('ok')",
          };
        repairs++;
        assert.deepEqual(c.task.verificationRepair.direction, direction);
        return { edits: [{ before: "ambiguous", after: "heading" }] };
      }
      if (role === "reviewer" && c.diagnosisOnly)
        return {
          approved: false,
          reason: direction.why,
          correction: direction.fix,
          direction,
          failure: "verification",
          uncertain: false,
        };
      const result = await ask(role, c, signal);
      if (role === "reviewer" && c.task.id === "FINAL") {
        assert.match(c.observation.output, /backend-\d+/);
        result.coverage.push("third", "third");
      }
      return result;
    },
  });
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-6)));
  const runs = p.evidence.map(
    (e) => e.observation.output.match(/backend-\d+/)?.[0],
  );
  assert.equal(runs.length, 3);
  assert.ok(runs.every(Boolean));
  assert.equal(new Set(runs).size, 3);
  assert.equal(repairs, 1);
  assert.deepEqual(
    p.evidence
      .filter((e) => e.id === "FINAL")
      .map((e) => e.components?.[0]?.executed),
    [true, true],
  );
});

test("original field gate rejects a partial success, recaptures it and checks saved readings on resume", async (t) => {
  const { root, opts, prepare, assignments } = setup(t, 1);
  writeFileSync(join(root, "a.js"), "original");
  assignments[0].reads = ["a.js"];
  const p = await prepare(),
    x = p.tasks[0],
    b = p.baseline![x.id];
  p.status = "running";
  const { captureBaselines } = await import("./delivery/baseline.ts");
  const { baselineGate } = await import("./delivery/original-checks.ts");
  const { verificationPlan } = await import("./delivery/verification-plan.ts");
  const { bindOriginalChecks } = await import("./delivery/agents.ts");
  const { attachExamples } = await import("./delivery/acceptance.ts");
  const check = {
    runtime: "command" as const,
    script: JSON.stringify([{ argv: ["node", "a.js"], stdout: "observed" }]),
  };
  x.tools = ["cmd:node"];
  x.suite = { isolated: true, before: check, check };
  const requiredFields = ["status", "id", "body", "pending"];
  const make = (fields: string[]) => ({
    ...x.acceptance!,
    preserve: [
      {
        action: "compare",
        expected: "unchanged",
        before: {
          action: "submit",
          expected: "record result",
          requiredFields: fields,
          captureOriginal: true,
        },
      },
    ],
    procedure: { ...sampleProcedure },
  });
  for (const fields of [[], ["id", "id"], requiredFields]) {
    const row = make(fields);
    bindOriginalChecks([row], [x.id]);
    if (fields === requiredFields) attachExamples([x], [row], []);
    else assert.throws(() => attachExamples([x], [row], []), /requiredFields/);
  }
  assert.match(verificationPlan(p).join("\n"), /status, id, body, pending/);
  const id = x.id + ".preserve1";
  let attempts = 0;
  const agent: Agent = async (_, c: any) => {
    assert.deepEqual(
      c.originalCases[0].original.requiredFields,
      requiredFields,
    );
    if (++attempts === 2)
      assert.match(c.previousFailure, /body \(omitted\), pending \(omitted\)/);
    return { runtime: "node", script: "console.log(1)" };
  };
  await captureBaselines(
    root,
    p,
    agent,
    opts.signal,
    noop,
    noop,
    async (_, step) => {
      if (step.runtime === "command") return pass();
      const row =
        attempts === 1
          ? { status: 200, id: 0 }
          : { status: 200, id: 0, body: [], pending: false };
      return { ok: true, exit: 0, output: JSON.stringify({ [id]: row }) };
    },
  );
  assert.equal(attempts, 2, b.originalIssue);
  assert.deepEqual(baselineGate(p)(x), []);
  for (const body of [null, "", "[redacted]", "not captured", undefined]) {
    b.originals![id] = JSON.stringify({
      status: 200,
      id: 0,
      body,
      pending: false,
    });
    assert.deepEqual(baselineGate(p)(x), [id]);
    assert.deepEqual(
      baselineGate(p)({ ...x, id: "other", writes: ["unrelated.js"] }),
      [],
    );
    assert.deepEqual(
      baselineGate(p)({ ...x, id: "writer", writes: ["a.js"] }),
      [id],
    );
  }
});

test("two rejected runner repairs trigger a new manager strategy before Luna retries", async (t) => {
  const { s, p, x, opts, ask } = await localReviewFixture(t);
  x.specialistReview = true;
  let repairs = 0,
    managers = 0,
    reviews = 0;
  const script = "const env = {};\nconsole.log('first')";
  await run(s, p, {
    ...opts,
    ask: async (role, c: any, signal) => {
      if (c.task?.id !== x.id) return ask(role, c, signal);
      if (role === "reviewer" && !reviews++)
        return {
          approved: false,
          sourceComplete: true,
          reason: "missing comparison",
          failure: "evidence",
          correction: "observe second",
          missingChecks: [{ key: "change", observe: "second value" }],
        };
      if (role === "manager") {
        managers++;
        assert.equal(c.changeStrategy.failures, 2);
        assert.match(c.changeStrategy.requiredApproach, /single helper/);
        return { action: "retry", reason: "collect the missing comparison" };
      }
      if (role === "verifier") {
        if (!c.repairTemplate) return { runtime: "node", script };
        repairs++;
        if (repairs === 2) {
          assert.match(c.repairFeedback, /original line.*1.*proposed line.*1/);
          assert.doesNotMatch(c.repairFeedback, /privateValue/);
        }
        if (repairs < 3)
          return {
            edits: [
              { before: "env = {}", after: "env = {example:'privateValue'}" },
            ],
          };
        assert.match(c.requiredApproach, /single helper/);
        return {
          edits: [
            {
              before: script,
              after:
                "function read(){\n  const env = {};\n  console.log('first');\n  console.log('second');\n}\nread()",
            },
          ],
        };
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", x.finding);
  assert.equal(managers, 1);
  assert.equal(repairs, 3);
  assert.equal(reviews, 2);
  assert.equal(x.repairStrategy, undefined);
});

test("isolated review reuses only explicitly confirmed unchanged cases and keeps FINAL independent", async (t) => {
  const { s, p, x, opts, ask } = await localReviewFixture(t);
  const { packCases } = await import("./delivery/isolated.ts");
  const { focusedSources } = await import("./delivery/review-scope.ts");
  x.specialistReview = true;
  let reviews = 0,
    final = 0;
  const check = {
    ...packCases({ runtime: "node", script: "" }, [
      { id: "correct", body: "console.log('old')" },
      {
        id: "stable",
        body: "//" + "unchanged".repeat(55) + "\nconsole.log('kept')",
      },
    ]),
    bindings: {
      change: "case:correct",
      preserve1: "case:stable",
      supplement: "case:correct",
    },
  };
  await run(s, p, {
    ...opts,
    ask: async (role, c: any, signal) => {
      if (role === "verifier" && c.task.id === x.id)
        return c.repairTemplate
          ? { edits: [{ before: "'old'", after: "'new'" }] }
          : check;
      if (role === "reviewer" && c.task.id === "FINAL") {
        final++;
        assert.equal(c.priorSourceReview, undefined);
      }
      if (role === "reviewer" && c.task.id === x.id) {
        if (!reviews++)
          return {
            approved: false,
            sourceComplete: true,
            confirmedIsolated: ["change", "preserve1"],
            coverage: ["unconfirmed", "kept"],
            reason: "need new",
            failure: "evidence",
            correction: "print new",
            missingChecks: [{ key: "change", observe: "new" }],
          };
        assert.deepEqual(c.priorSourceReview.confirmed, { preserve1: "kept" });
        assert.deepEqual(c.priorSourceReview.omittedCases, ["stable"]);
        assert.doesNotMatch(c.supplement.script, /unchangedunchanged/);
        assert.match(c.supplement.script, /console.log\('new'\)/);
        assert.match(c.observation.output, /new/);
        return {
          approved: true,
          reason: "checked changes",
          priorStillValid: true,
          coverage: ["new", "kept"],
        };
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", x.finding);
  assert.equal(reviews, 2);
  assert.equal(final, 1);
  const [prev, next] = p.evidence;
  const task = {
    ...x,
    verificationIssue: "evidence" as const,
    check: next.check,
    supplement: next.supplement,
    observation: { ...next.observation, caseProofs: { stable: "changed" } },
  };
  assert.equal(
    focusedSources(prev, prev.sourceReviewKey, task, [])?.priorSourceReview
      .confirmed,
    undefined,
  );
});

test("case findings expire on changed setup, body or output and cannot replace a required supplement", async (t) => {
  const { x, opts } = await localReviewFixture(t);
  const { packCases, isolatedRunner } = await import("./delivery/isolated.ts");
  const { primaryCoverage, isolatedCoverage } =
    await import("./delivery/review-scope.ts");
  const { handoff } = await import("./delivery/agents.ts");
  const setup = "const a=1",
    body = "console.log(a)";
  const make = (script = setup, line = body) => ({
    ...packCases({ runtime: "node", script }, [{ id: "only", body: line }]),
    bindings: { change: "case:only", preserve1: "case:only" },
  });
  const runCase = (check = make(), output = "1") =>
    isolatedRunner()(
      check,
      async () => ({ ok: true, exit: 0, output }),
      opts.signal,
    );
  const observation = await runCase();
  assert.ok(observation.caseProofs?.only);
  for (const other of [
    await runCase(make("const a=2")),
    await runCase(make(setup, "console.log(1)")),
    await runCase(make(), "2"),
  ])
    assert.notEqual(other.caseProofs?.only, observation.caseProofs.only);
  assert.equal(handoff({ observation }).observation.caseProofs, undefined);
  x.supplement = make();
  x.observation = observation;
  const keys = ["change", "preserve1"],
    gaps = [{ key: "change" }],
    r = {
      confirmedPrimary: ["preserve1"],
      confirmedIsolated: ["preserve1"],
      coverage: ["gap", "ok"],
    };
  assert.equal(primaryCoverage(x, keys, gaps, r), undefined);
  assert.equal(isolatedCoverage(x, keys, gaps, r), undefined);
  x.supplement.bindings!.preserve1 = "primary:1";
  x.acceptance!.preserve[0].needsSupplement = true;
  assert.equal(primaryCoverage(x, keys, gaps, r), undefined);
});

test("planning preflight collects missing rows and broken links and rebuilds a repeated patch without replaying the plan", async (t) => {
  const { prepare, assignments, ask } = setup(t, 3);
  let drafts = 0,
    reviews = 0;
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "planner") {
      drafts++;
      const invalid = { ...assignments[1], depends: ["UNKNOWN"] };
      if (drafts === 1)
        return { tasks: [invalid, assignments[2]], journey: "run" };
      assert.deepEqual(
        c.repair.ids,
        drafts === 2 ? ["R-001", "R-002"] : ["R-002"],
      );
      if (drafts === 2) assert.match(c.correction, /Missing R-001/);
      assert.match(c.correction, /UNKNOWN/);
      if (drafts === 2) return { tasks: [assignments[0], invalid] };
      if (drafts === 3) return { tasks: [invalid] };
      assert.equal(c.rebuild, true);
      return { tasks: [assignments[1]] };
    }
    if (role === "planReview") reviews++;
    return ask(role, c, signal);
  });
  assert.equal(p.reviewIssue, undefined);
  assert.deepEqual([drafts, reviews], [4, 1]);
});

test("Luna repairs only invalid examples and Astra rechecks dependencies and FINAL while retaining unrelated evidence", async (t) => {
  const { prepare, ask } = setup(t, 3);
  let repairs = 0,
    reviews = 0;
  const p = await prepare(async (role, c: any, signal) => {
    const data = await ask(role, c, signal);
    if (role === "planExamples") {
      assert.deepEqual(c.reviewIds, ["R-001"]);
      assert.match(c.errors["R-001"], /acceptance/);
      if (++repairs === 1) return { examples: [{ id: "R-001" }] };
      assert.match(c.strategy, /Reconstruct/);
      return {
        examples: [
          {
            id: "R-001",
            change: { action: "Check one", expected: "one" },
            preserve: [],
          },
        ],
      };
    }
    if (role === "planReview") {
      if (++reviews === 1) data.examples.shift();
      else {
        assert.deepEqual(c.reviewIds, ["R-001", "R-002", "FINAL"]);
        assert.deepEqual(
          c.priorReview.retained.map((r: any) => r.id),
          ["R-003"],
        );
        assert.equal(
          c.priorReview.candidates.find((r: any) => r.id === "R-001").change
            .expected,
          "one",
        );
        data.examples = data.examples.filter((r: any) =>
          c.reviewIds.includes(r.id),
        );
      }
    }
    return data;
  });
  assert.equal(p.reviewIssue, undefined);
  assert.deepEqual([repairs, reviews], [2, 2]);
  assert.equal(
    p.tasks.find((r) => r.id === "R-001")?.acceptance?.change.expected,
    "greeting",
  );
  assert.equal(
    p.tasks.find((r) => r.id === "R-003")?.acceptance?.change.action,
    "run R-003",
  );
});

test("a draft repair cannot approve itself or replace unrelated examples", async (t) => {
  const { prepare, ask } = setup(t, 2);
  let reviews = 0;
  const p = await prepare(async (role, c: any, signal) => {
    const data = await ask(role, c, signal);
    if (role === "planExamples")
      return { approved: true, examples: [{ id: "R-001" }] };
    if (role === "planReview") {
      if (++reviews === 1) data.examples.pop();
      else {
        assert.equal(c.reviewIds, undefined);
        return {
          approved: false,
          reason: "Unresolved gap",
          correction: "Missing coverage",
        };
      }
    }
    return data;
  });
  assert.ok(p.reviewIssue);
  assert.equal(p.status, "proposed");
  assert.deepEqual(p.approved, []);
});

test("structured approval requires each ID and only original-capable rows can request captures", async () => {
  const { exampleShape } = await import("./delivery/agents.ts");
  const { profile } = await import("./routing.ts");
  const shape: any = exampleShape(["A", "B"], ["B"], ["A", "B", "FINAL"]);
  const rows = shape.examples;
  assert.deepEqual(rows.required, ["A", "B", "FINAL"]);
  assert.equal(rows.additionalProperties, false);
  assert.equal(rows.properties.A.$ref, "#/$defs/ordinary");
  assert.equal(rows.properties.B.$ref, "#/$defs/original");
  assert.equal(rows.properties.FINAL.$ref, "#/$defs/journey");
  assert.doesNotMatch(JSON.stringify(shape.$defs.ordinary), /captureOriginal/);
  assert.match(JSON.stringify(shape.$defs.original), /captureOriginal/);
  assert.match(profile("planner", '{"repair":{}}').model, /luna/);
  assert.match(profile("planExamples", "{}").model, /luna/);
  assert.match(
    profile("planner", '{"repair":{},"rebuild":true}').model,
    /astra/,
  );
  assert.match(profile("planReview", '{"reviewIds":["FINAL"]}').model, /astra/);
});

test("setup-only planning repairs cannot rewrite original checks or expected results", async (t) => {
  const { prepare, ask } = setup(t, 2);
  let reviews = 0,
    repairs = 0;
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "planExamples") {
      repairs++;
      assert.equal(c.helpersOnly, true);
      assert.equal(c.documents, undefined);
      assert.deepEqual(c.reviewIds, ["FINAL"]);
      assert.deepEqual(c.procedures[0].procedure.setupCalls, ["invalid()"]);
      return {
        helpers: { FINAL: [] },
        examples: [{ id: "FINAL", change: { expected: "weakened" } }],
      };
    }
    const data = await ask(role, c, signal);
    if (role === "planner") data.journeyTools = ["node"];
    if (role === "planReview") {
      if (++reviews === 1)
        data.examples.at(-1).procedure = {
          ...sampleProcedure,
          supplement: "",
          setupCalls: ["invalid()"],
        };
      else {
        assert.deepEqual(c.reviewIds, ["FINAL"]);
        assert.equal(c.priorReview.retained.length, 2);
        const row = c.priorReview.candidates[0];
        assert.deepEqual(row.procedure.setupCalls, []);
        assert.equal(row.change.expected, "greeting");
        assert.equal(row.procedure.timing, sampleProcedure.timing);
        data.examples = [row];
      }
    }
    return data;
  });
  assert.equal(p.reviewIssue, undefined);
  assert.deepEqual([repairs, reviews], [1, 2]);
});

test("non-script setup names are corrected locally and require independent confirmation", async (t) => {
  const { prepare, ask } = setup(t, 1);
  let reviews = 0;
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "planExamples")
      assert.fail("no script can call a helper here");
    const data = await ask(role, c, signal);
    if (role === "planner") data.journeyTools = ["cmd:go"];
    if (role === "planReview") {
      if (++reviews === 1)
        data.examples.at(-1).procedure = {
          ...sampleProcedure,
          supplement: "",
          setupCalls: ["invalid()"],
        };
      else {
        assert.deepEqual(c.reviewIds, ["FINAL"]);
        assert.deepEqual(c.priorReview.originalErrors, [
          { id: "FINAL", setupCalls: ["invalid()"] },
        ]);
        assert.deepEqual(c.priorReview.candidates[0].procedure.setupCalls, []);
        data.examples = c.priorReview.candidates;
      }
    }
    return data;
  });
  assert.equal(p.reviewIssue, undefined);
  assert.equal(reviews, 2);
});

test("planning rechecks follow shared features, file consumers, verification dependencies and command suites", async () => {
  const { affectedChecks } = await import("./delivery/plan-examples.ts");
  const task = (id: string, fields: object = {}) =>
    ({
      id,
      title: id,
      reads: [],
      writes: [],
      depends: [],
      ...fields,
    }) as unknown as import("./delivery/graph.ts").Task;
  const suite = { check: { script: "shared" } };
  const tasks = [
    task("A", { feature: "login" }),
    task("E", { suite }),
    task("D", { verifyAfter: ["C"], suite }),
    task("C", { reads: ["state"] }),
    task("B", { feature: "login", writes: ["state"] }),
    task("Independent"),
    task("FINAL"),
  ];
  assert.deepEqual(affectedChecks(tasks, ["A"]).sort(), [
    "A",
    "B",
    "C",
    "D",
    "E",
    "FINAL",
  ]);
  assert.deepEqual(affectedChecks(tasks, ["FINAL"]), ["FINAL"]);
});
test("duplicate assignments require a single replacement and unknown owners require a complete draft", async () => {
  const { assignmentGaps, mergeRepair } =
    await import("./delivery/plan-repair.ts");
  const a = { id: "A", title: "A", depends: [], writes: [], reads: [] };
  const tasks = [a, a];
  const gaps = assignmentGaps(tasks, ["A"])!;
  assert.deepEqual(gaps.scope, { ids: ["A"], fields: [] });
  assert.deepEqual(mergeRepair({ tasks }, gaps.scope!, { tasks: [a] }).tasks, [
    a,
  ]);
  assert.equal(assignmentGaps(tasks, ["B"])!.scope, undefined);
});

test("approval and rejection have mutually exclusive evidence requirements", async () => {
  const { exampleShape, verdictShape } = await import("./delivery/agents.ts");
  const { examples } = exampleShape(["A"], [], ["A", "FINAL"]);
  const schema: any = verdictShape(examples);
  const [pass, fail] = schema.properties.verdict.anyOf;
  assert.deepEqual(pass.properties.approved.enum, [true]);
  assert.ok(pass.required.includes("examples"));
  assert.deepEqual(pass.properties.examples.required, ["A", "FINAL"]);
  assert.equal(pass.properties.examples.type, "object");
  assert.deepEqual(fail.properties.approved.enum, [false]);
  assert.ok(fail.required.includes("correction"));
  assert.equal(fail.properties.correction.minLength, 1);
  assert.equal(fail.properties.examples, undefined);
});

test("independent repair packets preserve linked work, citations and scope while excluding unrelated source bodies", async () => {
  const { repairGroups, repairPacket } =
    await import("./delivery/plan-repair.ts");
  const tasks = ["A", "B", "C", "D"].map((id) => ({
    id,
    depends: [],
    writes: [id + ".ts"],
    reads: [],
  }));
  const plan = {
    tasks,
    sharedDecisions: [{ decision: "keep transaction", tasks: ["A", "B"] }],
  };
  const groups = repairGroups(plan, {
    ids: ["A", "B", "C"],
    fields: ["browserPlan"],
  });
  assert.deepEqual(groups, [
    { ids: ["A", "B"], fields: [] },
    { ids: ["C"], fields: [] },
    { ids: [], fields: ["browserPlan"] },
  ]);
  const context = {
    project: { outcomes: tasks },
    notes: ["no migration"],
    reviewedSources: ["keep ordering"],
    sources: tasks.map((t) => ({
      path: t.writes[0],
      content: "x".repeat(9000),
    })),
  };
  const packet = repairPacket(context, plan, groups[0], "check C.ts");
  assert.deepEqual(
    packet.sources.map((s: any) => s.path),
    ["A.ts", "B.ts", "C.ts"],
  );
  assert.deepEqual(packet.omittedSources, ["D.ts"]);
  assert.deepEqual(packet.project, context.project);
  assert.deepEqual(packet.notes, context.notes);
  assert.deepEqual(packet.reviewedSources, context.reviewedSources);
  assert.ok(JSON.stringify(packet).length < JSON.stringify(context).length);
});

test("timed out Luna planning patches retry under Astra with the same scope before independent review", async (t) => {
  const { prepare, ask } = setup(t, 2);
  const { profile } = await import("./routing.ts");
  const routes: string[] = [];
  let reviews = 0;
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "planner" && c.repair) {
      routes.push(profile(role, JSON.stringify(c)).model);
      assert.deepEqual(c.repair.ids, ["R-001"]);
      if (routes.length === 1) throw Error("Codex timed out");
      return { tasks: c.repair.tasks };
    }
    if (role === "planReview" && ++reviews === 1)
      return {
        approved: false,
        affectedTasks: ["R-001"],
        correction: "inspect the greeting",
      };
    return ask(role, c, signal);
  });
  assert.deepEqual(routes, ["gpt-6-luna", "gpt-6.3-astra"]);
  assert.equal(reviews, 2);
  assert.equal(p.status, "proposed");
  assert.equal(p.reviewIssue, undefined);
});

test("oversized final replay gets a bounded selection repair and a fresh independent verdict", async (t) => {
  const { prepare, ask } = setup(t, 3);
  let reviews = 0,
    repairs = 0;
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "planReplay") {
      repairs++;
      assert.ok(c.choices.every((o: any) => o.repeatCases.length < 3));
      for (const row of c.choices) {
        assert.ok(row.characters <= 12000);
        assert.equal(row.slots, 11);
        assert.ok(row.checks <= 24);
      }
      if (repairs === 1) return { repeatCases: [], replacements: [] };
      const choice = c.choices.find((o: any) => o.repeatCases.length === 2);
      return {
        repeatCases: choice.repeatCases,
        replacements: choice.replace.map((id: string) => ({
          id,
          checkpoint: "Confirm result " + id,
        })),
      };
    }
    const result = await ask(role, c, signal);
    if (role === "planReview") {
      if (++reviews === 1) {
        for (const row of result.examples) {
          if (row.id === "FINAL")
            row.procedure = {
              ...sampleProcedure,
              supplement: "",
              checkpoints: ["Sign out"],
              repeatCases: ["R-001", "R-002", "R-003"],
            };
          else
            row.edgeCases = Array.from({ length: 8 }, (_, n) => ({
              action: row.id + " boundary " + n,
              expected: "checked",
            }));
        }
      } else {
        assert.deepEqual(c.reviewIds, ["FINAL"]);
        assert.equal(c.priorReview.retained.length, 3);
        assert.equal(c.priorReview.replayReplacements.length, 1);
        assert.equal(c.priorReview.replayBudget.checks, 19);
        assert.equal(c.priorReview.replayBudget.sources.length, 19);
        result.examples = c.priorReview.candidates;
      }
    }
    return result;
  });
  assert.equal(p.reviewIssue, undefined);
  assert.deepEqual([reviews, repairs], [2, 2]);
  assert.equal(
    p.tasks.at(-1)?.acceptance?.procedure?.checkpoints?.[0],
    "Sign out",
  );
  assert.equal(p.tasks.at(-1)?.acceptance?.linkedCases?.length, 19);
  assert.deepEqual(p.approved, []);
});

test("split corrections merge before review and never grant execution", async (t) => {
  const { prepare, ask } = setup(t, 3);
  let reviews = 0;
  const batches: string[][] = [];
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "planner" && c.repair) {
      batches.push([...c.repair.ids, ...c.repair.fields]);
      if (c.repair.fields.length) {
        assert.equal(c.verificationAssignments.length, 3);
        assert.equal(c.repair.graph[0].title, "updated R-001");
        assert.equal(c.repair.graph[2].title, "updated R-003");
        return { journey: "run both commands" };
      }
      return {
        tasks: c.repair.tasks.map((r: Assignment) => ({
          ...r,
          title: "updated " + r.id,
        })),
      };
    }
    if (role === "planReview") {
      if (++reviews === 1)
        return {
          approved: false,
          affectedTasks: ["R-001", "R-003"],
          affectedSections: ["journey"],
          correction: "Update two titles and their combined check",
        };
      assert.equal(c.proposal.tasks[1].title, "Print 2");
      assert.equal(c.proposal.journey, "run both commands");
    }
    return ask(role, c, signal);
  });
  assert.deepEqual(batches, [["R-001"], ["R-003"], ["journey"]]);
  assert.equal(reviews, 2);
  assert.equal(p.status, "proposed");
  assert.equal(p.reviewIssue, undefined);
  assert.deepEqual(p.approved, []);
});

test("replay repair falls back to full review when checkpoints cannot fit", async (t) => {
  const { prepare, ask } = setup(t, 3);
  let reviews = 0;
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "planReplay")
      assert.fail("no valid subset can retain checkpoints");
    const result = await ask(role, c, signal);
    if (role === "planReview") {
      reviews++;
      assert.equal(c.reviewIds, undefined);
      for (const row of result.examples) {
        if (row.id === "FINAL")
          row.procedure = {
            ...sampleProcedure,
            supplement: "",
            checkpoints: Array.from({ length: 12 }, (_, i) => "check " + i),
            repeatCases: ["R-001", "R-002", "R-003"],
          };
        else
          row.edgeCases = Array.from({ length: 8 }, (_, n) => ({
            action: row.id + " boundary " + n,
            expected: "checked",
          }));
      }
    }
    return result;
  });
  assert.equal(reviews, 2);
  assert.match(p.reviewIssue!, /Narrow repeatCases/);
  assert.equal(p.status, "proposed");
  assert.deepEqual(p.approved, []);
});

test("one planning patch fixes every consumer of a non-writing verification producer", async (t) => {
  const { prepare, assignments, ask } = setup(t, 4);
  let drafts = 0,
    reviews = 0;
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "planner") {
      if (++drafts === 1)
        return {
          tasks: assignments.map((a, i) =>
            i === 3
              ? { ...a, writes: [], reads: ["R-001.js"] }
              : { ...a, verifyAfter: ["R-004"] },
          ),
          journey: "run",
        };
      assert.deepEqual(
        c.repair.ids,
        assignments.slice(0, 3).map((a) => a.id),
      );
      assert.match(c.correction, /R-004/);
      return { tasks: assignments.slice(0, 3) };
    }
    if (role === "planReview") reviews++;
    return ask(role, c, signal);
  });
  assert.equal(p.reviewIssue, undefined);
  assert.deepEqual([drafts, reviews], [2, 1]);
});

test("disposable Python originals follow planned sibling imports, repair setup and hold only affected writes", async (t) => {
  const { root, prepare, assignments, opts, ask } = setup(t, 3);
  mkdirSync(join(root, "pkg"));
  writeFileSync(
    join(root, "pkg/main.py"),
    "from . import (first,\n second as other)\nvalue = first.x + other.x\n",
  );
  for (const name of ["first", "second", "outside"])
    writeFileSync(join(root, "pkg/" + name + ".py"), "x=21\n");
  Object.assign(assignments[0], {
    writes: ["pkg/main.py"],
    tools: ["python"],
    permissions: ["workspace-write"],
  });
  Object.assign(assignments[1], {
    depends: [],
    writes: ["pkg/first.py"],
    reads: ["pkg/second.py"],
  });
  const p = await prepare(async (role, c: any, signal) => {
    const data = await ask(role, c, signal);
    if (role === "planReview") {
      assert.deepEqual(c.verificationPlan[0].linkedInputs, [
        "pkg/first.py",
        "pkg/second.py",
      ]);
      data.examples[0].preserve[0].before = {
        action: "print value",
        expected: "42",
      };
    }
    return data;
  });
  assert.equal(p.reviewIssue, undefined);
  const [a, b, d] = p.tasks;
  p.mode = "autonomous";
  p.status = "running";
  a.approvedPermissions = ["workspace-write"];
  const { captureBaselines } = await import("./delivery/baseline.ts");
  const { baselineGate } = await import("./delivery/original-checks.ts");
  const record = p.baseline![a.id];
  assert.ok(!record.files.includes("pkg/outside.py"));
  let attempts = 0;
  const agent: Agent = async (_, c: any) => {
    if (c.task.id !== a.id)
      return { runtime: "node", script: "console.log(42)" };
    attempts++;
    if (attempts === 2) {
      assert.match(c.correction, /ModuleNotFoundError/);
      assert.equal(c.failedBaseline, "import absent_module");
    }
    if (attempts === 4) {
      assert.match(c.correction, /bounded worker polling/);
      assert.match(c.failedBaseline, /asyncio.wait_for/);
    }
    return {
      runtime: "python",
      script: [
        "import absent_module",
        "assert False",
        "import asyncio\nasync def main(): await asyncio.wait_for(asyncio.sleep(1),0.001)\nasyncio.run(main())",
        "from pkg.main import value\nprint(value)",
      ][attempts - 1],
    };
  };
  const capture = () =>
    captureBaselines(root, p, agent, opts.signal, noop, noop);
  await capture();
  assert.equal(attempts, 2, record.evidence);
  assert.deepEqual(baselineGate(p)(b), [a.id]);
  assert.deepEqual(baselineGate(p)(d), []);
  d.changes = d.writes;
  await capture();
  assert.equal(attempts, 4, record.evidence);
  assert.equal(record.status, "observed", record.evidence);
  assert.match(record.evidence!, /42/);
  assert.deepEqual(baselineGate(p)(b), []);
});

test("matching local feature originals share evidence and verifier design but keep independent approvals", async (t) => {
  const { root, prepare, opts } = setup(t, 3);
  const p = await prepare();
  p.mode = "autonomous";
  p.status = "running";
  writeFileSync(join(root, "existing.js"), "console.log(1)");
  const { baselinePlan, captureBaselines, baselineReport } =
    await import("./delivery/baseline.ts");
  const { groupFor } = await import("./delivery/groups.ts");
  const { environment } = await import("./delivery/environment.ts");
  const tasks = p.tasks.slice(0, 3);
  for (const x of tasks) {
    Object.assign(x, {
      stage: "verify",
      feature: "printing",
      instructions: "Print the value",
      tools: ["node"],
      depends: [],
      reads: ["existing.js"],
      writes: [],
      permissions: ["workspace-write"],
      approvedPermissions: ["workspace-write"],
    });
    x.acceptance!.preserve[0].before = {
      action: "print",
      expected: x === tasks[2] ? "two" : "one",
    };
    x.readiness = await environment(root, opts.signal).inspect(x.tools!, {
      permissions: x.permissions,
      approvedPermissions: x.approvedPermissions,
    });
  }
  p.baseline = baselinePlan(root, tasks, ["existing.js"]);
  let calls = 0;
  await captureBaselines(
    root,
    p,
    async () => ({ runtime: "node", script: "console.log(1)" }),
    opts.signal,
    noop,
    noop,
    async () => {
      calls++;
      return pass();
    },
  );
  assert.equal(calls, 2, baselineReport(p).join("\n"));
  const [a, b, d] = tasks;
  assert.equal(p.baseline[b.id].sharedFrom, a.id);
  assert.equal(p.baseline[d.id].sharedFrom, undefined);
  assert.deepEqual(groupFor(a, tasks), tasks);
  b.approvedPermissions = [];
  assert.deepEqual(groupFor(a, tasks), [a, d]);
});

test("corrected standalone check can reuse only unchanged source findings with explicit undisputed primary bindings", async (t) => {
  const { p, x, root, opts } = await localReviewFixture(t);
  const { environment } = await import("./delivery/environment.ts");
  const { sourceKey, focusedSources, primaryCoverage } =
    await import("./delivery/review-scope.ts");
  delete x.suite;
  x.tools = ["node"];
  x.readiness = await environment(root, opts.signal).inspect(x.tools, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  x.check = { runtime: "node", script: "console.log(1)" };
  x.snapshot = "current";
  x.observation = await pass();
  x.verificationIssue = "evidence";
  const key = sourceKey(p, x, "current", {});
  assert.ok(key);
  const previous = {
    id: x.id,
    revision: x.revision,
    snapshot: x.snapshot,
    time: "before",
    observation: await pass(),
    check: x.check,
    review: "source checked",
    diagnosis: "missing observation",
    missingChecks: [{ key: "change", observe: "show change" }],
    sourceReviewKey: key,
    coverageGap: true,
  };
  const files = [{ path: "unchanged.js", content: "x".repeat(3000) }];
  assert.equal(focusedSources(previous, key, x, files), undefined);
  x.check = { runtime: "node", script: "console.log(2)" };
  assert.equal(sourceKey(p, x, "current", {}), key);
  assert.ok(focusedSources(previous, key, x, files));
  assert.equal(
    sourceKey(p, { ...x, title: "authentication" }, "current", {}),
    undefined,
  );
  assert.equal(
    sourceKey(p, { ...x, origin: "integration" }, "current", {}),
    undefined,
  );
  x.supplement = {
    runtime: "node",
    script: "console.log(3)",
    bindings: { change: "primary:1", preserve1: "primary:2" },
  };
  const rows = () =>
    primaryCoverage(x, ["change", "preserve1"], [{ key: "preserve1" }], {
      confirmedPrimary: ["change"],
      coverage: ["printed", "missing"],
    });
  x.acceptance!.change.needsSupplement = true;
  assert.equal(rows(), undefined);
  delete x.acceptance!.change.needsSupplement;
  x.supplement.bindings!.change = "primary:unknown";
  assert.equal(rows(), undefined);
  x.supplement.bindings!.change = "primary:1";
  assert.deepEqual(rows(), { change: "printed" });
  x.supplement.bindings!.preserve1 = "primary:1";
  assert.equal(rows(), undefined);
});
test("local setup hints require a matching reviewed script, current files and the same setup", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { signature } = await import("./delivery/workspace.ts");
  const { procedureHints } = await import("./delivery/procedures.ts");
  const { environment } = await import("./delivery/environment.ts");
  delete x.suite;
  x.tools = ["node"];
  x.feature = "display";
  x.stage = "done";
  x.verdict = "approved";
  x.readiness = await environment(root, opts.signal).inspect(x.tools, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  x.snapshot = signature(root, x.reads);
  x.check = { runtime: "node", script: "console.log('first')" };
  p.evidence.push({
    id: x.id,
    time: "now",
    revision: x.revision,
    snapshot: x.snapshot,
    check: x.check,
    review: x.verdict,
    observation: await pass(),
  });
  const peer = structuredClone(x);
  peer.id = "R-002";
  peer.stage = "verify";
  delete peer.check;
  assert.equal(procedureHints(root, p, peer)?.[0].setup, x.check.script);
  peer.acceptance!.procedure!.setup = "different";
  assert.equal(procedureHints(root, p, peer), undefined);
  peer.acceptance!.procedure!.setup = sampleProcedure.setup;
  const previous = x.check;
  x.check = { ...previous, script: "console.log('changed')" };
  assert.equal(procedureHints(root, p, peer), undefined);
  x.check = previous;
  writeFileSync(join(root, "fixture.js"), "changed");
  assert.equal(procedureHints(root, p, peer), undefined);
});

test("failed local original holds a related writer while independent work finishes and resumes through FINAL", async (t) => {
  const { s, root, prepare, assignments, ask, opts } = setup(t, 3);
  writeFileSync(join(root, "R-002.js"), "console.log('old')");
  assignments[0].reads = ["R-002.js"];
  assignments[0].tools = ["node"];
  assignments[1].depends = [];
  const p = await prepare();
  p.status = "running";
  p.mode = "autonomous";
  const [owner, writer, independent] = p.tasks;
  owner.acceptance!.preserve[0].before = {
    action: "read original",
    expected: "old",
  };
  let retry = false;
  const options = {
    ...opts,
    ask: async (role: Parameters<Agent>[0], c: any, signal: AbortSignal) => {
      if (role === "verifier" && c.task?.action === "read original")
        return {
          runtime: "node",
          script: retry
            ? "require('./R-002.js')"
            : "throw new Error('assertion failed')",
        };
      return ask(role, c, signal);
    },
  };
  await run(s, p, options);
  assert.equal(p.status, "blocked", owner.finding);
  assert.equal(independent.stage, "done");
  assert.equal(
    readFileSync(join(root, "R-002.js"), "utf8"),
    "console.log('old')",
  );
  assert.equal(existsSync(join(root, "R-001.js")), false);
  assert.equal(p.baseline![owner.id].status, "failed check");
  retry = true;
  p.status = "running";
  await run(s, p, options);
  assert.equal(p.baseline![owner.id].status, "observed");
  assert.equal(writer.stage, "done", writer.finding);
  assert.equal(p.status, "complete", owner.finding);
  assert.equal(p.evidence.at(-1)?.id, "FINAL");
});

test("FINAL validates declared order and never schedules a later replay past a gap", async (t) => {
  const { prepare } = setup(t, 3);
  const { tasks } = await prepare();
  const [a, b, c, f] = tasks;
  const { selectReplays, validateProcedure } =
    await import("./delivery/procedures.ts");
  for (const task of tasks) {
    task.permissions = ["workspace-write"];
    task.tools = ["node", "cmd:node"];
  }
  f.suite = {
    isolated: true,
    check: {
      runtime: "command",
      script: JSON.stringify([{ argv: ["node", "app.js"], stdout: "ok" }]),
    },
  };
  const order = [a.id, b.id, c.id];
  const proc = {
    ...sampleProcedure,
    repeatCases: order,
    timing: "R-001 then R-002 then R-003",
  };
  assert.throws(
    () =>
      validateProcedure({ ...proc, timing: "R-001 then R-003 then R-002" }, f),
    /replay order/,
  );
  assert.throws(
    () => validateProcedure({ ...proc, replayScripts: [b.id] }, f),
    /ordered subset/,
  );
  f.acceptance!.procedure = validateProcedure(proc, f);
  b.permissions!.push("external-network");
  selectReplays(tasks);
  assert.deepEqual(f.acceptance!.procedure.replayScripts, [a.id]);
  a.permissions!.push("external-network");
  selectReplays(tasks);
  assert.equal(f.acceptance!.procedure.replayScripts, undefined);
  assert.deepEqual(f.acceptance!.procedure.repeatCases, order);
});

test("evidence mapping resolves unique draft lines locally and repairs only invalid references", async () => {
  const { ensureBindings } = await import("./delivery/agents.ts");
  const { missingBindings } =
    await import("./delivery/verification-contract.ts");
  const signal = new AbortController().signal;
  const make = () => ({
    runtime: "python" as const,
    script:
      "# comment\nassert before == after\nassert result == 42\nprint(result)\nprint(result)",
    bindings: { change: "line:3", preserve1: "`assert before == after`" },
  });
  const keys = ["change", "preserve1"];
  const local = make();
  await ensureBindings(
    keys,
    local,
    undefined,
    undefined,
    signal,
    false,
    async () => assert.fail("no mapper required"),
  );
  assert.deepEqual(local.bindings, {
    change: "assert result == 42",
    preserve1: "assert before == after",
  });
  assert.deepEqual(
    missingBindings(keys, {
      ...local,
      script: local.script.replace("42", "43"),
    }),
    ["change"],
  );
  for (const [invalid, replacement] of [
    ["line:4", "line:3"],
    ["line:1", "line:1"],
    ["line:93", ""],
  ]) {
    const check = make();
    check.bindings.change = invalid;
    let requests = 0;
    const resolve = ensureBindings(
      keys,
      check,
      undefined,
      undefined,
      signal,
      false,
      async (input, _prompt, schema) => {
        const ctx = JSON.parse(input);
        if (++requests === 1) {
          assert.deepEqual(ctx.missing, ["change"]);
          return { locations: { change: "invalid reference" } };
        }
        assert.equal(ctx.check, undefined);
        assert.deepEqual(ctx.unresolved, ["change"]);
        assert.deepEqual(
          (schema as any).properties.locations.properties.change.enum,
          ["line:2", "line:3", ""],
        );
        assert.deepEqual(
          ctx.lines.map((l: any) => l.ref),
          ["line:2", "line:3"],
        );
        return { locations: { change: replacement } };
      },
    );
    if (replacement === "line:3") {
      await resolve;
      assert.deepEqual(check.bindings, local.bindings);
    } else {
      await assert.rejects(resolve, /invalid verification locations: change/);
      assert.equal(check.bindings.change, invalid);
    }
    assert.equal(requests, 2);
    assert.equal(check.script, local.script);
  }
});

test("FINAL receives a bounded correction after successful navigation repair and drops stale advice", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { rememberSupplement, verifiedCorrections } =
    await import("./delivery/procedures.ts");
  const { environment } = await import("./delivery/environment.ts");
  const { signature } = await import("./delivery/workspace.ts");
  x.readiness = await environment(root, opts.signal).inspect(x.tools!, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  const commands = [
    ...JSON.parse(x.suite!.check.script),
    { argv: ["node", "fixture.js", "extra"], stdout: "ok\n" },
  ];
  x.suite!.check.script = JSON.stringify(commands);
  x.check = x.suite!.check;
  x.stage = "done";
  x.verdict = "approved";
  x.snapshot = signature(root, x.reads);
  x.supplement = {
    runtime: "node",
    script: "document.querySelectorAll('span')",
  };
  x.observation = await pass();
  const next = {
    id: x.id,
    time: "now",
    revision: x.revision,
    snapshot: x.snapshot,
    check: x.check,
    supplement: x.supplement,
    observation: x.observation,
    review: x.verdict,
  };
  const direction = {
    category: "selector" as const,
    target: "history",
    expected: "open list first",
    observed: "timeout",
    why: "wrong page",
    fix: "open list after reload",
    preserve: "all assertions",
    confirm: "read history",
  };
  p.evidence.push(
    {
      ...next,
      review: undefined,
      supplement: { runtime: "node", script: "document.querySelector('span')" },
      diagnosis: "navigation issue",
      direction,
      observation: { ok: false, exit: 1, output: "private prior output" },
    },
    next,
  );
  rememberSupplement(p, x);
  const f = {
    ...structuredClone(x),
    id: "FINAL",
    origin: "integration" as const,
    depends: [x.id],
  };
  f.suite!.check.script = JSON.stringify([...commands].reverse());
  const hints = () => verifiedCorrections(root, p, f);
  assert.deepEqual(hints(), [
    {
      multipleMatches: ["span"],
      from: x.id,
      target: "history",
      expected: "open list first",
      fix: "open list after reload",
    },
  ]);
  f.suite!.check.script = JSON.stringify([
    commands[1],
    { ...commands[0], stdout: "changed" },
  ]);
  assert.equal(hints(), undefined);
  f.suite!.check.script = JSON.stringify(commands);
  assert.equal(hints()?.length, 1);
  f.approvedPermissions = [];
  assert.equal(hints(), undefined);
  f.approvedPermissions = x.approvedPermissions;
  next.revision++;
  assert.equal(hints(), undefined);
  next.revision--;
  writeFileSync(join(root, "fixture.js"), "different");
  assert.equal(hints(), undefined);
});

test("a remapped correction retains only unchanged reviewed primary locations", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { sourceKey, focusedSources } =
    await import("./delivery/review-scope.ts");
  const { environment } = await import("./delivery/environment.ts");
  x.readiness = await environment(root, opts.signal).inspect(x.tools!, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  x.check = x.suite!.check;
  x.snapshot = "same";
  x.verificationIssue = "evidence";
  x.observation = {
    ok: true,
    exit: 0,
    output: "primary\nSupplemental observations:\nold",
  };
  x.supplement = {
    runtime: "node",
    script: "old()",
    bindings: { change: "old()", preserve1: "primary:1" },
  };
  const key = sourceKey(p, x, "same", {});
  assert.ok(key);
  const prev = {
    id: x.id,
    revision: x.revision,
    snapshot: x.snapshot,
    time: "before",
    observation: x.observation,
    check: x.check,
    supplement: x.supplement,
    review: "checked",
    diagnosis: "gap",
    missingChecks: [{ key: "change", observe: "show change" }],
    coverageGap: true,
    sourceReviewKey: key,
    primaryCoverage: { preserve1: "proved" },
  };
  x.observation = {
    ...x.observation,
    output: "primary\nSupplemental observations:\nnew",
  };
  x.supplement = {
    runtime: "node",
    script: "newCheck()",
    bindings: { change: "newCheck()", preserve1: "primary:1" },
  };
  const retained = () =>
    focusedSources(prev, sourceKey(p, x, "same", {}), x, [])?.priorSourceReview
      .confirmed;
  assert.deepEqual(retained(), { preserve1: "proved" });
  x.supplement.bindings!.change = "primary:1";
  assert.equal(retained(), undefined);
  x.supplement.bindings!.change = "newCheck()";
  x.supplement.bindings!.preserve1 = "newCheck()";
  assert.equal(retained(), undefined);
  x.supplement.bindings!.preserve1 = "primary:1";
  x.observation.output = "other\nSupplemental observations:\nnew";
  assert.equal(retained(), undefined);
});

test("the FINAL verifier receives the entire ordered remainder when the first reviewed check has no reusable script", async (t) => {
  const { s, prepare, assignments, ask, opts } = setup(t, 2);
  assignments[0].tools = ["cmd:node"];
  assignments[1].tools = ["node"];
  const p = await prepare();
  p.status = "running";
  const [a, b, f] = p.tasks;
  const primary = {
    runtime: "command" as const,
    script: JSON.stringify([
      { argv: ["node", "R-001.js"], stdout: "result 1\n" },
    ]),
  };
  f.suite = { isolated: true, check: primary };
  f.tools = ["cmd:node", "node"];
  f.acceptance!.procedure = {
    ...sampleProcedure,
    repeatCases: [a.id, b.id],
    replayScripts: [a.id, b.id],
  };
  const { linkFinalCases } = await import("./delivery/acceptance.ts");
  linkFinalCases(p.tasks);
  let handed = false;
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, c: any, signal) => {
      if (role === "verifier" && c.task.id === a.id) return primary;
      if (role === "verifier" && c.task.id === f.id) {
        assert.ok(b.componentStamp);
        assert.equal(c.freshComponents, undefined);
        assert.deepEqual(c.remainingReplayOrder, [a.id, b.id]);
        handed = true;
      }
      const r = await ask(role, c, signal);
      if (role === "reviewer" && c.task.id === f.id)
        r.coverage.push(...f.acceptance!.linkedCases!.map(() => "fresh"));
      return r;
    },
  });
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-4)));
  assert.equal(handed, true);
});

test("each original comparison requires distinct command evidence or named observations", async (t) => {
  const { x, p } = await localReviewFixture(t);
  const { bindOriginalChecks } = await import("./delivery/agents.ts");
  const { attachRows, exampleKeys, describeExamples } =
    await import("./delivery/acceptance.ts");
  x.suite!.before = x.suite!.check;
  function plan(
    quote: string,
    needsSupplement = false,
    requiredFields: string[] = [],
    duplicate = false,
  ) {
    const before = {
      action: "open",
      expected: "works",
      captureOriginal: false,
      commandEvidence: quote,
      requiredFields,
    };
    const row = {
      id: x.id,
      change: { action: "submit", expected: "pending" },
      relatedEffect: {
        scope: "independent" as const,
        action: "inspect sibling while pending",
        expected: "remains available",
        needsSupplement: true,
      },
      preserve: [
        { action: "reload", expected: "works", needsSupplement, before },
        ...(duplicate
          ? [
              {
                action: "refresh second",
                expected: "works",
                before: { ...before },
              },
            ]
          : []),
      ],
      procedure: { ...sampleProcedure },
    };
    bindOriginalChecks([row], [x.id]);
    attachRows([x], [row], []);
    return x.acceptance!;
  }
  assert.throws(() => plan("unseen"), /distinct original/);
  assert.throws(() => plan("o"), /distinct original/);
  assert.throws(() => plan("ok", false, [], true), /preserve2/);
  assert.throws(() => plan("ok", true), /requiredFields/);
  const a = plan("ok");
  assert.deepEqual(a.procedure!.originalChecks, []);
  assert.deepEqual(exampleKeys(a), ["change", "preserve1", "edge1"]);
  assert.match(describeExamples(a).join(" "), /another target.*independent/);
  const { verificationPlan } = await import("./delivery/verification-plan.ts");
  const { requiresSupplement } =
    await import("./delivery/verification-contract.ts");
  assert.equal(requiresSupplement(a, "edge1"), true);
  assert.match(
    verificationPlan(p).join("\n"),
    /Original command must show · "ok"/,
  );
  assert.match(verificationPlan(p).join("\n"), /Second target · independent/);
  const captured = plan("", true, ["originalState"]);
  assert.deepEqual(captured.procedure!.originalChecks, ["preserve1"]);
  assert.equal(captured.preserve[0].before?.commandEvidence, undefined);
});

test("insertion resolves whole lines despite indentation but never guesses between repeated cases", async () => {
  const { ensureBindings } = await import("./delivery/agents.ts");
  const signal = new AbortController().signal;
  const script = "if ready:\n    value = load()\n    other_value = load()";
  const make = (script: string) => ({
    runtime: "python" as const,
    script,
    bindings: { change: "" },
  });
  const insert = (check: ReturnType<typeof make>, afterLine: string) =>
    ensureBindings(
      ["change"],
      check,
      undefined,
      undefined,
      signal,
      true,
      async () => ({
        locations: { change: "assert value == 42" },
        additions: [{ afterLine, newLines: "    assert value == 42" }],
      }),
    );
  const check = make(script);
  await insert(check, "value = load()");
  assert.equal(
    check.script,
    script.replace("    other", "    assert value == 42\n    other"),
  );
  for (const anchor of [
    "value = load()",
    "__DELIBERATOR_CASE__ id",
    "missing()",
  ]) {
    const bad = make(script + "\nvalue = load()");
    await assert.rejects(insert(bad, anchor), /insertion/);
    assert.equal(bad.script, script + "\nvalue = load()");
  }
});

test("browser preflight maps collection mistakes to the containing script", async () => {
  const { browserProblem } = await import("./delivery/browser-preflight.ts");
  assert.match(
    browserProblem([
      [40, "const x=1;\ndocument.querySelectorAll('button').click()"],
    ])!,
    /Line 41.*collection.*click/,
  );
  for (const s of [
    "document.querySelectorAll('button')[0].click()",
    "document.querySelector('button').click()",
    "// document.querySelectorAll('button').click()",
    `const note="document.querySelectorAll('button').click()"`,
  ])
    assert.equal(browserProblem([[1, s]]), undefined);
});

test("rejected FINAL replacements get a scoped multi-checkpoint repair and an independent vote", async (t) => {
  const { prepare, ask } = setup(t, 3);
  let repairs = 0,
    reviews = 0;
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "planReplay") {
      repairs++;
      const choice = c.choices.find((v: any) => v.replace.length === 1);
      const id = choice.replace[0];
      if (repairs === 2) {
        assert.equal(c.choices.length, 1);
        assert.match(c.reviewerFeedback, /split/);
        assert.equal(c.availableCheckpoints, 11);
      }
      return {
        repeatCases: choice.repeatCases,
        replacements: (repairs === 1
          ? ["partial"]
          : ["observe in progress", "observe after failure"]
        ).map((checkpoint) => ({ id, checkpoint })),
        timing: "Inspect both cases after replay",
        supplement: "",
      };
    }
    const result = await ask(role, c, signal);
    if (role === "planReview") {
      reviews++;
      if (reviews === 1) {
        for (const row of result.examples)
          if (row.id === "FINAL")
            row.procedure = {
              ...sampleProcedure,
              supplement: "",
              checkpoints: ["Sign out"],
              repeatCases: ["R-001", "R-002", "R-003"],
            };
          else
            row.edgeCases = Array.from({ length: 8 }, (_, i) => ({
              action: row.id + " boundary " + i,
              expected: "checked",
            }));
      } else if (reviews === 2)
        return {
          approved: false,
          correction: "split the partial check",
          affectedTasks: [],
          affectedSections: [],
        };
      else {
        assert.deepEqual(c.reviewIds, ["FINAL"]);
        assert.equal(c.priorReview.retained.length, 3);
        result.examples = c.priorReview.candidates;
      }
    }
    return result;
  });
  assert.deepEqual([reviews, repairs], [3, 2]);
  assert.equal(p.reviewIssue, undefined);
  assert.deepEqual(p.tasks.at(-1)?.acceptance?.procedure?.checkpoints, [
    "Sign out",
    "observe in progress",
    "observe after failure",
  ]);
  assert.deepEqual(p.approved, []);
});

test("identical structured original cases run once and retain each owner's provenance", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { collectOriginals, groupOriginals, originalCases } =
    await import("./delivery/original-checks.ts");
  const { environment } = await import("./delivery/environment.ts");
  const { baselinePlan, baselineReport } =
    await import("./delivery/baseline.ts");
  x.suite!.before = x.suite!.check;
  x.acceptance!.procedure = {
    ...sampleProcedure,
    originalChecks: ["preserve1"],
  };
  x.acceptance!.preserve[0].before = {
    action: "open overview",
    expected: "two entries",
    requiredFields: ["count", "title"],
  };
  const y = structuredClone(x);
  y.id = "R-002";
  y.acceptance!.id = y.id;
  y.acceptance!.preserve[0].before!.requiredFields = ["title", "count"];
  const [first] = originalCases(x);
  assert.equal(
    groupOriginals([
      first,
      { ...first, id: x.id + ".preserve2" },
      ...originalCases(y),
    ]).length,
    2,
  );
  p.tasks = [x, y];
  p.baseline = baselinePlan(root, p.tasks, ["fixture.js"]);
  for (const entry of Object.values(p.baseline)) entry.status = "observed";
  const readiness = await environment(root, opts.signal).inspect(x.tools!, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  let ran = 0;
  await collectOriginals(
    root,
    p,
    new Map([
      [x, readiness],
      [y, readiness],
    ]),
    async (_, c: any) => {
      assert.deepEqual(
        c.originalCases.map((e: any) => e.id),
        ["R-001.preserve1"],
      );
      return { runtime: "node", script: "console.log('observe')" };
    },
    opts.signal,
    noop,
    noop,
    async () => {
      ran++;
      return {
        ok: true,
        exit: 0,
        output: JSON.stringify({
          "R-001.preserve1": { count: 2, title: "overview" },
        }),
      };
    },
  );
  assert.equal(ran, 1);
  assert.equal(
    p.baseline[y.id].originals?.["R-002.preserve1"],
    '{"count":2,"title":"overview"}',
  );
  assert.match(baselineReport(p).join("\n"), /shared from R-001.preserve1/);
  for (const value of [
    { action: "other actor" },
    { requiredFields: ["different"] },
    { expected: "empty" },
  ]) {
    const other = structuredClone(y);
    Object.assign(other.acceptance!.preserve[0].before!, value);
    assert.equal(
      groupOriginals([...originalCases(x), ...originalCases(other)]).length,
      2,
    );
  }
});

test("feature cases share exact successful programs only across fresh compatible consumers", async (t) => {
  const { root, x, opts } = await localReviewFixture(t);
  const { featureCaseRunner, fingerprint, currentReuse } =
    await import("./delivery/suite-runner.ts");
  const { environment } = await import("./delivery/environment.ts");
  x.readiness = await environment(root, opts.signal).inspect(x.tools!, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  x.feature = "collection";
  x.check = x.suite!.check;
  const y = structuredClone(x);
  y.id = "R-002";
  const runner = featureCaseRunner(root, opts.signal),
    state = fingerprint(root);
  const start = (
    task: typeof x,
    primary: any = { ok: true, exit: 0, output: "ok" },
  ) => runner(task, state, primary, noop);
  let calls = 0;
  const exec = async () => {
    calls++;
    return { ok: true, exit: 0, output: "observed" };
  };
  const part = { runtime: "node" as const, script: "console.log('actual')" };
  const primary = await pass();
  const next = start(y, primary);
  const values = await Promise.all([
    start(x)(part, exec),
    next({ ...part, bindings: { change: "different" } }, exec),
  ]);
  assert.equal(calls, 1);
  assert.match(values[1].output, /from R-001/);
  y.observation = primary;
  assert.equal(currentReuse(root, y), true);
  await next(part, exec);
  await start({ ...y, feature: "other" })(part, exec);
  await start({ ...y, origin: "integration" })(part, exec);
  await start({ ...y, failures: 1 })(part, exec);
  await start(y)({ ...part, script: "console.log('other')" }, exec);
  assert.equal(calls, 6);
  const failing = { ...part, script: "failed()" };
  await start(x)(failing, async () => ({
    ok: false,
    exit: 1,
    output: "fault",
  }));
  assert.equal((await start(y)(failing, exec)).output, "observed");
  await start({ ...y, revision: y.revision + 1 })(part, exec);
  await start({ ...y, approvedPermissions: [] })(part, exec);
  assert.equal(calls, 9);
  writeFileSync(join(root, "fixture.js"), "changed");
  assert.equal(currentReuse(root, y), false);
  await start({ ...y, id: "R-003" })(part, exec);
  assert.equal(calls, 10);
});

test("paired feature setup copies only literal matching cases and keeps separate bindings", async () => {
  const { expandFeatureDraft } = await import("./delivery/agents.ts");
  const a = {
    runtime: "python" as const,
    permissions: [],
    sharedSetup: "start()",
    firstCase: { id: "same", body: "observe()" },
    bindings: { change: "case:same" },
  };
  const b = {
    ...a,
    sharedSetup: "__FIRST_SETUP__",
    firstCase: { id: "same", body: "__FIRST_CASE__" },
    otherCases: [{ id: "extra", body: "check()" }],
    bindings: { preserve1: "case:same" },
  };
  assert.throws(
    () => expandFeatureDraft(a, { ...b, runtime: "node" }),
    /runtime/,
  );
  assert.throws(
    () =>
      expandFeatureDraft(a, {
        ...b,
        firstCase: { ...b.firstCase, id: "missing" },
      }),
    /unique/,
  );
  assert.throws(
    () => expandFeatureDraft({ ...a, sharedSetup: "__PLAN_HASH_1__" }, b),
    /literal/,
  );
  expandFeatureDraft(a, b);
  assert.equal(b.sharedSetup, "start()");
  assert.equal(b.firstCase.body, "observe()");
  assert.deepEqual(b.bindings, { preserve1: "case:same" });
  assert.equal(b.otherCases[0].body, "check()");
});

test("the planning manager can delegate one exhausted journey repair without authorizing edits", async (t) => {
  for (const decision of ["retry", "ask", "failed"]) {
    const { prepare, ask } = setup(t, 1);
    let managers = 0,
      reviews = 0;
    const p = await prepare(async (role, c: any, signal) => {
      if (role === "planManager") {
        managers++;
        assert.equal(c.finding, "split the checks");
        assert.equal(c.limits.maxChecks, 24);
        return {
          action: decision === "ask" ? "ask" : "retry",
          guidance: "Separate the two observations",
        };
      }
      if (role === "planner" && c.repair) {
        assert.deepEqual(c.repair.fields, ["journey"]);
        if (managers) assert.match(c.correction, /Separate the two/);
        return { journey: managers ? "Run and observe both" : "Run all" };
      }
      if (role === "planReview") {
        reviews++;
        if (!managers || decision === "failed")
          return {
            approved: false,
            reason: "missing evidence",
            correction: "split the checks",
            affectedTasks: [],
            affectedSections: ["journey"],
          };
        assert.equal(c.proposal.journey, "Run and observe both");
      }
      return ask(role, c, signal);
    });
    assert.equal(managers, 1);
    assert.equal(reviews, decision === "ask" ? 2 : 3);
    assert.equal(!!p.reviewIssue, decision !== "retry");
    assert.deepEqual(p.approved, []);
    assert.equal(p.status, "proposed");
  }
});
test("baseline gates edits separately from post-edit verification and avoids false retry alerts", async (t) => {
  const { p, x } = await localReviewFixture(t);
  const { checkBaselineInputs } = await import("./delivery/browser-plan.ts");
  const { bindVerification, ready } = await import("./delivery/graph.ts");
  const { baselineGate } = await import("./delivery/original-checks.ts");
  const { retryAlert, repeatedWork } = await import("./delivery/efficiency.ts");
  x.suite!.before = x.suite!.check;
  const writer: typeof x = {
    ...structuredClone(x),
    id: "R-002",
    reads: [],
    writes: ["fixture.js"],
    baselineInputs: [x.id],
    stage: "edit" as const,
  };
  const other = {
    ...structuredClone(x),
    id: "R-003",
    reads: [],
    writes: ["other.js"],
    stage: "edit" as const,
  };
  p.tasks = [writer, x, other];
  bindVerification(p.tasks);
  checkBaselineInputs(p.tasks);
  assert.deepEqual(x.verifyAfter, [writer.id]);
  assert.deepEqual(baselineGate(p)(writer), [x.id]);
  p.baseline = {
    [x.id]: { files: x.reads, status: "pending", snapshot: "original" },
  };
  assert.deepEqual(baselineGate(p)(writer), [x.id]);
  assert.deepEqual(baselineGate(p)(other), []);
  p.baseline[x.id].status = "observed";
  assert.deepEqual(baselineGate(p)(writer), []);
  assert.ok(!ready(p.tasks, new Set()).includes(x));
  writer.stage = "verify";
  assert.ok(ready(p.tasks, new Set()).includes(x));
  const row: any = {
    role: "verifier",
    revision: x.revision,
    task: "baseline R-009, " + x.id,
    ms: 100,
  };
  const task = { ...x, stage: "verify" as const, check: undefined };
  assert.equal(retryAlert(task, [row, row]), undefined);
  assert.deepEqual(repeatedWork(task, [row, row]), []);
  const draft = {
    ...row,
    task: x.id,
    ok: true,
    handoff: ["draftOnly", "task"],
  };
  assert.equal(retryAlert(task, [draft, draft]), undefined);
  assert.equal(repeatedWork(task, [draft, draft])[0].calls, 2);
  assert.equal(
    retryAlert(task, [draft, { ...draft, compactions: 1 }])?.cause,
    "context compaction",
  );
  const failed = { ...draft, ok: false };
  assert.equal(retryAlert(task, [failed, failed])?.calls, 2);
  const retry = { ...draft, handoff: ["repairTemplate"] };
  assert.equal(retryAlert(task, [draft, retry, draft, retry])?.calls, 2);
  assert.ok(
    retryAlert(task, [
      { ...row, task: x.id },
      { ...row, task: x.id },
    ]),
  );
  delete x.suite!.before;
  const { structuralScope } = await import("./delivery/plan-repair.ts");
  const scope = (fields: string[]) =>
    assert.throws(
      () => checkBaselineInputs(p.tasks),
      (error: Error) => {
        assert.match(error.message, /baselineInputs/);
        assert.deepEqual(
          structuralScope(error.message, [writer.id, x.id, other.id]),
          { ids: [writer.id, x.id], fields },
        );
        return true;
      },
    );
  scope(["browserPlan"]);
  x.suite!.before = x.suite!.check;
  x.reads = [];
  scope([]);
  assert.throws(() => checkBaselineInputs(p.tasks), /must read a file/);
});
test("planning maps common feature journeys and groups partial overlaps without merging expected results", async (t) => {
  const { root, opts, x } = await localReviewFixture(t);
  const { planJourneys } = await import("./delivery/browser-plan.ts");
  const { groupFor } = await import("./delivery/groups.ts");
  const { environment } = await import("./delivery/environment.ts");
  x.feature = "borrowing";
  x.readiness = await environment(root, opts.signal).inspect(x.tools!, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  const y = structuredClone(x);
  y.id = "R-002";
  const z = structuredClone(x);
  z.id = "R-003";
  const commands = JSON.parse(x.suite!.check.script);
  y.suite!.check.script = JSON.stringify([
    { argv: ["node", "extra.js"], stdout: "more" },
    ...commands,
  ]);
  z.suite!.check.script = JSON.stringify([{ ...commands[0], stdout: "other" }]);
  planJourneys([x, y, z]);
  assert.deepEqual(x.journeys, [{ id: "J1", command: 1, peers: [y.id] }]);
  assert.equal(y.journeys![0].command, 2);
  assert.equal(z.journeys, undefined);
  assert.deepEqual(
    groupFor(x, [x, z, y]).map((t) => t.id),
    [x.id, y.id],
  );
  const original = y.acceptance!.procedure!.supplement;
  y.acceptance!.procedure!.supplement =
    "Observe all intermediate responses. ".repeat(20);
  assert.deepEqual(groupFor(x, [x, y]), [x]);
  assert.deepEqual(groupFor(y, [y, x]), [y]);
  y.acceptance!.procedure!.supplement = original;
  y.acceptance!.edgeCases = Array.from({ length: 7 }, (_, i) => ({
    action: "observe " + i,
    expected: "checked",
    needsSupplement: true,
  }));
  assert.deepEqual(groupFor(x, [x, y]), [x]);
  assert.deepEqual(groupFor(y, [y, x]), [y]);
  assert.equal(y.journeys![0].id, x.journeys![0].id);
  y.feature = "different";
  planJourneys([x, y, z]);
  assert.equal(x.journeys, undefined);
});
test("replay response reserves one checkpoint per omitted group and caps the combined extras", async () => {
  const { replayShape, replayAnswer } = await import("./delivery/agents.ts");
  const choices = [
    { replace: ["A", "B"], repeatCases: ["C"], slots: 3 },
    { replace: ["A", "B", "C"], repeatCases: [], slots: 3 },
  ];
  const schema: any = replayShape(choices, false);
  const [one, none] = schema.properties.choice.anyOf;
  assert.equal(one.properties.extra.maxItems, 1);
  assert.deepEqual(one.properties.extra.items.properties.id.enum, ["A", "B"]);
  assert.equal(none.properties.extra, undefined);
  assert.deepEqual(none.properties.supplement.enum, [""]);
  const answer = replayAnswer(choices, {
    index: 0,
    timing: "then check",
    supplement: "",
    checkpoints: { A: "first", B: "second" },
    extra: [{ id: "A", checkpoint: "third" }],
  });
  assert.deepEqual(answer.repeatCases, ["C"]);
  assert.deepEqual(
    answer.replacements.map((x) => x.checkpoint),
    ["first", "second", "third"],
  );
});

test("isolated dispatch preflight rejects duplicate, misplaced and empty cases before execution", async () => {
  const { packCases, isolatedRunner } = await import("./delivery/isolated.ts");
  const { caseLayout } = await import("./delivery/case-layout.ts");
  const { guardRepair } = await import("./delivery/verification-contract.ts");
  const { repairLines } = await import("./delivery/repair-lines.ts");
  for (const runtime of ["python", "node"] as const) {
    const invoke = (id: string) =>
      runtime === "python"
        ? "visit('" + id + "')"
        : 'await visit("' + id + '");';
    const make = (body: string, extra = true) =>
      packCases({ runtime, script: "" }, [
        { id: "Next", body },
        {
          id: "Prior",
          body: invoke("Prior") + (extra ? "\n" + invoke("Next") : ""),
        },
      ]);
    const before = make(runtime === "python" ? "pass" : ";");
    const fixed = make(invoke("Next"), false);
    const problem = caseLayout(before)!;
    assert.match(problem.issue, /Line 6.*Next.*Line 3/);
    assert.equal(problem.move!.script, fixed.script);
    const { resolve } = repairLines(before.script, problem.issue, true);
    assert.equal(
      resolve([
        { first: 3, last: 3, replacement: invoke("Next") },
        { first: 6, last: 6, replacement: "" },
      ])[0].after,
      fixed.script,
    );
    assert.doesNotThrow(() => guardRepair(before, fixed, false, ["Next"]));
    assert.throws(
      () => guardRepair(before, fixed, false, ["Prior"]),
      /Misplaced/,
    );
    assert.throws(
      () =>
        guardRepair(
          before,
          { ...fixed, script: "extra()\n" + fixed.script },
          true,
          ["Next"],
        ),
      /Misplaced/,
    );
    assert.throws(
      () => guardRepair(before, make(invoke("Next")), false, ["Next"]),
      /Duplicate/,
    );
    assert.match(
      caseLayout(make(runtime === "python" ? "# todo" : "// todo", false))!
        .issue,
      /Empty case/,
    );
    let calls = 0;
    const run = isolatedRunner();
    await assert.rejects(
      run(
        make(invoke("Next")),
        async () => {
          calls++;
          return pass();
        },
        new AbortController().signal,
      ),
      /Duplicate/,
    );
    assert.equal(calls, 0);
    await run(
      fixed,
      async () => {
        calls++;
        return pass();
      },
      new AbortController().signal,
    );
    assert.equal(calls, 2);
  }
});

for (const kind of ["FINAL", "sensitive planned task"])
  test(
    kind +
      " only carries explicit findings on matching fresh proofs and keeps product sources",
    (t) => checkFreshFindings(t, kind),
  );

async function checkFreshFindings(t: TestContext, kind: string) {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { environment } = await import("./delivery/environment.ts");
  const { sourceKey, focusedSources, isolatedCoverage } =
    await import("./delivery/review-scope.ts");
  const { packCases } = await import("./delivery/isolated.ts");
  x.readiness = await environment(root, opts.signal).inspect(x.tools!, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  if (kind === "FINAL") {
    x.origin = "integration";
    x.id = "FINAL";
  }
  x.check = x.suite!.check;
  x.snapshot = "current";
  x.verificationIssue = "evidence";
  const script = (line: string) =>
    packCases(
      {
        runtime: "node",
        script: "",
        bindings: { change: "case:Update", preserve1: "case:Keep" },
      },
      [
        { id: "Update", body: line },
        { id: "Keep", body: "console.log('kept')" + " ".repeat(260) },
      ],
    );
  const output = "primary\nSupplemental observations:\n";
  x.observation = {
    ok: true,
    exit: 0,
    output: output + "before",
    caseProofs: { Update: "old", Keep: "fresh" },
  };
  x.supplement = script("first()");
  const key = () => sourceKey(p, x, "current", { notes: ["authentication"] });
  const stamp = key();
  assert.ok(stamp);
  const missing = [{ key: "change", observe: "show update" }];
  const prev = {
    id: x.id,
    revision: x.revision,
    snapshot: x.snapshot,
    time: "before",
    observation: x.observation,
    check: x.check,
    supplement: x.supplement,
    review: "checked",
    diagnosis: "gap",
    missingChecks: missing,
    coverageGap: true,
    sourceReviewKey: stamp,
    isolatedCoverage: isolatedCoverage(x, ["change", "preserve1"], missing, {
      confirmedIsolated: ["change", "preserve1"],
      coverage: ["bad", "kept"],
    }),
  };
  x.supplement = script("second()");
  x.observation = {
    ok: true,
    exit: 0,
    output: output + "after",
    caseProofs: { Update: "new", Keep: "fresh" },
  };
  const files = [{ path: "app.js", content: "x".repeat(3000) }];
  const narrow = () => focusedSources(prev, key(), x, files);
  assert.deepEqual(narrow()?.priorSourceReview.confirmed, {
    preserve1: "kept",
  });
  assert.deepEqual(narrow()?.priorSourceReview.omittedCases, ["Keep"]);
  assert.deepEqual(narrow()?.sources, files);
  assert.match(narrow()!.supplement!.script, /second/);
  if (kind !== "FINAL") {
    assert.equal(narrow()?.specialistReview, true);
    assert.deepEqual(narrow()?.priorSourceReview.unchanged, []);
    const priorOnly = {
      ...prev,
      isolatedCoverage: undefined,
      primaryCoverage: { preserve1: "kept" },
    };
    assert.equal(focusedSources(priorOnly, key(), x, files), undefined);
    x.observation.caseProofs!.Keep = "changed";
    assert.equal(narrow(), undefined);
    delete x.observation.caseProofs!.Keep;
    assert.equal(key(), undefined);
    x.observation.caseProofs!.Keep = "fresh";
    x.supplement.bindings!.change = "case:Keep";
    assert.equal(narrow(), undefined);
    return;
  }
  const { correctionKey } = await import("./delivery/review-scope.ts");
  x.supplement = packCases(
    {
      runtime: "node",
      script: "",
      bindings: { change: "case:Stale", preserve1: "case:Keep" },
    },
    [
      { id: "Update", body: "second()" },
      { id: "Keep", body: "console.log('kept')" + " ".repeat(260) },
      { id: "Stale", body: "verifyConflict()" },
    ],
  );
  x.observation.caseProofs!.Stale = "fresh-conflict";
  const appended = () =>
    focusedSources(
      prev,
      correctionKey(
        p,
        x,
        "current",
        { notes: ["authentication"] },
        root,
        prev,
        key(),
      ),
      x,
      files,
    );
  assert.deepEqual(appended()?.priorSourceReview.confirmed, {
    preserve1: "kept",
  });
  assert.match(appended()!.supplement!.script, /verifyConflict/);
  x.supplement.bindings!.preserve1 = "case:Stale";
  assert.equal(appended(), undefined);
  x.supplement.bindings!.preserve1 = "case:Keep";
  delete x.observation.caseProofs!.Stale;
  assert.equal(appended(), undefined);
  x.supplement = script("second()");
  x.observation.caseProofs!.Keep = "changed";
  assert.equal(narrow(), undefined);
  x.observation.caseProofs!.Keep = "fresh";
  x.supplement.bindings!.change = "case:Keep";
  assert.equal(narrow(), undefined);
  x.supplement = script("second()");
  const component = {
    id: "source",
    revision: 2,
    digest: "abc",
    executed: true,
  };
  const source = {
    ...x,
    id: "source",
    revision: 2,
    stage: "done" as const,
  };
  p.tasks.push(source);
  p.evidence.push({ ...prev, components: [component] });
  assert.equal(key(), undefined);
  x.observation.output =
    "primary\nFresh component source:\nok\nSupplemental observations:\nafter";
  const freshKey = key();
  assert.ok(freshKey);
  component.digest = "changed";
  assert.notEqual(key(), freshKey);
  component.executed = false;
  assert.equal(key(), undefined);
  p.evidence.pop();
  x.observation.output = output + "after";
  x.verificationIssue = "verification";
  assert.equal(narrow(), undefined);
  assert.deepEqual(
    focusedSources(
      { ...prev, coverageGap: false, isolatedReviewGap: true },
      key(),
      x,
      files,
    )?.priorSourceReview.confirmed,
    { preserve1: "kept" },
  );
  delete x.observation.caseProofs;
  assert.equal(key(), undefined);
}

test("preflight gives Luna the exact transfer before running isolated cases", async (t) => {
  const { root, opts, prepare } = setup(t, 1),
    p = await prepare();
  const { preflight } = await import("./delivery/check-preflight.ts");
  const { caseLayout, caseRepairScope } =
    await import("./delivery/case-layout.ts");
  const { packCases } = await import("./delivery/isolated.ts");
  const check = packCases(
    { runtime: "node", script: "function run(name){console.log(name)}" },
    [
      { id: "Alpha", body: ";" },
      { id: "Beta", body: 'run("Beta")\nrun("Alpha")' },
    ],
  );
  const scope = caseRepairScope(check, ["Alpha"]);
  let repairs = 0;
  const fixed = await preflight(
    root,
    p.tasks.at(-1)!,
    check,
    opts.signal,
    async (role, c: any) => {
      repairs++;
      assert.equal(role, "verifier");
      assert.equal(c.preflight, scope?.exactMove);
      assert.match(c.preflight, /Line 6.*Alpha.*Line 3/);
      return {
        edits: [
          {
            before: check.script,
            after: check.script
              .replace("\n;\n", '\nrun("Alpha")\n')
              .replace('run("Beta")\nrun("Alpha")', 'run("Beta")'),
          },
        ],
      };
    },
    p,
  );
  assert.equal(repairs, 1);
  assert.equal(caseLayout(fixed), undefined);
  assert.deepEqual(caseRepairScope(fixed, ["Beta"]), {
    failedBodies: [{ id: "Beta", first: 5, last: 5 }],
    keepVerbatim: ["Alpha"],
  });
  const swapped = packCases({ runtime: "node", script: "" }, [
    { id: "Alpha", body: 'run("Beta")' },
    { id: "Beta", body: 'run("Alpha")' },
  ]);
  assert.match(caseLayout(swapped)!.issue, /Swapped/);
});

test("explicit check labels bind locally and ambiguous or absent assertions still require mapping", async () => {
  const { ensureBindings } = await import("./delivery/agents.ts");
  const { resolveLocations, missingBindings } =
    await import("./delivery/verification-contract.ts");
  const c = {
    runtime: "python" as const,
    script: [
      "assert status == 200 # @checks change, preserve1",
      "await verify(user, 'edge1')",
      "await edge2()",
      "assert saved, ('edge3', saved)",
    ].join("\n"),
    bindings: {},
  };
  const keys = ["change", "preserve1", "edge1", "edge2", "edge3"];
  await ensureBindings(
    keys,
    c,
    undefined,
    undefined,
    new AbortController().signal,
    false,
    async () => assert.fail("local binding expected"),
  );
  assert.deepEqual(missingBindings(keys, c), []);
  assert.deepEqual(
    missingBindings(keys, {
      ...c,
      script: c.script.replace("await edge2()", ""),
    }),
    ["edge2"],
  );
  const node = {
    runtime: "node" as const,
    script:
      "assert.ok(ok) // @checks change\nassert.ok(a) // @checks edge1\nassert.ok(b) // @checks edge1\n// @checks edge2",
  };
  assert.deepEqual(resolveLocations(node, keys), {
    change: "assert.ok(ok) // @checks change",
  });
});

test("compiler errors route to one current writer and preserve unrelated approvals", async (t) => {
  const { root, prepare, assignments } = setup(t, 3);
  assignments[1].depends = [];
  const p = await prepare();
  p.mode = "autonomous";
  const { signature } = await import("./delivery/workspace.ts");
  const { routeCompilerFailure } = await import("./delivery/compiler.ts");
  const [reporter, owner, other] = p.tasks;
  const path = owner.writes[0];
  writeFileSync(join(root, path), "first");
  owner.stage = "done";
  owner.changes = [path];
  owner.snapshot = signature(root, [path]);
  reporter.suite = {
    isolated: true,
    check: { runtime: "command", script: "[]" },
  };
  reporter.verifyAfter = [owner.id];
  reporter.reads = [path];
  reporter.stage = "verify";
  other.stage = "done";
  const diagnostic = path + "(32,5): error TS2367: incompatible types";
  const call = (output: string, busy = false) =>
    routeCompilerFailure(
      root,
      p,
      reporter,
      output,
      "Fix incompatible comparison",
      () => busy,
      noop,
    );
  assert.equal(call("Expected output · " + JSON.stringify(diagnostic)), false);
  assert.equal(
    call(diagnostic + "\nelsewhere.c:14:2: error: another error"),
    false,
  );
  assert.equal(call(diagnostic, true), false);
  other.writes.push(path);
  assert.equal(call(diagnostic), false);
  other.writes.pop();
  writeFileSync(join(root, path), "new");
  assert.equal(call(diagnostic), false);
  writeFileSync(join(root, path), "first");
  assert.equal(
    call("Observed output · " + JSON.stringify(diagnostic + "\n")),
    true,
  );
  assert.equal(owner.stage, "edit");
  assert.match(owner.finding!, /TS2367/);
  assert.equal(other.stage, "done");
  assert.equal(reporter.stage, "verify");
  assert.equal(call(diagnostic), false);
});

test("standalone checks wait for watched writers without transitive edit-only reopening or dependency cycles", async (t) => {
  const { prepare, assignments } = setup(t, 3);
  assignments[1].depends = [];
  const p = await prepare();
  const { bindVerification, invalidate, ready } =
    await import("./delivery/graph.ts");
  const [a, b, c, final] = p.tasks;
  a.reads = [b.writes[0], c.writes[0]];
  c.depends = [a.id];
  b.reads = [c.writes[0]];
  a.stage = "verify";
  b.stage = "edit";
  bindVerification(p.tasks);
  assert.deepEqual(a.verifyAfter, [b.id]);
  assert.deepEqual(b.verifyAfter, [c.id]);
  a.reads = [b.writes[0]];
  assert.ok(!ready(p.tasks, new Set()).includes(a));
  b.stage = "verify";
  assert.ok(ready(p.tasks, new Set()).includes(a));
  for (const item of p.tasks) item.stage = "done";
  invalidate(p, [c.id, b.id], noop, c.id);
  assert.equal(a.stage, "done");
  assert.equal(final.stage, "verify");
  invalidate(p, [b.id], noop, b.id);
  assert.equal(a.stage, "verify");
});

test("shared journeys transfer only current approved peer observations", async (t) => {
  const { p, x, root, opts } = await localReviewFixture(t);
  const { environment } = await import("./delivery/environment.ts");
  const { signature } = await import("./delivery/workspace.ts");
  const { peerLessons } = await import("./delivery/procedures.ts");
  x.readiness = await environment(root, opts.signal).inspect(x.tools!, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  x.feature = "Browse";
  x.journeys = [{ id: "J1", command: 1, peers: ["S"] }];
  const peer = structuredClone(x);
  peer.id = "S";
  peer.journeys![0].peers = [x.id];
  peer.verdict = "approved";
  peer.stage = "done";
  peer.check = peer.suite!.check;
  peer.snapshot = signature(root, peer.reads);
  peer.observation = await pass();
  peer.lesson = {
    revision: peer.revision,
    snapshot: peer.snapshot,
    text: "Reload returns to the list.",
  };
  p.tasks.push(peer);
  const hints = () => peerLessons(root, p, x);
  assert.equal(hints(), undefined);
  p.evidence.push({
    id: peer.id,
    time: "now",
    revision: peer.revision,
    snapshot: peer.snapshot,
    check: peer.check,
    review: peer.verdict,
    observation: peer.observation,
  });
  assert.deepEqual(hints(), [{ from: "S", fact: peer.lesson.text }]);
  const original = x.suite!.check.script;
  x.suite!.check.script = original.replace("fixture.js", "other.js");
  assert.equal(hints(), undefined);
  x.suite!.check.script = original;
  peer.feature = "Other";
  assert.equal(hints(), undefined);
  peer.feature = x.feature;
  peer.revision++;
  assert.equal(hints(), undefined);
  peer.revision--;
  writeFileSync(join(root, "fixture.js"), "different");
  assert.equal(hints(), undefined);
});

test("a primary compilation error goes through the owning editor and fresh checks without a manager loop", async (t) => {
  const { root, s, prepare, assignments, opts, ask } = setup(t, 2);
  assignments[1].depends = [];
  const p = await prepare();
  delete p.baseline;
  p.status = "running";
  const [reporter, owner] = p.tasks;
  const path = owner.writes[0];
  writeFileSync(join(root, path), "broken");
  owner.stage = "verify";
  owner.changes = [path];
  const { signature } = await import("./delivery/workspace.ts");
  owner.snapshot = signature(root, [path]);
  reporter.stage = "verify";
  reporter.verifyAfter = [owner.id];
  reporter.reads = [path];
  reporter.tools = ["cmd:node"];
  reporter.suite = {
    isolated: true,
    check: {
      runtime: "command",
      script: JSON.stringify([
        { argv: ["node", "run.js"], stdout: "ready", exit: 0 },
      ]),
    },
  };
  reporter.acceptance!.procedure = sampleProcedure;
  let checks = 0;
  const editors: string[] = [];
  await run(s, p, {
    ...opts,
    concurrency: 1,
    verify: async (_, check) => {
      if (check.runtime === "command") {
        checks++;
        if (readFileSync(join(root, path), "utf8") === "broken")
          return {
            ok: false,
            exit: 1,
            output: path + ":2:7: error: incompatible types",
          };
      }
      return pass();
    },
    ask: async (role, c: any, signal) => {
      if (role === "reviewer" && c.diagnosisOnly)
        return {
          approved: false,
          reason: "Compilation error",
          failure: "product",
          correction: "Fix incompatible types in " + path,
        };
      if (role === "implementer") {
        editors.push(c.task.id);
        return {
          status: "edited",
          edits: [{ path, before: "broken", after: "console.log('fixed')" }],
        };
      }
      if (role === "verifier" && c.task.id === reporter.id)
        return {
          runtime: "node",
          script: "console.log('extra')",
          permissions: [],
        };
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", p.tasks.map((x) => x.finding).join(" "));
  assert.deepEqual(editors, [owner.id]);
  assert.equal(checks, 2);
});

test("shared preparation catches a repeated navigation contradiction and ignores unrelated and stale evidence", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { prepareBehaviour, preparation, behaviourReport } =
    await import("./delivery/behaviour.ts");
  const { preflight } = await import("./delivery/check-preflight.ts");
  const { reloadConflict } = await import("./delivery/browser-preflight.ts");
  const runner = join(root, "fixture.js");
  writeFileSync(
    runner,
    `await shopper.reload()
await button(shopper, "Receipts").click()
await other.reload()
await other.getByRole("button",{name:"Receipts"}).click()
await page.reload()
await button(page,"Secret token").click()`,
  );
  x.feature = "Orders";
  x.journeys = [{ id: "J1", command: 1, peers: ["S"] }];
  const peer = structuredClone(x);
  peer.id = "S";
  peer.journeys![0].peers = [x.id];
  p.tasks.push(peer);
  for (const task of [x, peer])
    task.acceptance!.procedure = {
      ...sampleProcedure,
      setup: "Call init(Path(tempdir)), then launch(env)",
      setupCalls: [],
    };
  const independent = structuredClone(peer);
  independent.id = "T";
  independent.acceptance!.procedure!.setup = "Use the standalone check";
  p.tasks.push(independent);
  p.behaviour = prepareBehaviour(root, p);
  assert.deepEqual(preparation(root, p, x)?.sharedSetup, ["init", "launch"]);
  assert.deepEqual(preparation(root, p, independent)?.sharedSetup, []);
  assert.equal(p.behaviour?.groups.length, 1);
  assert.equal(preparation(root, p, x)?.afterReloadClick.length, 2);
  assert.doesNotMatch(behaviourReport(p).join("\n"), /Secret token/);
  p.baseline = {
    [x.id]: { snapshot: "original", files: x.reads, status: "observed" },
  };
  const problem = `async function refresh(tab,path){
 const pending=tab.waitForResponse(r=>r.path===path)
 await tab.reload()
 await pending
}
async function go(tab,label,path){await button(tab,label).click()}
async function flow(){
 await go(user,"Receipts","/history")
 await refresh(user,"/history")
}`;
  const correct = problem.replace(
    'refresh(user,"/history")',
    'refresh(user,"/home");await go(user,"Receipts","/history")',
  );
  assert.match(
    reloadConflict(problem, ["Receipts"])!,
    /Line 9.*history.*Receipts/,
  );
  assert.equal(
    reloadConflict(problem.replace("refresh(user", "refresh(admin"), [
      "Receipts",
    ]),
    undefined,
  );
  assert.equal(reloadConflict(correct, ["Receipts"]), undefined);
  let calls = 0;
  const fixed = await preflight(
    root,
    x,
    { runtime: "node", script: problem },
    opts.signal,
    async (role, c: any) => {
      assert.equal(role, "verifier");
      calls++;
      assert.match(c.preflight, /Line 9/);
      return { edits: [{ before: problem, after: correct }] };
    },
    p,
  );
  assert.equal(fixed.script, correct);
  assert.equal(calls, 1);
  const intentional = await preflight(
    root,
    x,
    { runtime: "node", script: problem },
    opts.signal,
    async () => ({ edits: [] }),
    p,
  );
  assert.equal(intentional.script, problem);
  const { behaviourChannel } = await import("./delivery/behaviour.ts");
  await behaviourChannel(
    root,
    p,
    async (_role, data: any) => {
      assert.equal(data.sharedBehaviour.afterReloadClick.length, 2);
      assert.ok(data.jobs.every((job: any) => !job.behaviour));
      return {};
    },
    noop,
  ).ask(
    "verifier",
    { jobs: [x, peer].map((t) => ({ task: { id: t.id } })) },
    opts.signal,
  );
  writeFileSync(runner, "different");
  assert.deepEqual(preparation(root, p, x)?.afterReloadClick ?? [], []);
  assert.equal(
    (
      await preflight(
        root,
        x,
        { runtime: "node", script: problem },
        opts.signal,
        async () => assert.fail("no stale repair"),
        p,
      )
    ).script,
    problem,
  );
});

test("parallel verifier warnings are scoped, bounded and delivered during generation without copying results", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { signature } = await import("./delivery/workspace.ts");
  const { behaviourChannel } = await import("./delivery/behaviour.ts");
  const { turnUpdates } = await import("./turn-updates.ts");
  x.feature = "Orders";
  x.journeys = [{ id: "J1", command: 1, peers: ["S"] }];
  const peer = structuredClone(x);
  peer.id = "S";
  peer.journeys![0].peers = [x.id];
  p.tasks.push(peer);
  x.snapshot = signature(root, x.reads);
  const sent: string[] = [];
  const packets: any[] = [];
  const { promise, resolve } = Promise.withResolvers<void>();
  const channel = behaviourChannel(
    root,
    p,
    async (_role, data) => {
      packets.push(data);
      const off = turnUpdates.getStore()?.((s) => {
        sent.push(s);
      });
      await promise;
      off?.();
      return {};
    },
    noop,
  );
  const direction = {
    category: "timing" as const,
    target: "History",
    fix: "Visit history after loading home",
    why: "wrong view",
    observed: "private body",
    expected: "list",
    preserve: "normal",
    confirm: "run",
  };
  const running = channel.ask(
    "verifier",
    { task: { id: peer.id } },
    opts.signal,
  );
  channel.publish(x, { ...direction, fix: "secret token" });
  channel.publish(x, { ...direction, category: "product" });
  assert.equal(sent.length, 0);
  channel.publish(x, direction);
  channel.publish(x, direction);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /Visit history/);
  assert.doesNotMatch(sent[0], /private body/);
  channel.publish(x, {
    ...direction,
    fix: "Wait until the updated view renders",
  });
  assert.equal(sent.length, 1);
  resolve();
  await running;
  await channel.ask("verifier", { task: { id: peer.id } }, opts.signal);
  assert.equal(packets[1].peerWarnings.length, 1);
  assert.match(packets[1].peerWarnings[0].provisional, /updated view/);
  peer.feature = "Other";
  await channel.ask("verifier", { task: { id: peer.id } }, opts.signal);
  assert.equal(packets[2].peerWarnings, undefined);
  peer.feature = x.feature;
  writeFileSync(join(root, "fixture.js"), "different");
  await channel.ask("verifier", { task: { id: peer.id } }, opts.signal);
  assert.equal(packets[3].peerWarnings, undefined);
});

test("mechanical planning combines compatible checks and targets only ambiguous sections", async () => {
  const { consolidateSuites, structuralScope } =
    await import("./delivery/plan-repair.ts");
  const { sharedRules } = await import("./delivery/knowledge.ts");
  const a = { argv: ["node", "test.js"], stdout: "done" },
    b = { argv: ["node", "more.js"], stdout: "ok" };
  const suite = { isolated: true, tasks: ["A", "B"], checks: [a], before: [a] };
  const plan = {
    staticEntry: "",
    mobileTasks: [],
    manualTasks: [],
    suites: [suite, { ...suite, tasks: ["B"], checks: [b, b] }],
  };
  const merged = consolidateSuites(plan)!;
  assert.deepEqual(
    merged.suites!.map((x) => x.checks),
    [[a], [a, b, b]],
  );
  assert.deepEqual(suite.checks, [a]);
  assert.equal(consolidateSuites(merged), merged);
  assert.throws(
    () =>
      consolidateSuites({
        ...plan,
        suites: [suite, { ...suite, isolated: false }],
      }),
    /Incompatible/,
  );
  const rule = {
    decision: "same contract",
    reason: "consistency",
    tasks: ["A"],
  };
  assert.deepEqual(
    sharedRules([rule, { ...rule, tasks: [" B "] }], ["A", "B"])[0].tasks,
    ["A", "B"],
  );
  assert.throws(() =>
    sharedRules([rule, { ...rule, reason: "other", tasks: ["B"] }], ["A", "B"]),
  );
  for (const id of ["B", "FINAL"])
    assert.deepEqual(
      structuralScope(
        "Keep manual and device checks separate from the desktop command suite for " +
          id,
        ["A", "B"],
      ),
      { ids: [], fields: ["browserPlan"] },
    );
  assert.deepEqual(
    structuralScope(
      "Remove device prerequisites that are absent from the approved requirements.",
      ["A"],
    ),
    { ids: [], fields: ["manual"] },
  );
  assert.deepEqual(structuralScope("Shared decisions need a reason", ["A"]), {
    ids: [],
    fields: ["sharedDecisions"],
  });
  assert.deepEqual(
    structuralScope(
      "Assign one project browser suite without a separate browser, MCP or repeatBrowserTask for B",
      ["A", "B"],
    ),
    { ids: ["B"], fields: ["browserPlan"] },
  );
});

test("controller inventory observations preserve full hashes without model calls and reject stale inventories", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { collectOriginals } = await import("./delivery/original-checks.ts");
  const { baselinePlan } = await import("./delivery/baseline.ts");
  const { hash } = await import("./delivery/workspace.ts");
  const { inventoryReading } = await import("./delivery/inventory.ts");
  const { environment } = await import("./delivery/environment.ts");
  x.suite!.before = x.suite!.check;
  x.acceptance!.procedure = {
    ...sampleProcedure,
    originalChecks: ["preserve1"],
  };
  x.acceptance!.preserve[0].before = {
    action: "Record original indexed source hashes",
    expected: "all files",
    requiredFields: ["indexedPaths", "sourceHashes"],
  };
  p.inventoryHash = hash(readFileSync(join(p.dir, "REPOSITORY.json")));
  p.baseline = baselinePlan(root, [x], ["fixture.js"]);
  p.baseline[x.id].status = "observed";
  const access = await environment(root, opts.signal).inspect(x.tools!, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  await collectOriginals(
    root,
    p,
    new Map([[x, access]]),
    async () => assert.fail("no agent required"),
    opts.signal,
    noop,
    noop,
  );
  const value = JSON.parse(p.baseline[x.id].originals![x.id + ".preserve1"]);
  assert.deepEqual(value, {
    indexedPaths: ["fixture.js"],
    sourceHashes: [hash(readFileSync(join(root, "fixture.js")))],
  });
  writeFileSync(join(root, "fixture.js"), "modified");
  assert.throws(() => inventoryReading(root, p), /changed/);
  p.inventoryHash = "stale";
  assert.throws(() => inventoryReading(root, p), /inventory changed/);
});

test("state examples propagate only current dependency transitions to fresh final verification", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { prepareBehaviour, behaviourChannel, preparation } =
    await import("./delivery/behaviour.ts");
  const path = join(root, "fixture.js");
  writeFileSync(
    path,
    `await reader.reload()
await button(row(reader),"Order").waitFor()
await button(reader,"History").click()
await reader.getByText("Ready").waitFor()
await other.reload()
await reader.getByText("Wrong account").waitFor()
await reader.reload()
await reader.getByText("secret").waitFor()`,
  );
  x.feature = "Orders";
  x.journeys = [{ id: "J1", command: 1, peers: ["S"] }];
  const peer = structuredClone(x);
  peer.id = "S";
  const final = structuredClone(x);
  final.id = "FINAL";
  final.origin = "integration";
  final.depends = [x.id];
  final.reads = [];
  delete final.journeys;
  delete final.feature;
  p.tasks = [x, peer, final];
  p.behaviour = prepareBehaviour(root, p);
  await behaviourChannel(
    root,
    p,
    async (_role, data: any) => {
      assert.deepEqual(
        data.behaviour.waitExamples.map((v: any) => [v.after, v.control]),
        [
          ["reload", "Order"],
          ["click History", "visible text"],
        ],
      );
      return {};
    },
    noop,
  ).ask("verifier", { task: { id: "FINAL" } }, opts.signal);
  final.depends = [];
  assert.equal(preparation(root, p, final), undefined);
  final.depends = [x.id];
  writeFileSync(path, "changed");
  assert.equal(preparation(root, p, final), undefined);
});

test("repairing invalid shared decision links keeps the agreement, original assignments and independent plan review", async (t) => {
  const { ask, prepare } = setup(t, 2);
  const rule = {
    decision: "Use the same greeting",
    reason: "Keep CLI consistent",
    tasks: ["R-001"],
  };
  let attempts = 0,
    reviewed = 0;
  const p = await prepare(async (role, c: any, signal) => {
    if (role === "planner") {
      attempts++;
      if (attempts === 1)
        return { ...(await ask(role, c, signal)), sharedDecisions: [rule] };
      assert.deepEqual(c.repair.fields, ["sharedDecisions"]);
      assert.deepEqual(c.repair.ids, []);
      assert.ok(c.project || c.documents);
      assert.ok(c.notes);
      assert.equal(c.sources, undefined);
      return { sharedDecisions: [{ ...rule, tasks: ["R-001", "R-002"] }] };
    }
    if (role === "planReview") {
      reviewed++;
      assert.equal(c.proposal.tasks.length, 2);
      assert.equal(c.proposal.sharedDecisions[0].tasks.length, 2);
    }
    return ask(role, c, signal);
  });
  assert.deepEqual([attempts, reviewed], [2, 1]);
  assert.equal(p.status, "proposed");
  assert.deepEqual(p.approved, []);
});

test("large controller inventories retain both full columns by checked reference", async (t) => {
  const { root, prepare } = setup(t, 1);
  const { hash } = await import("./delivery/workspace.ts");
  const { inventoryReading, original } =
    await import("./delivery/inventory.ts");
  for (let i = 0; i < 60; i++)
    writeFileSync(join(root, "item-" + i + ".js"), String(i));
  const p = await prepare();
  p.inventoryHash = hash(readFileSync(join(p.dir, "REPOSITORY.json")));
  const text = inventoryReading(root, p)!;
  assert.ok(text.length < 500);
  const v = JSON.parse(text);
  assert.equal(v.indexedPaths.inventorySHA256, p.inventoryHash);
  assert.equal(v.sourceHashes.count, 60);
  const rows = original(p).entries;
  for (const { path, digest } of rows)
    assert.equal(hash(readFileSync(join(root, path))), digest);
});

test("Run 34 setup recognizes literal runner calls without weakening setup protection", async (t) => {
  const { root, opts, prepare } = setup(t, 1);
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  const { runnerBindings } = await import("./delivery/runner-environment.ts");
  const { guardRepair } = await import("./delivery/verification-contract.ts");
  const x = (await prepare()).tasks[0];
  x.tools = ["python"];
  const calls = ["config", "build", "start"];
  const commands = [{ argv: ["python3", "-B", "tools/session.py"] }];
  const setupText = "load tools/session.py via runpy.run_path";
  const sources = [
    {
      path: "tools/session.py",
      content: calls.map((n) => "def " + n + "(): pass").join("\n"),
    },
  ];
  const recipe = runnerBindings(commands, setupText, calls, sources)!;
  const spec = "Import tools/session.py by file path with importlib.util";
  const moduleRecipe = runnerBindings(commands, spec, calls, sources)!;
  assert.match(moduleRecipe, /spec_from_file_location/);
  assert.match(moduleRecipe, /exec_module/);
  assert.match(moduleRecipe, /start = runner.start/);
  assert.equal(
    runnerBindings(commands, spec + " or runpy.run_path", calls, sources),
    undefined,
  );
  assert.equal(runnerBindings(commands, spec, ["absent"], sources), undefined);
  assert.match(recipe, /runner = runpy.run_path/);
  assert.equal(
    runnerBindings(commands, setupText, ["other"], sources),
    undefined,
  );
  assert.equal(runnerBindings(commands, setupText, calls, []), undefined);
  const script =
    'import runpy\nloader=runpy.run_path("tools/session.py")\n' +
    calls.map((n) => 'loader["' + n + '"]()').join("\n");
  const inspect = (script: string) =>
    scriptProblem(root, { runtime: "python", script }, x, opts.signal, calls);
  const bySpec = {
    ...x,
    acceptance: {
      ...x.acceptance!,
      procedure: { ...sampleProcedure, setup: spec, setupCalls: calls },
    },
  };
  const bindCalls =
    calls.map((n) => n + ' = runner["' + n + '"]').join("\n") +
    "\nconfig(); build(); start()";
  const incorrect =
    'import runpy\nrunner=runpy.run_path("tools/session.py")\n' + bindCalls;
  assert.match(
    (await scriptProblem(
      root,
      { runtime: "python", script: incorrect },
      bySpec,
      opts.signal,
      calls,
    ))!,
    /Line 2:.*importlib.util/,
  );
  assert.equal(
    await scriptProblem(
      root,
      {
        runtime: "python",
        script: incorrect.replace("session.py", "other.py"),
      },
      bySpec,
      opts.signal,
      calls,
    ),
    undefined,
  );
  assert.equal(
    await scriptProblem(
      root,
      {
        runtime: "python",
        script: moduleRecipe + "\nconfig(); build(); start()",
      },
      bySpec,
      opts.signal,
      calls,
    ),
    undefined,
  );
  const { preflight } = await import("./delivery/check-preflight.ts");
  const fixed = await preflight(
    root,
    bySpec,
    { runtime: "python", script: incorrect },
    opts.signal,
    async () => assert.fail("single loader replacement needs no model"),
    { ...(await prepare()), evidence: [] },
    true,
    undefined,
    false,
    undefined,
    true,
  );
  assert.ok(fixed?.script.includes("exec_module"));
  assert.ok(
    fixed?.script.endsWith("runner = vars(_delib_loader_module)\n" + bindCalls),
  );
  const plain = "Load tools/session.py through importlib";
  assert.equal(runnerBindings(commands, plain, calls, sources), moduleRecipe);
  assert.equal(
    runnerBindings(
      commands,
      "avoid importlib for tools/session.py",
      calls,
      sources,
    ),
    undefined,
  );
  const cwdScript = incorrect.replace(
    '"tools/session.py"',
    'str(Path.cwd() / "tools/session.py")',
  );
  const resolved = await preflight(
    root,
    {
      ...bySpec,
      acceptance: {
        ...bySpec.acceptance,
        procedure: { ...bySpec.acceptance.procedure, setup: plain },
      },
    },
    { runtime: "python", script: "from pathlib import Path\n" + cwdScript },
    opts.signal,
    async () => assert.fail("literal cwd path should not require repair"),
    { ...(await prepare()), evidence: [] },
    true,
    undefined,
    false,
    undefined,
    true,
  );
  assert.ok(
    resolved?.script.includes(
      'spec_from_file_location("_delib_loader_runner", str(Path.cwd() / "tools/session.py"))',
    ),
  );
  const twoRoots = [
    "import runpy",
    "def site(project):",
    "    if project:",
    "        r=runpy.run_path(project)",
    "        conf,compile_,launch=r['config'],r['build'],r['start']",
    "    else:",
    "        conf,compile_,launch=(lambda: config()),(lambda: build()),(lambda: start())",
    "    conf(); compile_(); launch()",
  ].join("\n");
  assert.match((await inspect(twoRoots))!, /Line 5:.*config directly/);
  assert.equal(
    await inspect(
      script + "\nother=loader['config']\ndef unrelated(other): other()",
    ),
    undefined,
  );
  assert.equal(await inspect(script), undefined);
  assert.equal(
    await inspect(recipe + "\nconfig(); build(); start()"),
    undefined,
  );
  assert.match(
    (await inspect(script.replace('loader["build"]()', 'loader["build"]')))!,
    /Missing.*build/,
  );
  assert.match(
    (await inspect(script.replace("runpy.run_path", "dict")))!,
    /Missing.*config/,
  );
  assert.throws(
    () =>
      guardRepair(
        { runtime: "python", script },
        {
          runtime: "python",
          script: script.replace('loader["build"]()', 'loader["other"]()'),
        },
      ),
    /Restore/,
  );
});

test("original numeric flags require fresh strict equality, literal-only changes and a source-backed independent verdict", async (t) => {
  const { root, prepare, assignments, opts } = setup(t, 1);
  writeFileSync(join(root, "record.py"), "def available(): return 0\n");
  Object.assign(assignments[0], {
    reads: ["record.py"],
    tools: ["python"],
    permissions: ["workspace-write"],
  });
  const p = await prepare();
  p.status = "running";
  p.mode = "autonomous";
  const x = p.tasks[0];
  x.approvedPermissions = ["workspace-write"];
  const before = { action: "read availability", expected: "unavailable" };
  x.acceptance!.preserve[0].before = before;
  const { captureBaselines, baselinePlan } =
    await import("./delivery/baseline.ts");
  const { baselineMismatch } = await import("./delivery/baseline-recovery.ts");
  const { compareReadings } = await import("./delivery/check-library.ts");
  const bad = {
    runtime: "python" as const,
    script:
      "from deliberator_checks import compare\nfrom record import available\ncompare('available', available(), False)",
  };
  const fixed = { ...bad, script: bad.script.replace("False", "0") };
  const fail = compareReadings({
    ok: true,
    exit: 0,
    output: '@@deliberator.compare ["available",0,false]',
  });
  assert.equal(fail.ok, false);
  const gate = baselineMismatch(bad, fail)!;
  assert.equal(gate.numericFlag, true);
  assert.ok(gate.exactRepair(fixed));
  for (const script of [
    fixed.script.replace("available()", "0"),
    fixed.script.replace("0", "1"),
    fixed.script + "\npass",
  ])
    assert.ok(!gate.exactRepair({ ...fixed, script }));
  assert.equal(
    baselineMismatch(
      bad,
      compareReadings({
        ok: true,
        exit: 0,
        output: '@@deliberator.compare ["available",1,false]',
      }),
    )?.numericFlag,
    false,
  );
  for (const mode of ["missing", "uncertain", "numeric-flag", "explicit"]) {
    p.baseline = baselinePlan(root, [x], ["record.py"]);
    let calls = 0,
      reviews = 0;
    if (mode === "explicit") before.expected = "Boolean false";
    await captureBaselines(
      root,
      p,
      async (role, c: any) => {
        if (role === "reviewer") {
          reviews++;
          assert.equal(c.numericFlag, true);
          assert.ok(c.requirement);
          return {
            verdict: mode === "uncertain" ? "uncertain" : "numeric-flag",
            path: "record.py",
            anchor:
              mode === "missing" ? "invented" : "def available(): return 0",
            reason: "original returns 0",
            preserved: true,
            observed: true,
          };
        }
        return ++calls === 1 ? bad : fixed;
      },
      opts.signal,
      noop,
      noop,
    );
    assert.equal(
      reviews,
      mode === "explicit" ? 0 : 1,
      p.baseline[x.id].evidence,
    );
    assert.equal(
      p.baseline[x.id].status,
      mode === "numeric-flag" ? "observed" : "failed check",
    );
  }
});

test("Run 34 original comparison recovery requires fresh complete readings and independent approval", async (t) => {
  const { root, prepare, assignments, opts } = setup(t, 1);
  writeFileSync(join(root, "record.py"), "def rows(): return [1]\n");
  Object.assign(assignments[0], {
    reads: ["record.py"],
    tools: ["python"],
    permissions: ["workspace-write"],
  });
  const p = await prepare();
  p.status = "running";
  p.mode = "autonomous";
  const x = p.tasks[0];
  x.approvedPermissions = ["workspace-write"];
  x.acceptance!.preserve[0].before = {
    action: "read rows in separate fixtures",
    expected: "one per fixture",
  };
  const { captureBaselines, baselinePlan } =
    await import("./delivery/baseline.ts");
  const { baselineMismatch } = await import("./delivery/baseline-recovery.ts");
  const base =
    "from deliberator_checks import compare\nfrom record import rows\ncompare('first',rows(),[1])\n";
  const bad = {
    runtime: "python" as const,
    script: base + "compare('second',rows()+rows(),[1])",
  };
  const good = { ...bad, script: base + "compare('second',rows(),[1])" };
  const { compareReadings } = await import("./delivery/check-library.ts");
  const failure = compareReadings({
    ok: true,
    exit: 0,
    output:
      '@@deliberator.compare ["first",[1],[1]]\n@@deliberator.compare ["second",[1,1],[1]]',
  });
  assert.equal(baselineMismatch(bad, { ...failure }), undefined);
  assert.equal(
    baselineMismatch(bad, failure)?.intact(good, {
      ok: true,
      exit: 0,
      comparisonsChecked: 1,
      output: '"first" actual [1] = expected',
    }),
    false,
  );
  assert.equal(
    baselineMismatch(bad, { ...failure, output: "AssertionError" }),
    undefined,
  );
  for (const verdict of ["uncertain", "fixture-only"]) {
    p.baseline = baselinePlan(root, [x], ["record.py"]);
    let calls = 0,
      reviews = 0;
    await captureBaselines(
      root,
      p,
      async (role, c: any) => {
        if (role === "reviewer") {
          assert.equal(c.baselineReview, true);
          assert.match(c.failure, /!= expected/);
          assert.match(c.freshOutput, /second/);
          reviews++;
          return {
            verdict,
            preserved: true,
            observed: true,
            reason: "two fixtures",
          };
        }
        calls++;
        if (calls === 2) assert.match(c.correction, /independent/);
        return calls === 1 ? bad : good;
      },
      opts.signal,
      noop,
      noop,
    );
    const b = p.baseline[x.id];
    assert.deepEqual([calls, reviews], [2, 1], b.evidence);
    assert.equal(
      b.status,
      verdict === "fixture-only" ? "observed" : "failed check",
    );
  }
});

test("Run 34 independent case proofs ignore sibling bindings but invalidate on changes to setup and local bindings", async () => {
  const { packCases, isolatedRunner } = await import("./delivery/isolated.ts");
  const { correctionCases } = await import("./delivery/case-layout.ts");
  const check = packCases(
    {
      runtime: "node",
      script: "const ready=true",
      bindings: { a: "case:One", b: "case:Two" },
    },
    [
      { id: "One", body: "console.log(1)" },
      { id: "Two", body: "console.log(2)" },
    ],
  );
  assert.deepEqual(correctionCases(check, [{ key: "b" }]), ["Two"]);
  assert.equal(correctionCases(check, [{ key: "other" }]), undefined);
  const umbrella = {
    ...check,
    bindings: { ...check.bindings, supplement: "case:One" },
  };
  const gap = [{ key: "supplement" }];
  assert.deepEqual(correctionCases(umbrella, gap, "Two — missing comparison"), [
    "Two",
  ]);
  for (const target of ["TwoExtra", "One and Two", "see Two", undefined])
    assert.deepEqual(correctionCases(umbrella, gap, target), ["One"]);
  assert.deepEqual(correctionCases(umbrella, [{ key: "b" }], "One"), ["Two"]);
  let ran = 0;
  const run = isolatedRunner();
  const exec = async (script: typeof check) =>
    (
      await run(
        script,
        async () => {
          ran++;
          return { ok: true, exit: 0, output: "real" };
        },
        new AbortController().signal,
      )
    ).caseProofs!;
  const a = await exec(check),
    b = await exec({
      ...check,
      bindings: { ...check.bindings, extra: "case:Two" },
    });
  assert.equal(a.One, b.One);
  assert.notEqual(a.Two, b.Two);
  const c = await exec({ ...check, script: "// changed\n" + check.script });
  assert.notEqual(c.One, a.One);
  assert.notEqual(c.Two, a.Two);
  assert.equal(ran, 6);
});

test("Run 34 browser preflight distinguishes a response promise, initial view, and intentionally stale second session", async () => {
  const { browserProblem, activeViewConflict, parallelViewConflict } =
    await import("./delivery/browser-preflight.ts");
  const { initialViews } = await import("./delivery/behaviour.ts");
  const entry = initialViews(
    "screen.tsx",
    "const [open,setOpen]=useState(false)\n<button onClick={()=>setOpen(false)}>Overview</button>\n<button onClick={()=>setOpen(true)}>Details</button>",
  );
  assert.deepEqual(
    entry.map((r) => r.control),
    ["Overview"],
  );
  const response =
    "async function act(p){const waiting=p.waitForResponse('x');await click();const r=await waiting;return {status:r.status}}";
  assert.match(browserProblem([[1, response]])!, /status\(\)/);
  assert.equal(
    browserProblem([[1, response.replace("p.waitForResponse", "fetch")]]),
    undefined,
  );
  const nav = `async function enter(ctx){const page=await ctx.newPage();return page}
async function overview(p){await load(p,'data',()=>button(p,'Overview').click())}
async function load(p){await p.waitForResponse('x')}
async function go(ctx){const page=await enter(ctx);await overview(page)}`;
  assert.match(activeViewConflict(nav, ["Overview"])!, /Potential active view/);
  const journey = `async function openOrders(p){
 await button(p,"Orders").click();
 await heading(p,"Orders").waitFor();
}
async function create(p,item){
 await heading(p,"Store").waitFor();
}
async function run(){
 await openOrders(page);await text(page,"Empty").waitFor();
 const id=await create(page,item);
}`;
  assert.match(browserProblem([[1, journey]])!, /Potential missing navigation/);
  for (const script of [
    journey.replace("create(page", "create(other"),
    journey.replace("Store", "Orders"),
    journey.replace("const id", "await goBack(page); const id"),
  ])
    assert.equal(browserProblem([[1, script]]), undefined);
  assert.equal(
    browserProblem([[1, journey]], [], [], undefined, false),
    undefined,
  );
  assert.equal(
    activeViewConflict(nav.replace("overview(page)", "overview(other)"), [
      "Overview",
    ]),
    undefined,
  );
  const stale = `async function conflict(ctx){const primary=await enter(ctx,"staff"),second=await enter(ctx,"staff");
 await reload(primary,"data");await control(primary,"item","Confirm").waitFor();
 await confirm(primary,"item");await click(second,"item","Confirm");}`;
  assert.match(parallelViewConflict(stale)!, /Potential stale view/);
  assert.equal(
    parallelViewConflict(
      stale.replace(
        "await confirm",
        "await reload(second,'data');await confirm",
      ),
    ),
    undefined,
  );
});

test("Run 34 final reviewer distinguishes a named case correction from a request for prerequisite evidence", async (t) => {
  const { s, prepare, opts, ask } = setup(t, 2);
  const p = await prepare();
  p.status = "running";
  let finals = 0,
    reviews = 0;
  await run(s, p, {
    ...opts,
    verify: async (_root, c) => {
      if (c.script.includes("journey")) finals++;
      return {
        ok: true,
        exit: 0,
        output: "original " + "a".repeat(9000) + " end",
      };
    },
    ask: async (role, c: any, signal) => {
      if (role === "reviewer" && c.task.id === "FINAL") {
        assert.equal(c.openIssue, undefined);
        if (!reviews++)
          return {
            approved: false,
            failure: "evidence",
            reason: "The final journey lacks a fresh comparison",
            correction: "Compare the R-001 result inside FINAL",
            expandOnRejection: [],
            missingChecks: [
              {
                key: "change",
                observe: "Show the R-001 state in this journey",
              },
            ],
          };
      }
      if (role === "verifier" && c.task.id === "FINAL" && reviews)
        return { runtime: "node", script: "console.log('corrected journey')" };
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", p.tasks.at(-1)?.finding);
  assert.deepEqual([reviews, finals], [2, 2]);
});

async function replayFixture(t: TestContext) {
  const { s, root, prepare, assignments, opts, ask } = setup(t, 1);
  writeFileSync(join(root, "runner.js"), "console.log('normal')");
  Object.assign(assignments[0], {
    writes: [],
    reads: ["runner.js"],
    tools: ["cmd:node"],
  });
  const p = await prepare();
  delete p.baseline;
  p.status = "running";
  const [x, f] = p.tasks;
  for (const a of p.tasks) {
    a.tools = ["cmd:node"];
    a.acceptance!.procedure = { ...sampleProcedure };
    a.suite = {
      isolated: true,
      check: {
        runtime: "command",
        script: JSON.stringify([
          { argv: ["node", "runner.js"], stdout: "normal" },
        ]),
      },
    };
  }
  Object.assign(f.acceptance!.procedure!, {
    repeatCases: [x.id],
    replayScripts: [x.id],
  });
  const { linkFinalCases } = await import("./delivery/acceptance.ts");
  linkFinalCases(p.tasks);
  return { s, root, p, x, f, opts, ask };
}

test("Run 37 repairs a replay source in full without relying on rejected evidence or reopening it", async (t) => {
  const { s, p, x, f, opts, ask } = await replayFixture(t);
  let reviews = 0,
    runs = 0;
  await run(s, p, {
    ...opts,
    verify: async (_, c) => {
      if (c.runtime === "command")
        return { ok: true, exit: 0, output: "normal" };
      return {
        ok: true,
        exit: 0,
        output: c.script.includes("source")
          ? ++runs === 1
            ? "before"
            : "before and after"
          : "extra",
      };
    },
    ask: async (role, c: any, signal) => {
      if (role === "verifier") {
        if (c.task.id === x.id && reviews) {
          assert.equal(c.task.standaloneReplay, true);
          assert.match(c.repairTemplate.script, /source before/);
          return {
            edits: [
              { before: "source before", after: "source before and after" },
            ],
          };
        }
        return {
          runtime: "node",
          script:
            c.task.id === x.id
              ? "console.log('source before')"
              : "console.log('extra')",
          permissions: [],
        };
      }
      if (role === "reviewer" && c.task.id === x.id) {
        if (!reviews++)
          return {
            approved: false,
            reason: "missing result",
            failure: "evidence",
            correction: "also check after",
            missingChecks: [{ key: "change", observe: "check after" }],
          };
        assert.equal(c.task.partialEvidence, undefined);
        assert.match(c.observation.output, /before and after/);
      }
      const a = await ask(role, c, signal);
      if (role === "reviewer" && c.task.id === f.id)
        a.coverage.push(...f.acceptance!.linkedCases!.map(() => "real"));
      return a;
    },
  });
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-6)));
  assert.equal(reviews, 2);
  assert.equal(runs, 3);
  assert.ok(x.componentStamp);
  assert.equal(
    p.evidence.findLast((e) => e.id === x.id)?.supporting,
    undefined,
  );
  assert.ok(p.evidence.at(-1)?.components?.[0].executed);
});

test("Run 35 exact pre-execution proof permits a masking literal across FINAL retries", async (t) => {
  const { s, root, p, x, f, opts, ask } = await replayFixture(t);
  let replays = 0,
    offers = 0;
  const roles: string[] = [];
  const verifyAgain = () =>
    run(s, p, {
      ...opts,
      verify: async (_, c) => {
        if (c.script.includes("[redacted]")) replays++;
        return {
          ok: true,
          exit: 0,
          output: c.runtime === "command" ? "normal" : "real",
        };
      },
      ask: async (role, c: any, signal) => {
        roles.push(role + " " + c.task?.id);
        if (role === "verifier") {
          if (c.task.id === f.id)
            offers += Number(c.freshComponents?.[0]?.id === x.id);
          return {
            runtime: "node",
            script:
              c.task.id === x.id
                ? "console.log('real'.replace('private','[redacted]'))"
                : "console.log('extra')",
            permissions: [],
          };
        }
        const a = await ask(role, c, signal);
        if (role === "reviewer" && c.task.id === f.id)
          a.coverage.push(...f.acceptance!.linkedCases!.map(() => "real"));
        return a;
      },
    });
  await verifyAgain();
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-5)));
  assert.deepEqual([offers, replays], [1, 2]);
  // Simulate resuming with a missing controller record despite a successful
  // command. Never ask a manager or reviewer to infer execution from text.
  const last = p.evidence.at(-1)!;
  last.components![0].executed = false;
  f.stage = "manager";
  f.finding = "component record is missing";
  p.status = "running";
  roles.length = 0;
  await verifyAgain();
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-6)));
  assert.deepEqual(roles, ["verifier FINAL", "reviewer FINAL"]);
  assert.equal(replays, 3);
  assert.equal(p.evidence.at(-1)?.components?.[0].executed, true);
  const { finalComponents } = await import("./delivery/procedures.ts");
  f.finding = "repair browser wait";
  f.escalations = 1;
  f.failures = 1;
  assert.equal(finalComponents(root, p, f).length, 1);
  const e = p.evidence.findLast((a) => a.id === x.id)!;
  const key = e.repairKey;
  delete e.repairKey;
  assert.equal(finalComponents(root, p, f).length, 0);
  e.repairKey = key;
  e.supplement!.script += " ";
  assert.equal(finalComponents(root, p, f).length, 0);
  // The verifier must not be asked to fake the missing replay. Refresh
  // the source evidence before generating the new FINAL supplement.
  roles.length = 0;
  delete f.finding;
  f.escalations = f.failures = 0;
  f.stage = "verify";
  p.status = "running";
  await verifyAgain();
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-6)));
  assert.deepEqual(roles, [
    "verifier " + x.id,
    "reviewer " + x.id,
    "verifier FINAL",
    "reviewer FINAL",
  ]);
  assert.equal(replays, 5);
});

test("Run 35 wait advice uses current literal route declarations and respects intentional waits", async (t) => {
  const { root, prepare } = setup(t, 1);
  const p = await prepare(),
    x = p.tasks[0],
    f = p.tasks.at(-1)!;
  x.reads = ["routes.py"];
  writeFileSync(join(root, "routes.py"), '@service.post("/publish")');
  const { preflight } = await import("./delivery/check-preflight.ts");
  const source = [
    "const match=(page,route,verb='GET')=>page.waitForResponse(r=>r.request().method()===verb);",
    "async function observe(page,path,action){const pending=match(page,path);await action();return await pending}",
    "async function run(p){await observe(p,'/publish',()=>p.click('save'))}",
  ].join("\n");
  const attempt = async (script: string) => {
    const found: string[] = [];
    const c = { runtime: "node" as const, script };
    const result = await preflight(
      root,
      f,
      c,
      new AbortController().signal,
      async (_, context: any) => {
        found.push(context.preflight);
        return { edits: [] };
      },
      p,
    );
    assert.deepEqual(result, c);
    return found.join(" ");
  };
  assert.match(await attempt(source), /Line 3.*GET.*POST.*advisory/);
  assert.equal(
    await attempt(
      source.replace("match(page,path)", "match(page,path,'POST')"),
    ),
    "",
  );
  writeFileSync(
    join(root, "routes.py"),
    '@service.post("/publish")\n@service.get("/publish")',
  );
  assert.equal(await attempt(source), "");
  const missing =
    "async function wait(p,url,verb='GET',trigger){const w=p.waitForResponse(url);if(trigger)await trigger();return await w}\nasync function test(p){await wait(p,'/state')}";
  assert.match(await attempt(missing), /omits the action callback/);
  assert.equal(
    await attempt(missing.replace("'/state'", "'/state','GET',()=>p.reload()")),
    "",
  );
});
test("Run 35 missing setup repair can add calls but preserves working setup and other cases", async () => {
  const { guardRepair } = await import("./delivery/verification-contract.ts");
  const { packCases } = await import("./delivery/isolated.ts");
  const before = packCases(
    { runtime: "python", script: "env = runner.config(folder)" },
    [
      { id: "One", body: "runner.start(env)" },
      { id: "Two", body: "observe(env)" },
    ],
  );
  const after = {
    ...before,
    script: before.script.replace(
      "observe(env)",
      "runner.start(env)\nobserve(env)",
    ),
  };
  guardRepair(before, after, "extend", ["Two"]);
  assert.throws(
    () =>
      guardRepair(
        before,
        {
          ...after,
          script: after.script.replace("config(folder)", "config(other)"),
        },
        "extend",
        ["Two"],
      ),
    /runner configuration/,
  );
  assert.throws(
    () =>
      guardRepair(
        before,
        {
          ...after,
          script: after.script.replace("start(env)", "start(other)"),
        },
        "extend",
        ["Two"],
      ),
    /passing isolated/,
  );
});

test("Run 36 protects real setup while permitting adjacent browser assertion repairs", async () => {
  const { guardRepair } = await import("./delivery/verification-contract.ts");
  const before = {
    runtime: "python" as const,
    script: `runner.start(env, port)
source = """
const g=await gate(page,'failure');await start('Order',g);await abort();await missing().catch(()=>{});
"""`,
  };
  const fixed = {
    ...before,
    script: before.script.replace(
      "await missing().catch(()=>{});",
      "await alert.waitFor();assert.ok(await alert.innerText());",
    ),
  };
  guardRepair(before, fixed);
  const quoted = {
    runtime: "node" as const,
    script: "const env = 'x;await start(x);original'",
  };
  assert.throws(
    () =>
      guardRepair(quoted, {
        ...quoted,
        script: quoted.script.replace("original", "changed"),
      }),
    /runner configuration/,
  );
  for (const change of [
    fixed.script.replace("env, port", "other, port"),
    fixed.script.replace("'Order'", "'Other'"),
    fixed.script.replace("await abort();", "runner.build(env);await abort();"),
  ]) {
    assert.throws(
      () => guardRepair(before, { ...fixed, script: change }),
      /runner configuration/,
    );
  }
});

for (const mixed of [false, true, "extend", "supplement"])
  test(
    "Run 36 fresh independent review after " +
      (mixed === "supplement"
        ? "a supplement-only gap"
        : mixed === "extend"
          ? "adding an observation without an existing destination"
          : mixed
            ? "combined observation and binding"
            : "binding-only") +
      " repair",
    async (t) => {
      const { s, p, x, opts, ask } = await localReviewFixture(t);
      x.specialistReview = true;
      const { packCases } = await import("./delivery/isolated.ts");
      const script = {
        ...packCases({ runtime: "node", script: "" }, [
          { id: "account", body: "console.log('profile')" },
          { id: "order", body: "console.log('invoice')" },
        ]),
        bindings: {
          change: "case:account",
          preserve1: "case:account",
          supplement: "case:order",
        },
      };
      const supplement = mixed === "supplement";
      const extend = mixed === "extend";
      const target = extend || supplement ? "case:account" : "case:order";
      const item = extend ? "profile" : "invoice";
      let reviews = 0,
        maps = 0,
        lines = 0;
      const calls: string[] = [];
      await run(s, p, {
        ...opts,
        verify: async (_, c) => {
          calls.push(c.script);
          return {
            ok: true,
            exit: 0,
            output: c.runtime === "command" ? "ok" : c.script,
          };
        },
        ask: async (role, c: any, signal) => {
          if (c.task?.id !== x.id) return ask(role, c, signal);
          if (role === "verifier") {
            if (c.bindingRepair) {
              maps++;
              assert.deepEqual(c.bindingRepair.current, {
                change: "case:account",
              });
              assert.equal(c.repairTemplate, undefined);
              assert.equal(c.sources, undefined);
              return { locations: { change: extend ? "" : "order" } };
            }
            if (c.repairTemplate) {
              lines++;
              assert.equal(c.repairTemplate.bindings.change, target);
              if (extend)
                assert.match(c.repairFeedback, /change in case:account/);
              return {
                edits: [
                  { before: "'" + item + "'", after: "'" + item + " total'" },
                ],
              };
            }
            return structuredClone(script);
          }
          if (role === "reviewer") {
            if (!reviews++)
              return {
                approved: false,
                reason: "wrong case",
                failure: "evidence",
                correction: "Assign change to order",
                bindingKeys: supplement ? [] : ["change"],
                bindingsOnly: !mixed,
                missingChecks: mixed
                  ? [
                      {
                        key: supplement ? "supplement" : "change",
                        observe: "show total",
                      },
                    ]
                  : [],
              };
            assert.equal(c.supplement.bindings.change, target);
            assert.equal(c.supplement.bindings.preserve1, "case:account");
            assert.equal(
              c.supplement.script,
              mixed
                ? script.script.replace(
                    "'" + item + "'",
                    "'" + item + " total'",
                  )
                : script.script,
            );
          }
          return ask(role, c, signal);
        },
      });
      assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-6)));
      assert.deepEqual(
        [reviews, maps, lines],
        [2, supplement ? 0 : 1, mixed ? 1 : 0],
      );
      assert.equal(calls.filter((s) => s.includes("invoice")).length, 2);
      assert.equal(
        p.evidence.find((e) => e.id === x.id)!.supplement!.bindings!.change,
        "case:account",
      );
    },
  );

test("Run 36 link corrections require existing cases and cannot edit scripts or unrelated keys", async (t) => {
  const { x } = await localReviewFixture(t);
  const { bindingRequest, applyBindings } =
    await import("./delivery/repair-capability.ts");
  const base = {
    runtime: "node" as const,
    script: "original",
    caseIds: ["first", "second"],
    bindings: { change: "case:first", preserve1: "primary:1" },
  };
  const request = bindingRequest(base, ["change"], true, [])!;
  assert.equal(
    bindingRequest(base, ["change"], true, [{ key: "change" }])?.only,
    false,
  );
  assert.throws(() => bindingRequest(base, ["preserve1"], true, []));
  const replay = {
    ...base,
    bindings: { ...base.bindings, preserve1: "replay:R-003" },
  };
  const move = bindingRequest(replay, ["preserve1"], true, [])!;
  assert.equal(
    applyBindings(
      replay,
      move,
      { locations: { preserve1: "second" } },
      x.suite!.check,
      x,
    ).bindings?.preserve1,
    "case:second",
  );
  assert.throws(() =>
    applyBindings(
      replay,
      move,
      { locations: { preserve1: "replay:R-002" } },
      x.suite!.check,
      x,
    ),
  );
  for (const invalid of [
    { locations: {} },
    { locations: { change: "first" } },
    { locations: { change: "absent" } },
    { locations: { change: "second", extra: "second" } },
    { locations: { change: "second" }, script: "changed" },
  ]) {
    assert.throws(() =>
      applyBindings(base, request, invalid, x.suite!.check, x),
    );
  }
});

test("scoped rebuild keeps every sibling and shared setup byte under the script limit", async () => {
  const { caseRebuild, rebuiltCheck } =
    await import("./delivery/repair-capability.ts");
  const { packCases } = await import("./delivery/isolated.ts");
  const { verificationScriptLimit } = await import("./delivery/workspace.ts");
  const base = packCases(
    { runtime: "python", script: "config()\n" },
    ["A", "B", "C"].map((id) => ({ id, body: "assert " + id + "\n" })),
  );
  for (const id of base.caseIds!) {
    const body = "assert " + id + "\n";
    const target = caseRebuild(base, [id])!;
    assert.equal(target.id, id);
    assert.equal(
      target.maxCharacters,
      verificationScriptLimit - base.script.length + body.length,
    );
    assert.equal(
      rebuiltCheck(base, { body: body + "assert observed" }, [id]).script,
      base.script.replace(body, body + "assert observed"),
    );
    for (const bad of [
      "",
      body,
      "build()",
      "x".repeat(target.maxCharacters + 1),
      "# __DELIBERATOR_CASE__ X\nassert ok",
    ])
      assert.throws(() => rebuiltCheck(base, { body: bad }, [id]));
    assert.throws(() =>
      rebuiltCheck(base, { body: "assert ok", permissions: [] }, [id]),
    );
  }
  assert.equal(caseRebuild(base, ["A", "B"]), undefined);
  assert.equal(caseRebuild(base, ["X"]), undefined);
  const { patchProcedure } = await import("./delivery/procedures.ts");
  assert.throws(
    () =>
      patchProcedure(base, [
        {
          before: "assert A",
          after: "x".repeat(verificationScriptLimit - base.script.length + 10),
        },
      ]),
    /exceeds the limit by 2 characters/,
  );
  assert.throws(() => rebuiltCheck(base, { body: "assert ok" }));
});

test("Run 36 empty line proposals switch once to a guarded replacement", async (t) => {
  const { s, p, x, opts, ask } = await localReviewFixture(t);
  const { canRebuild, rebuiltCheck } =
    await import("./delivery/repair-capability.ts");
  x.specialistReview = true;
  const check = {
    runtime: "node" as const,
    script: "const env = {};\nconsole.log('first')",
  };
  let reviews = 0,
    rebuilds = 0;
  await run(s, p, {
    ...opts,
    ask: async (role, c: any, signal) => {
      if (c.task?.id !== x.id) return ask(role, c, signal);
      if (role === "reviewer" && !reviews++)
        return {
          approved: false,
          reason: "missing comparison",
          failure: "evidence",
          correction: "show second",
          missingChecks: [{ key: "change", observe: "second value" }],
        };
      if (role === "verifier") {
        if (c.rebuildSupplement) {
          rebuilds++;
          return { script: check.script + "\nconsole.log('second')" };
        }
        if (c.repairTemplate) return { edits: [] };
        return check;
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-6)));
  assert.deepEqual([reviews, rebuilds], [2, 1]);
  x.verificationIssue = "evidence";
  assert.equal(canRebuild(x, check), false);
  assert.throws(
    () => rebuiltCheck(check, { script: "console.log('removed setup')" }),
    /runner configuration/,
  );
  assert.throws(() =>
    rebuiltCheck(check, { script: check.script + "\nlog()", permissions: [] }),
  );
});

test("Run 36 a new verification clarification retires the exhausted strategy without resetting the automatic rebuild cap", async (t) => {
  const { s, id, prepare, opts } = setup(t, 1);
  const { persist } = await import("./delivery/plan.ts");
  const p = await prepare();
  p.mode = "autonomous";
  p.status = "blocked";
  const x = p.tasks[0];
  Object.assign(x, {
    stage: "blocked",
    failedAt: "verify",
    verificationIssue: "verification",
    finding: "old strategy",
    repairStrategy: { key: "old", failures: 6, approach: "spent" },
    verificationAttempts: ["old"],
    rebuildRevision: x.revision,
  });
  persist(s, p);
  const inspect = async () =>
    delivery(s, id, "resolve R-001: Use the second test fixture", {
      ...opts,
      pause: () => true,
    });
  await inspect();
  const updated = load(s, id)!;
  assert.equal(updated.tasks[0].repairStrategy, undefined);
  assert.equal(updated.tasks[0].verificationAttempts, undefined);
  assert.equal(updated.tasks[0].rebuildRevision, x.revision);
  updated.status = "blocked";
  Object.assign(updated.tasks[0], {
    stage: "blocked",
    repairStrategy: { key: "new", failures: 4 },
  });
  persist(s, updated);
  await inspect();
  assert.equal(load(s, id)!.tasks[0].repairStrategy?.failures, 4);
});

test("Run 36 manager sees only currently applicable verification operations", async (t) => {
  const { x } = await localReviewFixture(t);
  const { availableRepair } = await import("./delivery/repair-capability.ts");
  x.verificationIssue = "evidence";
  const base = {
    runtime: "node" as const,
    script: "main()",
    caseIds: ["first", "second"],
    bindings: { change: "case:first" },
  };
  const evidence = {
    id: x.id,
    revision: x.revision,
    time: "now",
    snapshot: "same",
    check: x.suite!.check,
    observation: await pass(),
    diagnosis: "wrong link",
    bindingRepair: { keys: ["change"], only: true },
  };
  assert.deepEqual(availableRepair(x, evidence, base), [
    "correct case links only",
  ]);
  assert.deepEqual(availableRepair(x, evidence, undefined), [
    "generate fresh supplement",
  ]);
  x.rebuildRevision = x.revision;
  assert.deepEqual(
    availableRepair(x, { ...evidence, bindingRepair: undefined }, base),
    ["edit script lines"],
  );
  x.waitingForTools = true;
  assert.equal(availableRepair(x, evidence, base), undefined);
});

test("Run 37 evidence recovery respects dependency chains but leaves ordering gates alone", async (t) => {
  const { invalidate } = await import("./delivery/graph.ts");
  const p = await setup(t, 4).prepare();
  const [a, b, c, d, final] = p.tasks;
  b.depends = [a.id];
  c.depends = [b.id];
  d.depends = [];
  d.verifyAfter = [a.id];
  for (const x of p.tasks) {
    x.stage = "done";
    x.verdict = "approved";
  }
  invalidate(p, [a.id], noop, { evidenceOnly: true });
  assert.deepEqual(
    [a, b, c, final].map((x) => x.stage),
    Array(4).fill("verify"),
  );
  assert.equal(d.stage, "done");
  assert.equal(d.verdict, "approved");
  invalidate(p, [a.id], noop);
  assert.equal(d.stage, "verify");
});

test("plan review flags a later writer invalidating a prerequisite without changing order", async (t) => {
  const { recheckRisks, sharedWriters } =
    await import("./delivery/verification-plan.ts");
  const { tasks } = await setup(t, 2).prepare();
  const [a, b] = tasks;
  a.writes = ["a.rs"];
  a.reads = ["b.go"];
  b.writes = ["b.go"];
  b.depends = [a.id];
  const before = structuredClone(tasks);
  assert.equal(sharedWriters(tasks), undefined);
  assert.deepEqual(recheckRisks(tasks), [
    { prerequisite: a.id, writer: b.id, path: "b.go" },
  ]);
  assert.deepEqual(tasks, before);
  b.depends = [];
  b.verifyAfter = [a.id];
  assert.equal(recheckRisks(tasks), undefined);
  b.depends = [a.id];
  b.writes.push("a.rs");
  assert.deepEqual(sharedWriters(tasks), [
    { path: "a.rs", writers: [a.id, b.id] },
  ]);
  assert.equal(recheckRisks(tasks), undefined);
  b.writes = ["c.sql"];
  assert.equal(recheckRisks(tasks), undefined);
});

test("Run 37 planning flags stale state and overlapping actions in the affected tasks only", async (t) => {
  const { prepare, ask } = setup(
    t,
    1,
    "While an upload is pending, submit another change from a stale view.",
  );
  let checked = false;
  await prepare(async (role, c: any, signal) => {
    if (role === "planReview") {
      assert.deepEqual(c.interactionRisks, {
        overlap: ["R-001"],
        stale: ["R-001"],
      });
      checked = true;
    }
    return ask(role, c, signal);
  });
  assert.ok(checked);
  const { interactionRisks } = await import("./delivery/verification-plan.ts");
  const { tasks } = await setup(t, 1).prepare();
  assert.equal(interactionRisks(tasks), undefined);
  tasks[0].instructions = "Check both completion orders";
  assert.deepEqual(interactionRisks(tasks), { overlap: ["R-001"], stale: [] });
});

for (const resolution of ["retry", "timeout", "insert"])
  test(
    "Run 38 manager timeout recovery is bounded and scoped · " + resolution,
    async (t) => {
      const { s, prepare, opts, ask } = setup(t, 1);
      const p = await prepare();
      p.status = "running";
      const x = p.tasks[0];
      x.stage = "manager";
      x.failedAt = "verify";
      x.verificationIssue = "evidence";
      x.finding = "Missing proof of teardown";
      x.writes = [];
      let calls = 0;
      let compact: any;
      await run(s, p, {
        ...opts,
        verify: pass,
        ask: async (role, c: any, signal) => {
          if (role === "manager") {
            if (!calls++) throw Error("Codex timed out");
            compact = c;
            if (resolution === "timeout") throw Error("Codex timed out");
            return {
              action: resolution,
              reason: "Record cleanup after the isolated check.",
            };
          }
          return ask(role, c, signal);
        },
      });
      assert.equal(calls, 2);
      assert.equal(compact.timeoutRecovery, true);
      assert.equal(compact.graph, undefined);
      assert.equal(compact.files, undefined);
      assert.equal(compact.issue, "Missing proof of teardown");
      assert.equal(compact.task.verificationIssue, "evidence");
      assert.equal(p.tasks.length, 2);
      assert.equal(
        p.status,
        resolution === "retry" ? "complete" : "blocked",
        JSON.stringify(p.events.slice(-6)),
      );
    },
  );

test("Run 38 Python storage observations distinguish cleanup and leave output unchanged", async (t) => {
  const { environment } = await import("./delivery/environment.ts");
  const { root, opts } = setup(t, 1);
  const access = (
    await environment(root, opts.signal).inspect(["python"], {
      permissions: ["workspace-write"],
      approvedPermissions: ["workspace-write"],
    })
  ).access;
  if (!access?.authorized) return t.skip("No approved scratch space");
  const result = await execute(
    root,
    {
      runtime: "python",
      script: `import sqlite3,os,tempfile
with tempfile.TemporaryDirectory() as d:
    name=os.path.join(d,'private-data.sqlite')
    sqlite3.connect(name).close()
    sqlite3.connect(name).close()
sqlite3.connect(':memory:').close()
sqlite3.connect(os.path.join(tempfile.mkdtemp(),'leftover.db')).close()
print('checked')`,
    },
    opts.signal,
    access,
    ["python"],
  );
  assert.equal(result.output, "checked");
  assert.equal(result.ok, true);
  assert.deepEqual(result.storage, {
    newScratchSQLiteFiles: 2,
    absentBeforeControllerCleanup: 1,
  });
  assert.doesNotMatch(JSON.stringify(result), /leftover|private-data/);
});

test("Run 38 named evidence includes late lifecycle lines and only current storage observations", async (t) => {
  const { s, prepare, opts, ask, root } = setup(t, 1);
  const { linkedEvidence } = await import("./delivery/evidence.ts");
  const p = await prepare();
  p.status = "running";
  const storage = {
    newScratchSQLiteFiles: 1,
    absentBeforeControllerCleanup: 1,
  };
  await run(s, p, {
    ...opts,
    verify: async () => ({ ...(await pass()), storage }),
    ask: async (role, c: any, signal) => {
      if (role === "verifier" && c.task.id === "R-001")
        return {
          runtime: "python",
          script:
            "# step\n".repeat(420) +
            "with tempfile.TemporaryDirectory() as folder:\n    print('observed')",
        };
      return ask(role, c, signal);
    },
  });
  const [x, f] = p.tasks;
  const evidence = () => linkedEvidence(root, p, f, "R-001 setup");
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-4)));
  assert.match(evidence()![0].setup!, /L421 with tempfile\.TemporaryDirectory/);
  assert.deepEqual(evidence()![0].storage, storage);
  x.revision++;
  assert.equal(evidence(), undefined);
});

test("Run 38 setup conflict locates the child program without quoting its contents", async () => {
  const { guardRepair } = await import("./delivery/verification-contract.ts");
  const before = {
    runtime: "python" as const,
    script: `code="""import os
print('sensitive')
"""
result=subprocess.run([sys.executable,'-B','-c',code],env=child)
assert result.returncode==0`,
  };
  assert.throws(
    () =>
      guardRepair(before, {
        ...before,
        script: before.script.replace("env=child", "env=other"),
      }),
    (error: Error) => {
      assert.match(error.message, /original line\(s\) 4 verbatim/);
      assert.match(error.message, /lines 1–3/);
      assert.doesNotMatch(error.message, /sensitive/);
      return true;
    },
  );
  guardRepair(before, {
    ...before,
    script: before.script.replace("print(", "assert ok()\nprint("),
  });
});

test("Run 38 current view controls and reviewed reload hints reach FINAL repairs without stale examples", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { prepareBehaviour, behaviourChannel, preparation } =
    await import("./delivery/behaviour.ts");
  const { signature } = await import("./delivery/workspace.ts");
  const { watched } = await import("./delivery/graph.ts");
  const path = join(root, "fixture.js");
  writeFileSync(
    path,
    `const [open,setOpen]=useState(false)
<button onClick={()=>setOpen(false)}>Overview</button>
<button onClick={()=>setOpen(true)}>Details</button>
<button onClick={()=>reload()}>Refresh</button>`,
  );
  x.feature = "Orders";
  x.journeys = [{ id: "J1", command: 1, peers: ["S"] }];
  const peer = structuredClone(x);
  peer.id = "S";
  const final = structuredClone(x);
  final.id = "FINAL";
  final.origin = "integration";
  final.depends = [x.id];
  final.reads = [];
  delete final.journeys;
  delete final.feature;
  p.tasks = [x, peer, final];
  p.behaviour = prepareBehaviour(root, p);
  x.stage = "done";
  x.verdict = "approved";
  x.snapshot = signature(root, watched(x));
  p.evidence.push({
    id: x.id,
    time: "now",
    revision: x.revision,
    snapshot: x.snapshot,
    review: x.verdict,
    observation: await pass(),
    check: x.suite!.check,
    supplement: {
      runtime: "node",
      script: "await p.reload();await btn(p,'Overview').waitFor();",
    },
  });
  let sent: any;
  await behaviourChannel(
    root,
    p,
    async (_role, data: any) => {
      sent = data;
      return {};
    },
    noop,
  ).ask(
    "verifier",
    { task: { id: "FINAL" }, repairTemplate: { script: "example" } },
    opts.signal,
  );
  assert.deepEqual(sent.behaviour.refresh, {
    selectOnly: ["Overview", "Details"],
    reloadThenWait: [{ from: x.id, control: "Overview" }],
  });
  x.revision++;
  assert.deepEqual(preparation(root, p, final)?.refresh?.reloadThenWait, []);
  writeFileSync(path, "updated");
  assert.equal(preparation(root, p, final)?.refresh, undefined);
});

test("Run 39 scenario slots have stable IDs, bounded size and isolated bodies", async () => {
  const { caseFields, unpackSlots, assembleCases } =
    await import("./delivery/agents.ts");
  const { splitCases, scenarioLimit } = await import("./delivery/isolated.ts");
  const fields = caseFields();
  const ids = Object.keys(fields.otherCases!.properties);
  assert.equal(ids.length, scenarioLimit - 1);
  const otherCases = Object.fromEntries(ids.reverse().map((k) => [k, ""]));
  otherCases.S12 = "print(x+12)";
  otherCases.S2 = "print(x+2)";
  const raw = { firstCase: "print(x)", otherCases };
  const row = {
    ...unpackSlots(raw),
    runtime: "python" as const,
    permissions: [],
    sharedSetup: "x=1",
  };
  const result = await assembleCases(row, undefined, async () =>
    assert.fail("unnecessary format repair"),
  );
  assert.deepEqual(result.caseIds, ["S1", "S2", "S12"]);
  const isolated = splitCases(result)!;
  assert.equal(isolated.length, 3);
  assert.match(isolated[2].check.script, /x=1[\s\S]*print\(x\+12\)/);
  assert.doesNotMatch(isolated[2].check.script, /print\(x\+2\)/);
  assert.throws(
    () => unpackSlots({ ...raw, otherCases: { ...otherCases, S13: "pass" } }),
    /Invalid scenario/,
  );
  assert.throws(
    () => unpackSlots({ ...raw, otherCases: {} }),
    /Missing scenario/,
  );
  await assert.rejects(
    assembleCases(
      { ...row, firstCase: { id: "S1", body: "" } },
      undefined,
      async () => ({
        ...row,
        otherCases: [row.otherCases[0], { id: "S3", body: "print(3)" }],
      }),
    ),
    /Keep every independent/,
  );
});

test("Run 39 prior behavior changes require a separate answer before full or partial approval", async (t) => {
  const { prepare, s, id, opts } = setup(t, 1);
  const { applyCases } = await import("./delivery/regressions.ts");
  const { persist } = await import("./delivery/plan.ts");
  const { currentTopics, promptFor } = await import("./delivery/briefing.ts");
  const p = await prepare();
  const old = {
    task: "R-001",
    key: "prior",
    action: "Retry after failure",
    expected: "Retry immediately",
  };
  applyCases(
    p.tasks,
    [old],
    [{ key: "prior", requirement: "R-001", reason: "Wait ten seconds" }],
  );
  persist(s, p);
  assert.match(
    promptFor(p),
    /Retry immediately.*Wait ten seconds[\s\S]*Do you agree/,
  );
  for (const cmd of ["approve plan", "approve ready tasks only"]) {
    await delivery(s, id, cmd, opts);
    assert.equal(
      currentTopics(load(s, id)!)[0].title.includes(old.action),
      true,
    );
  }
  await delivery(s, id, "yes", opts);
  assert.equal(currentTopics(load(s, id)!).length, 0);
});

test("Run 39 FINAL includes project regressions without copying unrelated matrices", async (t) => {
  const { prepare } = setup(t, 2);
  const p = await prepare();
  const { linkFinalCases, exampleKeys } =
    await import("./delivery/acceptance.ts");
  const { requiresSupplement } =
    await import("./delivery/verification-contract.ts");
  const [first, second, last] = p.tasks;
  const conflict = {
    action: "Retry after a conflict",
    expected: "Feedback and immediate recovery",
    needsSupplement: true,
  };
  first.acceptance!.regressions = [conflict];
  second.acceptance!.regressions = [conflict];
  linkFinalCases(p.tasks);
  linkFinalCases(p.tasks);
  assert.deepEqual(last.acceptance!.linkedCases, [
    { ...conflict, source: first.id + ".regression1" },
  ]);
  assert.equal(exampleKeys(last.acceptance).at(-1), "linked1");
  assert.ok(requiresSupplement(last.acceptance, "linked1"));
});

test("Run 39 missing or altered review evidence reopens just the affected checks and FINAL", async (t) => {
  const { prepare, s, id, opts } = setup(t, 3);
  const { coverageGaps } = await import("./delivery/engine.ts");
  const p = await prepare();
  p.status = "running";
  await run(s, p, { ...opts, verify: pass });
  assert.equal(p.status, "complete");
  const saved = load(s, id)!;
  assert.deepEqual(coverageGaps(saved), []);
  const [first, dependent, other, final] = saved.tasks;
  const prior = other.revision;
  first.acceptance!.change.expected = "Changed result";
  assert.deepEqual(coverageGaps(saved), [first.id]);
  first.acceptance = p.tasks[0].acceptance;
  const e = saved.evidence.find((x) => x.id === first.id)!;
  e.observation.output = "altered";
  assert.deepEqual(coverageGaps(saved), [first.id]);
  delete e.coverageDigest;
  saved.status = "running";
  await run(s, saved, { ...opts, verify: pass });
  assert.equal(saved.status, "complete");
  assert.deepEqual(coverageGaps(saved), []);
  assert.equal(other.revision, prior);
  assert.equal(first.revision, p.tasks[0].revision + 1);
  assert.equal(dependent.revision, p.tasks[1].revision + 1);
  assert.equal(final.revision, p.tasks[3].revision + 1);
});

test("Run 39 project checks matching existing examples keep one binding and overflow stays visible", async (t) => {
  const { prepare } = setup(t, 1);
  const p = await prepare();
  const { applyCases } = await import("./delivery/regressions.ts");
  const { linkFinalCases, exampleKeys, replayLimits } =
    await import("./delivery/acceptance.ts");
  const [x, last] = p.tasks;
  const a = x.acceptance!;
  const checks = Array.from({ length: replayLimits.maxChecks + 1 }, (_, i) => ({
    key: "key" + i,
    task: x.id,
    file: x.writes[0],
    ...(i === 0 ? a.change : { action: "retry " + i, expected: "ready " + i }),
  }));
  applyCases(p.tasks, checks);
  assert.equal(a.regressions!.length, replayLimits.maxChecks);
  linkFinalCases(p.tasks);
  assert.equal(last.acceptance!.linkedCases?.[0].source, x.id + ".change");
  assert.equal(last.acceptance!.linkedCases!.length, replayLimits.maxChecks);
  assert.deepEqual(last.acceptance!.taskOnlyChecks, [x.id + ".regression24"]);
  assert.ok(exampleKeys(a).includes("regression24"));
});

test("connected plan corrections and the journey share a call without expanding edit authority", async () => {
  const { repairGroups, repairPacket, mergeRepair } =
    await import("./delivery/plan-repair.ts");
  const tasks = ["A", "B", "C"].map((id) => ({
    id,
    depends: [],
    reads: [],
    writes: [id],
    tools: ["node"],
  }));
  const plan = {
    tasks,
    journey: "original",
    sharedDecisions: [{ decision: "retain order", tasks: ["A", "B"] }],
  };
  const [scope, ...rest] = repairGroups(plan, {
    ids: ["A", "B"],
    fields: ["journey"],
  });
  assert.equal(rest.length, 0);
  const packet = repairPacket({}, plan, scope, "correct order");
  assert.equal(packet.repair.current.journey, "original");
  assert.equal(packet.verificationAssignments.length, 3);
  const patch = { tasks: tasks.slice(0, 2), journey: "updated" };
  assert.equal(mergeRepair(plan, scope, patch).journey, "updated");
  assert.throws(() => mergeRepair(plan, scope, { ...patch, tasks }), /exactly/);
  assert.throws(
    () => mergeRepair(plan, scope, { ...patch, journeyTools: [] }),
    /exceeded/,
  );
  assert.equal(
    repairGroups(plan, { ids: ["A", "C"], fields: ["journey"] }).length,
    3,
  );
  assert.equal(
    repairGroups(plan, { ids: ["A", "B"], fields: ["browserPlan"] }).length,
    2,
  );
});

test("independent original drafts overlap while workspace commands stay serialized", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { collectOriginals } = await import("./delivery/original-checks.ts");
  const { baselinePlan } = await import("./delivery/baseline.ts");
  const { environment } = await import("./delivery/environment.ts");
  const readiness = await environment(root, opts.signal).inspect(x.tools!, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  p.tasks = Array.from({ length: 5 }, (_, i) => {
    const task = structuredClone(x);
    task.id = task.acceptance!.id = "R-00" + (i + 1);
    task.acceptance!.procedure = {
      ...sampleProcedure,
      originalChecks: ["preserve1"],
    };
    task.suite!.before = {
      runtime: "command",
      script: JSON.stringify([
        { argv: ["node", "fixture.js", String(i)], stdout: "ok\n" },
      ]),
    };
    return task;
  });
  p.baseline = baselinePlan(root, p.tasks, ["fixture.js"]);
  for (const entry of Object.values(p.baseline)) entry.status = "observed";
  let drafting = 0,
    running = 0,
    maxDraft = 0,
    maxRun = 0;
  const delay = () => new Promise((resolve) => setTimeout(resolve, 20));
  await collectOriginals(
    root,
    p,
    new Map(p.tasks.map((t) => [t, readiness])),
    async (_, c: any) => {
      maxDraft = Math.max(maxDraft, ++drafting);
      await delay();
      drafting--;
      return {
        runtime: "node",
        script: "console.log(" + JSON.stringify(c.originalCases[0].id) + ")",
      };
    },
    opts.signal,
    noop,
    noop,
    async (_, check) => {
      maxRun = Math.max(maxRun, ++running);
      await delay();
      running--;
      const id = check.script.match(/R-\d+.preserve1/)![0];
      return { ok: true, exit: 0, output: JSON.stringify({ [id]: { id } }) };
    },
  );
  assert.equal(maxDraft, 3);
  assert.equal(maxRun, 1);
  for (const task of p.tasks) {
    const id = task.id + ".preserve1";
    assert.equal(p.baseline[task.id].originals?.[id], JSON.stringify({ id }));
  }
});

test("long reviewed setup can serve an extended local suite only under the same approved helper contract", async (t) => {
  const { s, p, x, opts, ask, root } = await localReviewFixture(t);
  const { packCases } = await import("./delivery/isolated.ts");
  const { procedureHints, expandSetup } =
    await import("./delivery/procedures.ts");
  const f = p.tasks.at(-1)!;
  f.tools = x.tools;
  f.permissions = x.permissions;
  f.approvedPermissions = x.approvedPermissions;
  f.suite = structuredClone(x.suite);
  f.feature = x.feature = "workspace views";
  x.acceptance!.procedure = { ...sampleProcedure, setupCalls: ["openView"] };
  f.acceptance!.procedure = {
    ...sampleProcedure,
    setup: "Open an independent view",
    setupCalls: ["openView"],
  };
  const prefix =
    "function openView(){return 42}\n// [redacted] " + "x".repeat(5700);
  await run(s, p, {
    ...opts,
    ask: async (role, c: any, signal) => {
      if (role === "verifier")
        return packCases({ runtime: "node", script: prefix }, [
          { id: "check", body: "console.log(openView())" },
        ]);
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", x.finding || f.finding);
  const original = JSON.parse(x.suite!.check.script)[0];
  f.suite!.check.script = JSON.stringify([
    original,
    { ...original, argv: [...original.argv, "second"] },
  ]);
  const offers = () => procedureHints(root, p, f);
  const hint = offers()?.[0];
  assert.equal(hint?.setup, prefix);
  assert.equal(hint?.previousSetup, sampleProcedure.setup);
  assert.ok(hint?.setupRef);
  const check = packCases({ runtime: "node", script: hint.setupRef }, [
    { id: "new", body: "console.log('fresh',openView())" },
  ]);
  assert.match(expandSetup(check, offers()).script, /fresh/);
  const reject = () =>
    assert.throws(() => expandSetup(check, offers()), /current offered/);
  f.acceptance!.procedure.setupCalls = ["different"];
  reject();
  f.acceptance!.procedure.setupCalls = ["openView"];
  f.approvedPermissions = [];
  reject();
  f.approvedPermissions = x.approvedPermissions;
  assert.equal(offers()?.[0].setupRef, hint.setupRef);
  delete p.evidence.find((e) => e.id === x.id)!.repairKey;
  reject();
});

test("linked case tables preserve literal actions, source order and optional fields under the same character limit", async () => {
  const { linkedPacket, linkedSize } = await import("./delivery/acceptance.ts");
  const examples = Array.from({ length: 44 }, (_, i) => ({
    source: "R-1.edge" + i,
    action: "a".repeat(115),
    expected: "b".repeat(117),
    ...(i % 2 ? { needsSupplement: true } : {}),
  }));
  const packet = linkedPacket(examples);
  assert.ok(!Array.isArray(packet));
  if (Array.isArray(packet)) return;
  assert.deepEqual(
    packet.rows.map((row) =>
      Object.fromEntries(row.map((v, i) => [packet.columns[i], v])),
    ),
    examples,
  );
  assert.ok(JSON.stringify(examples).length > 12000);
  assert.ok(linkedSize(examples) <= 12000);
  assert.equal(JSON.stringify(packet).length, linkedSize(examples));
  const extended = examples.map((x) => ({ ...x, scope: "shared" as const }));
  assert.equal(linkedPacket(extended), extended);
});

test("six reviewed groups can replay within the same full local evidence budget", async (t) => {
  const { prepare } = setup(t, 7);
  const { tasks } = await prepare();
  const { linkFinalCases } = await import("./delivery/acceptance.ts");
  const { selectReplays, linkedLimits, replayLimits } =
    await import("./delivery/procedures.ts");
  for (const x of tasks) {
    x.tools = ["cmd:node"];
    x.permissions = ["workspace-write"];
    x.suite = {
      isolated: true,
      check: {
        runtime: "command",
        script: JSON.stringify([{ argv: ["node", "app.js"], stdout: "ok" }]),
      },
    };
    x.acceptance!.procedure = { ...sampleProcedure };
  }
  const proc = tasks.at(-1)!.acceptance!.procedure!;
  const ids = tasks
    .slice(0, 6)
    .map((t) => t.id)
    .reverse();
  proc.repeatCases = ids;
  linkFinalCases(tasks);
  selectReplays(tasks);
  assert.deepEqual(proc.replayScripts, ids);
  assert.deepEqual(linkedLimits(tasks), {
    maxChecks: 56,
    maxCharacters: 14400,
  });
  tasks[5].permissions!.push("external-network");
  assert.throws(() => linkFinalCases(tasks), /fifth matrix/);
  tasks[5].permissions!.pop();
  proc.repeatCases = [...ids, tasks[6].id];
  assert.equal(linkedLimits(tasks).maxChecks, replayLimits.maxChecks);
  assert.throws(() => linkFinalCases(tasks));
});

test("five fully eligible groups receive extra space for fresh local replay", async (t) => {
  const { prepare } = setup(t, 5);
  const { tasks } = await prepare();
  const { linkFinalCases, exampleKeys } =
    await import("./delivery/acceptance.ts");
  const { selectReplays, replayOptions } =
    await import("./delivery/procedures.ts");
  const f = tasks.at(-1)!;
  for (const x of tasks) {
    x.tools = ["cmd:node"];
    x.permissions = ["workspace-write"];
    x.suite = {
      isolated: true,
      check: {
        runtime: "command",
        script: JSON.stringify([{ argv: ["node", "app.js"], stdout: "ok" }]),
      },
    };
    const a = x.acceptance!;
    a.procedure = { ...sampleProcedure };
    if (x !== f)
      a.edgeCases = Array.from({ length: 6 }, (_, i) => ({
        action: x.id + " boundary " + i,
        expected: "checked",
      }));
  }
  const ids = tasks.slice(0, 5).map((x) => x.id);
  const { checkFinalReplay } = await import("./delivery/plan.ts");
  const trial = structuredClone(tasks);
  const owner = trial[4];
  delete owner.suite;
  owner.tools = ["node"];
  const target = trial.at(-1)!;
  target.tools!.push("node");
  const mixed = target.acceptance!.procedure!;
  mixed.repeatCases = ids.slice(0, 4);
  mixed.setupCalls = ["start"];
  mixed.supplement =
    "Independently repeat R-005’s full authenticated storage matrix. Check the UI.";
  linkFinalCases(trial);
  selectReplays(trial);
  assert.throws(() => checkFinalReplay(trial), /FINAL begins.*R-005/);
  assert.deepEqual(mixed.repeatCases, ids.slice(0, 4));
  delete mixed.setupCalls;
  mixed.supplement =
    "Execute R-005’s full independent service matrix on fresh data. Inspect the UI.";
  assert.throws(() => checkFinalReplay(trial), /FINAL begins.*R-005/);
  assert.deepEqual(mixed.replayScripts, ids.slice(0, 4));
  owner.permissions!.push("external-network");
  checkFinalReplay(trial);
  owner.permissions!.pop();
  mixed.supplement = "Do not repeat R-005’s full matrix.";
  checkFinalReplay(trial);
  const proc = f.acceptance!.procedure!;
  proc.repeatCases = ids;
  linkFinalCases(tasks);
  selectReplays(tasks);
  assert.deepEqual(proc.replayScripts, ids);
  assert.ok(f.acceptance!.linkedCases!.length > 24);
  for (const x of tasks.slice(0, 5)) {
    x.acceptance!.edgeCases = Array.from({ length: 9 }, (_, i) => ({
      action: x.id + " boundary " + i,
      expected: "x".repeat(240),
    }));
  }
  linkFinalCases(tasks);
  assert.ok(f.acceptance!.linkedCases!.length > 48);
  const { linkedSize } = await import("./delivery/acceptance.ts");
  assert.ok(linkedSize(f.acceptance!.linkedCases!) > 12000);
  tasks[4].permissions!.push("external-network");
  assert.throws(() => linkFinalCases(tasks), /fifth matrix/);
  tasks[4].permissions!.pop();
  for (const x of tasks.slice(0, 5))
    for (const e of x.acceptance!.edgeCases!) e.expected = "x".repeat(400);
  assert.throws(() => linkFinalCases(tasks), /14400 characters/);
});

test("Run 41 keeps large fully replayable matrices intact and rejects partial or oversized plans", async (t) => {
  const { prepare } = setup(t, 3);
  const { tasks } = await prepare();
  const { linkFinalCases, exampleKeys } =
    await import("./delivery/acceptance.ts");
  const { selectReplays, replayOptions } =
    await import("./delivery/procedures.ts");
  const f = tasks.at(-1)!;
  for (const x of tasks) {
    x.tools = ["cmd:node"];
    x.permissions = ["workspace-write"];
    x.suite = {
      isolated: true,
      check: {
        runtime: "command",
        script: JSON.stringify([{ argv: ["node", "app.js"], stdout: "ok" }]),
      },
    };
    const a = x.acceptance!;
    a.procedure = { ...sampleProcedure };
    if (x !== f)
      a.edgeCases = Array.from({ length: 11 }, (_, i) => ({
        action: x.id + " boundary " + i,
        expected: "checked",
      }));
  }
  const ids = tasks.slice(0, 3).map((x) => x.id);
  const proc = f.acceptance!.procedure!;
  assert.deepEqual(replayOptions(tasks), ids);
  const original = tasks[0].acceptance!.procedure;
  delete tasks[0].acceptance!.procedure;
  assert.deepEqual(replayOptions(tasks), ids);
  proc.repeatCases = ids;
  selectReplays(tasks);
  assert.equal(proc.replayScripts, undefined);
  tasks[0].acceptance!.procedure = original;
  linkFinalCases(tasks);
  selectReplays(tasks);
  assert.deepEqual(proc.replayScripts, ids);
  assert.equal(f.acceptance!.linkedCases!.length, 37);
  assert.ok(exampleKeys(f.acceptance).includes("linked37"));
  tasks[2].permissions!.push("external-network");
  assert.ok(!replayOptions(tasks).includes(tasks[2].id));
  assert.throws(() => linkFinalCases(tasks), /37\/24/);
  tasks[2].permissions!.pop();
  for (const x of tasks.slice(0, 3))
    for (const e of x.acceptance!.edgeCases!) e.expected = "x".repeat(380);
  assert.throws(() => linkFinalCases(tasks), /12000 characters/);
});

test("planner dictionaries preserve read scope, ordered command repetitions and exact output", async () => {
  const { expandPlannerDraft, mergeRepair } =
    await import("./delivery/plan-repair.ts");
  const c = { argv: ["node", "ui.js", "read"], stdout: "line 1\nline 2\n" };
  const d = { argv: ["node", "ui.js", "second"], stdout: "second\n" };
  const draft = {
    tasks: [
      { id: "A", reads: ["ui.js", "other"] },
      { id: "B", reads: [] },
    ],
    sharedReads: [{ tasks: ["A", "B"], paths: ["common", "ui.js"] }],
    browserPlan: {
      commands: [
        { id: "first", ...c },
        { id: "second", ...d },
      ],
      suites: [
        {
          tasks: ["A", "B"],
          before: ["first"],
          checks: ["second", "first", "second"],
          permissions: [],
          isolated: true,
        },
      ],
    },
  };
  const raw = structuredClone(draft);
  const expanded = expandPlannerDraft(draft);
  assert.deepEqual(expanded.tasks, [
    { id: "A", reads: ["common", "ui.js", "other"] },
    { id: "B", reads: ["common", "ui.js"] },
  ]);
  assert.ok(!("sharedReads" in expanded));
  assert.ok(!("commands" in expanded.browserPlan));
  const s = expanded.browserPlan.suites[0];
  assert.deepEqual(s.before, [c]);
  assert.deepEqual(s.checks, [d, c, d]);
  s.checks[0].argv.push("extra");
  assert.deepEqual(s.checks[2], d);
  assert.deepEqual(draft, raw);
  assert.strictEqual(expandPlannerDraft(expanded), expanded);
  const patch = expandPlannerDraft({ browserPlan: draft.browserPlan });
  assert.deepEqual(
    mergeRepair(
      { tasks: draft.tasks },
      { ids: [], fields: ["browserPlan"] },
      patch,
    ).browserPlan.suites[0].checks,
    [d, c, d],
  );
  assert.throws(
    () => expandPlannerDraft({ ...draft, tasks: draft.tasks.slice(1) }),
    /returned task/,
  );
  draft.browserPlan.commands.push(draft.browserPlan.commands[0]);
  assert.throws(() => expandPlannerDraft(draft), /unique/);
  draft.browserPlan.commands = [];
  assert.throws(() => expandPlannerDraft(draft), /reference/);
});

test("plan review receives literal commands and files after compact planning", async (t) => {
  const { root, prepare, assignments, ask } = setup(t, 1);
  writeFileSync(join(root, "runner.js"), "console.log('old')");
  const c = { argv: ["node", "runner.js"], stdout: "old\n" };
  let reviewed = false;
  const p = await prepare(async (role, data: any, signal) => {
    if (role === "planner")
      return {
        tasks: [{ ...assignments[0], writes: [], tools: ["cmd:node"] }],
        sharedReads: [{ tasks: ["R-001"], paths: ["runner.js"] }],
        journey: "run all",
        browserPlan: {
          commands: [{ id: "original", ...c }],
          suites: [
            {
              tasks: ["R-001"],
              isolated: true,
              before: ["original"],
              checks: ["original"],
            },
          ],
        },
      };
    if (role === "planReview") {
      reviewed = true;
      assert.deepEqual(data.proposal.tasks[0].reads, ["runner.js"]);
      assert.deepEqual(data.proposal.browserPlan.suites[0].checks, [c]);
      assert.deepEqual(data.proposal.browserPlan.suites[0].before, [c]);
    }
    return ask(role, data, signal);
  });
  assert.equal(p.reviewIssue, undefined);
  assert.ok(reviewed);
  assert.deepEqual(p.approved, []);
});

test("original checks expand same-row references without inheriting changed expectations", async () => {
  const { bindOriginalChecks } = await import("./delivery/agents.ts");
  const capture = {
    action: "Read history",
    expected: "Enabled",
    before: {
      action: "@same",
      expected: "Disabled",
      captureOriginal: true,
      requiredFields: ["enabled"],
    },
  };
  const ordinary = {
    action: "Reload",
    expected: "Visible",
    before: { action: "@same", expected: "@same" },
  };
  const procedure = {};
  bindOriginalChecks(
    [
      { id: "A", procedure, preserve: [{ before: null }, capture] },
      { id: "B", preserve: [ordinary] },
    ],
    ["A"],
  );
  assert.deepEqual(capture.before, {
    action: "Read history",
    expected: "Disabled",
    requiredFields: ["enabled"],
  });
  assert.deepEqual(procedure, { originalChecks: ["preserve2"] });
  assert.deepEqual(ordinary.before, { action: "Reload", expected: "Visible" });
  assert.throws(
    () =>
      bindOriginalChecks(
        [{ id: "C", preserve: [{ before: { action: "@same" } }] }],
        [],
      ),
    /Missing preservation action/,
  );
});

test("blank browser output targets all affected commands and only reopens browser planning", async () => {
  const { arrangeBrowsers } = await import("./delivery/browser-plan.ts");
  const { structuralScope } = await import("./delivery/plan-repair.ts");
  const bad = { argv: ["node", "wrapper.js"], stdout: "  " };
  const good = { ...bad, stdout: "verified\n" };
  assert.throws(
    () =>
      arrangeBrowsers(
        ".",
        [],
        {
          staticEntry: "",
          manualTasks: [],
          mobileTasks: [],
          suites: [{ tasks: ["A"], before: [bad], checks: [good, bad] }],
        },
        [],
      ),
    (error: Error) => {
      assert.ok(
        error.message.includes("suites[0].before[0], suites[0].checks[1]"),
      );
      assert.deepEqual(structuralScope(error.message, ["A"]), {
        ids: [],
        fields: ["browserPlan"],
      });
      return true;
    },
  );
});

test("ready writers unblock waiting checks before a conflicting review reserves their inputs", async (t) => {
  const { prepare, assignments } = setup(t, 3);
  assignments[1].depends = [];
  assignments[2].depends = [];
  const { tasks } = await prepare();
  const { ready } = await import("./delivery/graph.ts");
  const [api, ui, consumer] = tasks;
  api.stage = "verify";
  ui.stage = "analyze";
  ui.reads = [...api.writes];
  consumer.stage = "verify";
  consumer.writes = [];
  consumer.verifyAfter = [ui.id];
  assert.deepEqual(ready(tasks, new Set(), true), [ui, api]);
  assert.deepEqual(ready(tasks, new Set([api.id]), true), []);
  ui.stage = "edit";
  assert.deepEqual(ready(tasks, new Set(), true), [ui, api]);
  ui.depends = [api.id];
  assert.deepEqual(ready(tasks, new Set(), true), [api]);
});
test("isolated local checks can read completed edits together but never race a writer", async (t) => {
  const { prepare, assignments } = setup(t, 2);
  assignments[1].depends = [];
  const { tasks } = await prepare();
  const { ready } = await import("./delivery/graph.ts");
  const [ui, api] = tasks;
  ui.reads = [...api.writes];
  ui.stage = api.stage = "verify";
  ui.tools = ["cmd:node"];
  ui.permissions = ui.approvedPermissions = ["workspace-write", "local-server"];
  ui.suite = { isolated: true, check: { runtime: "command", script: "[]" } };
  api.tools = ["python"];
  api.permissions = api.approvedPermissions = ["workspace-write"];
  const runnable = () => ready(tasks, new Set([ui.id])).includes(api);
  assert.ok(runnable());
  assert.ok(ready(tasks, new Set([api.id])).includes(ui));
  const files = ui.writes;
  ui.writes = [];
  ui.stage = "analyze";
  assert.ok(ready(tasks, new Set([api.id])).includes(ui));
  ui.finding = "Needs another look";
  assert.ok(!ready(tasks, new Set([api.id])).includes(ui));
  delete ui.finding;
  ui.writes = files;
  assert.ok(!ready(tasks, new Set([api.id])).includes(ui));
  ui.stage = "verify";
  api.stage = "edit";
  assert.ok(!runnable());
  api.stage = "verify";
  ui.suite.isolated = false;
  assert.ok(!runnable());
  ui.suite.isolated = true;
  api.depends = [ui.id];
  assert.ok(!runnable());
  api.depends = [];
  api.verificationIssue = "verification";
  api.verificationRepair = {
    count: 1,
    direction: {
      category: "assertion",
      target: "status",
      expected: "actual",
      observed: "fixed",
      why: "constant",
      fix: "capture",
      preserve: "setup",
      confirm: "status",
    },
  };
  api.readiness = {
    missing: [],
    access: { authorized: true, missing: [] },
  } as unknown as typeof api.readiness;
  assert.ok(runnable());
  api.stage = "edit";
  assert.ok(!runnable());
  api.stage = "verify";
  api.verificationRepair.direction.category = "setup";
  assert.ok(!runnable());
  api.readiness!.access!.requested = ["workspace-write"];
  api.observation = { ok: true, exit: 0, output: "recorded" };
  assert.ok(runnable());
  ui.stage = "edit";
  assert.ok(!runnable());
  ui.stage = "verify";
  api.readiness!.access!.requested.push("local-server");
  assert.ok(!runnable());
  api.readiness!.access!.requested.pop();
  api.observation = { ok: false, exit: 1, output: "failed" };
  assert.ok(!runnable());
  delete api.observation;
  const disposable = {
    ...api,
    writes: [],
    reads: ui.writes,
    suite: ui.suite,
    observation: { ok: false, exit: 1, output: "error", failedCases: ["S1"] },
    acceptance: {
      ...api.acceptance!,
      procedure: { ...sampleProcedure, supplement: "test the isolated flow" },
    },
  };
  const overlaps = () =>
    ready([ui, disposable], new Set([ui.id])).includes(disposable);
  assert.ok(overlaps());
  const recorded = {
    ...disposable,
    writes: api.writes,
    changes: api.writes,
    snapshot: "source",
  };
  const recordedReady = () =>
    ready([ui, recorded], new Set([ui.id])).includes(recorded);
  assert.ok(recordedReady());
  recorded.stage = "edit";
  assert.ok(!recordedReady());
  recorded.stage = "verify";
  recorded.snapshot = "";
  assert.ok(!recordedReady());
  recorded.snapshot = "source";
  const repaired = {
    ...recorded,
    escalations: 1,
    stage: "review" as const,
    observation: { ok: true, exit: 0, output: "updated" },
  };
  const reviewing = () =>
    ready([ui, repaired], new Set([repaired.id])).includes(ui);
  assert.ok(reviewing());
  repaired.observation.ok = false;
  assert.ok(!reviewing());
  repaired.observation.ok = true;
  repaired.snapshot = "";
  assert.ok(!reviewing());
  repaired.snapshot = "source";
  const retrying = structuredClone(repaired) as typeof api;
  retrying.stage = "verify";
  retrying.verificationRepair!.direction.category = "coverage";
  const concurrent = () =>
    ready([ui, retrying], new Set([retrying.id])).includes(ui);
  assert.ok(!concurrent());
  ui.stage = "review";
  ui.observation = { ok: true, exit: 0, output: "ready" };
  ui.snapshot = "stable";
  assert.ok(concurrent());
  retrying.verificationRepair!.direction.category = "setup";
  assert.ok(!concurrent());
  delete ui.snapshot;
  delete ui.observation;
  ui.stage = "edit";
  assert.ok(!reviewing());
  assert.ok(!recordedReady());
  assert.ok(!overlaps());
  ui.stage = "review";
  assert.ok(overlaps());
  disposable.observation.failedCases = [];
  assert.ok(!overlaps());
  disposable.observation.failedCases = ["S1"];
  disposable.escalations = 1;
  assert.ok(!overlaps());
  disposable.escalations = 0;
  disposable.suite = { ...ui.suite, isolated: false };
  assert.ok(!overlaps());
  ui.stage = "verify";
  api.verificationRepair.direction.category = "assertion";
  api.verificationRepair.count = 2;
  assert.ok(!runnable());
  api.verificationRepair.count = 1;
  api.readiness!.access!.authorized = false;
  assert.ok(!runnable());
  api.readiness!.access!.authorized = true;
  api.permissions = api.approvedPermissions = ["external-network"];
  assert.ok(!runnable());
});

test("dense original comparisons use spare drafting slots without splitting unstructured journeys", async () => {
  const { originalDraftCount } = await import("./delivery/original-checks.ts");
  const fields = [9, 6, 6, 12, 11, 14, 12, 6, 6, 7];
  assert.equal(originalDraftCount(fields, 3), 3);
  assert.equal(originalDraftCount(fields, 2), 2);
  assert.equal(originalDraftCount(fields.slice(0, 5), 4), 1);
  assert.equal(originalDraftCount([5, 4, 7, 5, 3], 4, true), 2);
  assert.equal(originalDraftCount([5, 4, 7, 5, 3], 1, true), 1);
  assert.equal(originalDraftCount([5, 4, 7, 5, 0], 4, true), 1);
  assert.equal(originalDraftCount([1, 1, 1, 1, 1], 4, true), 1);
  assert.equal(originalDraftCount(fields.slice(0, 8), 4, true), 3);
  assert.equal(
    originalDraftCount(
      fields.map(() => 1),
      3,
    ),
    2,
  );
  assert.equal(originalDraftCount([...fields, 0], 4), 1);
});

test("large original matrices share identical readings across parallel drafts and retain failed cases on resume", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { collectOriginals, baselineGate } =
    await import("./delivery/original-checks.ts");
  const { baselinePlan } = await import("./delivery/baseline.ts");
  const { environment } = await import("./delivery/environment.ts");
  x.suite!.before = x.suite!.check;
  x.acceptance!.preserve = Array.from({ length: 8 }, (_, i) => ({
    ...x.acceptance!.preserve[0],
    before: {
      action: "open view " + i,
      expected: "two entries",
      requiredFields: ["count"],
    },
  }));
  x.acceptance!.procedure = {
    ...sampleProcedure,
    originalChecks: x.acceptance!.preserve.map((_, i) => "preserve" + (i + 1)),
  };
  const y = structuredClone(x);
  y.id = y.acceptance!.id = "R-002";
  p.tasks = [x, y];
  p.baseline = baselinePlan(root, p.tasks, ["fixture.js"]);
  for (const entry of Object.values(p.baseline)) entry.status = "observed";
  const readiness = await environment(root, opts.signal).inspect(x.tools!, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  const draws: string[][] = [];
  let active = 0,
    peak = 0,
    executing = false,
    fail = true;
  const missing = x.id + ".preserve2";
  const runChecks = () =>
    collectOriginals(
      root,
      p,
      new Map(p.tasks.map((task) => [task, readiness])),
      async (_, c: any) => {
        const ids = c.originalCases.map((e: any) => e.id);
        draws.push(ids);
        peak = Math.max(peak, ++active);
        await new Promise((resolve) => setTimeout(resolve, 10));
        active--;
        return { runtime: "node", script: "void " + JSON.stringify(ids) };
      },
      opts.signal,
      noop,
      noop,
      async (_, check) => {
        if (executing) throw Error("workspace overlap");
        executing = true;
        await new Promise((resolve) => setTimeout(resolve, 10));
        executing = false;
        const ids = JSON.parse(check.script.slice(5));
        return {
          ok: true,
          exit: 0,
          output: JSON.stringify(
            Object.fromEntries(
              ids.map((id: string) => [
                id,
                fail && id === missing ? { wrong: 1 } : { count: 2 },
              ]),
            ),
          ),
        };
      },
    );
  await runChecks();
  assert.equal(peak, 2);
  assert.deepEqual(
    draws.map((ids) => ids.length),
    [4, 4, 1, 1],
  );
  assert.equal(new Set(draws.slice(0, 2).flat()).size, 8);
  assert.ok(baselineGate(p)(x).includes(missing));
  for (const task of p.tasks)
    assert.match(p.baseline[task.id].originalIssue!, /count/);
  fail = false;
  await runChecks();
  assert.deepEqual(draws.slice(4), [[missing]]);
  for (const task of p.tasks) {
    const entry: import("./delivery/baseline.ts").Baseline =
      p.baseline[task.id];
    assert.equal(entry.originalIssue, undefined);
    assert.equal(Object.keys(entry.originals!).length, 8);
  }
  assert.equal(p.baseline[y.id].originalSources![y.id + ".preserve2"], missing);
  assert.deepEqual(baselineGate(p)(x), []);
});

test("preflight rejects constant and self comparisons in generated evidence helpers", async (t) => {
  const { root, prepare, opts } = setup(t, 1);
  const task = (await prepare()).tasks[0];
  task.tools = ["python", "node"];
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  for (const runtime of ["python", "node"] as const) {
    const start =
      runtime === "python"
        ? "from deliberator_checks import compare as check"
        : "const {compare:check}=globalThis.deliberatorChecks;";
    const inspect = (body: string) =>
      scriptProblem(
        root,
        { runtime, script: start + "\n" + body },
        task,
        opts.signal,
      );
    for (const args of [
      runtime === "python" ? "True,True" : "true,true",
      "actual,actual",
    ])
      assert.match(
        (await inspect("check('result'," + args + ")"))!,
        /Line 2.*independent observation/,
      );
    assert.equal(await inspect("check('result',actual,expected)"), undefined);
    assert.equal(await inspect("check('result',read(),1)"), undefined);
  }
});
test("preflight identifies every isolated process missing a comparison without rejecting shared helpers", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { packCases, splitCases } = await import("./delivery/isolated.ts");
  const { preflight } = await import("./delivery/check-preflight.ts");
  const { missingComparison } = await import("./delivery/check-library.ts");
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  const wrapper =
    "from deliberator_checks import compare\ndef check(label,a,b):\n    compare(label,a,b)\n    if a!=b: raise AssertionError(label)\n";
  const issue = (body: string) =>
    scriptProblem(
      root,
      { runtime: "python", script: wrapper + body },
      { ...x, tools: ["python"] },
      opts.signal,
    );
  assert.match(
    (await issue("print(\"check('child',value,2)\")"))!,
    /Unused comparison wrapper/,
  );
  assert.equal(await issue("check('parent',value,2)"), undefined);
  assert.equal(await issue("compare('parent',value,2)"), undefined);
  assert.equal(await issue("report(check)"), undefined);
  const nested = (body: string) =>
    scriptProblem(
      root,
      {
        runtime: "python",
        script:
          "from deliberator_checks import compare\nasync def browser_case(title):\n    with session() as page:\n        compare(title, page.read(), expected)\n" +
          body,
      },
      { ...x, tools: ["python"] },
      opts.signal,
    );
  assert.match((await nested("print(result)"))!, /Unused comparison wrapper/);
  assert.equal(await nested("run(browser_case('first'))"), undefined);
  assert.equal(await nested("compare('second', result, expected)"), undefined);
  assert.equal(await nested("register(browser_case)"), undefined);
  assert.match(
    (await issue(
      "def compare(label,a,b):\n    assert a==b\ncompare('sample',value,2)",
    ))!,
    /shadows.*compare/,
  );
  const nestedCompare =
    "async def scenario():\n    def compare(label,a,b): assert a==b\n    compare('a',value,2)";
  const inspectCompare = (body: string) =>
    scriptProblem(
      root,
      {
        runtime: "python",
        script: "from deliberator_checks import compare\n" + body,
      },
      { ...x, tools: ["python"] },
      opts.signal,
    );
  assert.match((await inspectCompare(nestedCompare))!, /shadows.*compare/);
  assert.equal(
    await inspectCompare(nestedCompare + "\ncompare('other',value,2)"),
    undefined,
  );
  const source = "from deliberator_checks import compare\n";
  const check = packCases({ runtime: "python", script: source }, [
    { id: "S1", body: "print(first)" },
    { id: "S2", body: "compare('second',second,2)" },
    { id: "S3", body: "print(third)" },
  ]);
  assert.deepEqual(
    splitCases(check)!.map((c) => missingComparison(c.check)),
    [true, false, true],
  );
  assert.equal(
    missingComparison({
      runtime: "python",
      script: source + "def report(v): compare('count',v,2)\nreport(count)",
    }),
    false,
  );
  assert.equal(
    missingComparison({
      runtime: "python",
      script:
        "from deliberator_checks import compare as check\ncheck('count',count,2)",
    }),
    false,
  );
  const js = "const {compare, until}=globalThis.deliberatorChecks;";
  assert.equal(
    missingComparison({ runtime: "node", script: js + "console.log(value)" }),
    true,
  );
  assert.equal(
    missingComparison({
      runtime: "node",
      script: js + "compare('value',value,2)",
    }),
    false,
  );
  for (const invalidHash of [false, true])
    await assert.rejects(
      preflight(
        root,
        x,
        invalidHash
          ? {
              ...check,
              script: check.script.replace(
                "print(first)",
                "print(first, '__PLAN_HASH_8__')",
              ),
            }
          : check,
        opts.signal,
        async (_, ctx: any) => {
          assert.match(ctx.preflight, /isolated cases S1, S3\./);
          assert.equal(
            ctx.preflight.includes("Use an exact path"),
            invalidHash,
          );
          throw Error("caught before replay");
        },
        p,
      ),
      /caught before replay/,
    );
});

test("an early FINAL draft executes only after independent approval and a matching snapshot", async (t) => {
  const { s, p, x, opts, ask } = await localReviewFixture(t);
  const f = p.tasks.at(-1)!;
  f.tools = x.tools;
  f.permissions = x.permissions;
  f.approvedPermissions = x.approvedPermissions;
  f.suite = structuredClone(x.suite);
  f.acceptance!.procedure = {
    ...sampleProcedure,
    setup: "Open an independent view",
  };
  x.changes = ["fixture.js"];
  p.mode = "autonomous";
  const log: string[] = [];
  await run(s, p, {
    ...opts,
    draftFinal: true,
    concurrency: 3,
    ask: async (role, c: any, signal) => {
      if (role === "verifier") {
        log.push(c.draftOnly ? "draft" : "write " + c.task.id);
        if (!c.draftOnly) await new Promise((r) => setTimeout(r, 40));
        return { runtime: "node", script: "console.log('" + c.task.id + "')" };
      }
      if (role === "reviewer") log.push("review " + c.task.id);
      return ask(role, c, signal);
    },
    verify: async (_, check) => {
      if (check.runtime === "node") log.push("execute " + check.script);
      return pass();
    },
  });
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-6)));
  assert.ok(log.includes("draft"), JSON.stringify(log));
  assert.ok(log.indexOf("draft") < log.indexOf("review " + x.id));
  assert.ok(!log.includes("write FINAL"), JSON.stringify(log));
  assert.ok(
    log.indexOf("execute console.log('FINAL')") > log.indexOf("review " + x.id),
    JSON.stringify(log),
  );
  assert.ok(log.includes("review FINAL"));
});

test("final draft is single-use, cancels cleanly and rejects stale permissions, evidence, replay order or sources", async (t) => {
  const { draftCandidate, draftStamp, FinalDraft } =
    await import("./delivery/final-draft.ts");
  const { root, p, x, opts } = await localReviewFixture(t);
  const f = p.tasks.at(-1)!;
  f.tools = x.tools;
  f.permissions = x.permissions;
  f.approvedPermissions = x.approvedPermissions;
  f.suite = structuredClone(x.suite);
  f.acceptance!.procedure = { ...sampleProcedure };
  x.changes = ["fixture.js"];
  p.mode = "autonomous";
  assert.equal(draftCandidate(p), f);
  x.stage = "edit";
  assert.equal(draftCandidate(p), undefined);
  x.stage = "verify";
  const stamp = () => draftStamp(root, p, f, ["first", "second"], { count: 1 });
  const original = stamp()!;
  assert.ok(original);
  assert.notEqual(
    draftStamp(root, p, f, ["second", "first"], { count: 1 }),
    original,
  );
  assert.notEqual(
    draftStamp(root, p, f, ["first", "second"], { count: 2 }),
    original,
  );
  f.approvedPermissions = [];
  assert.equal(draftCandidate(p), undefined);
  assert.notEqual(stamp(), original);
  f.approvedPermissions = x.approvedPermissions;
  assert.equal(stamp(), original);
  const draft = new FinalDraft();
  draft.start(opts.signal, async () => ({
    key: original,
    check: { runtime: "node", script: "console.log(42)" },
  }));
  writeFileSync(join(root, "fixture.js"), "updated");
  assert.notEqual(stamp(), original);
  assert.equal(await draft.take(stamp), undefined);
  assert.equal(await draft.take(() => original), undefined);
  const cancelled = new FinalDraft();
  let aborted = false;
  cancelled.start(
    opts.signal,
    (signal) =>
      new Promise((_, reject) => {
        signal.addEventListener("abort", () => {
          aborted = true;
          reject(Error("cancelled"));
        });
      }),
  );
  await cancelled.close();
  assert.equal(aborted, true);
  assert.equal(cancelled.busy, false);
  assert.equal(await cancelled.take(stamp), undefined);
});

test("dependent drafts require a complete edit chain and fresh source assessment", async () => {
  const { FinalDraft } = await import("./delivery/final-draft.ts");
  const signal = new AbortController().signal;
  const check = {
    runtime: "node" as const,
    script: "console.log(42)",
    caseIds: ["A"],
  };
  const make = (from = "b") => {
    const d = new FinalDraft();
    d.start(signal, async () => ({ key: "a", check }));
    d.recordEdit("a", "b", ["first"]);
    d.recordEdit(from, "c", ["second"]);
    return d;
  };
  let calls = 0;
  const allow = async (
    candidate: typeof check | import("./delivery/workspace.ts").Check,
    paths: string[],
  ) => {
    calls++;
    assert.deepEqual(paths, ["first", "second"]);
    candidate.script = "mutated";
    return true;
  };
  assert.equal(await make().take(() => "c"), undefined);
  assert.equal(await make("unknown").take(() => "c", allow), undefined);
  assert.equal(await make().take(() => "stale", allow), undefined);
  assert.equal(calls, 0);
  assert.equal(
    await make().take(
      () => "c",
      async () => false,
    ),
    undefined,
  );
  let current = "c";
  assert.equal(
    await make().take(
      () => current,
      async () => {
        current = "changed";
        return true;
      },
    ),
    undefined,
  );
  const d = make();
  assert.equal((await d.take(() => "c", allow))?.script, "console.log(42)");
  assert.equal(await d.take(() => "c", allow), undefined);
  assert.equal(calls, 1);
});

test("first-draft child comparison repair keeps the exact command, env and failure checks", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { packCases } = await import("./delivery/isolated.ts");
  const { preflight } = await import("./delivery/check-preflight.ts");
  const { guardRepair } = await import("./delivery/verification-contract.ts");
  const before = "subprocess.run(['node','fixture.js'],env=child,check=True)";
  const after =
    "result = subprocess.run(['node','fixture.js'],env=child,check=True, capture_output=True, text=True)\ncompare('rows',json.loads(result.stdout),[1,2])";
  const check = packCases(
    {
      runtime: "python",
      script: "import subprocess,json\nfrom deliberator_checks import compare",
    },
    [{ id: "S1", body: before }],
  );
  x.tools = ["python"];
  const repair = () =>
    preflight(
      root,
      x,
      check,
      opts.signal,
      async () => ({ edits: [{ before, after }] }),
      p,
      true,
      undefined,
      false,
      undefined,
      true,
    );
  const fixed = await repair();
  assert.ok(fixed.script.includes(after));
  assert.throws(() => guardRepair(check, fixed), /Restore/);
  for (const changed of [
    after.replace("child", "other"),
    after.replace("fixture.js", "other.js"),
    after.replace("check=True", "check=False"),
  ]) {
    assert.throws(
      () =>
        guardRepair(
          check,
          { ...check, script: check.script.replace(before, changed) },
          "capture",
        ),
      /Restore/,
    );
  }
  p.evidence.push({ id: x.id } as any);
  await assert.rejects(repair(), /Restore/);
});

test("original browser drafting overlaps a disposable backend check but waits to use the workspace", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { captureBaselines, baselinePlan } =
    await import("./delivery/baseline.ts");
  const { baselineGate } = await import("./delivery/original-checks.ts");
  x.suite!.before = x.suite!.check;
  x.acceptance!.procedure = {
    ...sampleProcedure,
    originalChecks: ["preserve1"],
  };
  x.acceptance!.preserve[0].before = {
    action: "open view",
    expected: "two entries",
    requiredFields: ["count"],
  };
  const backend = structuredClone(x);
  backend.id = backend.acceptance!.id = "R-002";
  backend.tools = ["node"];
  backend.baselineInputs = [x.id];
  delete backend.suite;
  delete backend.acceptance!.procedure;
  p.tasks = [backend, x];
  p.mode = "autonomous";
  for (const slots of [4, 3, 1]) {
    backend.services =
      slots === 3
        ? [
            {
              name: "Store",
              remote: false,
              credentials: [],
              settings: [],
              optional: false,
            },
          ]
        : [];
    p.baseline = baselinePlan(root, p.tasks, ["fixture.js"]);
    const log: string[] = [];
    let release!: () => void;
    const started = new Promise<void>((r) => (release = r));
    const wait = new Promise<void>((r) => setTimeout(r, 1500));
    await captureBaselines(
      root,
      p,
      async (_, job: any) => {
        if (job.originalCases) {
          log.push("draft");
          release();
          return { runtime: "node", script: "console.log('read')" };
        }
        log.push("backend");
        if (slots > 1) await Promise.race([wait, started]);
        return { runtime: "node", script: "console.log('backend')" };
      },
      opts.signal,
      noop,
      noop,
      async (cwd, check) => {
        if (cwd !== root) {
          log.push("backend checked");
          return { ok: true, exit: 0, output: "original" };
        }
        if (check.runtime === "command")
          return { ok: true, exit: 0, output: "ok\n" };
        log.push("browser checked");
        return {
          ok: true,
          exit: 0,
          output: JSON.stringify({ [x.id + ".preserve1"]: { count: 2 } }),
        };
      },
      undefined,
      slots,
    );
    assert.equal(
      p.baseline[backend.id].status,
      "observed",
      p.baseline[backend.id].evidence,
    );
    assert.deepEqual(baselineGate(p)(backend), []);
    assert.ok(
      log.includes("backend checked") && log.includes("draft"),
      JSON.stringify(log),
    );
    assert.equal(
      log.indexOf("draft") < log.indexOf("backend checked"),
      slots > 1,
    );
    assert.ok(log.indexOf("browser checked") > log.indexOf("backend checked"));
  }
});

test("preflight groups missing runner calls and protects every other isolated body", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { packCases } = await import("./delivery/isolated.ts");
  const { preflight } = await import("./delivery/check-preflight.ts");
  x.acceptance!.procedure = { ...sampleProcedure, setupCalls: ["openView"] };
  const check = packCases(
    { runtime: "node", script: "const openView = () => 1;" },
    [
      { id: "A", body: "console.log('first')" },
      { id: "B", body: "console.log(openView())" },
      { id: "C", body: "console.log('third')" },
    ],
  );
  let attempts = 0;
  const fixed = await preflight(
    root,
    x,
    check,
    opts.signal,
    async (_, job: any) => {
      attempts++;
      assert.match(
        job.preflight,
        /Case A: Missing required setup calls: openView/,
      );
      assert.match(
        job.preflight,
        /Case C: Missing required setup calls: openView/,
      );
      assert.doesNotMatch(job.preflight, /Case B:/);
      if (attempts === 1)
        return {
          edits: [
            { before: "console.log(openView())", after: "console.log(0)" },
          ],
        };
      assert.match(job.previousFailure, /Restore B/);
      return {
        edits: ["first", "third"].map((k) => ({
          before: "console.log('" + k + "')",
          after: "console.log('" + k + "',openView())",
        })),
      };
    },
    p,
    true,
  );
  assert.equal(attempts, 2);
  assert.equal(fixed.script.match(/openView\(\)/g)?.length, 3);
});

test("ASGI sessions apply rotation, path rules, failure and logout independently per actor", async (t) => {
  const { root, opts } = setup(t, 1);
  const result = await execute(
    root,
    {
      runtime: "python",
      script: `
from deliberator_asgi import Session,decode_body
import asyncio
assert decode_body([(b"Content-Type",b"application/problem+json; charset=UTF-8")],b'{"ok":false}')=={"ok":False}
assert decode_body([(b"content-type",b"text/plain")],b"error")==b"error"
assert decode_body([],b"")==b""
try: decode_body([(b"content-type",b"application/json")],b"invalid")
except ValueError: pass
else: raise AssertionError("malformed JSON accepted")
async def app(scope,receive,send):
    path=scope["path"]
    headers=dict(scope["headers"])
    assert headers[b"host"]==b"localhost"
    cookies=set(headers.get(b"cookie",b"").split(b"; "))-{b""}
    rules={
      "/login": [b"id=user; Path=/; HttpOnly",b"extra=private; Path=/private",b"tls=secret; Secure; Path=/"],
      "/rotate": [b"id=next; Path=/"],
      "/logout": [b"id=; Max-Age=0; Path=/"],
    }
    await send(dict(type="http.response.start",status=401 if path=="/rotate" else 200,headers=[(b"set-cookie",v) for v in rules.get(path,[])]))
    await send(dict(type="http.response.body",body=b"|".join(sorted(cookies))))
async def go():
    a,b=Session(app),Session(app)
    await a.request("POST","/login")
    assert (await a.request("GET","/private/view"))[2]==b"extra=private|id=user"
    assert (await b.request("GET","/private/view"))[2]==b""
    await b.request("POST","/login")
    assert (await a.request("GET","/rotate"))[0]==401
    assert (await a.request("POST","/logout"))[2]==b"id=next"
    assert (await a.request("GET","/"))[2]==b""
    assert (await b.request("GET","/"))[2]==b"id=user"
    for path,headers in [("//elsewhere",[]),("https://elsewhere/",[]),("/",[(b"Cookie",b"manual")]),("/",[(b"Host",b"other")])]:
        try: await a.request("GET",path,headers=headers)
        except ValueError: continue
        raise AssertionError("invalid actor input")
asyncio.run(go())
print("sessions verified")`,
    },
    opts.signal,
    undefined,
    ["python"],
  );
  assert.equal(result.output, "sessions verified");
  assert.equal(result.ok, true);
});

test("linked runtime corrections teach the mixed suite without inheriting results or stale guidance", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { verifiedCorrections } = await import("./delivery/procedures.ts");
  const { environment } = await import("./delivery/environment.ts");
  const { signature } = await import("./delivery/workspace.ts");
  x.readiness = await environment(root, opts.signal).inspect(x.tools!, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  x.feature = "account";
  x.tools!.push("node");
  const target = { ...structuredClone(x), id: "R-002", depends: [x.id] };
  delete x.suite;
  x.tools = ["node"];
  x.stage = "done";
  x.verdict = "approved";
  x.snapshot = signature(root, x.reads);
  x.check = { runtime: "node", script: "current" };
  x.observation = await pass();
  const next = {
    id: x.id,
    time: "now",
    revision: x.revision,
    snapshot: x.snapshot,
    check: x.check,
    observation: x.observation,
    review: x.verdict,
  };
  for (const category of ["coverage", "setup"] as const) {
    p.evidence.push({
      ...next,
      review: undefined,
      check: { runtime: "node", script: "older" },
      diagnosis: "private diagnosis",
      direction: {
        category,
        target: category,
        expected: "keep account",
        observed: "private readings",
        why: "private",
        fix: "inspect adjacent data",
        preserve: "original",
        confirm: "inspect",
      },
      observation: { ok: false, exit: 1, output: "private prior output" },
    });
  }
  p.evidence.push(next);
  const hints = () => verifiedCorrections(root, p, target);
  assert.deepEqual(
    hints(),
    ["coverage", "setup"].map((target) => ({
      from: x.id,
      target,
      expected: "keep account",
      fix: "inspect adjacent data",
    })),
  );
  target.depends = [];
  assert.equal(hints(), undefined);
  target.depends = [x.id];
  x.revision++;
  assert.equal(hints(), undefined);
  x.revision--;
  x.verdict = "changed";
  assert.equal(hints(), undefined);
  x.verdict = "approved";
  target.tools = ["cmd:node"];
  assert.equal(hints(), undefined);
  target.tools.push("node");
  writeFileSync(join(root, "fixture.js"), "changed");
  assert.equal(hints(), undefined);
});
for (const valid of [true, false, "retry", "exhaust"] as const)
  test(
    "standalone coverage repair reruns and reviews " + String(valid),
    async (t) => {
      const { s, prepare, opts, ask } = setup(t, 1);
      const p = await prepare();
      p.status = "running";
      const x = p.tasks[0];
      x.tools = ["node"];
      let edits = 0,
        reviews = 0,
        replacements = 0;
      const base = "require('./R-001.js')",
        updated = base + "\nconsole.log('additional')";
      await run(s, p, {
        ...opts,
        verify: pass,
        ask: async (role, c: any, signal) => {
          if (c.task?.id === x.id) {
            if (role === "verifier" && reviews) {
              if (c.focusedRepair) {
                edits++;
                assert.equal(c.repairTemplate.script, base);
                if (typeof valid === "string") {
                  assert.equal(
                    c.repairFeedback,
                    edits === 1 ? undefined : "Overlapping replacement",
                  );
                  if (edits === 1 || valid === "exhaust")
                    return {
                      edits: [],
                      repairFeedback: "Overlapping replacement",
                    };
                }
                return {
                  edits: [{ before: valid ? base : "missing", after: updated }],
                };
              }
              replacements++;
              return { runtime: "node", script: updated };
            }
            if (role === "reviewer" && !reviews++)
              return {
                approved: false,
                reason: "missing snapshots",
                failure: "evidence",
                correction: "add snapshots",
                direction: {
                  category: "coverage",
                  target: "row",
                  observed: "one",
                  expected: "two",
                  why: "missing snapshot",
                  fix: "capture second snapshot",
                  preserve: "first",
                  confirm: "both",
                },
                missingChecks: [{ key: "change", observe: "snapshots" }],
              };
          }
          return ask(role, c, signal);
        },
      });
      assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-3)));
      assert.deepEqual(
        [reviews, edits, replacements],
        [
          2,
          typeof valid === "string" ? 2 : 1,
          valid === true || valid === "retry" ? 0 : 1,
        ],
      );
      assert.deepEqual(
        p.evidence.filter((e) => e.id === x.id).map((e) => e.check.script),
        [base, updated],
      );
      const { standaloneRepair } = await import("./delivery/procedures.ts");
      p.evidence.splice(1);
      x.verificationIssue = "evidence";
      x.finding = "add snapshots";
      p.evidence[0].direction!.category = "product";
      assert.equal(standaloneRepair(p, x, p.evidence[0].snapshot), undefined);
      p.evidence[0].direction!.category = "assertion";
      assert.ok(standaloneRepair(p, x, p.evidence[0].snapshot));
      assert.equal(standaloneRepair(p, x, "changed"), undefined);
      x.permissions = ["local-server"];
      assert.equal(standaloneRepair(p, x, p.evidence[0].snapshot), undefined);
    },
  );
test("spare slots draft a blocked dependent but never execute it before approval", async (t) => {
  const { s, p, x, opts, ask } = await localReviewFixture(t);
  const f = p.tasks.at(-1)!;
  f.tools = x.tools;
  f.permissions = x.permissions;
  f.approvedPermissions = x.approvedPermissions;
  f.suite = structuredClone(x.suite);
  f.acceptance!.procedure = {
    ...sampleProcedure,
    setup: "Open an independent view",
  };
  const y = {
    ...structuredClone(x),
    id: "R-002",
    depends: [x.id],
    title: "Other view",
  };
  p.tasks.splice(1, 0, y);
  f.depends.push(y.id);
  x.changes = ["fixture.js"];
  p.mode = "autonomous";
  const { dependentCandidates } = await import("./delivery/final-draft.ts");
  assert.deepEqual(dependentCandidates(p), [y]);
  const queued: typeof x = {
    ...y,
    id: "R-003",
    stage: "verify",
    depends: [],
    verifyAfter: [x.id],
  };
  p.tasks.splice(2, 0, queued);
  f.depends.push(queued.id);
  assert.deepEqual(dependentCandidates(p), [y, queued]);
  queued.stage = "analyze";
  assert.deepEqual(dependentCandidates(p), [y, queued]);
  queued.writes = ["not-disposable.ts"];
  assert.ok(!dependentCandidates(p).includes(queued));
  queued.writes = [];
  queued.stage = "verify";
  queued.verifyAfter = [];
  assert.deepEqual(dependentCandidates(p), [y]);
  p.tasks.splice(2, 1);
  f.depends.pop();
  y.writes = ["other.ts"];
  assert.deepEqual(dependentCandidates(p), []);
  y.writes = [];
  y.manualBrowser = true;
  assert.deepEqual(dependentCandidates(p), []);
  delete y.manualBrowser;
  const log: string[] = [];
  await run(s, p, {
    ...opts,
    draftFinal: true,
    concurrency: 3,
    ask: async (role, c: any, signal) => {
      if (role === "verifier") {
        if (c.task.id === y.id)
          assert.deepEqual(c.prerequisiteReview, {
            primaryCommands: "controller",
            freshScript: null,
            candidateOwners: [x.id],
          });
        if (c.task.id === f.id) assert.equal(c.prerequisiteReview, undefined);
        log.push((c.draftOnly ? "draft " : "write ") + c.task.id);
        if (c.task.id === x.id) await new Promise((r) => setTimeout(r, 150));
        return { runtime: "node", script: "console.log('" + c.task.id + "')" };
      }
      if (role === "reviewer") log.push("review " + c.task.id);
      return ask(role, c, signal);
    },
    verify: async (_, check) => {
      if (check.runtime === "node") log.push("execute " + check.script);
      return pass();
    },
  });
  assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-6)));
  assert.ok(
    log.includes("draft R-002") && !log.includes("write R-002"),
    JSON.stringify(log),
  );
  assert.ok(log.indexOf("draft R-002") < log.indexOf("review R-001"));
  assert.ok(
    log.indexOf("execute console.log('R-002')") > log.indexOf("review R-001"),
  );
  assert.ok(log.includes("review R-002") && log.includes("review FINAL"));
});
test("browser scope preflight identifies inaccessible launch bindings and shadowed promise gates", async () => {
  const { browserProblem } = await import("./delivery/browser-preflight.ts");
  const outer = "async function login(){return browser.newPage()}\n";
  const inner =
    "async function run(){const browser=await chromium.launch();await login()}";
  assert.match(
    browserProblem([
      [9, outer],
      [42, inner],
    ]) ?? "",
    /Line 9: browser is out of scope.*line 42/,
  );
  assert.equal(
    browserProblem([
      [
        1,
        outer.replace("login()", "login(browser)") +
          inner.replace("login()", "login(browser)") +
          "\nrun();",
      ],
    ]),
    undefined,
  );
  const shadow =
    "function response(){}\nasync function run(){\nconst waiting=response();\nconst response=await waiting;\n}";
  assert.match(
    browserProblem([[6, shadow]]) ?? "",
    /Line 8: response is used before.*line 9/,
  );
  assert.equal(
    browserProblem([[6, shadow.replace("const response=", "const received=")]]),
    undefined,
  );
  const gate =
    "async function run(){let gate; if(true){gate=await hold();const gate=new Promise(resolve=>release=resolve);await gate}}";
  assert.match(
    browserProblem([[6, gate]]) ?? "",
    /Line 6: gate is used before/,
  );
  assert.equal(
    browserProblem([
      [
        6,
        gate
          .replace("const gate", "const retry")
          .replace("await gate", "await retry"),
      ],
    ]),
    undefined,
  );
});
test("embedded browser scope handles default stdin and JSON-encoded loop labels without evaluating Python", async (t) => {
  const { root, prepare, opts } = setup(t, 1);
  const x = (await prepare()).tasks[0];
  x.tools = ["python"];
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  const inspect = (script: string) =>
    scriptProblem(root, { runtime: "python", script }, x, opts.signal);
  assert.match(
    (await inspect(`import subprocess
subprocess.run(['node'],input="async function open(){return b.newPage()} async function main(){const b=await chromium.launch()}",text=True)`))!,
    /out of scope/,
  );
  const fsCheck =
    "const source=(await import('node:fs/promises')).readFileSync;source('entry.ts','utf8')";
  const { scopeProblem } = await import("./delivery/script-scope.ts");
  assert.match(
    scopeProblem(fsCheck, (n) => n)!,
    /readFileSync is not exported/,
  );
  assert.equal(
    scopeProblem(fsCheck.replace("fs/promises", "fs"), (n) => n),
    undefined,
  );
  const discovery =
    "import os,sqlite3\nfor value in os.environ.values():\n    con=sqlite3.connect(value)";
  assert.match((await inspect(discovery))!, /Line 2: Do not enumerate/);
  assert.equal(
    await inspect(
      discovery.replace("os.environ.values()", "[os.environ['TEST_DATABASE']]"),
    ),
    undefined,
  );
  const launcher = `import json, subprocess
def launch(code):
    result=subprocess.run(['node','-e',code],check=True,capture_output=True)
    return json.loads(result.stdout)
launch('console.log(1); console.log(2)')`;
  assert.match(
    (await inspect(launcher))!,
    /every caller discards.*multiple JSON lines/,
  );
  assert.equal(
    await inspect(
      launcher.replace(
        "launch('console.log(1); console.log(2)')",
        "assert launch('console.log(1)') == 1",
      ),
    ),
    undefined,
  );
  const doubled = `import subprocess
from deliberator_runner import playwright_routes
helpers="const client = 1;async function login(){}"
source=helpers.split('async function login')[0]+playwright_routes+helpers
subprocess.run(['node','-e',source])`;
  assert.match((await inspect(doubled))!, /already been declared/);
  assert.equal(await inspect(doubled.replace("+helpers\n", "\n")), undefined);
  assert.equal(
    await inspect(doubled.replace("'async function login'", "dynamic()")),
    undefined,
  );
  const loop = `import subprocess, json
def run(body):
    subprocess.run(['node','--input-type=module','-e',body])
for mode in ['success','failure']:
    run('const mode='+json.dumps(mode)+'; { let gate; if(mode){gate=await hold(); const gate=new Promise(resolve=>resolve());} }')`;
  assert.match((await inspect(loop))!, /used before/);
  assert.equal(
    await inspect(loop.replace("json.dumps(mode)", "other(mode)")),
    undefined,
  );
});
test("an isolated Python case cannot borrow another process's import", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  x.tools = ["python"];
  const { packCases } = await import("./delivery/isolated.ts");
  const { preflight } = await import("./delivery/check-preflight.ts");
  const build = (prefix: string) =>
    packCases(
      {
        runtime: "python",
        script: "from deliberator_checks import compare\n" + prefix,
      },
      [
        {
          id: "S1",
          body: "from temporary_module import start_service as launch\ncompare('first',launch(),1)",
        },
        { id: "S2", body: "compare('second',launch(),2)" },
      ],
    );
  const inspect = (prefix: string) =>
    preflight(
      root,
      x,
      build(prefix),
      opts.signal,
      async (_, c: any) => {
        assert.match(
          c.preflight,
          /Case S2: Line \d+: launch is imported in another isolated case/,
        );
        throw Error("import gap");
      },
      p,
    );
  await assert.rejects(inspect(""), /import gap/);
  await inspect("from temporary_module import start_service as launch\n");
  await inspect("def launch(): return 1\n");
  const literal = "payload=r'''value'''";
  const run = (shared: boolean) =>
    preflight(
      root,
      x,
      packCases({ runtime: "python", script: shared ? literal : "# setup" }, [
        { id: "S1", body: (shared ? "" : literal + "\n") + "print(payload)" },
        { id: "S2", body: "print('second:'+payload)" },
      ]),
      opts.signal,
      async (_, c: any) => {
        assert.match(
          c.preflight,
          /Case S2: Line \d+: payload is assigned a script literal/,
        );
        throw Error("literal gap");
      },
      p,
    );
  await assert.rejects(run(false), /literal gap/);
  await run(true);
});
test("explicit journey order overrides partial tail markers on every fresh attempt", async () => {
  const { isolatedRunner, packCases } = await import("./delivery/isolated.ts");
  const script = packCases(
    { runtime: "python", script: "# setup" },
    ["A", "B", "C"].map((id) => ({
      id,
      body: (id === "B" ? "" : "# @after-others\n") + id + "()",
    })),
  );
  const runner = isolatedRunner();
  for (const timing of [
    "Execute checks in journey order.",
    "Execute checks in declaration order.",
    "Then freshly exercise R-012 preservation, R-003 and R-021 recovery in order. Compare scope.",
    "Do not run in journey order.",
    "Do not run R-001 and R-002 in order.",
    "Run R-001 and R-002 in order to compare results.",
  ]) {
    const seen: string[] = [];
    await runner(
      script,
      async (check) => {
        const name = check.script.split("\n").at(-1)!;
        if (name === "A()") await new Promise((r) => setTimeout(r, 10));
        seen.push(name);
        return { ok: true, exit: 0, output: name };
      },
      new AbortController().signal,
      "serial",
      3,
      undefined,
      timing,
    );
    assert.deepEqual(
      seen,
      timing.startsWith("Do not") || timing.includes("in order to")
        ? ["B()", "A()", "C()"]
        : ["A()", "B()", "C()"],
    );
  }
});
test("ordered isolated checks wait for parallel siblings and retain their original evidence IDs", async () => {
  const { isolatedRunner, packCases } = await import("./delivery/isolated.ts");
  for (const runtime of ["python", "node"] as const) {
    const comment = runtime === "python" ? "#" : "//";
    const script = packCases({ runtime, script: comment + " setup" }, [
      { id: "S1", body: "first()" },
      { id: "S2", body: comment + " @after-others\nlast()" },
      { id: "S3", body: "second()" },
    ]);
    const runner = isolatedRunner();
    for (const width of [3, 1]) {
      const completed: string[] = [];
      const observation = await runner(
        script,
        async (check) => {
          const name = check.script.split("\n").at(-1)!;
          if (name === "last()")
            assert.deepEqual(completed.sort(), ["first()", "second()"]);
          if (name === "first()")
            await new Promise((resolve) => setTimeout(resolve, 10));
          completed.push(name);
          return { ok: true, exit: 0, output: name };
        },
        new AbortController().signal,
        undefined,
        width,
      );
      assert.equal(
        observation.output,
        "Case S1\nfirst()\nCase S3\nsecond()\nCase S2\nlast()",
      );
      assert.deepEqual(script.caseIds, ["S1", "S2", "S3"]);
    }
  }
});

test("fresh isolated case workers preserve serial results and proofs while bounding parallelism", async () => {
  const { isolatedRunner, packCases } = await import("./delivery/isolated.ts");
  const check = packCases(
    { runtime: "node", script: "// shared" },
    ["A", "B", "C", "D"].map((id) => ({
      id,
      body: "console.log('" + id + "')",
    })),
  );
  const signal = new AbortController().signal;
  let active = 0,
    peak = 0,
    fail = false;
  const run = async (c: import("./delivery/workspace.ts").Check) => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, c.script.includes("'A'") ? 20 : 2));
    active--;
    const bad = fail && /['"](?:A|C)['"]/.test(c.script);
    return {
      ok: !bad,
      exit: bad ? 1 : 0,
      output: c.script,
      comparisonsChecked: 1,
      storage: { newScratchSQLiteFiles: 1, absentBeforeControllerCleanup: 1 },
    };
  };
  const one = async (width: number, key?: string) =>
    isolatedRunner()(
      { ...check, bindings: { change: "case:A" } },
      run,
      signal,
      key,
      width,
    );
  const expected = await one(1);
  assert.equal(peak, 1);
  assert.deepEqual(await one(9), expected);
  assert.equal(peak, 3);
  assert.equal(Object.keys(expected.caseProofs ?? {}).length, 4);
  peak = 0;
  assert.deepEqual(await one(3, "planned first pass"), expected);
  assert.equal(peak, 3);
  const planned = isolatedRunner();
  fail = true;
  const initial = await planned(check, run, signal, "planned retry", 3);
  assert.deepEqual(initial.failedCases, ["A", "C"]);
  peak = 0;
  fail = false;
  const rerun = await planned(check, run, signal, "planned retry", 3);
  assert.equal(peak, 1);
  assert.equal(rerun.ok, true);
  assert.deepEqual(
    Array.from(rerun.output.matchAll(/Case (.) \(retained/g), (m) => m[1]),
    ["B", "D"],
  );
  fail = true;
  const failed = await one(3);
  assert.deepEqual(failed, await one(1));
  assert.deepEqual(failed.failedCases, ["A", "C"]);
});
test("fresh isolated runners drain started siblings after a worker throws", async () => {
  const { isolatedRunner, packCases } = await import("./delivery/isolated.ts");
  const check = packCases(
    { runtime: "node", script: "// shared" },
    ["A", "B", "C"].map((id) => ({ id, body: "console.log('" + id + "')" })),
  );
  let launched = 0,
    finished = 0;
  await assert.rejects(
    isolatedRunner()(
      check,
      async () => {
        if (++launched === 1) throw Error("environment unavailable");
        await new Promise((r) => setTimeout(r, 10));
        finished++;
        return pass();
      },
      new AbortController().signal,
      undefined,
      2,
    ),
    /environment unavailable/,
  );
  assert.deepEqual([launched, finished], [2, 1]);
});
for (const valid of [true, false, "partial", "timeout"])
  test(
    "original setup repair " +
      (valid === "partial"
        ? "edits only missing cases"
        : valid === "timeout"
          ? "keeps proven setup for the remaining wait"
          : valid
            ? "edits once"
            : "restores full drafting on invalid edits") +
      " and remeasures every missing field",
    async (t) => {
      const { root, p, x, opts } = await localReviewFixture(t);
      const { collectOriginals } =
        await import("./delivery/original-checks.ts");
      const { baselinePlan } = await import("./delivery/baseline.ts");
      const { environment } = await import("./delivery/environment.ts");
      const { packCases } = await import("./delivery/isolated.ts");
      x.suite!.before = x.suite!.check;
      x.acceptance!.preserve = ["a", "b"].map((action) => ({
        action,
        expected: "keep",
        before: { action, expected: "see count", requiredFields: ["count"] },
      }));
      x.acceptance!.procedure = {
        ...sampleProcedure,
        originalChecks: ["preserve1", "preserve2"],
      };
      p.baseline = baselinePlan(root, p.tasks, ["fixture.js"]);
      const b = p.baseline![x.id];
      b.status = "observed";
      const r = await environment(root, opts.signal).inspect(x.tools!, {
        permissions: x.permissions,
        approvedPermissions: x.approvedPermissions,
      });
      let calls = 0,
        runs = 0;
      const broken = "const read = wrongHelper;",
        fixed = "const read = rightHelper;";
      await collectOriginals(
        root,
        p,
        new Map([[x, r]]),
        async (_, job: any) => {
          calls++;
          if (calls === 2) {
            assert.equal(job.focusedRepair, true);
            if (valid === "partial") {
              assert.deepEqual(job.repairTemplate.caseIds, [
                x.id + ".preserve2",
              ]);
              assert.ok(!job.repairTemplate.script.includes("preserve1"));
            }
            assert.match(job.previousFailure, /wrongHelper/);
            return {
              edits: [{ before: valid ? broken : "absent", after: fixed }],
            };
          }
          if (calls === 3) {
            assert.equal(job.originalRecovery, true);
            if (valid === "timeout") {
              assert.deepEqual(job.repairTemplate.caseIds, [
                x.id + ".preserve2",
              ]);
              assert.equal(job.diagnosticScript, undefined);
              assert.ok(!job.repairTemplate.script.includes("preserve1"));
              return {
                edits: [{ before: fixed, after: "const read = waitForReady;" }],
              };
            }
            assert.match(job.diagnosticScript, /wrongHelper/);
            assert.match(job.previousFailure, /Repair rejected/);
            assert.ok(!job.repairTemplate);
          }
          return packCases(
            {
              runtime: "node",
              script:
                "//" + "x".repeat(2500) + "\n" + (calls === 1 ? broken : fixed),
            },
            job.originalCases.map(({ id }: { id: string }) => ({
              id,
              body: "read('" + id + "')",
            })),
          );
        },
        opts.signal,
        noop,
        noop,
        async (_, check) => {
          runs++;
          if (
            check.script.includes(broken) &&
            !(valid === "partial" && check.script.includes("preserve1"))
          )
            return { ok: false, exit: 1, output: "wrongHelper is undefined" };
          if (
            valid === "timeout" &&
            check.script.includes(fixed) &&
            check.script.includes("preserve2")
          )
            return {
              ok: false,
              exit: 1,
              output: "TimeoutError waiting for view",
            };
          const id = check.script.match(/read\('([^']+)'\)/)![1];
          return {
            ok: true,
            exit: 0,
            output: JSON.stringify({ [id]: { count: 0 } }),
          };
        },
      );
      assert.equal(calls, valid && valid !== "timeout" ? 2 : 3);
      assert.equal(runs, valid === "partial" ? 3 : valid === "timeout" ? 5 : 4);
      assert.deepEqual(Object.values(b.originals ?? {}), [
        '{"count":0}',
        '{"count":0}',
      ]);
    },
  );
test("workspace inventory runs after earlier isolated cases clean up and before later cases start", async () => {
  const { isolatedRunner, packCases } = await import("./delivery/isolated.ts");
  const check = packCases(
    { runtime: "python", script: "# shared" },
    ["first()", "second()", "os.walk('.')", "last()"].map((body, i) => ({
      id: "S" + (i + 1),
      body,
    })),
  );
  let active = 0,
    finished = 0;
  await isolatedRunner()(
    check,
    async (c) => {
      if (c.script.includes("walk"))
        assert.deepEqual([active, finished], [0, 2]);
      if (c.script.includes("last"))
        assert.deepEqual([active, finished], [0, 3]);
      active++;
      await new Promise((r) => setTimeout(r, 5));
      finished++;
      active--;
      return pass();
    },
    new AbortController().signal,
    undefined,
    3,
  );
  assert.equal(finished, 4);
});
test("original drafts reclaim the disposable worker after it releases the workspace", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { collectOriginals } = await import("./delivery/original-checks.ts");
  const { baselinePlan } = await import("./delivery/baseline.ts");
  const { environment } = await import("./delivery/environment.ts");
  x.suite!.before = x.suite!.check;
  x.acceptance!.preserve[0].before = {
    action: "open view",
    expected: "two entries",
    requiredFields: ["count"],
  };
  x.acceptance!.procedure = {
    ...sampleProcedure,
    originalChecks: ["preserve1"],
  };
  const y = structuredClone(x);
  y.id = y.acceptance!.id = "R-002";
  y.tools = ["cmd:node", "node"];
  p.tasks = [x, y];
  p.baseline = baselinePlan(root, p.tasks, ["fixture.js"]);
  for (const b of Object.values(p.baseline)) b.status = "observed";
  const r = await environment(root, opts.signal).inspect(x.tools!, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  const release = Promise.withResolvers<void>(),
    ready = Promise.withResolvers<void>();
  const log: string[] = [];
  await collectOriginals(
    root,
    p,
    new Map([
      [x, r],
      [y, r],
    ]),
    async (_, job: any) => {
      log.push(job.task.id);
      if (job.task.id === x.id) {
        release.resolve();
        await Promise.race([
          ready.promise,
          new Promise((r) => setTimeout(r, 500)),
        ]);
      } else ready.resolve();
      return { runtime: "node", script: "//" + job.originalCases[0].id };
    },
    opts.signal,
    noop,
    noop,
    async (_, check) => {
      log.push("execute");
      return {
        ok: true,
        exit: 0,
        output: JSON.stringify({ [check.script.slice(2)]: { count: 2 } }),
      };
    },
    release.promise,
    1,
    true,
  );
  assert.deepEqual(log, [x.id, y.id, "execute", "execute"]);
});
test("Python preflight distinguishes a sibling local from shared closure and module bindings", async (t) => {
  const { root, opts, prepare } = setup(t, 1);
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  const x = (await prepare()).tasks[0];
  x.tools = ["python"];
  const inspect = (script: string) =>
    scriptProblem(root, { runtime: "python", script }, x, opts.signal);
  const s = `async def main():
    async def create():
        actor, context = login()
    async def verify():
        await read(actor)
    await verify()`;
  assert.match(
    (await inspect(s))!,
    /Line 5: actor is unavailable in verify.*local to create/,
  );
  assert.equal(
    await inspect(s.replace("verify():", "verify(actor):")),
    undefined,
  );
  assert.equal(await inspect(s.replace("main():", "main(actor):")), undefined);
  assert.equal(await inspect("actor = login()\n" + s), undefined);
  assert.equal(await inspect("from actors import actor\n" + s), undefined);
});
test("draft stamps tolerate original record priority only, never changed readings or step order", async (t) => {
  const { root, p, x } = await localReviewFixture(t);
  const { draftStamp } = await import("./delivery/final-draft.ts");
  const a = { id: "A", steps: [1, 2] },
    b = { id: "B", values: [0, false] };
  const stamp = (observed: unknown[]) =>
    draftStamp(root, p, x, [], { observed });
  const records = [b, a];
  const first = stamp(records);
  assert.ok(first);
  assert.equal(first, stamp([a, b]));
  assert.deepEqual(records, [b, a]);
  assert.notEqual(first, stamp([{ ...a, steps: [2, 1] }, b]));
  assert.notEqual(first, stamp([a, { ...b, values: [0, true] }]));
  assert.notEqual(first, stamp([a]));
  assert.notEqual(stamp([a, b, a]), stamp([b, a, a]));
});
test("preparation retries only a classified launch failure once and respects cancellation", async () => {
  const { prepareExecution } = await import("./delivery/environment.ts");
  const signal = new AbortController();
  const mount = {
    ok: false,
    exit: 1,
    launchFailure: "missing-remount" as const,
    output: "failed to launch",
  };
  let tries = 0;
  const execute = async () => {
    tries++;
    return mount;
  };
  assert.equal(await prepareExecution(signal.signal, execute), mount);
  assert.equal(tries, 2);
  tries = 0;
  assert.ok(
    (
      await prepareExecution(signal.signal, async () =>
        ++tries === 1 ? mount : pass(),
      )
    ).ok,
  );
  assert.equal(tries, 2);
  tries = 0;
  await prepareExecution(signal.signal, async () => {
    tries++;
    return { ...mount, launchFailure: undefined };
  });
  assert.equal(tries, 1);
  await assert.rejects(
    prepareExecution(signal.signal, async () => {
      signal.abort();
      return execute();
    }),
    /abort/i,
  );
  assert.equal(tries, 2);
});

test("classified workspace launch failures get one serial replay after concurrent children exit", async () => {
  const { missingRemount } = await import("./delivery/environment.ts");
  const { packCases, isolatedRunner } = await import("./delivery/isolated.ts");
  const error = {
    exitCode: 1,
    stdout: "",
    stderr:
      "bwrap: Can't remount readonly on /newroot/tmp/app/.config: Unable to remount destination with correct flags: No such file or directory\n",
  };
  assert.ok(missingRemount(error));
  for (const difference of [
    { exitCode: 0 },
    { stdout: "product ran" },
    { stderr: error.stderr + "assertion failed" },
    { stderr: "Permission denied" },
  ])
    assert.equal(missingRemount({ ...error, ...difference }), false);
  const check = packCases(
    { runtime: "node", script: "// shared" },
    ["A", "B", "C"].map((id) => ({ id, body: "console.log('" + id + "')" })),
  );
  for (const slots of [1, 3])
    for (const retry of [
      "success",
      "persistent",
      "assertion",
      "probe",
      "probe-persistent",
    ]) {
      let attempts = 0,
        ended = 0;
      const messages: string[] = [];
      const result = await isolatedRunner()(
        check,
        async (c) => {
          if (c.script.includes("'A'")) {
            if (++attempts > 1) {
              assert.equal(ended, slots === 1 ? 0 : 2);
              if (retry === "success" || retry === "probe") return pass();
            }
            return {
              ok: false,
              exit: retry.startsWith("probe") ? null : 1,
              launchFailure:
                retry === "assertion"
                  ? undefined
                  : retry.startsWith("probe")
                    ? "scratch-probe"
                    : "missing-remount",
              output: error.stderr,
            };
          }
          await new Promise((r) => setTimeout(r, 5));
          ended++;
          return pass();
        },
        new AbortController().signal,
        undefined,
        slots,
        (s) => messages.push(s),
      );
      assert.equal(attempts, retry === "assertion" ? 1 : 2);
      assert.equal(messages.length, attempts - 1);
      assert.equal(result.ok, retry === "success" || retry === "probe");
    }
});
for (const escalate of [false, true])
  test(
    "isolated verifier diagnosis " +
      (escalate
        ? "escalates an unsafe verdict with complete sources"
        : "only authorizes a verifier correction"),
    async (t) => {
      const { s, p, x, opts, ask } = await localReviewFixture(t);
      const { packCases } = await import("./delivery/isolated.ts");
      const { profile } = await import("./routing.ts");
      const { handoff } = await import("./delivery/agents.ts");
      const { isolatedScriptFailure, scriptCorrection } =
        await import("./delivery/review-scope.ts");
      const check = packCases({ runtime: "node", script: "// shared" }, [
        { id: "S1", body: "console.log('working')" },
        { id: "S2", body: "throw Error('broken')" },
      ]);
      if (escalate) check.bindings = { change: "case:S1" };
      const direction = {
        category: "selector",
        target: "S2",
        expected: "two entries",
        observed: "wrong target",
        why: "ambiguous",
        fix: "use correct target",
        preserve: "first case",
        confirm: "verify both",
      };
      const correction = {
        approved: false,
        uncertain: false,
        failure: "verification",
        reason: "wrong selector",
        direction,
        correction: direction.fix,
      };
      for (const change of [
        { approved: true },
        { failure: "product" },
        { uncertain: true },
        { direction: { ...direction, category: "product" } },
        { direction: { ...direction, why: "" } },
      ])
        assert.equal(scriptCorrection({ ...correction, ...change }), undefined);
      const log: string[] = [];
      await run(s, p, {
        ...opts,
        ask: async (role, c: any, signal) => {
          if (c.task?.id === x.id) {
            if (role === "verifier")
              return c.repairTemplate
                ? {
                    edits: [
                      {
                        before: "throw Error('broken')",
                        after: "console.log('fixed')",
                      },
                    ],
                  }
                : check;
            if (role === "reviewer" && c.diagnosisOnly) {
              const model = profile(role, JSON.stringify(handoff(c))).model;
              log.push(model);
              if (c.scriptDiagnosis) {
                assert.ok(!c.supplement.script.includes("'working'"));
                assert.match(c.supplement.script, /broken/);
                assert.ok(!isolatedScriptFailure(x, true));
                assert.ok(!isolatedScriptFailure({ ...x, failures: 1 }, false));
                const additional = {
                  ...x,
                  failures: 1,
                  verificationIssue: "evidence" as const,
                  verificationRepair: {
                    count: 1,
                    direction: { ...direction, category: "coverage" as const },
                  },
                };
                assert.ok(isolatedScriptFailure(additional, false));
                assert.ok(
                  !isolatedScriptFailure({ ...additional, failures: 2 }, false),
                );
                assert.ok(
                  !isolatedScriptFailure(
                    { ...additional, verificationIssue: "verification" },
                    false,
                  ),
                );
                assert.ok(!isolatedScriptFailure(additional, true));
                const obs = {
                  ...x.observation!,
                  output:
                    "Child failure at launcher line 43 child exit 1 ReferenceError",
                };
                const repaired = {
                  ...additional,
                  verificationIssue: "verification" as const,
                  observation: obs,
                };
                const earlier = p.evidence.at(-1)!;
                const current = { ...earlier, observation: obs };
                assert.ok(
                  isolatedScriptFailure(repaired, false, [earlier, current]),
                );
                assert.ok(
                  !isolatedScriptFailure(repaired, true, [earlier, current]),
                );
                assert.ok(
                  !isolatedScriptFailure(repaired, false, [current, current]),
                );
                assert.ok(
                  !isolatedScriptFailure(
                    { ...repaired, escalations: 1 },
                    false,
                    [earlier, current],
                  ),
                );
                if (escalate) return { ...correction, approved: true };
              } else {
                assert.ok(c.specialistReview);
                assert.equal(c.supplement.script, check.script);
                return {
                  ...correction,
                  caseRedirects: [{ key: "change", id: "S2" }],
                };
              }
              return correction;
            }
            if (role === "reviewer") {
              if (escalate)
                assert.equal(c.supplement.bindings.change, "case:S2");
              log.push("review");
            }
          }
          return ask(role, c, signal);
        },
      });
      assert.deepEqual(
        log,
        escalate
          ? ["gpt-6-luna", "gpt-6.3-astra", "review"]
          : ["gpt-6-luna", "review"],
      );
      assert.equal(p.status, "complete");
    },
  );
test("browser handoffs flag repeated navigation labels only inside assigned source files", async () => {
  const { verificationGuide } = await import("./delivery/agents.ts");
  const job = {
    task: { acceptance: "browser" },
    isolateScenarios: true,
    sources: [
      { featureSource: 0 },
      { content: "<h2>Orders</h2><h2>Reports</h2><h1>Secret</h1>" },
    ],
  };
  const shared = [
    { content: "<button onClick={go}>Orders</button><a>Secret</a>" },
    { content: "<button>Reports</button>" },
  ];
  const hint = verificationGuide(job, shared);
  assert.doesNotMatch(hint, /accessible name/);
  const control = [
    { content: '<button aria-label="Private label">{state}</button>' },
  ];
  const scoped = verificationGuide(job, control);
  assert.match(scoped, /accessible name/);
  assert.doesNotMatch(scoped, /Private label/);
  assert.match(
    verificationGuide({
      task: job.task,
      repairTemplate: { script: "page.getByRole('button')" },
    }),
    /accessible name/,
  );
  assert.match(hint, /Orders/);
  const inline = verificationGuide(job, [
    {
      content:
        "<button onClick={()=>setTab(false)}>Orders</button><button onClick={()=>go()}><span>Reports</span></button>",
    },
  ]);
  assert.match(inline, /Orders/);
  assert.doesNotMatch(inline, /Reports/);
  assert.doesNotMatch(hint, /Reports|Secret/);
  assert.doesNotMatch(verificationGuide(job), /collisions/);
  assert.equal(
    verificationGuide({ ...job, task: { acceptance: "API" } }, shared),
    "",
  );
});

test("verification drafting distinguishes actual storage isolation from fixture-only setup", async () => {
  const { verificationGuide } = await import("./delivery/agents.ts");
  const browser = {
    procedure: {
      supplement:
        "Check private browser origins, separate temporary databases and teardown.",
    },
  };
  const guide = verificationGuide({
    task: { acceptance: browser },
    isolateScenarios: true,
  });
  const cross = verificationGuide({
    task: {
      acceptance: "browser history after refresh by another user, compare IDs",
    },
    isolateScenarios: true,
  });
  assert.match(cross, /nonzero exit or timeout/);
  assert.match(cross, /separate fresh fixtures/);
  assert.doesNotMatch(cross, /before either release/);
  const overlap = verificationGuide({
    task: {
      acceptance: "Concurrent browser requests in both completion orders",
    },
    isolateScenarios: true,
  });
  assert.match(
    overlap,
    /including failures.*after the second request arrives and before either release/,
  );
  assert.match(overlap, /recovery to finish/);
  assert.match(cross, /direct text/);
  assert.match(cross, /pre-refresh/);
  assert.match(cross, /actual query/);
  assert.match(cross, /distinct candidate/);
  assert.match(
    verificationGuide({
      task: { acceptance: "browser sign-in followed by a reload" },
      isolateScenarios: true,
    }),
    /authenticated, role-specific view/,
  );
  assert.doesNotMatch(guide, /login helper/);
  assert.doesNotMatch(guide, /pre-refresh|actual query|distinct candidate/);
  assert.match(guide, /actual application requests/);
  assert.match(guide, /after cleanup/);
  assert.equal(verificationGuide({ task: { acceptance: browser } }), "");
  assert.equal(
    verificationGuide({
      task: {
        acceptance: { procedure: { supplement: "Check heading layout." } },
      },
      isolateScenarios: true,
    }),
    "",
  );
  const multi = verificationGuide({
    requiredChecks: ["change", "sharedCheck"],
    task: { acceptance: "different record ID and owner ID" },
  });
  assert.match(multi, /seed an unrelated record/);
  assert.match(multi, /sharedCheck\(\)/);
  assert.match(
    verificationGuide({ requiredChecks: ["change", "sharedCheck"] }),
    /sharedCheck\(\)/,
  );
  assert.equal(
    verificationGuide({
      requiredChecks: ["change", "sharedCheck"],
      supplementFor: {},
    }),
    "",
  );
});

test("interception instructions follow approved overlapping browser scenarios only", async () => {
  const { interceptionGuide } = await import("./delivery/agents.ts");
  const job = {
    isolateScenarios: true,
    task: { action: "Use Chrome with two requests in flight" },
  };
  assert.match(interceptionGuide(job), /persistent route dispatcher/);
  assert.match(
    interceptionGuide({
      ...job,
      task: { action: "Use Playwright with two requests in flight" },
    }),
    /actual settled control state/,
  );
  for (const setup of [
    "Use Chrome debugging pipe and CDP",
    "Use Selenium",
    "without Playwright",
  ]) {
    const advice = interceptionGuide({
      ...job,
      task: { ...job.task, acceptance: { procedure: { setup } } },
      repairTemplate: { script: "p.route(path, handler)" },
    });
    assert.match(advice, /approved browser driver/);
    assert.doesNotMatch(advice, /Playwright|route\./);
  }
  assert.match(
    interceptionGuide({
      repairTemplate: { script: "await p.route(pattern,handler)" },
    }),
    /fallback/,
  );
  assert.equal(
    interceptionGuide({ ...job, task: { action: "Use Chrome to submit" } }),
    "",
  );
  assert.equal(
    interceptionGuide({
      ...job,
      task: { action: "Concurrent local commands" },
    }),
    "",
  );
  assert.equal(interceptionGuide({ task: job.task }), "");
});
test("planner schemas keep shared decision references inside the full approved agreement", async () => {
  const { plannerShape } = await import("./delivery/agents.ts");
  const ids = ["R-001", "R-002", "R-003"];
  for (const repair of [
    undefined,
    { ids: [], fields: ["sharedDecisions"] },
    { ids: ["R-002"], fields: ["sharedDecisions"] },
  ]) {
    const props = plannerShape(ids, repair).properties as any;
    assert.deepEqual(
      props.sharedDecisions.items.properties.tasks.items.enum,
      ids,
    );
    assert.equal(!!props.tasks, !repair || !!repair.ids.length);
  }
  assert.deepEqual(
    Object.keys(plannerShape(ids, { ids: [], fields: ["journey"] }).properties),
    ["journey"],
  );
  assert.deepEqual(
    (plannerShape(["A", "B"]).properties as any).sharedDecisions.items
      .properties.tasks.items.enum,
    ["A", "B"],
  );
});
test("missing original feedback distinguishes absent fields from measured negative results", async () => {
  const { fieldProblem, missingFields } =
    await import("./delivery/original-checks.ts");
  const keys = [
    "unreported",
    "blank",
    "unset",
    "placeholder",
    "private",
    "count",
    "visible",
    "matches",
  ];
  const reading = JSON.stringify({
    blank: " ",
    unset: null,
    placeholder: "unknown",
    private: "sensitive [redacted]",
    count: 0,
    visible: false,
    matches: [],
  });
  const missing = missingFields(
    { original: { requiredFields: keys } } as any,
    reading,
  );
  assert.deepEqual(missing, keys.slice(0, 5));
  const issue = fieldProblem("T", missing, reading);
  assert.match(
    issue,
    /unreported \(omitted\).*blank \(blank\).*unset \(null\).*placeholder \(placeholder\).*private \(redacted\)/,
  );
  assert.doesNotMatch(issue, /sensitive/);
  assert.match(issue, /0, false or \[\]/);
});

test("proposed original fields preserve explicit layout relationships without duplicating existing readings", async () => {
  const { bindOriginalChecks } = await import("./delivery/agents.ts");
  function fieldsFor(expected: string, fields: string[]) {
    const before = {
      action: "Open view",
      expected: "@same",
      captureOriginal: true,
      requiredFields: fields,
    };
    bindOriginalChecks(
      [{ id: "A", procedure: {}, preserve: [{ expected, before }] }],
      ["A"],
    );
    return before.requiredFields;
  }
  const expected = "Panel heading appears above the summary.";
  const fields = ["heading", "summary"];
  assert.deepEqual(fieldsFor(expected, fields), [
    ...fields,
    "relativePosition",
  ]);
  for (const input of [
    [...fields, "headingBeforeSummary"],
    ["amount", "total"],
    [...fields, ...Array.from({ length: 22 }, (_, i) => "f" + i)],
  ])
    assert.deepEqual(fieldsFor(expected, input), input);
  assert.deepEqual(
    fieldsFor("Label appears below 25 percent.", fields),
    fields,
  );
  assert.deepEqual(fieldsFor("Both labels appear.", fields), fields);
});

test("evidence mapping includes the shared outcome in both repair passes", async () => {
  const { ensureBindings } = await import("./delivery/agents.ts");
  const task = {
    action: "Remove a row",
    expected: "List is empty",
    unrelated: "omit",
  };
  const check = {
    runtime: "python" as const,
    script: "assert rows == []",
    bindings: { sharedCheck: "bad" },
  };
  let calls = 0;
  await ensureBindings(
    ["sharedCheck"],
    check,
    undefined,
    { id: "R", change: task, preserve: [], sharedCheck: "R" },
    new AbortController().signal,
    false,
    async (input) => {
      assert.deepEqual(JSON.parse(input).sharedCheck, {
        action: task.action,
        expected: task.expected,
      });
      return {
        locations: { sharedCheck: ++calls === 1 ? "invalid" : "line:1" },
      };
    },
    task,
  );
  assert.equal(calls, 2);
  assert.equal(check.bindings.sharedCheck, check.script);
});

test("browser preflight catches fresh Playwright predicates at cleanup", async () => {
  const { browserProblem } = await import("./delivery/browser-preflight.ts");
  const script = (factory: string, matcher: string) =>
    browserProblem([
      [
        40,
        `const pw=require("playwright");
const match=${factory};
const saved=match("/path");
page.route(saved, handler);
page.unroute(${matcher}, handler);`,
      ],
    ]);
  const factory = "path=>url=>url.pathname===path";
  for (const matcher of ['match("/path")', 'url=>url.pathname==="/path"'])
    assert.match(
      script(factory, matcher)!,
      /Line 44: Playwright unroute.*same object/,
    );
  assert.equal(script(factory, "saved"), undefined);
  assert.equal(script("path=>path", 'match("/path")'), undefined);
  assert.equal(script("path=>cached", 'match("/path")'), undefined);
});

test("multi-component final review receives only complete matching fresh scripts within budget", async () => {
  const { initialReplaySources } = await import("./delivery/procedures.ts");
  const { hash } = await import("./delivery/workspace.ts");
  const current = [12132, 17518, 15625].map((size, i) => {
    const script = "x".repeat(size);
    return {
      id: "R-" + i,
      revision: 1,
      digest: hash(script),
      check: { runtime: "node" as const, script },
    };
  });
  const executed = current.map(({ id, revision, digest }) => ({
    id,
    revision,
    digest,
    executed: true,
  }));
  assert.deepEqual(
    initialReplaySources(current, executed)?.map((x) => x.script.length),
    [12132, 17518, 15625],
  );
  assert.equal(
    initialReplaySources(current, executed.slice().reverse()),
    undefined,
  );
  for (const mismatch of [
    { digest: "old" },
    { revision: 2 },
    { executed: false },
  ])
    assert.equal(
      initialReplaySources(current, [
        { ...executed[0], ...mismatch },
        ...executed.slice(1),
      ]),
      undefined,
    );
  assert.equal(
    initialReplaySources(current.slice(0, 1), executed.slice(0, 1)),
    undefined,
  );
  const single = [
    { ...current[0], check: { ...current[0].check, caseIds: ["A", "B"] } },
  ];
  assert.equal(
    initialReplaySources(single, executed.slice(0, 1))?.[0].script,
    single[0].check.script,
  );
  assert.equal(
    initialReplaySources(single, [{ ...executed[0], digest: "stale" }]),
    undefined,
  );
  current[0].check.script = "y".repeat(18000);
  current[0].digest = executed[0].digest = hash(current[0].check.script);
  assert.equal(initialReplaySources(current, executed), undefined);
  assert.equal(initialReplaySources(current, executed, 6615)?.length, 3);
  assert.equal(initialReplaySources(current, executed, 30000), undefined);
  current[0].check.script = "y".repeat(32000);
  current[0].digest = executed[0].digest = hash(current[0].check.script);
  assert.equal(initialReplaySources(current, executed, 0), undefined);
  const wide = [19045, 9248, 9171, 20132, 21822].map((n, i) => {
    const script = "s".repeat(n);
    return {
      id: "R-" + i,
      revision: 1,
      digest: hash(script),
      check: { runtime: "node" as const, script },
    };
  });
  const ran = wide.map(({ id, digest, revision }) => ({
    id,
    digest,
    revision,
    executed: true,
  }));
  assert.equal(initialReplaySources(wide, ran, 6075)?.length, 5);
  assert.equal(initialReplaySources(wide, ran, 18000), undefined);
  assert.equal(initialReplaySources(wide, ran.slice(0, 4), 6075), undefined);
  const { requestedReplaySources } = await import("./delivery/procedures.ts");
  const all = wide.map((x) => x.id);
  const first = requestedReplaySources(wide, ran, all, [], 32000)!;
  assert.deepEqual(
    first.map((x) => x.id),
    all.slice(0, 4),
  );
  const second = requestedReplaySources(wide, ran, [all[4]], first, 32000)!;
  assert.equal(second.at(-1)?.script, wide[4].check.script);
  assert.ok(second.reduce((n, x) => n + x.script.length, 0) <= 64000);
  assert.equal(
    requestedReplaySources(wide, ran, [all[4]], second, 32000),
    undefined,
  );
  assert.equal(
    requestedReplaySources(wide, ran.slice(1), [all[4]], first, 32000),
    undefined,
  );
});

test("snapshot-bound integration analysis can overlap a local prerequisite check without permitting edits", async (t) => {
  const { ready } = await import("./delivery/graph.ts");
  const { prepare } = setup(t, 2);
  const p = await prepare();
  const [owner, client] = p.tasks;
  owner.stage = "verify";
  owner.tools = ["node"];
  owner.permissions = [];
  client.reads = [...owner.writes];
  client.stage = "analyze";
  client.integration = { interfaces: "settled" } as any;
  client.tools = ["cmd:node"];
  client.permissions = [];
  client.suite = {
    isolated: true,
    check: { runtime: "command", script: "[]" },
  };
  const visible = () =>
    ready(p.tasks, new Set([owner.id]), true).includes(client);
  assert.equal(visible(), true);
  assert.equal(ready(p.tasks, new Set([owner.id])).includes(client), false);
  client.stage = "edit";
  assert.equal(visible(), false);
  client.stage = "analyze";
  owner.stage = "edit";
  assert.equal(visible(), false);
  owner.stage = "review";
  assert.equal(visible(), true);
  client.suite.isolated = false;
  assert.equal(visible(), false);
  client.suite.isolated = true;
  delete client.integration;
  assert.equal(visible(), false);
});

test("standalone repairs follow a moved assertion label without changing unrelated or ambiguous links", async () => {
  const { followMovedLabels } =
    await import("./delivery/verification-contract.ts");
  const ref = "eq(first,expected)";
  const base = {
    runtime: "python" as const,
    script: ref + " # @checks change,sharedCheck",
    bindings: { change: ref, sharedCheck: ref },
  };
  const combined = "eq(allResults,expectedResults) # @checks sharedCheck";
  for (const suffix of [
    combined,
    combined + "\neq(other,value) # @checks sharedCheck",
    "# @checks sharedCheck",
  ]) {
    const updated = { ...base, script: ref + " # @checks change\n" + suffix };
    followMovedLabels(base, updated);
    assert.equal(
      updated.bindings.sharedCheck,
      suffix === combined ? combined : ref,
    );
    assert.equal(updated.bindings.change, ref);
    assert.equal(base.bindings.sharedCheck, ref);
  }
});

test("standalone repairs follow only the unique replacement of a named scenario call", async () => {
  const { followMovedLabels } =
    await import("./delivery/verification-contract.ts");
  const old = "await exercise('edge2', original)";
  const next = "await exercise('edge2', separate)";
  const base = {
    runtime: "python" as const,
    script: "check(a, b) # @checks change,edge2\n" + old,
    bindings: { edge2: old },
  };
  for (const suffix of [
    next,
    old + "\n" + next,
    next + "\n" + next,
    "await other('edge2', separate)",
    "# " + next,
  ]) {
    const updated = { ...base, script: base.script.replace(old, suffix) };
    followMovedLabels(base, updated);
    assert.equal(updated.bindings.edge2, suffix === next ? next : old);
    assert.equal(base.bindings.edge2, old);
  }
});

test("an incomplete early integration handoff waits once for approval before analysis resumes", async (t) => {
  const { s, prepare, opts, ask } = setup(t, 2);
  const p = await prepare();
  p.status = "running";
  const [owner, client] = p.tasks;
  owner.tools = ["node"];
  owner.permissions = [];
  client.reads = [...owner.writes];
  client.integration = {
    interfaces: "settled",
    changes: "connect",
    preserve: "CLI",
    combined: "run",
    quick: [],
  } as any;
  client.tools = ["cmd:node"];
  client.permissions = [];
  client.suite = {
    isolated: true,
    check: {
      runtime: "command",
      script: JSON.stringify([
        { argv: ["node", "R-002.js"], stdout: "result 2\n" },
      ]),
    },
  };
  const attempts: string[][] = [];
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, c: any, signal) => {
      assert.notEqual(role, "manager");
      const r = await ask(role, c, signal);
      if (c.task?.id === client.id && role === "analyst") {
        attempts.push(c.awaiting);
        if (c.awaiting.length) return { ...r, brief: { steps: [] } };
        return {
          ...r,
          brief: {
            interfaces: "CLI",
            preserve: "output",
            checks: "run",
            steps: [{ path: client.writes[0], anchor: "NEW", change: "print" }],
          },
        };
      }
      if (c.task?.id === client.id && role === "implementer")
        assert.equal(owner.stage, "done");
      return r;
    },
  });
  assert.deepEqual(attempts, [[owner.id], []]);
  assert.equal(p.status, "complete");
});

test("a shared writer can verify an already implemented outcome without inventing edits", async (t) => {
  const { s, prepare, opts, ask } = setup(t, 2);
  const p = await prepare();
  p.status = "running";
  const [owner, client] = p.tasks;
  client.reads = [...owner.writes];
  client.writes = [...owner.writes];
  client.integration = {
    interfaces: "CLI",
    changes: "support",
    preserve: "CLI",
    combined: "run",
    quick: [],
    fitLabels: false,
    id: client.id,
  };
  client.tools = ["cmd:node"];
  client.permissions = [];
  client.suite = {
    isolated: true,
    check: {
      runtime: "command",
      script: JSON.stringify([
        { argv: ["node", "R-001.js"], stdout: "result 1\n" },
      ]),
    },
  };
  const seen: string[] = [];
  await run(s, p, {
    ...opts,
    verify: async (...args) => {
      if (args[1].runtime === "command") seen.push("execute");
      return pass();
    },
    ask: async (role, c: any, signal) => {
      const r = await ask(role, c, signal);
      if (c.task?.id === client.id) {
        seen.push(role);
        if (role === "analyst") {
          assert.equal(owner.stage, "done");
          assert.equal(c.canVerifyExisting, true);
          return {
            ...r,
            assessment: "existing output in R-001.js",
            verifyExisting: true,
            brief: {
              interfaces: "CLI",
              preserve: "output",
              checks: "run",
              steps: [],
            },
          };
        }
      }
      return r;
    },
  });
  assert.deepEqual(seen, ["analyst", "execute", "reviewer"]);
  assert.equal(p.status, "complete");
});

async function singleOriginalFixture(t: TestContext) {
  const { root, p, x, opts } = await localReviewFixture(t);
  const { collectOriginals } = await import("./delivery/original-checks.ts");
  const { baselinePlan } = await import("./delivery/baseline.ts");
  const { environment } = await import("./delivery/environment.ts");
  const { packCases } = await import("./delivery/isolated.ts");
  const { procedureHints, expandSetup } =
    await import("./delivery/procedures.ts");
  x.suite!.before = x.suite!.check;
  x.acceptance!.preserve[0].before = {
    action: "open view",
    expected: "two entries",
    requiredFields: ["count"],
  };
  x.acceptance!.procedure = {
    ...sampleProcedure,
    originalChecks: ["preserve1"],
  };
  p.baseline = baselinePlan(root, [x], ["fixture.js"]);
  const b = p.baseline[x.id];
  b.status = "observed";
  x.readiness = await environment(root, opts.signal).inspect(x.tools!, {
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
  });
  const id = x.id + ".preserve1";
  return {
    root,
    p,
    x,
    opts,
    collectOriginals,
    packCases,
    b,
    id,
    procedureHints,
    expandSetup,
    readiness: x.readiness,
  };
}
test("a successful isolated original offers only its setup to the same live task", async (t) => {
  const {
    root,
    p,
    x,
    opts,
    collectOriginals,
    packCases,
    b,
    id,
    procedureHints,
    expandSetup,
    readiness,
  } = await singleOriginalFixture(t);
  const prefix = "function count(){return 2}\n//" + "x".repeat(400);
  await collectOriginals(
    root,
    p,
    new Map([[x, readiness]]),
    async () =>
      packCases(
        { runtime: "node", script: prefix },
        [{ id, body: "console.log('old body')" }],
        [id],
      ),
    opts.signal,
    noop,
    noop,
    async () => ({
      ok: true,
      exit: 0,
      output: JSON.stringify({ [id]: { count: 2 } }),
    }),
  );
  const offer = () => procedureHints(root, p, x);
  const hint = offer()?.[0];
  assert.ok(hint?.setupRef, b.originalIssue);
  assert.equal(hint.setup, prefix);
  const check = packCases({ runtime: "node", script: hint.setupRef }, [
    { id: "S1", body: "console.log(count())" },
  ]);
  const expanded = expandSetup(check, offer());
  assert.match(expanded.script, /function count/);
  assert.doesNotMatch(expanded.script, /old body/);
  assert.equal(procedureHints(root, structuredClone(p), x), undefined);
  assert.ok(!JSON.stringify(p).includes(prefix));
  x.approvedPermissions = [];
  assert.equal(offer(), undefined);
  x.approvedPermissions = ["workspace-write"];
  assert.ok(offer());
  x.acceptance!.procedure!.setup = "different";
  assert.throws(() => expandSetup(check, offer()), /current offered/);
});

test("preflight flags unconditional JSON parsing on mixed ASGI error paths", async (t) => {
  const { root, opts, prepare } = setup(t, 1);
  const task = (await prepare()).tasks[0];
  task.tools = ["python"];
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  const inspect = (script: string) =>
    scriptProblem(root, { runtime: "python", script }, task, opts.signal);
  const s = `from deliberator_asgi import Session,decode_body
import json
async def call(actor):
    code,headers,raw=await actor.request("GET","/")
    return code,json.loads(raw) if raw else None
assert code==500`;
  assert.match(
    (await inspect(s))!,
    /Line 5: HTTP 500.*decode_body\(headers,raw\)/,
  );
  assert.equal(await inspect(s.replace("500", "200")), undefined);
  assert.equal(
    await inspect(s.replace("json.loads(raw)", "decode_body(headers,raw)")),
    undefined,
  );
  assert.equal(
    await inspect(s.replace("if raw", "if code==200 and raw")),
    undefined,
  );
});

for (const recovered of [true, false])
  test(
    "one final original response timeout repair " +
      (recovered ? "collects the real reading" : "still blocks on failure"),
    async (t) => {
      const {
        root,
        p,
        x,
        opts,
        collectOriginals,
        packCases,
        b,
        id,
        readiness,
      } = await singleOriginalFixture(t);
      let calls = 0,
        runs = 0;
      await collectOriginals(
        root,
        p,
        new Map([[x, readiness]]),
        async (_, job: any) => {
          calls++;
          if (calls === 4) {
            assert.match(job.preflight, /active view/);
            assert.equal(job.focusedRepair, true);
            assert.match(job.repairTemplate.script, /waitForResponse/);
            return {
              edits: [{ before: "page.click()", after: "page.reload()" }],
            };
          }
          return packCases(
            {
              runtime: "node",
              script: "//" + "x".repeat(calls === 3 ? 2600 : 20),
            },
            [{ id, body: "page.waitForResponse('/feed'); page.click()" }],
            [id],
          );
        },
        opts.signal,
        noop,
        noop,
        async (_, check) => {
          runs++;
          if (recovered && check.script.includes("page.reload()"))
            return {
              ok: true,
              exit: 0,
              output: JSON.stringify({ [id]: { count: 2 } }),
            };
          return {
            ok: false,
            exit: 1,
            output:
              'page.waitForResponse: Timeout 10000ms exceeded while waiting for event "response"',
          };
        },
      );
      assert.equal(calls, 4);
      assert.equal(runs, 4);
      assert.equal(!!b.originalIssue, !recovered);
      assert.equal(b.originals?.[id], recovered ? '{"count":2}' : undefined);
    },
  );

test("preflight follows literal Node input through a Python forwarding wrapper and checks locator arguments", async (t) => {
  const { root, opts, prepare } = setup(t, 1);
  const task = (await prepare()).tasks[0];
  task.tools = ["python"];
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  const inspect = (script: string) =>
    scriptProblem(root, { runtime: "python", script }, task, opts.signal);
  const s = `import subprocess
def child(code):
    subprocess.run(["node","-e",code])
helpers = """
async function place(p,row,button){
  const a=await row.boundingBox(),b=await button.boundingBox();
}
async function open(){return browser.newPage()}
"""
def scenario(body):
    code=helpers+"(async()=>{const browser=await chromium.launch();"+body+"})();"
    child(code)
scenario("await place(row,button);")`;
  assert.match((await inspect(s))!, /place omits button.*boundingBox/);
  const fixed = s.replace("p,row,button", "row,button");
  assert.match((await inspect(fixed))!, /browser is out of scope/);
  const complete = fixed.replace("open()", "open(browser)");
  assert.equal(await inspect(complete), undefined);
  const overlap = complete.replace(
    "button.boundingBox();",
    "button.boundingBox();\nassert.ok(Math.max(a.y,b.y) < Math.min(a.y+a.height,b.y));",
  );
  assert.match((await inspect(overlap))!, /strict overlap.*b.y/);
  assert.equal(
    await inspect(overlap.replace("height,b.y", "height,b.y+b.height")),
    undefined,
  );
  assert.equal(await inspect(overlap.replace(" < ", " <= ")), undefined);
  assert.equal(
    await inspect(
      overlap
        .replace("assert.ok(", "assert.ok(!(")
        .replace("height,b.y));", "height,b.y)));"),
    ),
    undefined,
  );

  assert.equal(
    await inspect(
      complete
        .replace("row,button){", "row,button=row){")
        .replace("place(row,button);", "place(row);"),
    ),
    undefined,
  );
  assert.equal(
    await inspect(complete.replace("place(row,button);", "place(...args);")),
    undefined,
  );
  assert.equal(
    await inspect(
      s.replace("child(code)\nscenario", "child(dynamic(code))\nscenario"),
    ),
    undefined,
  );
});

test("preflight can repair a prepared FINAL while prerequisite review is pending but cannot execute it", async (t) => {
  const { s, p, x, opts, ask } = await localReviewFixture(t);
  const { packCases } = await import("./delivery/isolated.ts");
  const f = p.tasks.at(-1)!;
  f.tools = x.tools;
  f.permissions = x.permissions;
  f.approvedPermissions = x.approvedPermissions;
  f.suite = structuredClone(x.suite);
  f.acceptance!.procedure = { ...sampleProcedure };
  x.changes = ["fixture.js"];
  p.mode = "autonomous";
  let checked = 0,
    executed = 0;
  const ready = Promise.withResolvers<void>();
  await run(s, p, {
    ...opts,
    draftFinal: true,
    concurrency: 3,
    ask: async (role, c: any, signal) => {
      if (role === "verifier" && c.task.id === f.id) {
        if (c.draftOnly)
          return packCases({ runtime: "node", script: "const n=2;" }, [
            { id: "S1", body: "console.log(n;" },
          ]);
        assert.ok(c.preflight);
        assert.notEqual(x.stage, "done");
        checked++;
        ready.resolve();
        return {
          edits: [{ before: "console.log(n;", after: "console.log(n);" }],
        };
      }
      if (role === "verifier")
        return { runtime: "node", script: "console.log('other')" };
      if (role === "reviewer" && c.task.id === x.id)
        await Promise.race([
          ready.promise,
          new Promise((r) => setTimeout(r, 1500)),
        ]);
      return ask(role, c, signal);
    },
    verify: async (_, check) => {
      if (check.script.includes("console.log(n")) {
        assert.equal(x.stage, "done");
        assert.match(check.script, /console.log\(n\);/);
        executed++;
      }
      return pass();
    },
  });
  assert.equal(p.status, "complete", f.finding);
  assert.deepEqual([checked, executed], [1, 1]);
});

test("combined overflow preserves bounded failure hints without reusing any observations", async () => {
  const { isolatedRunner, packCases } = await import("./delivery/isolated.ts");
  const c = packCases(
    { runtime: "python", script: "# setup" },
    ["A", "B"].map((id) => ({ id, body: id + "()" })),
  );
  const run = isolatedRunner();
  let calls = 0;
  const execute = async () => {
    calls++;
    return calls === 2
      ? {
          ok: false,
          exit: 1,
          output: "trace\nError: stale view\n" + "x".repeat(36000),
        }
      : { ok: true, exit: 0, output: calls === 1 ? "y".repeat(36000) : "ok" };
  };
  const signal = new AbortController().signal;
  const result = await run(c, execute, signal, "key");
  assert.equal(result.ok, false);
  assert.equal(result.caseProofs, undefined);
  assert.match(result.output, /B failed .*Error: stale view/);
  assert.ok(result.output.length < 1000);
  assert.equal((await run(c, execute, signal, "key")).ok, true);
  assert.equal(calls, 4);
});

test("verification explains inferred input gates without attributing added or explicit paths", async (t) => {
  const { prepare } = setup(t, 2);
  const { tasks } = await prepare();
  const { bindVerification } = await import("./delivery/graph.ts");
  const [a, b] = tasks;
  a.writes = ["a.py"];
  b.writes = ["b.ts", "c.ts"];
  a.depends = b.depends = [];
  a.reads = ["b.ts"];
  b.reads = ["a.py"];
  a.verifyAfter = [];
  b.verifyAfter = [a.id];
  assert.deepEqual(bindVerification(tasks), [
    { task: a.id, writer: b.id, paths: ["b.ts"] },
  ]);
  assert.deepEqual(a.verifyAfter, [b.id]);
  assert.deepEqual(bindVerification(tasks), []);
});

test("browser hints distinguish page requests from a separate configured client", async () => {
  const { browserProblem } = await import("./delivery/browser-preflight.ts");
  const source =
    "async function flow(){ const client=await request.newContext({baseURL:site}); const p=await browser.newPage(); await p.goto(site); await p.request.get('/items'); }";
  const inspect = (s: string) => browserProblem([[1, s]]);
  assert.match(inspect(source) ?? "", /Potential relative request/);
  assert.match(
    inspect(source.replace("p.goto(site)", "login(p)")) ?? "",
    /Potential relative request/,
  );
  assert.equal(
    inspect(source.replace("p.request.get", "different.request.get")),
    undefined,
  );
  assert.equal(
    inspect(source.replace("newPage()", "newPage({baseURL:site})")),
    undefined,
  );
  assert.equal(
    inspect(source.replace("'/items'", "new URL('/items',site).href")),
    undefined,
  );
  assert.equal(
    browserProblem([[1, source]], [], [], undefined, false),
    undefined,
  );
});
test("multi-component final review keeps full sources for marginal reductions", async () => {
  const { finalReviewScope } = await import("./delivery/review-scope.ts");
  const check = (n: number) => ({
    runtime: "node" as const,
    script: "x".repeat(n),
  });
  const full = {
    supplement: check(10000),
    freshComponents: ["x".repeat(9000), "y".repeat(9000)],
  };
  const candidate = {
    supplement: check(7600),
    priorSourceReview: { confirmed: { a: "ok" } },
  };
  assert.equal(finalReviewScope(candidate, full, true), undefined);
  assert.equal(finalReviewScope(candidate, full, false), candidate);
  assert.equal(
    finalReviewScope(candidate, { ...full, freshComponents: [] }, true),
    candidate,
  );
  const compact = { ...candidate, supplement: check(1000) };
  assert.equal(finalReviewScope(compact, full, true), compact);
});

test("a skipped ASGI original retries only the declared in-process setup", async (t) => {
  const { root, prepare, assignments, opts } = setup(t, 1);
  writeFileSync(join(root, "record.py"), "def read(): return 42\n");
  Object.assign(assignments[0], {
    reads: ["record.py"],
    tools: ["python"],
    permissions: ["workspace-write"],
  });
  const p = await prepare();
  p.status = "running";
  p.mode = "autonomous";
  const x = p.tasks[0];
  x.approvedPermissions = ["workspace-write"];
  x.acceptance!.preserve[0].before = { action: "read record", expected: "42" };
  x.acceptance!.procedure = {
    ...sampleProcedure,
    setup: "In-process ASGI original",
  };
  const { captureBaselines, baselinePlan } =
    await import("./delivery/baseline.ts");
  for (const skip of [true, false]) {
    p.baseline = baselinePlan(root, [x], ["record.py"]);
    let attempts = 0;
    await captureBaselines(
      root,
      p,
      async (_role, job: any) => {
        attempts++;
        assert.match(job.task.acceptance.procedure.setup, /ASGI/);
        if (job.correction) assert.match(job.correction, /Session\(app\)/);
        return {
          runtime: "python",
          script: job.correction
            ? "from record import read\nassert read()==42\nprint(read())"
            : (skip ? "" : "print('measured')\n") +
              "raise RuntimeError('Cannot verify without a server')",
        };
      },
      opts.signal,
      noop,
      noop,
    );
    assert.equal(attempts, skip ? 2 : 1, p.baseline[x.id].evidence);
    assert.equal(p.baseline[x.id].status, skip ? "observed" : "failed check");
  }
});
test("missing baseline reports permit only additional measured comparisons", async (t) => {
  const { root, prepare, assignments, opts } = setup(t, 1);
  writeFileSync(join(root, "record.py"), "def read(): return 42\n");
  Object.assign(assignments[0], {
    reads: ["record.py"],
    tools: ["python"],
    permissions: ["workspace-write"],
  });
  const p = await prepare();
  p.status = "running";
  p.mode = "autonomous";
  const x = p.tasks[0];
  x.approvedPermissions = ["workspace-write"];
  x.acceptance!.preserve[0].before = { action: "read record", expected: "42" };
  x.acceptance!.procedure = {
    ...sampleProcedure,
    setup: "In-process ASGI original",
  };
  const { captureBaselines, baselinePlan } =
    await import("./delivery/baseline.ts");
  const base =
    "from deliberator_checks import compare\nfrom record import read\nn=read()\nassert n==42\nprint(n)";
  const good = base + "\ncompare('read', n, 42)";
  for (const candidate of [
    good,
    good.replace("assert n==42", "pass"),
    good.replace(", n,", ", 42,"),
    good.replace(", 42)", ", 43)"),
  ]) {
    p.baseline = baselinePlan(root, [x], ["record.py"]);
    let calls = 0;
    await captureBaselines(
      root,
      p,
      async (_role, job: any) => {
        calls++;
        if (job.correction)
          assert.match(job.correction, /no comparison records/);
        return { runtime: "python", script: job.correction ? candidate : base };
      },
      opts.signal,
      noop,
      noop,
    );
    assert.equal(calls, 2, p.baseline[x.id].evidence);
    assert.equal(
      p.baseline[x.id].status,
      candidate === good ? "observed" : "failed check",
      p.baseline[x.id].evidence,
    );
  }
});
test("original cookie handler errors identify the wrapper and exclude failed assertions", async () => {
  const { setupProblem } = await import("./delivery/runner-environment.ts");
  const check = {
    runtime: "python" as const,
    script: "client=urllib.request.build_opener(jar)",
  };
  const error =
    "TypeError: expected BaseHandler instance, got <class 'http.cookiejar.CookieJar'>";
  assert.match(setupProblem(check, error)!, /HTTPCookieProcessor/);
  assert.equal(setupProblem(check, "AssertionError " + error), undefined);
});
test("one final original locator timeout repair preserves the expected measurement", async (t) => {
  const { root, p, x, opts, collectOriginals, packCases, b, id, readiness } =
    await singleOriginalFixture(t);
  let calls = 0;
  await collectOriginals(
    root,
    p,
    new Map([[x, readiness]]),
    async (_, job: any) => {
      if (++calls === 4) {
        assert.match(job.preflight, /previously consumed fixtures/);
        return { edits: [{ before: "page.click()", after: "page.reload()" }] };
      }
      return packCases(
        { runtime: "node", script: "//" + "x".repeat(calls === 3 ? 2600 : 20) },
        [{ id, body: "page.getByRole('button'); page.click()" }],
        [id],
      );
    },
    opts.signal,
    noop,
    noop,
    async (_, check) =>
      check.script.includes("page.reload()")
        ? { ok: true, exit: 0, output: JSON.stringify({ [id]: { count: 2 } }) }
        : { ok: false, exit: 1, output: "getByRole('button') TimeoutError" },
  );
  assert.equal(calls, 4);
  assert.equal(b.originals?.[id], '{"count":2}');
});

test("missing standard library imports get one focused repair before running the original case", async (t) => {
  const { root, p, x, opts, collectOriginals, packCases, b, id, readiness } =
    await singleOriginalFixture(t);
  x.tools = ["python", "cmd:node"];
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  const inspect = (script: string) =>
    scriptProblem(root, { runtime: "python", script }, x, opts.signal);
  assert.match(
    (await inspect("shutil.which('abc')\njson.dumps([])"))!,
    /Line 1: missing standard library import for json, shutil/,
  );
  for (const script of [
    "import shutil\nshutil.which('python')",
    "def f(shutil): return shutil.which('abc')",
    "print('shutil.which()')",
    "from other import *\nshutil.which('abc')",
    "shutil = custom()\nshutil.which('abc')",
  ])
    assert.equal(await inspect(script), undefined);
  let calls = 0,
    runs = 0;
  await collectOriginals(
    root,
    p,
    new Map([[x, readiness]]),
    async (_, job: any) => {
      if (++calls === 4) {
        assert.match(
          job.preflight,
          /missing standard library import for shutil/,
        );
        assert.doesNotMatch(job.preflight, /active view/);
        return {
          edits: [
            {
              before: "shutil.which('python')",
              after: "import shutil\nshutil.which('python')",
            },
          ],
        };
      }
      return packCases(
        {
          runtime: "python",
          script: "#" + "x".repeat(calls === 3 ? 2600 : 20),
        },
        [{ id, body: "shutil.which('python')" }],
        [id],
      );
    },
    opts.signal,
    noop,
    noop,
    async (_, check) => {
      runs++;
      assert.match(check.script, /import shutil/);
      return {
        ok: true,
        exit: 0,
        output: JSON.stringify({ [id]: { count: 2 } }),
      };
    },
  );
  assert.deepEqual([calls, runs], [4, 1], b.originalIssue);
  assert.equal(b.originals?.[id], '{"count":2}');
});

test("original checks send only assigned setup recipes and preserve missing module names", async (t) => {
  const { x } = await singleOriginalFixture(t);
  const { originalSetups, originalCases } =
    await import("./delivery/original-checks.ts");
  const { setupProblem } = await import("./delivery/runner-environment.ts");
  x.tools = ["cmd:python3"];
  x.suite!.before = {
    runtime: "command",
    script: JSON.stringify([
      { argv: ["python3", "tools/run.py"], stdout: "ok" },
    ]),
  };
  Object.assign(x.acceptance!.procedure!, {
    setup: "Load tools/run.py via runpy.run_path",
    setupCalls: ["config"],
    timing: "after edits only",
  });
  const y = { ...x, id: "R-002" },
    z = { ...x, id: "R-003" };
  const recipes = originalSetups(
    [x, y, z],
    [...originalCases(x), ...originalCases(y)],
    [{ path: "tools/run.py", content: "def config(): pass" }],
  );
  assert.equal(recipes.length, 1);
  assert.deepEqual(recipes[0].owners, [x.id, y.id]);
  assert.match(recipes[0].runnerBindings!, /runpy.run_path/);
  assert.doesNotMatch(JSON.stringify(recipes), /after edits/);
  const problem = (name: string) =>
    setupProblem(
      {
        runtime: "python",
        script: "from deliberator_runner import configure\nconfigure(env)",
      },
      "ModuleNotFoundError: No module named '" + name + "'",
    );
  assert.match(
    problem("playwright.sync_api")!,
    /playwright.sync_api.*Node driver/,
  );
  assert.match(
    problem("project.core")!,
    /project.core.*already calls configure/,
  );
  assert.doesNotMatch(problem("secret_module")!, /secret_module/);
});

test("failed original assertions retain their expressions and need independent fixture proof", async (t) => {
  const { root, prepare, assignments, opts } = setup(t, 1);
  writeFileSync(
    join(root, "record.py"),
    "def read(actor): return actor == 'owner'\n",
  );
  Object.assign(assignments[0], {
    reads: ["record.py"],
    tools: ["python"],
    permissions: ["workspace-write"],
  });
  const p = await prepare();
  p.status = "running";
  p.mode = "autonomous";
  const x = p.tasks[0];
  x.approvedPermissions = ["workspace-write"];
  x.acceptance!.preserve[0].before = {
    action: "read as owner",
    expected: "access allowed",
  };
  const { captureBaselines, baselinePlan } =
    await import("./delivery/baseline.ts");
  const { originalAssertion } = await import("./delivery/baseline-recovery.ts");
  const bad = {
    runtime: "python" as const,
    script:
      "from record import read\nactor='other'\nassert read(actor)\nprint(read(actor))",
  };
  const fixed = bad.script.replace("other", "owner");
  assert.equal(
    originalAssertion(bad, {
      ok: false,
      exit: 1,
      output: 'File "record.py", line 3, in read\nAssertionError',
    }),
    undefined,
  );
  for (const mode of ["weaken", "product", "missing", "valid"]) {
    p.baseline = baselinePlan(root, [x], ["record.py"]);
    let reviews = 0;
    await captureBaselines(
      root,
      p,
      async (role, job: any) => {
        if (role === "reviewer") {
          reviews++;
          assert.equal(job.assertionFixture, true);
          assert.match(job.failure, /AssertionError/);
          return {
            verdict: mode === "product" ? "product" : "fixture-only",
            preserved: true,
            observed: true,
            path: "record.py",
            anchor: mode === "missing" ? "invented" : "def read(actor)",
            reason: "original used the wrong actor",
          };
        }
        if (!job.correction) return bad;
        assert.match(job.correction, /Line 3/);
        return {
          ...bad,
          script:
            mode === "weaken"
              ? fixed.replace("assert read(actor)", "assert True")
              : fixed,
        };
      },
      opts.signal,
      noop,
      noop,
    );
    const b = p.baseline[x.id];
    assert.equal(reviews, mode === "weaken" ? 0 : 1, b.evidence);
    assert.equal(
      b.status,
      mode === "valid" ? "observed" : "failed check",
      b.evidence,
    );
    if (mode !== "valid") assert.match(b.evidence!, /AssertionError/);
  }
});

test("shared locator timeout requires matching targets across all failures", async () => {
  const { sameLocatorTimeout } = await import("./delivery/original-checks.ts");
  const a =
    "waiting for getByRole('heading', { name: 'Example' }) TimeoutError";
  assert.ok(sameLocatorTimeout(["first " + a, "second " + a]));
  assert.ok(!sameLocatorTimeout([a, a.replace("Example", "Other")]));
  assert.ok(!sameLocatorTimeout([a, "AssertionError"]));
});
test("ASGI assertion diagnostics relay bounded status history without request or response data", async () => {
  const { pythonScript } = await import("./delivery/asgi.ts");
  const { originalAssertion } = await import("./delivery/baseline-recovery.ts");
  const { spawnSync } = await import("node:child_process");
  const script = `import asyncio
from deliberator_asgi import request
async def app(scope,receive,send):
 await send(dict(type="http.response.start",status=409))
 await send(dict(type="http.response.body",body=b"secret"))
for i in range(13):
 status,_,_=asyncio.run(request(app,"POST","/secret"))
assert status==200`;
  const run = (s: string) =>
    spawnSync("python3", ["-B", "-c", pythonScript(s)], { encoding: "utf8" });
  const result = run(script);
  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stderr, /secret/);
  const diagnostic = originalAssertion(
    { runtime: "python", script },
    { ok: false, exit: 1, output: result.stderr },
  );
  assert.equal(diagnostic?.correction.match(/POST 409/g)?.length, 12);
  const pass = run(script.replace("==200", "==409"));
  assert.equal(pass.status, 0);
  assert.equal(pass.stderr, "");
});
test("child diagnostics preserve failure without echoing commands or captured secrets", async () => {
  const { runnerEnvironment } =
    await import("./delivery/runner-environment.ts");
  const { spawnSync } = await import("node:child_process");
  const script = `import sys,subprocess
subprocess.run([sys.executable,"-c","import sys;sys.exit('secret TimeoutError at journey.mjs:4:16')"],capture_output=True,check=True)`;
  const run = (s: string) =>
    spawnSync(
      "python3",
      ["-B", "-c", runnerEnvironment({ runtime: "python", script: s }, s, [])],
      { encoding: "utf8" },
    );
  const fail = run(script);
  assert.equal(fail.status, 1);
  assert.match(
    fail.stderr,
    /launcher line 2 child exit 1 TimeoutError +child line 4:16/,
  );
  assert.doesNotMatch(fail.stderr, /secret/);
  const inline = run(`import subprocess
subprocess.run(["node","--input-type=module","-e","import assert from 'node:assert';\\nassert.equal(1,2,'secret fake.js:99:99')"],capture_output=True,check=True)`);
  assert.equal(inline.status, 1);
  assert.match(inline.stderr, /AssertionError +child line 2:[0-9]+/);
  assert.doesNotMatch(inline.stderr, /secret|99:99|eval/);
  const pass = run(
    script.replace(
      "sys.exit('secret TimeoutError at journey.mjs:4:16')",
      "sys.exit(0)",
    ),
  );
  assert.equal(pass.status, 0);
  assert.equal(pass.stderr, "");
});
test("a manual child exit check exposes the failed browser wait but leaves unrelated runtime failures alone", async () => {
  const { runnerEnvironment } =
    await import("./delivery/runner-environment.ts");
  const { spawnSync } = await import("node:child_process");
  const script = `import sys,subprocess
def launch():
 result=subprocess.run([sys.executable,"-c","import sys;sys.exit('secret TimeoutError waiting for getByRole at journey.mjs:4:16')"],capture_output=True)
 if result.returncode: raise RuntimeError("Browser child failed")
launch()`;
  const run = (s: string) =>
    spawnSync(
      "python3",
      ["-B", "-c", runnerEnvironment({ runtime: "python", script: s }, s, [])],
      { encoding: "utf8" },
    );
  const fail = run(script);
  assert.equal(fail.status, 1);
  assert.match(
    fail.stderr,
    /launcher line 4 child exit 1 TimeoutError getByRole child line 4:16/,
  );
  assert.doesNotMatch(fail.stderr, /secret/);
  const other = run(script.replace("TimeoutError", "unknown"));
  assert.match(other.stderr, /RuntimeError: Browser child failed/);
  assert.doesNotMatch(other.stderr, /Child failure at/);
});
test("local route hints separate mount points from declarations and skip sensitive or oversized maps", async () => {
  const { routeDeclarations } = await import("./delivery/asgi.ts");
  const content = `app.include_router(area,prefix="/v2")
@area.get("/things/{id}")
@area.post("/things/{id}/archive")
@area.get("/token")
# @area.get("/guess")`;
  assert.deepEqual(routeDeclarations([{ content }, { content }]), [
    "mount /v2",
    "GET /things/{id}",
    "POST /things/{id}/archive",
  ]);
  assert.equal(
    routeDeclarations([
      {
        content: Array.from(
          { length: 25 },
          (_, n) => '@area.get("/item' + n + '")',
        ).join("\n"),
      },
    ]),
    undefined,
  );
});
test("inline original assertions retain independent expression checks after a missing route", async () => {
  const { originalAssertion, assertionGuard } =
    await import("./delivery/baseline-recovery.ts");
  const { spawnSync } = await import("node:child_process");
  const script = 'status=get("/old"); assert status == 200';
  const failure = {
    ok: false,
    exit: 1,
    output:
      'Recent ASGI statuses: GET 404\n  File "<verification>", line 1, in check\nAssertionError',
  };
  const result = originalAssertion({ runtime: "python", script }, failure);
  assert.match(result?.correction ?? "", /mount prefix/);
  const judge = (after: string) =>
    spawnSync("python3", ["-B", "-c", assertionGuard(script, after).script])
      .status;
  assert.equal(judge(script.replace("/old", "/v2/things")), 0);
  assert.equal(judge(script.replace("200", "404")), 1);
  assert.equal(
    originalAssertion(
      { runtime: "python", script: "run(); assert False" },
      failure,
    ),
    undefined,
  );
});

for (const tail of [false, true])
  test(
    "read-only aggregate runs reviewed scripts afresh " +
      (tail ? "with a separate supplement" : "without regenerating them"),
    async (t) => {
      const { s, root, prepare, assignments, ask, opts } = setup(t, 3);
      assignments[0].tools = ["node"];
      assignments[1].tools = ["node", "cmd:node"];
      Object.assign(assignments[2], {
        writes: [],
        reads: ["R-001.js", "R-002.js"],
        tools: ["node", "cmd:node"],
      });
      const p = await prepare();
      p.status = "running";
      const [one, two, consumer] = p.tasks;
      consumer.depends = [one.id, two.id];
      for (const x of [one, two, consumer]) {
        x.permissions = ["workspace-write"];
        x.approvedPermissions = ["workspace-write"];
      }
      const suite = {
        isolated: true,
        check: {
          runtime: "command" as const,
          script: JSON.stringify([
            { argv: ["node", "R-001.js"], stdout: "result 1\n" },
          ]),
        },
      };
      two.suite = structuredClone(suite);
      consumer.suite = structuredClone(suite);
      two.acceptance!.procedure = {
        ...sampleProcedure,
        supplement: "check the second result",
      };
      const {
        selectReplays,
        standaloneOptions,
        validateProcedure,
        finalComponents,
      } = await import("./delivery/procedures.ts");
      const ids = [two.id, one.id];
      consumer.acceptance!.procedure = validateProcedure(
        { ...sampleProcedure, repeatCases: ids },
        consumer,
      );
      assert.deepEqual(standaloneOptions(p.tasks, consumer), [one.id, two.id]);
      const procedure = consumer.acceptance!.procedure!;
      const prior = procedure.supplement;
      procedure.supplement =
        "Execute the full " +
        two.id +
        " browser matrix afresh. Check the combined flow.";
      procedure.repeatCases = [one.id];
      assert.throws(() => selectReplays(p.tasks), /explicitly repeats.*R-002/);
      assert.deepEqual(procedure.repeatCases, [one.id]);
      for (const phrase of [
        "Repeat R-001's complete independent backend matrix",
        "Rerun R-001’s full CLI suite",
        "Run the entire R-001 API script",
        "Freshly execute the R-001 independent HTTP and storage matrix",
        "Check the UI. Separately rerun the R-001 ASGI matrix with fresh storage",
      ]) {
        procedure.repeatCases = [];
        procedure.supplement = phrase;
        assert.throws(
          () => selectReplays(p.tasks),
          /explicitly repeats.*R-001/,
        );
        assert.deepEqual(procedure.repeatCases, []);
      }
      const independent = {
        ...consumer,
        depends: [],
        permissions: [
          "workspace-write",
          "local-server",
        ] as typeof consumer.permissions,
      };
      procedure.setupCalls = ["start"];
      assert.throws(
        () => selectReplays([one, two, independent]),
        /without a dependency/,
      );
      assert.deepEqual(independent.depends, []);
      delete procedure.setupCalls;
      procedure.repeatCases = [one.id];
      procedure.supplement =
        "Do not repeat the full " +
        two.id +
        " suite. Check the " +
        two.id +
        " result after a separate interaction.";
      selectReplays(p.tasks);
      assert.deepEqual(procedure.replayScripts, [one.id]);
      procedure.repeatCases = ids;
      procedure.supplement = tail ? prior : "";
      delete procedure.replayScripts;
      validateProcedure(procedure, consumer);
      if (!tail) {
        assert.throws(
          () =>
            validateProcedure(
              { ...procedure, setupCalls: ["build"] },
              consumer,
            ),
          /required helper/,
        );
        assert.throws(
          () =>
            validateProcedure(procedure, {
              ...consumer,
              writes: ["client.ts"],
            }),
          /read-only/,
        );
      }
      selectReplays(p.tasks);
      assert.deepEqual(consumer.acceptance!.procedure.replayScripts, ids);
      two.acceptance!.procedure.supplement = "";
      assert.throws(() => selectReplays(p.tasks), /compatible independent/);
      two.acceptance!.procedure.supplement = "check the second result";
      two.suite.check.script = suite.check.script.replace(
        "result 1",
        "result 2",
      );
      assert.throws(() => selectReplays(p.tasks), /compatible independent/);
      two.suite.check.script = suite.check.script;
      selectReplays(p.tasks);
      const executed: string[] = [];
      let reviewed = false;
      await run(s, p, {
        ...opts,
        verify: async (_, c) => {
          if (c.runtime === "command") return pass();
          const id = c.script.match(/probe-(R-\d+)/)?.[1];
          if (!id) return pass();
          executed.push(id);
          return {
            ok: true,
            exit: 0,
            output: id + "-run-" + executed.filter((i) => i === id).length,
          };
        },
        ask: async (role, c: any, signal) => {
          const response = await ask(role, c, signal);
          if (
            role === "verifier" &&
            [one.id, two.id, consumer.id].includes(c.task.id)
          ) {
            if (c.task.id === consumer.id)
              assert.ok(tail, "unnecessary supplemental draft");
            response.script = "console.log('probe-" + c.task.id + "')";
            if (c.task.id === consumer.id)
              assert.deepEqual(c.prerequisiteReview.freshScript, ids);
          }
          if (role === "reviewer" && c.task.id === consumer.id) {
            assert.deepEqual(
              c.freshComponents.map((x: any) => x.id),
              ids,
            );
            assert.match(c.observation.output, /R-002-run-2/);
            assert.match(c.observation.output, /R-001-run-2/);
            reviewed = true;
          }
          return response;
        },
      });
      assert.equal(p.status, "complete", JSON.stringify(p.events.slice(-8)));
      assert.ok(reviewed);
      assert.deepEqual(
        executed.slice(tail ? -3 : -2),
        tail ? [...ids, consumer.id] : ids,
      );
      assert.equal(finalComponents(root, p, consumer).length, 2);
      two.supplement!.script += " ";
      assert.equal(finalComponents(root, p, consumer).length, 0);
    },
  );
test("browser scope catches a measurement escaping the try block", async () => {
  const { scopeProblem } = await import("./delivery/script-scope.ts");
  const script =
    "async function check(){try{const seen=await read();assert.ok(seen)}finally{await cleanup()}\nconsole.log({reading:seen})}";
  assert.match(
    scopeProblem(script, (n) => n) ?? "",
    /Line 2: seen is out of scope after the try block on line 1/,
  );
  assert.equal(
    scopeProblem(
      script.replace("try{const seen", "let seen;try{seen"),
      (n) => n,
    ),
    undefined,
  );
});
test("early final coverage additions cannot replace setup, rebind or edit another case", async () => {
  const { extendDraft } = await import("./delivery/draft-coverage.ts");
  const { packCases } = await import("./delivery/isolated.ts");
  const { profile } = await import("./routing.ts");
  const check = packCases(
    {
      runtime: "node",
      script: "const start = 1;",
      bindings: { checkpoint1: "case:S1", checkpoint2: "case:S2" },
    },
    [
      { id: "S1", body: "const a = read();\nassert(a);\nclose();" },
      { id: "S2", body: "other();\nclose();" },
    ],
  );
  const keys = ["checkpoint1", "checkpoint2"];
  const edit = {
    key: keys[0],
    after: "assert(a);",
    lines: "assert(a.enabled);",
  };
  const improved = extendDraft(check, keys, [edit]);
  assert.equal(
    improved.script,
    check.script.replace("assert(a);", "assert(a);\nassert(a.enabled);"),
  );
  assert.deepEqual(improved.bindings, check.bindings);
  for (const bad of [
    { after: "other();" },
    { after: "const start = 1;" },
    { key: "extra" },
    { lines: "// __DELIBERATOR_CASE__ S3" },
    { lines: "x".repeat(6100) },
  ])
    assert.equal(extendDraft(check, keys, [{ ...edit, ...bad }]), check);
  assert.equal(extendDraft(check, keys, [edit, edit]), check);
  assert.equal(profile("draftCoverage", "{}").model, "gpt-6-luna");
});
test("original parser repair uses reduced line numbers and never executes broken code", async (t) => {
  const { root, p, x, opts, collectOriginals, packCases, b, id, readiness } =
    await singleOriginalFixture(t);
  const { originalLocations } = await import("./delivery/original-checks.ts");
  const template = packCases({ runtime: "node", script: "// setup" }, [
    { id: "A", body: "a();\na();" },
    { id: "B", body: "b();" },
  ]);
  assert.equal(
    originalLocations("A Error: Line 1: x · B Error: Line 2: y", template),
    "A Error: Line 1: x · B Error: Line 6: y",
  );
  let calls = 0,
    runs = 0;
  await collectOriginals(
    root,
    p,
    new Map([[x, readiness]]),
    async (_, job: any) => {
      if (++calls === 4) {
        assert.match(job.preflight, /Line 3: SyntaxError:.*parser error/);
        return { edits: [{ before: "measure());", after: "measure();" }] };
      }
      return packCases({ runtime: "node", script: "// setup" }, [
        { id, body: "measure());" },
      ]);
    },
    opts.signal,
    noop,
    noop,
    async (_, check) => {
      runs++;
      assert.equal(check.script, "// setup\nmeasure();");
      return {
        ok: true,
        exit: 0,
        output: JSON.stringify({ [id]: { count: 2 } }),
      };
    },
  );
  assert.equal(calls, 4);
  assert.equal(runs, 1);
  assert.equal(b.originals?.[id], '{"count":2}');
});
test("early coverage targets independently replayed owner scripts and skips repairs", async () => {
  const { draftCoverageKeys } = await import("./delivery/agents.ts");
  const job = {
    task: { origin: "planned", standaloneReplay: true, acceptance: {} },
    requiredChecks: ["change", "edge1", "edge2", "supplement"],
    supplementFor: {},
  };
  const check = {
    runtime: "python" as const,
    caseIds: ["S1", "S2"],
    bindings: { change: "case:S1" },
    script: "pass",
  };
  assert.deepEqual(draftCoverageKeys(job, check), job.requiredChecks);
  const dense = {
    ...job,
    task: { ...job.task, standaloneReplay: false },
    requiredChecks: [
      ...job.requiredChecks,
      "edge3",
      "edge4",
      "preserve1",
      "sharedCheck",
    ],
  };
  const matrix = { ...check, caseIds: ["S1", "S2", "S3", "S4"] };
  assert.deepEqual(draftCoverageKeys(dense, matrix), dense.requiredChecks);
  assert.equal(
    draftCoverageKeys({ ...dense, repairTemplate: matrix }, matrix),
    undefined,
  );
  assert.equal(
    draftCoverageKeys(
      { ...dense, requiredChecks: dense.requiredChecks.slice(0, -1) },
      matrix,
    ),
    undefined,
  );
  assert.equal(draftCoverageKeys(dense, check), undefined);
  assert.equal(
    draftCoverageKeys({ ...job, repairTemplate: check }, check),
    undefined,
  );
  assert.equal(
    draftCoverageKeys(
      { ...job, task: { ...job.task, standaloneReplay: false } },
      check,
    ),
    undefined,
  );
  assert.equal(
    draftCoverageKeys(
      { ...job, task: { ...job.task, verificationIssue: "coverage" } },
      check,
    ),
    undefined,
  );
  assert.equal(
    draftCoverageKeys(job, { ...check, caseIds: ["S1"] }),
    undefined,
  );
});
test("protected case boundaries outrank a misleading repair hint", async () => {
  const { repairLines } = await import("./delivery/repair-lines.ts");
  const script =
    "start()\n# __DELIBERATOR_CASE__ S1\nready()\n# __DELIBERATOR_CASE__ S2\ncheck()\n# __DELIBERATOR_CASE__ S3\nverify()";
  const lines = repairLines(script, "Compare against S1 Line 3", false, ["S1"]);
  assert.equal(lines.packet.partial, true);
  assert.match(lines.packet.numberedScript, /1\|start\(\)/);
  assert.match(lines.packet.numberedScript, /5\|check\(\)/);
  assert.match(lines.packet.numberedScript, /7\|verify\(\)/);
  assert.doesNotMatch(lines.packet.numberedScript, /ready/);
  assert.deepEqual(lines.packet.suggestedLines, []);
  assert.equal(
    lines.proposal([{ first: 3, last: 3, replacement: "bad()" }]).edits.length,
    0,
  );
  assert.equal(
    lines.proposal([{ first: 7, last: 7, replacement: "inspect()" }]).edits[0]
      .after,
    script.replace("verify()", "inspect()"),
  );
});
test("request gate repairs retain timing semantics and flag invalid release modes before execution", async (t) => {
  const { root, x, opts } = await localReviewFixture(t);
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  const { interceptionGuide } = await import("./delivery/agents.ts");
  const script =
    "from deliberator_runner import playwright_routes\njs='''const g=await armRequest(page,'POST','/update');await g.release(\"response\");'''";
  assert.match(
    interceptionGuide({ repairTemplate: { script } }),
    /committed while UI remains busy/,
  );
  const check = (s: string) =>
    scriptProblem(root, { runtime: "python", script: s }, x, opts.signal);
  assert.match((await check(script))!, /Line 2: armRequest selects/);
  assert.equal(
    await check(script.replace('release("response")', "release()")),
    undefined,
  );
});

test("approved standalone setup stays on its script path without a second tool selection", async (t) => {
  const { s, p, x, opts, ask } = await localReviewFixture(t);
  delete x.suite;
  x.stage = "analyze";
  x.acceptance!.procedure = {
    ...sampleProcedure,
    supplement: "",
    setupCalls: ["openView"],
  };
  const roles: string[] = [];
  const stop = new AbortController();
  await run(s, p, {
    ...opts,
    signal: stop.signal,
    ask: async (role, c: any, signal) => {
      if (c.task?.id === x.id) {
        roles.push(role);
        stop.abort();
        throw new Error("stop at handoff");
      }
      return ask(role, c, signal);
    },
  }).catch((e) => {
    if (!stop.signal.aborted) throw e;
  });
  assert.deepEqual(roles, ["verifier"]);
  assert.deepEqual(x.tools, ["cmd:node"]);
});

test("only isolated or completed local services on other tasks allow parallel final drafting", async (t) => {
  const { p, x } = await localReviewFixture(t);
  const { draftCandidate } = await import("./delivery/final-draft.ts");
  const f = p.tasks.at(-1)!;
  Object.assign(f, {
    tools: x.tools,
    permissions: x.permissions,
    approvedPermissions: x.approvedPermissions,
    suite: structuredClone(x.suite),
  });
  f.acceptance!.procedure = { ...sampleProcedure };
  x.changes = ["fixture.js"];
  p.mode = "autonomous";
  const local = {
    name: "store",
    remote: false,
    optional: false,
    credentials: [],
    settings: [],
  };
  x.services = [local];
  assert.equal(draftCandidate(p), f);
  for (const update of [
    { remote: true },
    { credentials: ["SECRET"] },
    { settings: ["HOST"] },
  ]) {
    x.services = [{ ...local, ...update }];
    assert.equal(draftCandidate(p), undefined);
  }
  x.services = [local];
  x.suite!.isolated = false;
  assert.equal(draftCandidate(p), undefined);
  x.suite!.isolated = true;
  const y = {
    ...x,
    id: "other",
    stage: "done" as const,
    tools: ["python"],
    suite: undefined,
    readiness: {
      ...x.readiness!,
      missing: [],
      access: { ...x.readiness?.access!, authorized: true },
    },
  };
  p.tasks.push(y);
  f.depends.push(y.id);
  assert.equal(draftCandidate(p), f);
  y.services = [{ ...local, credentials: ["SECRET"] }];
  assert.equal(draftCandidate(p), undefined);
  y.services = [local];
  f.services = [local];
  assert.equal(draftCandidate(p), undefined);
});

test("supplement repairs follow explicit observation cases instead of the umbrella binding", async () => {
  const { correctionCases } = await import("./delivery/case-layout.ts");
  const check = {
    runtime: "python" as const,
    script: "",
    caseIds: ["S1", "S2", "S3", "S4", "S5", "S6", "S7"],
    bindings: { supplement: "case:S7", edge1: "case:S5" },
  };
  const { reviewedGaps } = await import("./delivery/case-layout.ts");
  const rows = reviewedGaps(
    ["edge1", "supplement"],
    [
      { key: "supplement", observe: "capture error", editCases: ["S3", "S4"] },
      { key: "supplement", observe: "read state", editCases: ["S6"] },
      { key: "edge1", observe: "check previous result", editCases: ["S1"] },
      { key: "unknown", observe: "ignore" },
    ],
    check.caseIds,
    (s) => s,
  );
  assert.equal(rows.length, 3);
  assert.deepEqual(correctionCases(check, rows), ["S5", "S3", "S4", "S6"]);
  const change = reviewedGaps(
    ["change"],
    [
      {
        key: "change",
        observe: "isolate both environments",
        editCases: ["S3"],
      },
      { key: "change", observe: "restore timing", editCases: ["S2"] },
    ],
    check.caseIds,
    (s) => s,
  );
  assert.deepEqual(
    correctionCases({ ...check, bindings: { change: "case:S1" } }, change),
    ["S3", "S2"],
  );
  assert.deepEqual(
    correctionCases(check, rows, "controls S3, original S4 and S6"),
    ["S5", "S3", "S4", "S6"],
  );
  const invalid = reviewedGaps(
    ["supplement"],
    [{ key: "supplement", observe: "keep S1", editCases: ["S1", "S31"] }],
    check.caseIds,
    (s) => s,
  );
  assert.deepEqual(correctionCases(check, invalid, "preserve S1"), ["S7"]);
});

test("guard directs fresh local server repeats without permitting duplicate configuration", async () => {
  const { guardRepair } = await import("./delivery/verification-contract.ts");
  const before = {
    runtime: "python" as const,
    script:
      "with local_server(config,start,build) as (env,url):\n    check(url)",
  };
  assert.throws(
    () =>
      guardRepair(before, {
        ...before,
        script: before.script + "\n" + before.script,
      }),
    /OUTSIDE the existing with local_server/,
  );
  guardRepair(before, {
    ...before,
    script:
      "for scenario in scenarios:\n    " +
      before.script.replace("\n", "\n    "),
  });
});

test("failed replacement retries the entire unchanged edit once before escalation", async (t) => {
  const { s, root, prepare, opts, ask } = setup(t, 1);
  const name = "R-001.js",
    path = join(root, name);
  writeFileSync(path, "abc abc");
  const p = await prepare();
  p.status = "running";
  let edits = 0;
  await run(s, p, {
    ...opts,
    verify: pass,
    ask: async (role, c: any, signal) => {
      if (role === "implementer") {
        edits++;
        if (edits === 1)
          return {
            status: "edited",
            edits: [
              { path: name, before: "abc abc", after: "xyz xyz" },
              { path: name, before: "xyz", after: "changed" },
            ],
          };
        assert.match(c.previousBlocker, /replacement 2.*ambiguous/);
        assert.equal(readFileSync(path, "utf8"), "abc abc");
        assert.equal(c.sources[0].content, "abc abc");
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(edits, 2);
  assert.equal(p.status, "complete");
});

test("preflight catches cross-process calls to sibling-only Python helpers", async (t) => {
  const { root, p, x, opts } = await localReviewFixture(t);
  x.tools = ["python"];
  const { packCases } = await import("./delivery/isolated.ts");
  const { preflight } = await import("./delivery/check-preflight.ts");
  const fn = "def measure(mode): return mode";
  const check = (shared: boolean) =>
    preflight(
      root,
      x,
      packCases({ runtime: "python", script: shared ? fn : "# setup" }, [
        { id: "S1", body: (shared ? "" : fn + "\n") + "print(measure(False))" },
        { id: "S2", body: "print(measure(True))" },
      ]),
      opts.signal,
      async (_, c: any) => {
        assert.match(
          c.preflight,
          /Case S2: Line \d+: measure is defined only in another isolated case/,
        );
        throw Error("scope gap");
      },
      p,
    );
  await assert.rejects(check(false), /scope gap/);
  await check(true);
});

test("reviewed FINAL order runs each intact case in sequence with its original links", async () => {
  const { packCases, orderedFinal, isolatedRunner } =
    await import("./delivery/isolated.ts");
  const c = packCases(
    { runtime: "python", script: "pass", bindings: { change: "case:S1" } },
    [
      { id: "S1", body: "print(1)" },
      { id: "S2", body: "# @after-others\nprint(2)" },
    ],
  );
  for (const bad of [[], ["S1"], ["S2", "S2"], ["S1", "S3"]])
    assert.equal(orderedFinal(c, bad), undefined);
  const order = ["S2", "S1"];
  const sorted = orderedFinal(c, order)!;
  assert.deepEqual(sorted.bindings, c.bindings);
  assert.deepEqual(orderedFinal(sorted, order), sorted);
  const log: string[] = [];
  const run = isolatedRunner();
  for (let i = 0; i < 2; i++) {
    const o = await run(
      sorted,
      async (part) => {
        log.push(part.script);
        return pass();
      },
      new AbortController().signal,
      undefined,
      3,
    );
    assert.ok(o.ok);
  }
  const expected = [2, 1].map((n) => "pass\n# @after-others\nprint(" + n + ")");
  assert.deepEqual(log, [...expected, ...expected]);
});

test("an order-only FINAL rejection runs the reviewed permutation without asking for code edits", async (t) => {
  const { s, p, x, f, opts, ask } = await replayFixture(t);
  const { packCases } = await import("./delivery/isolated.ts");
  const seen: string[] = [];
  let drafts = 0,
    reviews = 0;
  await run(s, p, {
    ...opts,
    verify: async (_, c) => {
      if (c.runtime === "command")
        return { ...(await pass()), output: "normal" };
      const value = c.script.includes("source")
        ? "source"
        : c.script.includes("alpha")
          ? "alpha"
          : "beta";
      seen.push(value);
      return { ...(await pass()), output: value, comparisonsChecked: 1 };
    },
    ask: async (role, c: any, signal) => {
      if (role === "verifier") {
        if (c.task.id === x.id)
          return {
            runtime: "node",
            script: "console.log('source')",
            permissions: [],
          };
        drafts++;
        return packCases(
          {
            runtime: "node",
            script: "const compare=globalThis.deliberatorChecks.compare",
            permissions: [],
          },
          ["alpha", "beta"].map((id, i) => ({
            id: "S" + (i + 1),
            body: "compare('" + id + "',1,1)",
          })),
        );
      }
      if (role === "reviewer" && c.task.id === f.id && !reviews++)
        return {
          approved: false,
          reason: "order mismatch",
          correction: "run S2 then S1",
          failure: "evidence",
          serialCases: ["S2", "S1"],
          orderOnly: true,
          expandOnRejection: [],
          missingChecks: [{ key: "change", observe: "S2 before S1" }],
          direction: {
            category: "coverage",
            target: "case order",
            why: "wrong order",
            fix: "S2 before S1",
            expected: "beta first",
            observed: "alpha first",
            preserve: "both checks",
            confirm: "fresh order",
          },
        };
      const answer = await ask(role, c, signal);
      if (role === "reviewer" && c.task.id === f.id)
        answer.coverage.push(...f.acceptance!.linkedCases!.map(() => "real"));
      return answer;
    },
  });
  assert.equal(p.status, "complete", f.finding);
  assert.deepEqual([drafts, reviews], [1, 2]);
  assert.deepEqual(seen, [
    "source",
    "source",
    "alpha",
    "beta",
    "source",
    "beta",
    "alpha",
  ]);
});

test("setup placeholders and partial tokens cannot become permanent evidence locations", async () => {
  const { locationLines, missingBindings, resolveLocations } =
    await import("./delivery/verification-contract.ts");
  const token = "__DELIBERATOR_SETUP_abc123__";
  const { packCases } = await import("./delivery/isolated.ts");
  const check = packCases({ runtime: "node", script: token }, [
    { id: "S1", body: "assert.ok(measured)" },
  ]);
  assert.deepEqual(
    locationLines(check).map((row) => row.fragment),
    ["assert.ok(measured)"],
  );
  for (const value of [token, "abc123", "line:1"]) {
    const c = { ...check, bindings: { supplement: value } };
    assert.deepEqual(
      missingBindings(["supplement"], {
        ...c,
        bindings: resolveLocations(c, ["supplement"]),
      }),
      ["supplement"],
    );
  }
  assert.deepEqual(
    missingBindings(["supplement"], {
      ...check,
      bindings: { supplement: "case:S1" },
    }),
    [],
  );
});

test("script preflight catches a verification assertion reading the wrong returned field", async () => {
  const { scopeProblem } = await import("./delivery/script-scope.ts");
  const source =
    "async function load(){const body=await read();return {status:200,body}}\nconst item=await load();check('value',item.id,1)";
  const inspect = (s: string) => scopeProblem(s, (n) => n);
  assert.match(
    inspect(source) ?? "",
    /Line 2: load returns fields status, body, not id/,
  );
  assert.equal(inspect(source.replace("item.id", "item.body.id")), undefined);
  assert.equal(inspect(source.replace("status:200", "...extra")), undefined);
  assert.equal(
    inspect(source.replace("const body", "if(flag)return {id:2};const body")),
    undefined,
  );
});

test("preflight resolves one literal helper extension before an isolated browser invocation", async (t) => {
  const { root, opts, prepare } = setup(t, 1);
  const task = (await prepare()).tasks[0];
  task.tools = ["python"];
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  const inspect = (script: string) =>
    scriptProblem(root, { runtime: "python", script }, task, opts.signal);
  const source = `import subprocess
from deliberator_runner import playwright_routes
helpers="const setup=1;"
def child(code):
    program=helpers+code
    subprocess.run(["node","-e",program])
def emit(code):
    child(code)
helpers=playwright_routes+helpers+"const fresh=2;"
emit("if (true) {")`;
  assert.match((await inspect(source))!, /Unexpected end|syntax/i);
  assert.equal(await inspect(source.replace("true) {", "true) {}")), undefined);
  assert.equal(
    await inspect(source.replace("+helpers+", "+dynamic(helpers)+")),
    undefined,
  );
});

test("oversized standalone observations get one local repair and require full fresh review", async (t) => {
  const { s, p, x, opts, ask } = await localReviewFixture(t);
  delete x.suite;
  x.tools = ["node"];
  delete x.acceptance!.procedure;
  let runs = 0,
    repairs = 0,
    reviews = 0;
  await run(s, p, {
    ...opts,
    verify: async (_, c) => {
      if (c.script.includes("report")) {
        runs++;
        if (runs === 1)
          return {
            ok: false,
            exit: 1,
            output: "clipped",
            captureExceeded: true,
          };
        assert.match(c.script, /small/);
      }
      return pass();
    },
    ask: async (role, c: any, signal) => {
      if (c.task?.id === x.id) {
        if (role === "verifier") {
          if (!c.preflight)
            return { runtime: "node", script: "console.log('report large')" };
          assert.match(c.preflight, /64 KiB/);
          repairs++;
          return { edits: [{ before: "report large", after: "report small" }] };
        }
        if (role === "reviewer") {
          reviews++;
          assert.equal(runs, 2);
          assert.ok(c.observation.ok);
        }
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(p.status, "complete", x.finding);
  assert.deepEqual([runs, repairs, reviews], [2, 1, 1]);
});

test("preflight rejects unbound runner callbacks before replaying approved components", async (t) => {
  const { root, opts, prepare } = setup(t, 1);
  const task = (await prepare()).tasks[0];
  task.tools = ["python"];
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  const inspect = (script: string) =>
    scriptProblem(root, { runtime: "python", script }, task, opts.signal, [
      "config",
    ]);
  const callback = "f=lambda folder,config=config: config(folder)";
  assert.match((await inspect(callback))!, /Unbound runner helpers: config/);
  assert.equal(await inspect("config=runner.config\n" + callback), undefined);
  assert.equal(
    await inspect("from runner import config\n" + callback),
    undefined,
  );
  assert.equal(await inspect("def outer(config):\n    " + callback), undefined);
});
test("ASGI fault capture requires a complete server error and still raises", async () => {
  const { pythonScript } = await import("./delivery/asgi.ts");
  const { spawnSync } = await import("node:child_process");
  const script = `import asyncio
from deliberator_asgi import Session,request
class Fault(Exception): pass
fault=Fault("induced")
async def app(scope,receive,send):
 await send(dict(type="http.response.start",status=status))
 await send(dict(type="http.response.body",body=b"failed",more_body=partial))
 raise fault
for status,partial in [(500,False),(500,True),(200,False)]:
 for client in (Session(app).request,lambda *a,**kw:request(app,*a,**kw)):
  out=[]
  try: asyncio.run(client("POST","/",fault_response=out))
  except Fault as e: assert e is fault
  else: raise AssertionError("exception swallowed")
  assert out==([(500,[],b"failed")] if status==500 and not partial else [])
  if out:
   try: asyncio.run(client("POST","/",fault_response=out))
   except ValueError: pass
   else: raise AssertionError("stale response accepted")`;
  const result = spawnSync("python3", ["-B", "-c", pythonScript(script)], {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
});
test("coverage proposals fail together only within their bound scenario", async () => {
  const { extendIndependentCases } =
    await import("./delivery/draft-coverage.ts");
  const { packCases } = await import("./delivery/isolated.ts");
  const check = packCases(
    {
      runtime: "node",
      script: "setup();",
      bindings: { a: "case:A", b: "case:B", c: "case:C" },
    },
    ["A", "B", "C"].map((id) => ({ id, body: id + "();\nclose();" })),
  );
  const keys = ["a", "b", "c"];
  const proposals = keys.map((key) => ({
    key,
    afterLine: check.script.split("\n").indexOf(key.toUpperCase() + "();") + 1,
    lines: "assert(" + key + ");",
  }));
  const result = extendIndependentCases(check, keys, [
    ...proposals,
    { ...proposals[0], key: "b" },
  ]);
  assert.equal(
    result.script,
    check.script
      .replace("A();", "A();\nassert(a);")
      .replace("C();", "C();\nassert(c);"),
  );
  assert.deepEqual(result.bindings, check.bindings);
  assert.equal(
    extendIndependentCases(check, keys, [{ ...proposals[0], afterLine: 1 }]),
    check,
  );
});
test("early final retry requires eligible work and only retries missing links once", async () => {
  const { prepareFinal } = await import("./delivery/final-draft.ts");
  const missing = new Error(
    "Missing or invalid verification locations: change, checkpoint2",
  );
  for (const [error, eligible, calls] of [
    [missing, true, 2],
    [missing, false, 1],
    [new Error("permission denied"), true, 1],
  ] as const) {
    let count = 0;
    await assert.rejects(
      prepareFinal(
        async (keys) => {
          count++;
          if (count === 2) assert.deepEqual(keys, ["change", "checkpoint2"]);
          throw error;
        },
        () => eligible,
        () => {},
      ),
      error,
    );
    assert.equal(count, calls);
  }
});
test("only FINAL preservation can reference a scheduled linked preservation owner", async () => {
  const { missingBindings, replayReferences } =
    await import("./delivery/verification-contract.ts");
  const example = { action: "Open", expected: "Ready", needsSupplement: true };
  const acceptance = {
    id: "FINAL",
    change: example,
    preserve: [example],
    procedure: { ...sampleProcedure, replayScripts: ["R-003", "R-002"] },
    linkedCases: [
      { ...example, source: "R-003.preserve1" },
      { ...example, source: "R-001.preserve1" },
      { ...example, source: "R-002.change" },
    ],
  };
  const check = {
    runtime: "python" as const,
    script: "run()",
    bindings: { preserve1: "replay:R-003" },
  };
  const { reviewedReplay } = await import("./delivery/repair-capability.ts");
  const base = {
    ...check,
    caseIds: ["S1"],
    bindings: { preserve1: "case:S1" },
  };
  const link = (fix: string, ids = ["R-003"], key = "checkpoint1") =>
    reviewedReplay(
      base,
      { keys: ["preserve1"], only: false },
      fix,
      ids.map((id) => ({ id })),
      undefined,
      acceptance,
      [{ key, observe: "add evidence" }],
    );
  const fix =
    "Keep other checks. Rebind preserve1 to replay:R-003. Rerun FINAL.";
  assert.deepEqual(link(fix)?.bindings, check.bindings);
  assert.deepEqual(
    link("Replace preserve1: case:S1 with preserve1: replay:R-003.")?.bindings,
    check.bindings,
  );
  assert.equal(
    link("Replace preserve1: case:S2 with preserve1: replay:R-003."),
    undefined,
  );
  const { bindingRequest, repairCapability } =
    await import("./delivery/repair-capability.ts");
  const ticket = bindingRequest(base, ["preserve1"], true, [], "R-003")!;
  const restored = repairCapability(
    {
      observation: { ok: true, exit: 0, output: "observed" },
      diagnosis: "incorrect link",
      bindingRepair: ticket,
    } as Parameters<typeof repairCapability>[0],
    base,
  )!;
  assert.deepEqual(
    reviewedReplay(
      base,
      restored,
      undefined,
      [{ id: "R-003" }],
      undefined,
      acceptance,
      [],
    )?.bindings,
    check.bindings,
  );
  assert.equal(
    reviewedReplay(base, restored, undefined, [], undefined, acceptance, []),
    undefined,
  );
  assert.throws(() => bindingRequest(base, ["preserve1"], true, [], "case:S1"));
  assert.throws(() =>
    bindingRequest(
      { ...base, bindings: { change: "case:S1" } },
      ["change"],
      true,
      [],
      "R-003",
    ),
  );
  assert.equal(base.bindings.preserve1, "case:S1");
  assert.equal(link(fix, []), undefined);
  assert.equal(link(fix, undefined, "preserve1"), undefined);
  assert.equal(link("Never rebind preserve1 to replay:R-003."), undefined);
  assert.equal(link(fix + " Or replay:R-002."), undefined);
  assert.throws(
    () => link(fix.replace("R-003", "R-002"), ["R-002"]),
    /invalid verification/,
  );
  assert.deepEqual(replayReferences(check), ["R-003"]);
  assert.deepEqual(
    missingBindings(["preserve1"], check, undefined, acceptance),
    [],
  );
  assert.deepEqual(
    missingBindings(["preserve1"], check, undefined, {
      ...acceptance,
      id: "R-004",
    }),
    ["preserve1"],
  );
  for (const [key, value] of [
    ["change", "replay:R-003"],
    ["checkpoint1", "replay:R-003"],
    ["preserve2", "replay:R-003"],
    ["preserve1", "replay:R-001"],
    ["preserve1", "replay:R-002"],
    ["preserve1", "replay:"],
  ]) {
    assert.deepEqual(
      missingBindings(
        [key],
        { ...check, bindings: { [key]: value } },
        undefined,
        acceptance,
      ),
      [key],
    );
  }
});
test("a checkpoint correction can target all reviewed variants including its bound case", async () => {
  const { reviewedGaps, correctionCases } =
    await import("./delivery/case-layout.ts");
  const check = {
    runtime: "node" as const,
    script: "",
    caseIds: ["S1", "S2", "S3"],
    bindings: { checkpoint3: "case:S2" },
  };
  const targets = (editCases: string[]) =>
    correctionCases(
      check,
      reviewedGaps(
        ["checkpoint3"],
        [
          {
            key: "checkpoint3",
            observe: "Check both variants. S3 is context only.",
            editCases,
          },
        ],
        check.caseIds,
        (s) => s,
      ),
    );
  assert.deepEqual(targets(["S1", "S2"]), ["S1", "S2"]);
  for (const ids of [[], ["S1"], ["S2", "unknown"]])
    assert.deepEqual(targets(ids), ["S2"]);
});
test("response gates reject synthetic releases only for the same fixed binding", async () => {
  const { scopeProblem } = await import("./delivery/script-scope.ts");
  const script =
    "const held=shouldHold?await armRequest(page,'GET','/items','response'):null;\nif(held)await held.release({status:503});";
  const check = (s: string) => scopeProblem(s, (n) => n, true);
  assert.match(check(script)!, /Line 2: armRequest in response mode/);
  assert.equal(check(script.replace("'response'", "'before'")), undefined);
  assert.equal(check(script.replace("{status:503}", "")), undefined);
  assert.equal(
    check(script.replace("if(held)", "async function other(held){") + "}"),
    undefined,
  );
  assert.equal(
    scopeProblem(script, (n) => n),
    undefined,
  );
});
test("review can redirect a shared primary link to a real supplemental case without editing code", async (t) => {
  const { x } = await localReviewFixture(t);
  const { bindingRequest, applyBindings } =
    await import("./delivery/repair-capability.ts");
  const base = {
    runtime: "node" as const,
    script: "original",
    caseIds: ["first", "second"],
    bindings: { sharedCheck: "primary:1", change: "case:first" },
  };
  const { diagnosedLinks, repairCapability } =
    await import("./delivery/repair-capability.ts");
  const failed = {
    diagnosis: "repair timing and links",
    observation: { ok: false, failedCases: ["first"] },
    supplement: base,
    caseRedirects: [
      { key: "sharedCheck", id: "second" },
      { key: "change", id: "second" },
    ],
  } as unknown as Parameters<typeof diagnosedLinks>[0];
  const redirected = diagnosedLinks(failed, base, x.suite!.check, x);
  assert.deepEqual(redirected?.bindings, {
    sharedCheck: "case:second",
    change: "case:second",
  });
  assert.equal(redirected?.script, base.script);
  assert.equal(repairCapability(failed, base), undefined);
  assert.equal(
    diagnosedLinks(failed, { ...base, script: "changed" }, x.suite!.check, x),
    undefined,
  );
  for (const id of ["unknown", "primary:2", "first"])
    assert.equal(
      diagnosedLinks(
        { ...failed, caseRedirects: [{ key: "change", id }] },
        base,
        x.suite!.check,
        x,
      ),
      undefined,
    );
  const ticket = bindingRequest(base, ["sharedCheck"], true, [])!;
  assert.equal(ticket.only, true);
  const fixed = applyBindings(
    base,
    ticket,
    { locations: { sharedCheck: "second" } },
    x.suite!.check,
    x,
  );
  assert.deepEqual(fixed, {
    ...base,
    bindings: { ...base.bindings, sharedCheck: "case:second" },
  });
  for (const id of ["primary:2", "unknown", ""])
    assert.throws(() =>
      applyBindings(
        base,
        ticket,
        { locations: { sharedCheck: id } },
        x.suite!.check,
        x,
      ),
    );
  assert.throws(() =>
    bindingRequest(
      { ...base, bindings: { sharedCheck: "primary:0" } },
      ["sharedCheck"],
      true,
      [],
    ),
  );
});
test("combined shared journey repair requires one explicit reviewer destination", async (t) => {
  const { x } = await localReviewFixture(t);
  const { reviewedGaps, correctionCases } =
    await import("./delivery/case-layout.ts");
  const { bindingRequest, applyBindings, sharedDestination } =
    await import("./delivery/repair-capability.ts");
  const base = {
    runtime: "node" as const,
    script: "original",
    caseIds: ["S1", "S2"],
    bindings: { sharedCheck: "primary:1" },
  };
  const gaps = (editCases: string[]) =>
    reviewedGaps(
      ["sharedCheck"],
      [{ key: "sharedCheck", observe: "Add sign out", editCases }],
      base.caseIds,
      (s) => s,
    );
  const rows = gaps(["S2"]);
  const ticket = bindingRequest(base, ["sharedCheck"], true, rows)!;
  assert.equal(ticket.only, false);
  const answer = sharedDestination(base, ticket, rows);
  const fixed = applyBindings(base, ticket, answer, x.suite!.check, x, rows);
  assert.deepEqual(correctionCases(fixed, rows), ["S2"]);
  for (const ids of [[], ["S1", "S2"], ["other"]])
    assert.equal(sharedDestination(base, ticket, gaps(ids)), undefined);
  assert.equal(
    sharedDestination(base, { ...ticket, only: true }, rows),
    undefined,
  );
});
test("temporary fixture repairs identify existing blocks without leaking configuration", async (t) => {
  const { guardRepair, changeStrategy } =
    await import("./delivery/verification-contract.ts");
  const { x } = await localReviewFixture(t);
  const script =
    "with tempfile.TemporaryDirectory() as name:\n    env = config(name)\n    check(env)";
  const before = { runtime: "python" as const, script };
  const duplicate = {
    ...before,
    script:
      script +
      "\nwith tempfile.TemporaryDirectory() as other:\n    env = config('secret')",
  };
  assert.throws(
    () => guardRepair(before, duplicate),
    (e: Error) =>
      /original start lines 1/.test(e.message) && !e.message.includes("secret"),
  );
  changeStrategy(x, "runner", before);
  assert.match(changeStrategy(x, "runner", before).approach!, /OUTSIDE/);
  guardRepair(before, {
    ...before,
    script:
      "for variant in [1,2]:\n" +
      script
        .split("\n")
        .map((l) => "    " + l)
        .join("\n"),
  });
});
test("embedded browser gate must be loaded in the actual Node child", async (t) => {
  const { root, x, opts } = await localReviewFixture(t);
  const { scriptProblem } = await import("./delivery/check-preflight.ts");
  const script =
    "import subprocess\njs=\"\"\"import {chromium} from 'playwright';\nconst gate=await armRequest(page,'GET','/items');\"\"\"\nsubprocess.run(['node','--input-type=module','-e',js])";
  const check = (script: string) =>
    scriptProblem(root, { runtime: "python", script }, x, opts.signal);
  assert.match((await check(script))!, /armRequest is not defined/);
  assert.equal(
    await check(
      "from deliberator_runner import playwright_routes\n" +
        script.replace(",js]", ",playwright_routes+js]"),
    ),
    undefined,
  );
  assert.equal(
    await check(
      script.replace("const gate", "async function armRequest(){};const gate"),
    ),
    undefined,
  );
});
test("only explicit isolated rejections can bypass a duplicate shared-command review", async () => {
  const { isolatedRejection } = await import("./delivery/review-scope.ts");
  const check = {
    runtime: "python" as const,
    script: "pass",
    caseIds: ["S1"],
    bindings: { edge1: "case:S1", change: "primary:1" },
  };
  const result = {
    approved: false,
    uncertain: false,
    supplementOnly: true,
    failure: "verification",
    direction: { category: "timing", fix: "wait for completion" },
    missingChecks: [{ key: "edge1", observe: "check settled result" }],
  };
  const match = (update: object) =>
    isolatedRejection(check, { ...result, ...update }, ["edge1", "change"]);
  const mapping = (change: object) =>
    isolatedRejection(
      { ...check, caseIds: ["S1", "S2"] },
      {
        ...result,
        failure: "evidence",
        direction: { category: "coverage", fix: "link to S2" },
        bindingsOnly: true,
        bindingKeys: ["edge1"],
        missingChecks: [],
        ...change,
      },
      ["edge1", "change"],
    );
  assert.equal(mapping({}), true);
  for (const invalid of [
    { bindingKeys: ["change"] },
    { bindingKeys: ["edge1", "edge1"] },
    { bindingKeys: [] },
    { bindingsOnly: false },
    { uncertain: true },
    { supplementOnly: false },
    { replayOwner: "R-001" },
    { expandOnRejection: ["A"] },
  ])
    assert.equal(mapping(invalid), false);
  assert.ok(match({}));
  for (const update of [
    { approved: true },
    { uncertain: true },
    { supplementOnly: false },
    { failure: "product" },
    { direction: { category: "product", fix: "change code" } },
    { expandOnRejection: ["A"] },
    { missingChecks: [] },
    { missingChecks: [{ key: "change", observe: "wrong command" }] },
  ])
    assert.equal(match(update), false);
});
test("reload branch checks only explicit calls to a discovered secondary view", async () => {
  const { reloadConflict } = await import("./delivery/browser-preflight.ts");
  const script = `async function visit(p,kind,reload=false){
 const pending=p.waitForResponse(match);
 if(reload)await p.reload();
 else await button(p,kind==='history'?'Receipts':'Home').click();
 await pending;
}
await visit(user,'history',true)`;
  assert.match(
    reloadConflict(script, ["Receipts"])!,
    /Line 7.*skips "Receipts"/,
  );
  assert.equal(reloadConflict(script, ["Other"]), undefined);
  assert.equal(
    reloadConflict(script.replace(",true)", ",false)"), ["Receipts"]),
    undefined,
  );
  assert.equal(
    reloadConflict(script.replace("else await", "await"), ["Receipts"]),
    undefined,
  );
  assert.equal(
    reloadConflict(script.replace("user,'history'", "user,'home'"), [
      "Receipts",
    ]),
    undefined,
  );
});
test("browser report reuses one response reading without combining distinct responses", async () => {
  const { scopeProblem } = await import("./delivery/script-scope.ts");
  const script =
    "const pending=p.waitForResponse(match);\nconst reply=await pending;\nassert.deepEqual(await reply.json(),expected);\nawait reopen(p);\nlog({body:await reply.json()});";
  const check = (s: string) => scopeProblem(s, (n) => n);
  assert.match(check(script)!, /Line 5.*already read at line 3/);
  assert.equal(
    check(script.replace("await reply.json()});", "saved});")),
    undefined,
  );
  assert.equal(
    check(
      script
        .replace("log(", "const other=await p.waitForResponse(match);log(")
        .replace("body:await reply", "body:await other"),
    ),
    undefined,
  );
  assert.equal(check(script.replace("log(", "if(ok){log(") + "}"), undefined);
  assert.equal(check(script.replace("p.waitForResponse", "fetch")), undefined);
});

test("review observations retain every repeated snapshot and line reference without mutating evidence", async () => {
  const { reviewOutput } = await import("./delivery/review-sharing.ts");
  const state = JSON.stringify({
    pending: "x".repeat(500),
    name: '"quoted" ]',
  });
  const rows = Array.from(
    { length: 10 },
    (_, i) => '{"number":' + i + ',"state":' + state + "}",
  );
  for (const output of [rows.join("\n"), { reportLines: [0, ...rows, 1] }]) {
    const original = { observation: { output, ok: true, exit: 0 } };
    const copy = structuredClone(original);
    const encoded = reviewOutput(original);
    assert.deepEqual(original, copy);
    assert.deepEqual(encoded.observation.outputBlocks, [state]);
    const expand = (s: unknown) =>
      typeof s === "string"
        ? s.replace(/«(\d+)»/g, (_, n) => encoded.observation.outputBlocks[n])
        : s;
    const body = encoded.observation.output;
    assert.deepEqual(
      typeof body === "string"
        ? expand(body)
        : { reportLines: body.reportLines.map(expand) },
      output,
    );
    const delta = { ...original, correctionDelta: true };
    assert.equal(reviewOutput(delta), delta);
  }
});

test("speculative integration analysis waits for a prepared sibling edit on its input", async (t) => {
  const { prepare, assignments } = setup(t, 3);
  assignments[1].depends = assignments[2].depends = [];
  const { tasks } = await prepare();
  const { ready } = await import("./delivery/graph.ts");
  const [up, a, b] = tasks;
  up.stage = "review";
  up.reads = [];
  up.writes = [];
  a.depends = b.depends = [up.id];
  a.stage = "analyze";
  a.integration = {
    id: a.id,
    interfaces: "input",
    changes: "use it",
    preserve: "old",
    combined: "check",
    quick: [],
  };
  b.stage = "edit";
  b.integrationBrief = {
    snapshot: "current",
    steps: [],
    interfaces: "input",
    preserve: "old",
    checks: "check",
  };
  a.verifyAfter = [b.id];
  b.verifyAfter = [a.id];
  a.reads = [...b.writes];
  const queued = () => ready(tasks, new Set([up.id]), true);
  assert.ok(!queued().includes(a));
  a.reads = [];
  assert.ok(queued().includes(a));
  a.reads = [...b.writes];
  up.stage = "done";
  assert.equal(ready(tasks, new Set(), true)[0], b);
  b.stage = "done";
  assert.ok(ready(tasks, new Set(), true).includes(a));
});

test("browser hints flag positive counts before a matching wait while preserving immediate and unrelated readings", async () => {
  const { browserProblem } = await import("./delivery/browser-preflight.ts");
  const a =
    "async function inspect(title){\nconst row=article(page,title);\nA.equal(await row.count(),1);\nawait row.getByText(title).waitFor();}";
  const b =
    "async function inspect(p,labels){assert.strictEqual(await row(p).count(),1); for(const label of labels) await text(row(p),label).waitFor();}";
  const inspect = (script: string, hints = true) =>
    browserProblem([[11, script]], [], [], undefined, hints);
  assert.match(inspect(a)!, /Line 13: Potential premature count/);
  assert.match(inspect(b)!, /Potential premature count/);
  assert.equal(inspect(a, false), undefined);
  assert.equal(inspect(a.replace(",1)", ",0)")), undefined);
  assert.equal(
    inspect(a.replace("row.getByText", "other.getByText")),
    undefined,
  );
  assert.equal(
    inspect(a.replace("A.equal", "await row.waitFor(); A.equal")),
    undefined,
  );
});
test("isolated browser helpers cannot be assumed visible from another scenario", async () => {
  const { siblingHelper } = await import("./delivery/check-preflight.ts");
  const { packCases } = await import("./delivery/isolated.ts");
  const helper = "async function inspectBoth(){return read()}";
  const check = packCases({ runtime: "python", script: "prelude=''" }, [
    { id: "A", body: "prelude += r'''\n" + helper + "\n'''" },
    { id: "B", body: "run('await inspectBoth()')" },
    { id: "C", body: "run('await inspectBoth()')" },
  ]);
  assert.match(
    siblingHelper(check)!,
    /Potential isolated helper.*inspectBoth.*B, C/,
  );
  assert.equal(
    siblingHelper({
      ...check,
      script: "prelude=r'''\n" + helper + "\n'''\n" + check.script,
    }),
    undefined,
  );
});
test("repeated aggregate review keeps FINAL and owners fixed without changing evidence requirements", async (t) => {
  const { repeatedReview } = await import("./delivery/plan-examples.ts");
  const { tasks } = await setup(t, 3).prepare();
  const [a, b, c, f] = tasks;
  c.writes = [];
  c.suite = { isolated: true, check: { runtime: "command", script: "[]" } };
  for (const task of [c, f])
    task.acceptance!.procedure = {
      ...sampleProcedure,
      replayScripts: [a.id, b.id],
    };
  const examples = tasks.map((x) => ({ ...x.acceptance!, id: x.id }));
  const before = structuredClone(tasks);
  const result = repeatedReview(tasks, examples)!;
  assert.deepEqual(result.focus.reviewIds, [c.id]);
  assert.deepEqual(
    result.focus.retained.map((x) => x.id),
    [a.id, b.id, f.id],
  );
  assert.deepEqual(tasks, before);
  c.writes = ["a.py"];
  assert.equal(repeatedReview(tasks, examples), undefined);
  c.writes = [];
  c.acceptance!.procedure!.replayScripts = [a.id];
  assert.equal(repeatedReview(tasks, examples), undefined);
});

test("a rejected standalone literal follows its first unique label only for the disputed key", async () => {
  const { followMovedLabels } =
    await import("./delivery/verification-contract.ts");
  const ref = "await approve(other)";
  const label = "asyncio.run(journey()) # @checks preserve1,change";
  const base = {
    runtime: "python" as const,
    script: ref,
    bindings: { preserve1: ref, change: ref },
  };
  for (const [prior, extra, keys, move] of [
    ["", "", ["preserve1"], true],
    ["", "", [], false],
    ["", "\nverify() # @checks preserve1", ["preserve1"], false],
    [
      "\na() # @checks preserve1\nb() # @checks preserve1",
      "",
      ["preserve1"],
      false,
    ],
  ] as const) {
    const updated = { ...base, script: ref + "\n" + label + extra };
    followMovedLabels({ ...base, script: ref + prior }, updated, [...keys]);
    assert.deepEqual(updated.bindings, {
      preserve1: move ? label : ref,
      change: ref,
    });
    assert.equal(base.bindings.preserve1, ref);
  }
});

test("a reviewer timeout retries current evidence without manager intervention or new tests", async (t) => {
  const { s, prepare, ask, opts } = setup(t, 1);
  const p = await prepare();
  p.status = "running";
  let executions = 0,
    managers = 0;
  const reviews: string[] = [];
  await run(s, p, {
    ...opts,
    verify: async () => {
      executions++;
      return pass();
    },
    ask: async (role, c: any, signal) => {
      if (role === "manager") managers++;
      if (role === "reviewer" && c.task.id === "R-001") {
        reviews.push(JSON.stringify(c));
        if (reviews.length === 1) throw Error("Codex timed out");
      }
      return ask(role, c, signal);
    },
  });
  assert.equal(reviews.length, 2);
  assert.equal(reviews[0], reviews[1]);
  assert.equal(managers, 0);
  assert.equal(executions, 2);
  assert.equal(p.tasks.at(-1)?.stage, "done");
});

test("response gates resolve explicit and omitted modes in a direct forwarding helper", async () => {
  const { scopeProblem } = await import("./delivery/script-scope.ts");
  const check = (arg: string, mode = "mode") =>
    scopeProblem(
      `async function hold(p,id,mode='response'){return await armRequest(p,'POST',path(id),${mode})}
 const g=await hold(page,item${arg});
 await g.release('abort');`,
      (n) => n,
      true,
    );
  assert.match(check("")!, /Line 3: armRequest in response mode/);
  assert.match(check(",'response'")!, /Line 3/);
  assert.equal(check(",'before'"), undefined);
  assert.equal(check(",dynamic"), undefined);
  assert.equal(check(",...args"), undefined);
  assert.equal(check("", "flag ? mode : 'before'"), undefined);
});

test("original observation format errors identify only the approved case and response shape", async () => {
  const { parseOriginalOutput } = await import("./delivery/original-checks.ts");
  const ids = ["R-001.preserve2"];
  const row = { [ids[0]]: { count: 0 } };
  assert.deepEqual(parseOriginalOutput(JSON.stringify(row), ids), row);
  for (const [raw, pattern] of [
    ['{"secret":"private"}', /0 assigned and 1 unexpected/],
    [
      JSON.stringify({ ...row, secret: "private" }),
      /1 assigned and 1 unexpected/,
    ],
    ['["private"]', /received array/],
    ['{"secret":private}', /Invalid original JSON/],
  ] as const) {
    assert.throws(
      () => parseOriginalOutput(raw, ids),
      (error: Error) => {
        assert.match(error.message, pattern);
        assert.match(error.message, /R-001.preserve2/);
        assert.doesNotMatch(error.message, /secret|private/);
        return true;
      },
    );
  }
});

test("folder confirmation stays in planning, same-scope revision preserves permission and read only prevents launch", async (t) => {
  const { s, id, prepare, opts, root, assignments } = setup(t, 1);
  assignments[0].permissions = ["workspace-write"];
  const { readback } = await import("./readback.ts");
  const { permissionMenu } = await import("./delivery/permission-mode.ts");
  const menu = permissionMenu();
  t.after(() => {
    menu("/permissions 1");
  });
  await prepare();
  const before = load(s, id)!;
  const reply = await readback(
    s,
    id,
    "the selected project folder is " + root,
    opts.signal,
    async () => {
      throw Error("unexpected model turn");
    },
  );
  assert.ok("reply" in reply && reply.reply.includes("matches"));
  assert.deepEqual(load(s, id), before);
  await delivery(s, id, "yes", opts);
  assert.match(
    await delivery(
      s,
      id,
      "revise implementation plan: retain the same files",
      opts,
    ),
    /Ready to begin/,
  );
  assert.equal(load(s, id)?.tasks[0].approvedPermissions, undefined);
  menu("/permissions read-only");
  assert.match(await delivery(s, id, "approve plan", opts), /Read Only/);
  assert.equal(load(s, id)?.status, "proposed");
  assert.equal(existsSync(join(root, "R-001.js")), false);
});

test("review sees automatic local HTML coverage for each linked task before giving approval", async (t) => {
  const { fileCapability } = await import("./delivery/direct-file.ts");
  if (!(await fileCapability(AbortSignal.timeout(15000))))
    return t.skip("No local browser");
  const { prepare, assignments, ask } = setup(
    t,
    1,
    "Open the application in a browser",
  );
  assignments[0].writes = ["index.html"];
  assignments[0].tools = ["browser"];
  let seen = false;
  const p = await prepare(async (role, ctx: any, signal) => {
    if (role === "planner")
      return {
        tasks: assignments,
        journeyTools: ["browser"],
        journey: "Open index.html directly and inspect the page",
      };
    if (role === "planReview") {
      seen = true;
      assert.equal(ctx.proposal.manual.length, 0);
      for (const row of ctx.verificationPlan)
        assert.equal(row.localJourney?.entry, "index.html");
    }
    return ask(role, ctx, signal);
  });
  assert.ok(seen);
  assert.ok(p.tasks.every((x) => x.localJourney));
  assert.ok(p.inventoryHash);
});

for (const repeat of [false, true])
  test(
    "verification drift on an assigned file is retried once, repeat=" + repeat,
    async (t) => {
      const { s, root, prepare, opts, calls } = setup(t, 1);
      const p = await prepare();
      p.status = "running";
      let n = 0;
      const file = join(root, "R-001.js");
      await run(s, p, {
        ...opts,
        verify: async () => {
          if (p.tasks[0].stage === "verify" && (++n === 1 || repeat))
            writeFileSync(
              file,
              readFileSync(file, "utf8") + "// external " + n + "\n",
            );
          return pass();
        },
      });
      assert.equal(n, 2);
      assert.equal(p.status, repeat ? "blocked" : "complete");
      assert.equal(calls.filter((c) => c === "implementer R-001").length, 1);
      assert.match(readFileSync(file, "utf8"), /external 1/);
      assert.equal(
        p.evidence.filter((e) => e.id === "R-001").length,
        repeat ? 0 : 1,
      );
    },
  );
