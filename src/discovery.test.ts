import {
  featureMemory,
  exploration,
  featureHints,
  featureReport,
} from "./features.ts";
import { repository } from "./delivery/repository.ts";
import { files } from "./delivery/workspace.ts";
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  mkdirSync,
  rmSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "./store.ts";
import { turn } from "./workflow.ts";
import { readback } from "./readback.ts";
import { guide } from "./navigation.ts";
import { reviewedSources } from "./delivery/contract.ts";
import { commitments } from "./documents.ts";
import { inspectPage } from "./discovery.ts";

const never = async () => {
  throw Error("unexpected model request");
};
const signal = new AbortController().signal;
async function setup(
  t: TestContext,
  context = "hybrid",
  body = "<h1>Books</h1><button>Search</button>",
) {
  const root = mkdtempSync(join(tmpdir(), "discover-"));
  const app = join(root, "app");
  mkdirSync(app);
  const s = new Store(join(root, "history"), app);
  const id = s.start("Update the catalogue");
  t.after(() => {
    s.db.close();
    rmSync(root, { recursive: true, force: true });
  });
  if (body) writeFileSync(join(app, "index.html"), body);
  await turn(s, id, "Update the existing catalogue", async () => ({
    reply: "Let's review.",
    context,
    mode: "adaptive",
    notes: [],
    retire: [],
  }));
  await turn(s, id, "generate both documents", never);
  return { s, id };
}
test("discovery gates review, restores the exact question and carries confirmed choices to planning", async (t) => {
  const { s, id } = await setup(t);
  assert.equal(s.flow(id).discovery?.step, "preview");
  await turn(s, id, "why?", never);
  assert.equal(s.flow(id).discovery?.step, "preview");
  await turn(s, id, "no", never);
  const db = new Store(s.root, s.project);
  t.after(() => db.db.close());
  assert.match(guide(db, id).hint, /What should change/);
  await turn(db, id, "yes", never);
  assert.equal(db.flow(id).discovery?.step, "change");
  assert.deepEqual(db.docs(id), []);
  const answer = async (text: string, summary: string) => {
    const response = await readback(
      db,
      id,
      text,
      signal,
      async (input: any) => {
        assert.equal(input.request, text);
        assert.equal(input.recent, undefined);
        assert.equal(input.answerTo, db.flow(id).discovery?.step);
        if (input.answerTo === "keep")
          assert.match(input.proposedChange, /Place search above/);
        else assert.equal(input.proposedChange, undefined);
        return { summary, question: "" };
      },
    );
    assert.ok("reply" in response);
    const confirmed = await readback(db, id, "yes", signal, never);
    if (!("prompt" in confirmed)) throw Error("no readback");
    return turn(db, id, confirmed.prompt, never, confirmed.meaning);
  };
  db.log(id, "explore");
  await answer("Move search up", "Place search above the catalogue.");
  assert.equal(db.flow(id).discovery?.step, "keep");
  await turn(db, id, "generate both documents", never);
  assert.equal(db.flow(id).discovery?.step, "keep");
  const { result } = await answer(
    "Keep fuzzy matches",
    "Typos must still find matching books.",
  );
  assert.match(result.reply, /Preserve — Typos/);
  assert.doesNotMatch(result.reply, /· explore|: explore/);
  assert.equal(db.flow(id).phase, "review");
  assert.deepEqual(
    commitments(db.notes(id), id).map((n) => n.kind),
    ["requirement", "constraint"],
  );
  const original = reviewedSources(db, id, [], db.notes(id));
  assert.equal(original.length, 2);
  assert.match(String(original[1].original), /Keep fuzzy matches/);
  assert.equal(db.docs(id).length, 0);
});
test("discovery skips empty and conversational workspaces and respects explicit opt out", async (t) => {
  for (const { s, id } of [
    await setup(t, "conversational"),
    await setup(t, "hybrid", ""),
  ]) {
    assert.equal(s.flow(id).phase, "review");
    assert.ok(!s.flow(id).discovery);
  }
  const { s, id } = await setup(t);
  await turn(s, id, "skip discovery", never);
  assert.equal(s.flow(id).phase, "review");
  assert.deepEqual(s.notes(id), []);
});
test("local browser discovery records headings and controls without submitting or adopting them", async (t) => {
  if (
    !existsSync("/usr/bin/google-chrome") ||
    process.env.DELIBERATOR_PREVIEW_URL
  )
    return t.skip();
  const { s, id } = await setup(
    t,
    "hybrid",
    '<h1>Books</h1><input value="private"><button onclick="document.body.innerText=123">Search</button>',
  );
  const { result } = await turn(s, id, "yes", never);
  assert.match(result.reply, /Headings · Books/);
  assert.match(result.reply, /Controls · Search/);
  assert.doesNotMatch(result.reply, /private/);
  assert.equal(s.flow(id).discovery?.step, "change");
  assert.deepEqual(s.notes(id), []);
  assert.match(
    await inspectPage(
      { step: "preview", summary: "", urlKey: "another preview" },
      s.project,
      signal,
    ),
    /unopened/,
  );
});
test("server discovery offers linked examples without treating test names or questions as requirements", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "discover-api-")),
    app = join(root, "app");
  mkdirSync(app);
  const s = new Store(join(root, "history"), app);
  t.after(() => {
    s.db.close();
    rmSync(root, { recursive: true, force: true });
  });
  writeFileSync(join(app, "orders.ts"), "fetch('/api/orders')");
  writeFileSync(join(app, "server.js"), "router.get('/api/orders', list)");
  writeFileSync(
    join(app, "orders.test.ts"),
    "test('Sorting preserves the selected order', check)",
  );
  const id = s.start("Update orders");
  await turn(s, id, "Rework orders", async () => ({
    reply: "Ready",
    context: "hybrid",
    mode: "adaptive",
    notes: [],
    retire: [],
  }));
  const { result } = await turn(s, id, "generate both documents", never);
  assert.match(result.reply, /orders.ts → server.js/);
  const change = await turn(
    s,
    id,
    "Add sorting",
    never,
    "Add sorting to orders.",
  );
  assert.match(change.result.reply, /Sorting preserves/);
  const info = await turn(
    s,
    id,
    "How might I check this?",
    async (input: any) => {
      assert.equal(input.context, "conversational");
      return {
        reply: "Try selecting an order before sorting.",
        notes: [{ kind: "decision", text: "Bogus" }],
      };
    },
  );
  assert.match(info.result.reply, /What must keep/);
  assert.equal(s.notes(id).length, 1);
  assert.equal(s.flow(id).discovery?.step, "keep");
  await turn(s, id, "back to discussion", never);
  assert.equal(s.flow(id).target, undefined);
});
test("both documents distinguish preservation expectations from verified behaviour", async (t) => {
  const { s, id } = await setup(t);
  await turn(s, id, "no", never);
  await turn(s, id, "Change ordering", never, "Sort by author.");
  await turn(s, id, "Keep matching", never, "Preserve matches.");
  const notes = s.notes(id);
  const { saved } = await turn(s, id, "yes", async (input: any) => {
    assert.deepEqual(
      input.requiredNoteIds,
      notes.map((n) => n.id),
    );
    return {
      overview: "Sort the books",
      example: "Search by title",
      details: "Order matching books",
      open: "None",
      steps: ["Search", "Order"],
      visuals: {
        kind: "service",
        pages: [],
        connections: [
          {
            from: "Query",
            to: "Books",
            flow: "search",
            requirements: ["R-001"],
          },
          {
            from: "Books",
            to: "Results",
            flow: "order",
            requirements: ["R-001"],
          },
        ],
      },
      items: [
        {
          id: "R-001",
          text: "Sort matching books by author",
          action: "Search by title",
          expected: "Same matches in author order",
          messages: notes.map((n) => n.source),
          notes: notes.map((n) => n.id),
        },
      ],
    };
  });
  assert.equal(saved.length, 2);
  for (const doc of s.drafts(id)) {
    assert.match(doc.markdown!, /Discovery did not verify/);
    assert.match(doc.markdown!, /\[N2\]/);
  }
});

