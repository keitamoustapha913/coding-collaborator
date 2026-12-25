import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { requestGate } from "./delivery/request-gate.ts";
import { runnerEnvironment } from "./delivery/runner-environment.ts";
import { interceptionGuide } from "./delivery/agents.ts";

test("route support is opt-in under both runner grants", () => {
  const script =
    "from deliberator_runner import playwright_routes\nprint(playwright_routes)";
  const setup = (scratch?: string, server = false) =>
    runnerEnvironment(
      { runtime: "python", script },
      script,
      [],
      scratch,
      server,
    );
  const program = setup("/tmp", true);
  const actual = spawnSync("python3", ["-B", "-c", program], {
    encoding: "utf8",
  });
  assert.equal(actual.status, 0, actual.stderr);
  assert.equal(actual.stdout, requestGate + "\n");
  assert.doesNotMatch(setup(undefined, true), /armRequest/);
  assert.doesNotMatch(setup("/tmp"), /armRequest/);
  const guide = (permissions: string[]) =>
    interceptionGuide({
      task: {
        action:
          "Use Python to launch Playwright for concurrent browser requests",
        permissions,
      },
      isolateScenarios: true,
      supplementFor: {},
    });
  assert.match(guide(["local-server", "workspace-write"]), /armRequest/);
  assert.doesNotMatch(guide(["workspace-write"]), /armRequest/);
});
test("request gates preserve pending requests, isolate exact matches and release once", async () => {
  const arm = Function(requestGate + ";return armRequest")();
  const actions: string[] = [];
  const page = {
    url: () => "http://localhost:1234/app",
    route: async (match: (url: URL) => boolean, fn: Function) => {
      assert.equal(match(new URL("/action?x=1", page.url())), true);
      assert.equal(match(new URL("/action?x=2", page.url())), false);
      assert.equal(match(new URL("http://localhost:5678/action?x=1")), false);
      handle = fn;
    },
    unroute: async () => actions.push("remove"),
  };
  let handle: Function = () => assert.fail();
  const route = {
    request: () => ({ method: () => "POST" }),
    fetch: async () => {
      actions.push("fetched");
      return { status: 200 };
    },
    fallback: async () => actions.push("pass"),
    abort: async () => actions.push("abort"),
    fulfill: async (o: any) => actions.push("sent " + (o.response ?? o).status),
  };
  await assert.rejects(
    arm(page, "POST", "https://example.com/"),
    /same-origin/,
  );
  await assert.rejects(arm(page, "POST", "/action?x=1", "unknown"), /mode/);
  const g = await arm(page, "POST", "/action?x=1", "response");
  const pending = handle(route);
  assert.equal((await g.wait()).response.status, 200);
  await handle(route);
  assert.deepEqual(actions, ["fetched", "pass"]);
  await assert.rejects(g.release("abort"), /unchanged/);
  await g.release();
  await pending;
  await assert.rejects(g.release(), /once/);
  assert.deepEqual(actions, ["fetched", "pass", "sent 200", "remove"]);
  for (const outcome of ["abort", { status: 409 }, undefined]) {
    const h = await arm(
      page,
      "POST",
      "/action?x=1",
      outcome === "abort" ? "request" : undefined,
    );
    const op = handle(route);
    assert.equal((await h.wait()).response, null);
    await h.release(outcome);
    await op;
  }
  assert.deepEqual(actions.slice(4), [
    "abort",
    "remove",
    "sent 409",
    "remove",
    "pass",
    "remove",
  ]);
});
test("pre-navigation gates pin the first main origin and never match an iframe or redirect to another origin", async () => {
  const arm = Function(requestGate + ";return armRequest")();
  const { EventEmitter } = await import("node:events");
  let current = "about:blank";
  const main = { url: () => current };
  let match!: (url: URL) => boolean;
  const page = Object.assign(new EventEmitter(), {
    url: main.url,
    mainFrame: () => main,
    route: async (fn: typeof match) => {
      match = fn;
    },
  });
  for (const path of [
    "https://other.invalid/a",
    "//other.invalid/a",
    "/\\other.invalid/a",
    "/\t/other.invalid/a",
    "a",
  ])
    await assert.rejects(arm(page, "GET", path), /same-origin/);
  await arm(page, "GET", "/list?q=1");
  const first = new URL("https://first.invalid/list?q=1");
  assert.equal(match(first), false);
  page.emit("framenavigated", { url: () => first.href });
  assert.equal(match(first), false);
  current = first.origin;
  page.emit("framenavigated", main);
  assert.equal(match(first), true);
  assert.equal(match(new URL("/list?q=2", first)), false);
  current = "https://other.invalid";
  page.emit("framenavigated", main);
  assert.equal(match(new URL("/list?q=1", current)), false);
  assert.equal(page.listenerCount("framenavigated"), 0);
});
