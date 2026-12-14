import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
  symlinkSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { Store } from "./store.ts";
import { turn } from "./workflow.ts";
import { readback } from "./readback.ts";
import { discover } from "./discovery.ts";
import { investigate } from "./investigation.ts";
import { repository } from "./delivery/repository.ts";
import { adapters, type Adapter } from "./delivery/adapters.ts";
import { files, imports } from "./delivery/workspace.ts";
import { execute, nativeCheck, webTask } from "./delivery/environment.ts";
const signal = new AbortController().signal;
const never = async () => {
  throw Error("unexpected model call");
};
function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "del-agnostic-")),
    root = join(dir, "root");
  mkdirSync(root);
  const s = new Store(join(dir, "history"), root);
  t.after(() => {
    s.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const put = (name: string, text: string) => {
    const file = join(root, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  };
  const scan = (goal = "", custom?: Adapter[]) =>
    repository(s, files(root), goal, custom);
  return { s, root, put, scan };
}

test("unfamiliar text, extensionless files and optional adapters share local indexing and invalidation", (t) => {
  const { root, put, scan, s } = fixture(t);
  assert.equal(discover(s, "existing system"), undefined);
  put("layers/fold", "include 'odd.moon'");
  put("layers/odd.moon", "record Transform");
  put(".env", "HIDDEN=true");
  put("blob.foo", "hi\0there");
  symlinkSync(join(root, "layers/fold"), join(root, "link"));
  const index = scan();
  assert.equal(index.focus().indexed, 2);
  assert.equal(index.focus().files, 3);
  assert.deepEqual(imports(root, ["layers/fold"]), ["layers/odd.moon"]);
  assert.deepEqual(index.impact(["layers/odd.moon"]).examples, ["layers/fold"]);
  assert.equal(scan().parsed, 0);
  const custom: Adapter = {
    id: "moon-1",
    analyze(path) {
      if (path.endsWith(".moon"))
        return {
          signals: [{ surface: "pipeline", reason: "transform entry" }],
          commands: ["missing-moon-runtime"],
        };
    },
  };
  const adapted = scan("", [...adapters, custom]);
  assert.equal(adapted.profile.primary, "pipeline");
  assert.deepEqual(adapted.profile.commands, [
    { tool: "cmd:missing-moon-runtime", available: false },
  ]);
  assert.equal(scan("", [...adapters, custom]).parsed, 0);
  assert.equal(scan().profile.primary, "text");
  put("layers/fold", "nothing");
  assert.equal(scan().impact(["layers/odd.moon"]).possibleDependents, 0);
});

test("cross-language graph connects literal requests, handlers, imports, tests and planned outcomes", (t) => {
  const { put, scan } = fixture(t);
  put("tooling/client.coffee", "fetch('/total')");
  put(
    "services/prices.py",
    "from .rules import fee\n@api.get('/total')\ndef calculate(): return fee()",
  );
  put("services/rules.py", "def fee(): return 10");
  put("tests/check", "include '../tooling/client.coffee'");
  put("tools/show", "#!/usr/bin/env awk\n# usage\nUsage: show --details");
  put("manual/index.html", "<h1>Help</h1>");
  const repo = scan("Improve the CLI");
  assert.equal(repo.profile.primary, "command");
  assert.ok(
    repo.profile.commands.some((c) => c.tool === "cmd:awk" && c.available),
  );
  assert.ok(repo.profile.interfaces.some((i) => i.surface === "service"));
  assert.deepEqual(repo.impact(["services/rules.py"]).relatedTests, [
    "tests/check",
  ]);
  const graph = repo.graph([
    {
      id: "A",
      requirement: "R",
      reads: ["services/rules.py"],
      writes: ["tooling/client.coffee"],
      tools: ["cmd:awk"],
      depends: [],
    },
  ]);
  assert.ok(
    graph.edges.some(
      (e) => e.from === "endpoint:/total" && e.to === "file:services/prices.py",
    ),
  );
  assert.ok(
    graph.edges.some((e) => e.from === "task:A" && e.to === "outcome:R"),
  );
  const ids = new Set(graph.nodes.map((n) => n.id));
  assert.ok(graph.edges.every((e) => ids.has(e.from) && ids.has(e.to)));
});

test("discovery chooses questions from project evidence without running the project", async (t) => {
  const { put, s, root } = fixture(t);
  put("guide/index.html", "<h1>Docs</h1>");
  put(
    "extras/dispatch",
    "#!/usr/bin/env python3\nimport argparse\nraise Exception('never run')",
  );
  put("src/core.rs", "pub fn increment() {}");
  const cli = discover(s, "Update our existing terminal command")!;
  assert.equal(cli.step, "change");
  assert.match(cli.preserve!, /command/);
  assert.equal(
    discover(s, "Update our existing library")?.preserve?.includes(
      "public call",
    ),
    true,
  );
  assert.equal(discover(s, "Update our existing website")?.step, "preview");
  assert.equal(
    discover(s, "Update our existing website", "conversational"),
    undefined,
  );
  assert.equal(
    webTask(["main.tsx"], {
      tools: ["cmd:ink"],
      action: "Run terminal command",
      expected: "stdout",
    }),
    false,
  );
  assert.equal(
    webTask(["main.tsx"], {
      tools: ["browser"],
      action: "Open browser",
      expected: "output",
    }),
    true,
  );
  assert.ok(files(root).length === 3);
});

test("unknown project interpretation is optional, bounded, session-local and never creates decisions", async (t) => {
  const { put, s, scan } = fixture(t);
  put(
    "unusual/task.novel",
    "CALCULATE parcels\nsecret = private_value\nDISPLAY results\n" +
      "extra\n".repeat(500),
  );
  const start = async () => {
    const id = s.start("Update the existing project");
    await turn(s, id, "Update the existing project", async () => ({
      mode: "adaptive",
      context: "repository",
      reply: "Ready",
      notes: [],
      retire: [],
    }));
    await turn(s, id, "generate both documents", never);
    assert.equal(s.flow(id).discovery?.step, "investigate");
    return id;
  };
  const no = await start();
  await turn(s, no, "no", never);
  assert.equal(s.flow(no).discovery?.step, "change");
  const id = await start();
  const samples = scan().samples;
  const answer = await readback(s, id, "yes", signal, never);
  assert.ok("prompt" in answer);
  let calls = 0;
  const ask = async (input: object) => {
    calls++;
    assert.ok(JSON.stringify(input).length < 2500);
    assert.doesNotMatch(JSON.stringify(input), /private_value/);
    return {
      file: 0,
      surface: "pipeline",
      explanation: "It may transform parcel records.",
      notes: [{ text: "invented" }],
    };
  };
  const result = await turn(s, id, "yes", ask);
  assert.match(result.result.reply, /Possible interpretation/);
  assert.match(s.flow(id).discovery!.preserve!, /input/);
  assert.deepEqual(s.notes(id), []);
  assert.deepEqual(s.docs(id), []);
  assert.ok(await investigate(s, id, samples, ask, signal));
  assert.equal(calls, 1);
  assert.ok(await investigate(s, no, samples, ask, signal));
  assert.equal(calls, 2);
  put("unusual/task.novel", "NEW");
  assert.equal(await investigate(s, id, samples, ask, signal), undefined);
  assert.equal(calls, 2);
});

test("native verification binds the declared tool and compares observed output independently of exit status", async (t) => {
  const { root, put } = fixture(t);
  put("sum.awk", "BEGIN {print 2+3}");
  const check = {
    runtime: "command" as const,
    script: JSON.stringify({ argv: ["awk", "-f", "sum.awk"], stdout: "6" }),
  };
  assert.throws(() => nativeCheck(check, ["cmd:other"]), /declared/);
  assert.throws(() =>
    nativeCheck({ ...check, script: "awk -f sum.awk" }, ["cmd:awk"]),
  );
  const observed = await execute(root, check, signal, undefined, ["cmd:awk"]);
  assert.equal(observed.exit, 0);
  assert.equal(observed.ok, false);
  assert.match(observed.output, /Observed output · "5/);
});
test("direct command sequences validate every declared tool, exact newlines and expected errors", async (t) => {
  const { root, put } = fixture(t);
  put(
    "run.mjs",
    "if(!process.argv[2])throw new TypeError('missing input');console.log(process.argv[2])",
  );
  const first = { argv: ["node", "run.mjs", " sky "], stdout: " sky \n" };
  const last = {
    argv: ["node", "run.mjs"],
    stdout: "",
    exit: 1,
    stderrIncludes: "TypeError: missing input",
  };
  const check = (...steps: object[]) => ({
    runtime: "command" as const,
    script: JSON.stringify(steps),
  });
  const tools = ["cmd:node"];
  assert.throws(() =>
    nativeCheck(check(first, { argv: ["other"], stdout: "a" }), tools),
  );
  assert.throws(() => nativeCheck(check(), tools));
  assert.throws(() => nativeCheck(check(...Array(17).fill(first)), tools));
  const result = await execute(
    root,
    check(first, last),
    signal,
    undefined,
    tools,
  );
  assert.equal(result.ok, true, result.output);
  assert.match(result.output, /exit 1/);
  assert.equal(
    (
      await execute(
        root,
        check({ ...first, stdout: " sky " }),
        signal,
        undefined,
        tools,
      )
    ).ok,
    false,
  );
  assert.equal(
    (
      await execute(
        root,
        check(first, { ...last, stderrIncludes: "not the error" }),
        signal,
        undefined,
        tools,
      )
    ).ok,
    false,
  );
  for (const [source, esm] of [
    [
      "import crypto from 'node:crypto'; console.log(typeof crypto.createHash)",
      true,
    ],
    [
      "const crypto = require('node:crypto'); console.log(typeof crypto.createHash)",
      false,
    ],
  ] as const) {
    const result = await execute(
      root,
      { runtime: "node", script: source },
      signal,
    );
    assert.equal(result.ok, true, result.output);
    assert.equal(result.output, "function");
    assert.equal(result.invocation?.argv.includes("--input-type=module"), esm);
  }
  const py = await execute(
    root,
    {
      runtime: "python",
      script: "import sys; assert sys.dont_write_bytecode; print(1)",
    },
    signal,
  );
  assert.equal(py.ok, true);
  assert.deepEqual(py.invocation, {
    cwd: "project root",
    argv: ["python3", "-B", "-c"],
  });
});
test("loopback previews do not request external access on their own", async () => {
  const { previewScope } = await import("./delivery/services.ts");
  const local = "http://127.0.0.1:4300/";
  const preview = {
    name: "Preview",
    remote: true,
    settings: ["DELIBERATOR_PREVIEW_URL"],
    credentials: [],
    optional: false,
  };
  const other = { ...preview, name: "Shipping", settings: ["SHIPPING_URL"] };
  const result = previewScope(
    [preview],
    ["external-network", "workspace-write"],
    local,
  );
  assert.deepEqual(result.permissions, ["workspace-write"]);
  assert.equal(result.services[0].remote, false);
  for (const services of [
    [preview, other],
    [{ ...preview, credentials: ["SIGN_IN"] }],
    [],
    [other],
  ])
    assert.deepEqual(
      previewScope(services, ["external-network"], local).permissions,
      ["external-network"],
    );
  assert.deepEqual(
    previewScope([preview], ["external-network"], "https://example.org")
      .permissions,
    ["external-network"],
  );
});