test("explore follows local branches, reveals tabs and panels, and keeps the full map out of chat", async (t) => {
  if (
    !existsSync("/usr/bin/google-chrome") ||
    process.env.DELIBERATOR_PREVIEW_URL
  )
    return t.skip();
  const { s, id } = await setup(
    t,
    "hybrid",
    `<h1>Books</h1>
 <a href="list.html">Browse</a><a href="about.html">About</a>
 <a href="delete.html">Delete</a><a href="http://example.invalid/">External</a>
 <button onclick="document.body.innerHTML='<h1>Wrong</h1>'">Submit</button>`,
  );
  writeFileSync(
    join(s.project, "about.html"),
    '<h1>About us</h1><a href="/">Home</a>',
  );
  writeFileSync(
    join(s.project, "list.html"),
    `<h1>Library</h1>
 <button role="tab" aria-selected="false" onclick="this.setAttribute('aria-selected','true'); document.querySelector('details').hidden=false">Details</button>
 <details hidden><summary>Chapters</summary><a href="end.html">Read</a></details>`,
  );
  writeFileSync(
    join(s.project, "end.html"),
    '<h1>Chapter one</h1><input value="private">',
  );
  writeFileSync(join(s.project, "delete.html"), "<h1>Wrong</h1>");
  const { result } = await turn(s, id, "explore", never);
  assert.match(result.reply, /Chapter one/);
  const file = result.reply.match(/Journey map · (.+)/)![1];
  const text = readFileSync(file, "utf8");
  assert.match(text, /About us/);
  assert.match(text, /flowchart TD/);
  assert.match(text, /Browse.*Details.*Chapters.*Read.*Chapter one/);
  assert.doesNotMatch(text, /Wrong|private|http:|list\.html/);
  assert.ok(result.reply.length < 900);
  assert.equal(s.notes(id).length, 0);
  assert.equal(s.flow(id).discovery?.step, "change");
});

test("private discovery keeps sign-in out of model requests, notes and history", async (t) => {
  const { s, id } = await setup(t);
  const before = s.history(id);
  const result = await readback(s, id, "sign in as sample", signal, never);
  assert.ok("reply" in result);
  assert.deepEqual(s.history(id), before);
  assert.deepEqual(await readback(s, id, "sign in", signal, never), {
    prompt: "sign in",
  });
  const reply = await turn(s, id, "sign in", never);
  assert.match(reply.result.reply, /interactive terminal/);
  assert.equal(s.notes(id).length, 0);
});
test("manual checkpoints capture a complete multi-screen path without input values or sign-in observations", async (t) => {
  if (
    !existsSync("/usr/bin/google-chrome") ||
    process.env.DELIBERATOR_PREVIEW_URL
  )
    return t.skip();
  const { s } = await setup(
    t,
    "hybrid",
    '<h1>Private account</h1><input type="password"><a href="start.html">Enter demo</a>',
  );
  writeFileSync(
    join(s.project, "start.html"),
    '<h1>Dashboard</h1><a href="review.html">Review</a>',
  );
  writeFileSync(
    join(s.project, "review.html"),
    "<h1>Review</h1><input value=\"private\"><button onclick=\"document.querySelector('h1').innerText='Finished'\">Finish</button>",
  );
  const { preview } = await import("./delivery/preview.ts");
  const { journeys } = await import("./journeys.ts");
  const { chromium } = await import("playwright");
  const site = (await preview(s.project))!;
  t.after(() => site.close());
  const browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome",
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(site.url);
  const origin = new URL(site.url).origin;
  const blocked = await journeys(page, origin, signal);
  assert.equal(blocked?.paths[0].status, "partial");
  assert.doesNotMatch(JSON.stringify(blocked), /Private account|Enter demo/);
  await page.getByText("Enter demo").click();
  let n = 0;
  const map = await journeys(page, origin, signal, async () => {
    if (n++ === 0) {
      await page.getByText("Review").click();
      return "mark 1";
    }
    await page.getByText("Finish", { exact: true }).click();
    return "done 1";
  });
  assert.equal(map?.paths[0].status, "user-confirmed");
  assert.deepEqual(map?.paths[0].steps, ["S1", "Review", "S2", "Finish", "S3"]);
  assert.deepEqual(
    map?.screens.map((s) => s.title),
    ["Dashboard", "Review", "Finished"],
  );
  assert.doesNotMatch(
    JSON.stringify(map),
    /private|start.html|http:|password/i,
  );
  const cancelled = await journeys(page, origin, signal, async () => "cancel");
  assert.equal(cancelled, undefined);
  const incomplete = await journeys(page, origin, signal, async () => "done");
  assert.equal(incomplete?.paths[0].status, "partial");
});

test("section memory resumes, rechecks dependent sources and keeps approved choices scoped", async (t) => {
  if (
    !existsSync("/usr/bin/google-chrome") ||
    process.env.DELIBERATOR_PREVIEW_URL
  )
    return t.skip();
  const { s, id } = await setup(
    t,
    "hybrid",
    '<h1>Store</h1><a href="orders.html">Orders</a><a href="help.html">Help</a>',
  );
  const write = (file: string, body: string) =>
    writeFileSync(join(s.project, file), body);
  write(
    "orders.html",
    '<h1>All orders</h1><button onclick="lookup()">Find</button><script src="orders.js"></script>',
  );
  write("orders.js", 'function lookup(){return fetch("/orders")}');
  write("server.js", 'import "./models.js"; app.get("/orders", validateOrder)');
  write("models.js", "export function validateOrder(){}");
  write("help.html", "<h1>Help centre</h1>");
  const memory = () =>
    featureMemory(s, id, repository(s, files(s.project), "orders"));
  const first = await turn(s, id, "explore", never);
  assert.match(first.result.reply, /Section 1\/2 · Orders/);
  const info = await turn(s, id, "show me what you found", never);
  assert.match(info.result.reply, /orders.js → \/orders → server.js/);
  assert.doesNotMatch(info.result.reply, /help.html/);
  const [orders, help] = memory();
  assert.match(orders.clues.join("\n"), /Find → orders.html → lookup/);
  assert.match(orders.clues.join("\n"), /orders.js → \/orders → server.js/);
  assert.match(orders.clues.join("\n"), /models.js → validateOrder/);
  assert.ok(!help.clues.join("").includes("models.js"));
  assert.equal(orders.open.length, 2);
  assert.deepEqual(
    featureMemory(s, s.start("Other"), repository(s, files(s.project), "")),
    [],
  );
  await turn(s, id, "Sort newest first", never, "List newest orders first.");
  const db = new Store(s.root, s.project);
  t.after(() => db.db.close());
  assert.match(guide(db, id).hint, /Section 1\/2 · Orders.*\nWhat must keep/);
  write("models.js", "export function validateOrder(){return true}");
  const changed = memory();
  assert.deepEqual(
    changed.map((f) => f.stale),
    [true, false],
  );
  assert.deepEqual(changed[0].clues, []);
  const again = await turn(db, id, "explore", never);
  assert.match(again.result.reply, /1 of 2 sections from saved observations/);
  assert.equal(db.flow(id).discovery?.step, "keep");
  await turn(
    db,
    id,
    "Still find order",
    never,
    "Search must find an order by number.",
  );
  assert.match(guide(db, id).hint, /Section 2\/2 · Help/);
  assert.equal(memory()[0].notes.length, 2);
  assert.deepEqual(memory()[0].open, []);
  assert.equal(memory()[1].open.length, 2);
  await turn(db, id, "Improve help", never, "Group questions by topic.");
  await turn(db, id, "Keep FAQ", never, "Every answer remains searchable.");
  assert.equal(db.flow(id).phase, "review");
  assert.equal(commitments(db.notes(id), id).length, 4);
  assert.ok(memory().every((f) => !f.open.length));
});

test("an interrupted browser scan resumes completed branches and expands only the limited branch", async (t) => {
  if (
    !existsSync("/usr/bin/google-chrome") ||
    process.env.DELIBERATOR_PREVIEW_URL
  )
    return t.skip();
  const { s, id } = await setup(
    t,
    "hybrid",
    '<h1>Home</h1><a href="info.html">Info</a><a href="1.html">Browse</a>',
  );
  writeFileSync(join(s.project, "info.html"), "<h1>Information</h1>");
  for (let i = 1; i <= 7; i++)
    writeFileSync(
      join(s.project, i + ".html"),
      "<h1>Page " +
        i +
        "</h1>" +
        (i < 7 ? '<a href="' + (i + 1) + '.html">Continue</a>' : ""),
    );
  const d = s.flow(id).discovery!;
  const stop = new AbortController();
  const run = exploration(s, id, 0, d.entry, true);
  await assert.rejects(
    inspectPage(d, s.project, stop.signal, "explore", undefined, undefined, {
      load: run.progress.load,
      save(...args) {
        run.progress.save(...args);
        stop.abort();
      },
    }),
    /abort/i,
  );
  assert.equal(run.areas.length, 1);
  assert.deepEqual(
    featureMemory(s, id, repository(s, files(s.project), "")),
    [],
  );
  const resumed = await turn(s, id, "explore", never);
  assert.match(resumed.result.reply, /1 of 2 sections from saved observations/);
  assert.match(resumed.result.reply, /Exploration limit reached/);
  const extended = await turn(s, id, "explore", never);
  assert.match(extended.result.reply, /Page 7/);
  assert.doesNotMatch(extended.result.reply, /Exploration limit reached/);
  await turn(s, id, "skip section", never);
  assert.match(guide(s, id).hint, /Section 2\/2 · Browse/);
  assert.equal(s.notes(id).length, 0);
  const memory = featureMemory(s, id, repository(s, files(s.project), ""));
  assert.equal(memory[0].open.length, 2);
  assert.ok(
    JSON.stringify(featureHints(Array(100).fill(memory[0]))).length < 2500,
  );
  assert.equal(
    exploration(s, id, 100, d.entry, false).progress.load(run.areas[0].key).map,
    undefined,
  );
});

test("discovery links verification only to matching, reviewed revisions", () => {
  const project = {
    features: [
      {
        name: "Browse",
        notes: [7],
        path: "Home → Catalogue",
        clues: [],
        open: [],
      },
    ],
    items: [{ id: "R1", notes: [7] }],
    tasks: [
      {
        id: "T1",
        requirement: "R1",
        revision: 1,
        stage: "done",
        snapshot: "abc",
        verdict: "pass",
      },
    ],
    evidence: [
      {
        id: "T1",
        revision: 1,
        snapshot: "abc",
        observation: { ok: true },
        time: "today",
      },
    ],
  };
  const report = () =>
    featureReport(
      project as unknown as import("./delivery/graph.ts").Project,
    ).join("\n");
  assert.match(report(), /Verified · today/);
  project.tasks[0].revision++;
  assert.match(report(), /Verification pending/);
  project.tasks[0].revision--;
  project.tasks[0].stage = "review";
  assert.match(report(), /Verification pending/);
});

test("layout, alternative journeys and candidate rules remain separate from confirmed requirements", async (t) => {
  if (
    !existsSync("/usr/bin/google-chrome") ||
    process.env.DELIBERATOR_PREVIEW_URL
  )
    return t.skip();
  const { s, id } = await setup(
    t,
    "hybrid",
    '<h1>Shop</h1><a href="order.html">Order</a>',
  );
  writeFileSync(
    join(s.project, "order.html"),
    `
    <style>nav,main{display:inline-block;vertical-align:top}nav{width:20%}main{width:75%}</style>
    <header><h1>Basket</h1></header><nav>Menu</nav><main>
    <input type="number" aria-label="Quantity" min="1" max="9" value="724">
    <a href="info.html">Information</a>
    <button aria-expanded="false" onclick="document.querySelector('aside').hidden=false">Details</button>
    <aside role="alert" hidden>private text</aside>
    </main><script src="limits.js"></script>`,
  );
  writeFileSync(join(s.project, "info.html"), "<h1>Guide</h1>");
  writeFileSync(
    join(s.project, "limits.js"),
    'function validate(quantity){if(quantity > 5) throw Error("internal");}',
  );
  const result = await turn(s, id, "explore", never);
  const report = readFileSync(
    result.result.reply.match(/Journey map · (.+)/)![1],
    "utf8",
  );
  assert.match(report, /nav─+\].*\[main/);
  assert.match(report, /Alert visible/);
  assert.doesNotMatch(report, /724|private text|internal/);
  const askLocal = async (text: string) => {
    const routed = await readback(s, id, text, signal, never);
    assert.ok("prompt" in routed);
    return (await turn(s, id, text, never)).result.reply;
  };
  assert.match(await askLocal("show layout"), /Earlier layout/);
  assert.match(await askLocal("show journeys"), /Information/);
  assert.match(await askLocal("show rules"), /above 5.*limits.js#L1/);
  assert.equal(s.notes(id).length, 0);
  await turn(
    s,
    id,
    "Improve layout",
    never,
    "Move the quantity selector to the top.",
  );
  const question = await turn(
    s,
    id,
    "Keep information",
    never,
    "Information still opens the guide.",
  );
  assert.match(question.result.reply, /Quantity · minimum 1, maximum 9/);
  assert.equal(s.flow(id).discovery?.step, "rule");
  const restored = new Store(s.root, s.project);
  try {
    assert.match(guide(restored, id).hint, /minimum 1, maximum 9/);
  } finally {
    restored.db.close();
  }
  await turn(s, id, "yes", never);
  assert.equal(s.notes(id).length, 2);
  const restated = await readback(
    s,
    id,
    "Actually cap at 6",
    signal,
    async () => ({
      summary: "Allow quantities from one to six.",
      question: "",
    }),
  );
  assert.ok("reply" in restated);
  assert.equal(s.notes(id).length, 2);
  const confirmed = await readback(s, id, "yes", signal, never);
  assert.ok("prompt" in confirmed);
  const second = await turn(s, id, confirmed.prompt, never, confirmed.meaning);
  assert.match(second.result.reply, /above 5/);
  assert.match(s.notes(id).at(-1)!.text, /one to six/);
  const recap = await turn(s, id, "skip section", never);
  assert.match(recap.result.reply, /unconfirmed and excluded/);
  assert.equal(s.flow(id).phase, "review");
  const memory = featureMemory(s, id, repository(s, files(s.project), ""));
  const larger = featureHints(
    Array.from({ length: 12 }, (_, i) => ({
      ...memory[0],
      name: "Section " + i,
    })),
  )!;
  assert.equal(larger.omitted, 0);
  assert.equal(
    larger.otherSections.length + larger.unverifiedDiscovery.length,
    12,
  );
  assert.ok(JSON.stringify(larger).length < 2500);
  assert.equal(memory[0].rules.length, 1);
  assert.equal(memory[0].alternatives.length, 1);
  assert.doesNotMatch(
    JSON.stringify(featureHints(memory)),
    /above 5|private text|internal/,
  );
  assert.equal(commitments(s.notes(id), id).length, 3);
  assert.equal(s.docs(id).length, 0);
});

test("simple code checks exclude comments, unrelated data and compound conditions", async () => {
  const { guardClues } = await import("./rule-clues.ts");
  const rules = guardClues(
    "example.ts",
    `
  // if (quantity > 3) throw Error()
  function check(total:number){
    if (total <= 0) return false;
    if (total > 5 && valid) return true;
    if (tokenCount > 10) return false;
    if (total === 1) return "private";
  }`,
  );
  assert.deepEqual(rules, [
    {
      text: "If total is at most 0, the code returns false.",
      source: "example.ts#L4",
    },
  ]);
});

test("command clues work without a recognized extension or manifest", async () => {
  const { analyze, adapters } = await import("./delivery/adapters.ts");
  for (const source of ["my @args = @ARGV;", "# Usage: tally NUM ..."])
    assert.ok(
      analyze("bin/tally", source, adapters).signals.some(
        (x) => x.surface === "command",
      ),
    );
});
