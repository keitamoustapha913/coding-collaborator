import { guide } from "./navigation.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "./store.ts";
import { turn, request } from "./workflow.ts";
import { validateDraft } from "./documents.ts";
const conversation = {
  reply: "Here is an example.",
  mode: "adaptive",
  context: "conversational",
  notes: [],
  retire: [],
  documents: [{ name: "BLUEPRINT", markdown: "unsolicited" }],
};
const item = {
  id: "R-001",
  text: "Show the time",
  action: "Start at two",
  expected: "Display one after one second",
  notes: [],
  messages: [1],
};
const draft = {
  visuals: {
    kind: "service" as const,
    pages: [],
    connections: [
      { from: "Clock", to: "Timer", flow: "Tick", requirements: ["R-001"] },
      { from: "Timer", to: "Clock", flow: "Done", requirements: ["R-001"] },
    ],
  },
  items: [item],
  overview: "Timer for baking",
  example: "Two minutes",
  details: "Single screen",
  open: "None recorded",
  steps: ["Start", "See time"],
};
function project(t: import("node:test").TestContext) {
  const root = mkdtempSync(join(tmpdir(), "flow-test-"));
  const s = new Store(root, "kitchen");
  const id = s.start("Timer");
  t.after(() => {
    s.db.close();
    rmSync(root, { recursive: true, force: true });
  });
  return { s, id };
}
const never = async () => {
  throw Error("unexpected model call");
};
test("discussion, review, correction, ordered pair and reopening", async (t) => {
  const { s, id } = project(t);
  assert.equal(guide(s, id).stage, 1);
  const stages: string[] = [];
  for (const p of ["Kitchen timer", "Two minute example", "One screen"]) {
    await turn(s, id, p, async () => conversation);
    stages.push(s.flow(id).phase);
  }
  assert.deepEqual(stages, ["example", "scope", "explore"]);
  assert.equal(s.docs().length, 0);
  assert.equal(guide(s, id).next, "generate both documents");
  await turn(s, id, guide(s, id).next!, never);
  assert.equal(guide(s, id).stage, 2);
  assert.equal(guide(s, id).next, undefined);
  assert.equal(s.flow(id).phase, "review");
  await turn(s, id, "Actually, use a small screen", async () => conversation);
  assert.equal(s.flow(id).phase, "review");
  const { saved } = await turn(s, id, "yes", async (input: any) => {
    assert.ok(
      input.transcript.some(
        (m: any) => m.body === "Actually, use a small screen",
      ),
    );
    stages.push(input.name);
    if (input.name === "BLUEPRINT")
      assert.deepEqual(input.checkedSpecification, draft);
    return draft;
  });
  assert.deepEqual(stages.slice(-2), ["SPEC", "BLUEPRINT"]);
  assert.equal(s.flow(id).phase, "saved");
  assert.deepEqual(s.flow(id).blueprint?.items, draft.items);
  assert.equal(saved.length, 2);
  assert.equal(guide(s, id).stage, 3);
  assert.equal(guide(s, id).next, "plan implementation");
  assert.match(guide(s, id).offer!, /Plan implementation/);
  assert.match(readFileSync(saved[1], "utf8"), /\*\*Test\*\*/);
  assert.match(readFileSync(saved[0], "utf8"), /BLUEPRINT.md/);
  const other = s.start("new");
  await turn(s, other, "New topic", async (input: any) => {
    assert.equal(input.previousDiscussion, undefined);
    assert.deepEqual(input.drafts, []);
    return conversation;
  });
});
test("failed validation never advances to blueprint, retry resumes from checked spec after restart", async (t) => {
  const { s, id } = project(t);
  await turn(
    s,
    id,
    "Create the specification and blueprint for a timer",
    never,
  );
  let calls = 0;
  await assert.rejects(
    turn(s, id, "yes", async (input: any) => {
      calls++;
      assert.equal(input.name, "SPEC");
      return {};
    }),
    /SPEC failed checks/,
  );
  assert.equal(calls, 2);
  assert.equal(s.flow(id).phase, "spec");
  assert.match(guide(s, id).line, /Interrupted.*retry/);
  assert.equal(guide(s, id).next, undefined);
  assert.equal(s.docs().length, 0);
  await assert.rejects(
    turn(s, id, "retry", async (input: any) => {
      if (input.name === "SPEC") return draft;
      return { ...draft, items: [{ ...item, expected: "" }] };
    }),
    /BLUEPRINT failed checks/,
  );
  assert.equal(s.flow(id).phase, "blueprint");
  assert.equal(s.docs().length, 0);
  const resumed = new Store(s.root, "kitchen");
  try {
    await turn(resumed, id, "retry", async (input: any) => {
      assert.equal(input.name, "BLUEPRINT");
      assert.deepEqual(input.checkedSpecification, draft);
      return draft;
    });
    assert.equal(resumed.docs().length, 2);
    assert.equal(resumed.conversation(id).length, 4);
  } finally {
    resumed.db.close();
  }
});
test("repair attempt and spec only then blueprint uses the reviewed spec", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "Write a spec for my timer", never);
  let calls = 0;
  await turn(s, id, "yes", async (input: any) => {
    assert.equal(input.name, "SPEC");
    return ++calls === 1 ? { ...draft, items: [] } : draft;
  });
  assert.equal(calls, 2);
  const before = s.docs()[0].path;
  assert.equal(guide(s, id).next, "generate blueprint");
  await turn(s, id, guide(s, id).next!, never);
  const { saved } = await turn(s, id, "yes", async (input: any) => {
    assert.equal(input.name, "BLUEPRINT");
    return draft;
  });
  assert.equal(saved.length, 1);
  assert.equal(s.docs()[1].path, before);
});
test("history outside recent 40 remains available and retries do not duplicate prompts", async (t) => {
  const { s, id } = project(t);
  for (let i = 0; i < 60; i++) s.log(id, "source " + i);
  await assert.rejects(turn(s, id, "Where were we?", never));
  await turn(s, id, "retry", async (input: any) => {
    assert.equal(input.originalRequest, "source 0");
    assert.equal(input.olderDiscussion[14].body, "source 14");
    assert.equal(input.history.at(-1).body, "source 59");
    return conversation;
  });
  assert.equal(s.conversation(id).length, 62);
});
test("app verifies references, numbered requirements and tests", () => {
  const validate = (items: (typeof item)[]) =>
    validateDraft({ ...draft, items }, [], 1, [1], draft);
  assert.throws(() => validate([{ ...item, id: "R-002" }]));
  assert.throws(() => validate([{ ...item, action: "" }]));
  assert.throws(() => validate([{ ...item, messages: [] }]));
  assert.throws(() => validate([item, item]));
  assert.throws(() =>
    validateDraft(
      draft,
      [
        {
          scope: "project",
          kind: "decision",
          id: 12,
          session: 1,
          text: "timer",
          source: 1,
          reason: "",
        },
      ],
      1,
      [1],
    ),
  );
});
test("document routing respects negation and repeated shorthand", () => {
  assert.equal(request("Don't generate a blueprint"), undefined);
  assert.equal(request("Generate them"), "both");
  assert.equal(request("Please draft the specification"), "spec");
});
test("an empty request waits for the idea and corrections are visible on restart", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "Generate both documents", never);
  await turn(s, id, "yes", never);
  assert.equal(s.flow(id).phase, "discussion");
  await turn(s, id, "Timer for baking bread", async () => conversation);
  assert.equal(s.flow(id).phase, "review");
  await turn(s, id, "No alarm", async () => conversation);
  assert.match(String(s.history(id).at(-1)?.body), /No alarm/);
  await turn(s, id, "keep discussing", never);
  assert.equal(s.flow(id).phase, "explore");
  assert.equal(s.docs().length, 0);
});
test("editing a previous file invalidates the review before a model call", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "Timer app", async () => conversation);
  await turn(s, id, "write the spec", never);
  const { saved } = await turn(s, id, "yes", async () => draft);
  await turn(s, id, "write the blueprint", never);
  const { appendFileSync } = await import("node:fs");
  appendFileSync(saved[0], "Change the scope.");
  await turn(s, id, "yes", never);
  assert.equal(s.flow(id).phase, "review");
  assert.equal(s.flow(id).spec, undefined);
});
import { recall } from "./workflow.ts";
test("recall reads the prior task directly, respects project boundaries and leaves review unchanged", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "Kitchen timer", async () => conversation);
  const next = s.start("new");
  await turn(s, next, "Generate both documents for a calculator", never);
  const state = s.flow(next);
  assert.match(
    recall(s, next, "What did we discuss last time?")!,
    /Kitchen timer/,
  );
  assert.match(recall(s, next, "Where are we?")!, /calculator/);
  assert.deepEqual(s.flow(next), state);
  s.project = "elsewhere";
  assert.doesNotMatch(
    recall(s, 0, "What was our previous conversation about?")!,
    /Kitchen timer/,
  );
});

import { cells } from "./diagram.ts";
import { wireframe, validateVisuals, type Visuals } from "./visuals.ts";
import { visualKind } from "./workflow.ts";
const region = {
  weight: 1,
  label: "Folders",
  exampleLines: ["Travel (2)", "Recipes (4)"],
  placement: "Left edge",
  behavior: "Select a folder",
  requirements: ["R-001"],
};
const web: Visuals = {
  kind: "ui",
  connections: draft.visuals.connections,
  pages: [
    {
      name: "Library",
      entry: "Start here",
      states: "Show a clear empty state",
      responsive: "Stack on mobile",
      rows: [
        [{ ...region, label: "Search" }],
        [
          region,
          {
            ...region,
            label: "Bookmarks 收藏",
            weight: 3,
            placement: "Right",
            behavior: "Open details",
          },
        ],
      ],
    },
  ],
};
test("UI layout, architecture and earlier sketches survive into both files with matching anchors", async (t) => {
  const { s, id } = project(t);
  const chart = {
    title: "Find a site",
    steps: ["Search", "Open detail"],
    branches: [],
  };
  await turn(s, id, "A bookmarks web app", async () => ({
    ...conversation,
    diagram: chart,
  }));
  await turn(s, id, "Generate both documents", never);
  const { saved } = await turn(s, id, "yes", async (input: any) => {
    assert.equal(input.requiredKind, "ui");
    assert.deepEqual(input.illustrations, [{ source: 1, chart }]);
    return input.name === "SPEC" ? { ...draft, visuals: web } : draft;
  });
  const layouts = saved.map((path) => {
    const md = readFileSync(path, "utf8");
    assert.match(md, /```mermaid/);
    assert.match(md, /Find a site/);
    assert.match(md, /Sketch ratios are illustrative/);
    assert.match(md, /Stack on mobile/);
    assert.match(md, /Open details/);
    assert.match(md, /\[R-001\]\(#r-001\)/);
    for (const [, anchor] of md.matchAll(/\]\(#((?:flow|screen)-[^)]+)\)/g))
      assert.ok(md.includes('id="' + anchor + '"'));
    return md.split("## Screen layouts")[1].split("## R-001")[0];
  });
  assert.equal(layouts[0], layouts[1]);
  for (const line of wireframe(web.pages[0]).split("\n"))
    assert.equal(cells(line), 78);
});
test("headless API keeps the architecture, excludes page layouts, and refuses broken visual links", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "A lookup API only, no UI", async () => conversation);
  await turn(s, id, "Generate both documents", never);
  const { saved } = await turn(s, id, "yes", async (input: any) => {
    assert.equal(input.requiredKind, "service");
    return draft;
  });
  for (const path of saved) {
    const text = readFileSync(path, "utf8");
    assert.match(text, /flowchart TD/);
    assert.doesNotMatch(text, /Screen layouts|Screen states|Small screens/);
  }
  const ids = new Set(["R-001"]);
  assert.throws(() => validateVisuals(web, ids, "service"));
  assert.throws(() => validateVisuals({ ...web, pages: [] }, ids));
  assert.throws(() => validateVisuals({ ...web, connections: [] }, ids));
  assert.throws(() => validateVisuals(web, new Set(["R-002"])));
  assert.throws(() => validateVisuals(web, new Set([...ids, "R-002"])));
  assert.equal(visualKind(["A dashboard", "Actually backend only"]), "service");
});
test("an explicitly requested second screen cannot be skipped", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "A web app with two screens", async () => conversation);
  await turn(s, id, "Generate both documents", never);
  await assert.rejects(
    turn(s, id, "yes", async () => ({ ...draft, visuals: web })),
    /at least 2 separate screens/,
  );
  assert.equal(s.docs().length, 0);
});
test("notes link back to every requirement that cites them, even after long discussions", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "A lookup service", async () => ({
    ...conversation,
    notes: [
      {
        scope: "project",
        kind: "decision",
        text: "Use ISBN",
        reason: "Precise lookup",
      },
    ],
    diagram: { title: "Lookup by ISBN", steps: ["ISBN", "Book"], branches: [] },
  }));
  for (let i = 0; i < 42; i++) s.log(id, "more detail");
  await turn(s, id, "Generate both documents", never);
  const { saved } = await turn(s, id, "yes", async () => ({
    ...draft,
    items: [{ ...item, notes: [1] }],
  }));
  for (const path of saved) {
    const text = readFileSync(path, "utf8");
    assert.match(text, /Applies to \[R-001\]\(#r-001\)/);
    assert.match(text, /Lookup by ISBN/);
    assert.match(text, /1 active session notes/);
  }
});

test("saved pair offers planning on resume, declining preserves it, changed documents require review", async (t) => {
  const { s } = project(t);
  s.project = process.cwd();
  // The fixture session was created in the kitchen project. Start a CLI-visible one.
  const cli = s.start("Timer");
  await turn(s, cli, "Write both documents for a timer", never);
  const { saved } = await turn(s, cli, "yes", async () => draft);
  const { spawnSync } = await import("node:child_process");
  const result = spawnSync(process.execPath, ["main.ts"], {
    input: "/resume\n" + cli + "\nno\n/exit\n",
    encoding: "utf8",
    env: { ...process.env, PATH: "", DELIBERATOR_HOME: s.root },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Step 3\/6.*Plan implementation now.*yes\/no/);
  assert.match(result.stdout, /What would you like to discuss/);
  assert.equal(guide(s, cli).next, "plan implementation");
  const { appendFileSync } = await import("node:fs");
  appendFileSync(saved[0], "changed");
  assert.equal(guide(s, cli).next, "generate both documents");
  assert.equal(guide(s, cli).offer, undefined);
});

test("returning from planning to edit a requirement locks the old plan and republishes linked revisions only after approval", async (t) => {
  const { s, id } = project(t);
  const { isDelivery, delivery } = await import("./delivery/control.ts");
  const { load, plan } = await import("./delivery/plan.ts");
  const { mkdirSync } = await import("node:fs");
  s.project = join(s.root, "workspace");
  mkdirSync(s.project);
  const session = s.start("Timer");
  await turn(s, session, "Write both documents for a timer", never);
  const pair = await turn(s, session, "yes", async () => draft);
  const signal = new AbortController().signal;
  const opts = { signal, notify: () => {}, pause: () => false, ask: never };
  const old = await plan(
    s,
    session,
    async (role) => {
      if (role === "analyst") return { files: [], assessment: "Small CLI" };
      if (role === "planner")
        return {
          tasks: [
            {
              id: "R-001",
              title: "Show time",
              writes: ["timer.js"],
              reads: [],
              depends: [],
            },
          ],
          journey: "Start timer",
        };
      return {
        approved: true,
        reason: "OK",
        examples: ["R-001", "FINAL"].map((id) => ({
          id,
          change: { action: "start", expected: "time" },
          preserve: [],
        })),
      };
    },
    signal,
    () => {},
  );
  assert.equal(guide(s, session).stage, 4);
  for (const prompt of [
    "back",
    "requirements",
    "back to the specification",
    "edit blueprint",
    "cancel",
  ]) {
    assert.equal(
      isDelivery(prompt, guide(s, session).stage === 4 ? old : undefined),
      false,
    );
    await turn(s, session, prompt, never);
  }
  assert.equal(guide(s, session).stage, 4);
  const change = "Change R-001 to show seconds";
  assert.equal(isDelivery(change, old), false);
  const result = await turn(s, session, change, async (input: any) => {
    assert.match(input.discussionFocus, /requirements/);
    assert.equal(input.drafts.length, 2);
    return { ...conversation, reply: "Show seconds." };
  });
  assert.match(result.result.reply, /Update the specification and blueprint/);
  assert.equal(guide(s, session).stage, 2);
  assert.equal(s.docs(session).length, 2);
  await assert.rejects(delivery(s, session, "approve plan", opts), /changed/);
  const resumed = new Store(s.root, s.project);
  try {
    const correction = resumed.flow(session).revision!.changes[0];
    const updated = await turn(resumed, session, "yes", async (input: any) => {
      assert.deepEqual(input.revision.changes, [correction]);
      return {
        ...draft,
        items: [{ ...item, text: "Show seconds", messages: [1, correction] }],
      };
    });
    assert.equal(updated.saved.length, 2);
    for (const file of updated.saved)
      assert.match(readFileSync(file, "utf8"), /Show seconds/);
    assert.doesNotMatch(readFileSync(pair.saved[0], "utf8"), /Show seconds/);
    assert.equal(guide(resumed, session).next, "plan implementation");
    assert.equal(load(resumed, session)?.status, "proposed");
    await assert.rejects(
      delivery(resumed, session, "approve plan", opts),
      /changed/,
    );
  } finally {
    resumed.db.close();
  }
});

test("blueprint and specification corrections bypass planning and require a source link", async (t) => {
  const { s, id } = project(t);
  const { isDelivery } = await import("./delivery/control.ts");
  await turn(s, id, "Write both documents for a timer", never);
  await turn(s, id, "yes", async () => draft);
  const old = s.docs(id);
  for (const section of ["blueprint", "specification"]) {
    const change = "Revise the " + section + ": show minutes";
    assert.equal(
      isDelivery(change, {
        status: "proposed",
      } as import("./delivery/graph.ts").Project),
      false,
    );
    await turn(s, id, change, async () => conversation);
    assert.equal(s.flow(id).revision?.section, section);
    await turn(s, id, "no", never);
    assert.equal(guide(s, id).next, "review changes");
    await turn(s, id, guide(s, id).next!, never);
    assert.equal(guide(s, id).stage, 2);
  }
  await assert.rejects(
    turn(s, id, "yes", async () => draft),
    /correction message/,
  );
  assert.deepEqual(s.docs(id), old);
});

test("mobile ambiguity pauses before review, survives restart and cannot become a phone prerequisite", async (t) => {
  const { s, id } = project(t);
  const first = await turn(
    s,
    id,
    "Write both documents for a calculator web app for desktop and mobile browsers",
    never,
  );
  assert.match(
    first.result.reply,
    /Simulate.*desktop browser[\s\S]*real phone/,
  );
  assert.equal(guide(s, id).stage, 1);
  for (const prompt of [
    "yes",
    "why?",
    "generate both documents",
    "not sure",
    "1 or 2?",
  ]) {
    await turn(s, id, prompt, never);
    assert.equal(s.flow(id).phase, "clarify");
    assert.equal(s.docs(id).length, 0);
  }
  const resumed = new Store(s.root, s.project);
  try {
    const recap = await turn(resumed, id, "1", never);
    assert.equal(resumed.flow(id).phase, "review");
    assert.match(recap.result.reply, /responsive mode/);
    const notes = resumed.notes(id);
    assert.equal(notes.length, 1);
    let repaired = false;
    const pair = await turn(resumed, id, "yes", async (input: any) => {
      assert.equal(input.mobileVerification, "responsive");
      if (input.validationError) repaired = true;
      return {
        ...draft,
        visuals: web,
        items: [
          {
            ...item,
            notes: [notes[0].id],
            action:
              input.name === "SPEC" && !input.validationError
                ? "Test on a physical phone"
                : "Use responsive mode",
          },
        ],
      };
    });
    assert.ok(repaired);
    for (const file of pair.saved)
      assert.match(readFileSync(file, "utf8"), /touch emulation/);
    assert.equal(pair.saved.length, 2);
  } finally {
    resumed.db.close();
  }
});

test("questions, conflicting expectations and assumptions are resolved separately before approval", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "Timer for baking", async () => ({
    ...conversation,
    notes: [
      {
        scope: "session",
        kind: "assumption",
        text: "Times use minutes.",
        reason: "units",
      },
      {
        scope: "session",
        kind: "question",
        text: "Should it ring?",
        reason: "sound",
      },
      {
        scope: "session",
        kind: "contradiction",
        text: "One timer or multiple timers?",
        reason: "scope",
      },
    ],
  }));
  const first = await turn(s, id, "generate both documents", never);
  assert.match(first.result.reply, /multiple timers/);
  assert.doesNotMatch(first.result.reply, /minutes|ring/);
  await turn(s, id, "yes", never);
  assert.equal(s.flow(id).clarification?.kind, "contradiction");
  await turn(s, id, "Only one timer", never);
  assert.equal(s.flow(id).clarification?.kind, "question");
  await turn(s, id, "no", never);
  assert.equal(s.flow(id).clarification?.kind, "assumption");
  await turn(s, id, "yes", never);
  assert.equal(s.flow(id).phase, "review");
  assert.equal(s.docs(id).length, 0);
  assert.equal(s.notes(id).filter((n) => n.kind === "decision").length, 3);
});

test("an explicit mobile decision is remembered and a later correction replaces it", async (t) => {
  const { s, id } = project(t);
  await turn(
    s,
    id,
    "A mobile website. Use desktop browser emulation only.",
    async () => conversation,
  );
  await turn(s, id, "generate both documents", never);
  assert.equal(s.flow(id).phase, "review");
  assert.match(s.notes(id)[0].text, /touch emulation/);
  await turn(
    s,
    id,
    "Actually test on a real phone too",
    async () => conversation,
  );
  assert.equal(s.notes(id).length, 1);
  assert.match(s.notes(id)[0].text, /physical phone/);
  assert.equal(s.flow(id).phase, "review");
});
test("deferring a question keeps it open without creating a decision", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "A website to collect phone numbers", async () => ({
    ...conversation,
    check: "Which format?",
  }));
  await turn(s, id, "generate both documents", never);
  assert.equal(s.flow(id).clarification?.kind, "question");
  const recap = await turn(s, id, "leave open", never);
  assert.match(recap.result.reply, /Still open[\s\S]*Which format/);
  assert.equal(s.flow(id).phase, "review");
  assert.equal(s.notes(id)[0].kind, "question");
});

test("calculator scope exclusions do not reopen an explicit browser choice", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "A mobile calculator website", async () => conversation);
  await turn(
    s,
    id,
    "Use desktop responsive mode with touch emulation. No accounts or test files.",
    async () => conversation,
    "Use desktop responsive mode with touch emulation. No accounts or test files.",
  );
  const recap = await turn(s, id, "generate both documents", never);
  assert.equal(s.flow(id).phase, "review");
  assert.doesNotMatch(recap.result.reply, /Confirmed meaning/);
  const other = s.start("Unresolved");
  await turn(
    s,
    other,
    "A mobile website. Use responsive mode or a real phone",
    async () => conversation,
  );
  await turn(s, other, "generate both documents", never);
  assert.equal(s.flow(other).clarification?.kind, "mobile");
});

test("excluding real phones alone does not add a mobile layout requirement", async (t) => {
  const { s, id } = project(t);
  await turn(
    s,
    id,
    "Verify the calculator website in desktop Chrome. No real phone or external services.",
    async () => conversation,
  );
  await turn(s, id, "generate both documents", never);
  assert.equal(s.flow(id).phase, "review");
  assert.ok(!s.notes(id).some((n) => /touch emulation/i.test(n.text)));
});

test("desktop only retires stale emulation despite a paraphrase naming the excluded tools", async (t) => {
  const { s, id } = project(t);
  await turn(
    s,
    id,
    "A mobile website. Use responsive mode.",
    async () => conversation,
  );
  assert.ok(s.notes(id).some((n) => /touch emulation/i.test(n.text)));
  await turn(
    s,
    id,
    "Desktop only. Remove mobile verification.",
    async () => conversation,
    "Remove responsive mode and touch emulation.",
  );
  assert.ok(!s.notes(id).some((n) => /touch emulation/i.test(n.text)));
});

test("a previous project's testing choices are available for recall but never silently supplied to a fresh session", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "Test this website on a physical phone", async () => ({
    ...conversation,
    notes: [
      {
        scope: "project",
        kind: "constraint",
        text: "Use device A",
        reason: "For this release",
      },
      {
        scope: "project",
        kind: "preference",
        text: "Use short replies",
        reason: "Across this project",
      },
    ],
  }));
  const other = s.start("Unrelated");
  await turn(s, other, "A new website", async (input: any) => {
    assert.equal(input.previousDiscussion, undefined);
    assert.deepEqual(
      input.notes.map((n: any) => n.text),
      ["Use short replies"],
    );
    return conversation;
  });
  await turn(s, other, "generate both documents", never);
  assert.equal(s.flow(other).phase, "review");
  assert.ok(s.notes(id).some((n) => n.text === "Use device A"));
});

test("mobile support can be discussed without choosing a device or test method", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "Generate both documents for a mobile website", never);
  assert.equal(s.flow(id).phase, "clarify");
  await turn(s, id, "decide later", never);
  assert.equal(s.flow(id).phase, "review");
  assert.ok(!s.notes(id).some((n) => n.kind === "decision"));
});
test("shared project brief links requirements and tests without silently dropping design differences", async () => {
  const { projectBrief, inventoryBrief } =
    await import("./delivery/contract.ts");
  const design = {
    ...item,
    text: "Use a clock",
    expected: "Also play a sound",
    messages: [2],
    notes: [3],
  };
  const brief = projectBrief(draft, { ...draft, items: [design] });
  assert.deepEqual(brief.outcomes[0].messages, [1, 2]);
  assert.deepEqual(brief.outcomes[0].notes, [3]);
  assert.equal(brief.outcomes[0].test, undefined);
  assert.equal(brief.outcomes[0].testExpected, design.expected);
  assert.equal(brief.outcomes[0].design, design.text);
  assert.equal(inventoryBrief(brief).outcomes[0].action, item.action);
  assert.throws(
    () => projectBrief(draft, { ...draft, items: [] }),
    /does not match/,
  );
});

test("older diagrams and the question behind a short answer survive discussion and both drafts", async (t) => {
  const { s, id } = project(t);
  const chart = {
    title: "When time runs out",
    steps: ["Finish", "Play sound"],
    branches: [],
  };
  await turn(s, id, "Timer for baking", async () => ({
    ...conversation,
    diagram: chart,
    check: "Play a sound?",
    reply: "The oven is in another room.",
  }));
  for (let i = 0; i < 42; i++) s.log(id, "Example " + i);
  await turn(s, id, "Use the first example", async (input: any) => {
    assert.deepEqual(input.olderDiscussion[1].diagram, chart);
    assert.equal(input.olderDiscussion[1].question, "Play a sound?");
    return {
      ...conversation,
      retire: s
        .notes(id)
        .filter((n) => n.kind === "question")
        .map((n) => n.id),
    };
  });
  await turn(s, id, "Generate both documents", never);
  const checked: string[] = [];
  await turn(s, id, "yes", async (input: any) => {
    assert.equal(input.transcript[1].body, "The oven is in another room.");
    assert.equal(input.transcript[1].question, "Play a sound?");
    assert.deepEqual(input.illustrations[0].chart, chart);
    checked.push(input.name);
    return draft;
  });
  assert.deepEqual(checked, ["SPEC", "BLUEPRINT"]);
});

test("recap distinguishes alternatives and consequences from agreed choices", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "Discuss timer options", async () => ({
    ...conversation,
    notes: [
      {
        scope: "session",
        kind: "decision",
        text: "Use sound",
        reason: "The oven is out of sight",
      },
      {
        scope: "session",
        kind: "alternative",
        text: "Use a flashing light",
        reason: "Alternative proposal",
      },
      {
        scope: "session",
        kind: "implication",
        text: "Muted devices may miss the alert",
        reason: "Audio depends on volume",
      },
    ],
  }));
  const { result } = await turn(s, id, "Generate both documents", never);
  assert.match(
    result.reply,
    /Requirements and limits.*Use sound.*Options discussed.*flashing light.*Consequences to check.*Muted devices/s,
  );
  assert.equal(s.docs().length, 0);
});

test("blueprint adopts only the matching specification check and renders the full test", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "Timer for baking", async () => conversation);
  await turn(s, id, "Generate both documents", never);
  await turn(s, id, "yes", async (input: any) =>
    input.name === "SPEC"
      ? draft
      : {
          ...draft,
          items: [{ ...item, specCheck: item.id, action: "", expected: "" }],
        },
  );
  const result = { ...s.flow(id).blueprint!, visuals: draft.visuals };
  assert.equal(result.items[0].specCheck, item.id);
  assert.equal(result.items[0].action, item.action);
  assert.equal(result.items[0].expected, item.expected);
  const md = s.drafts(id).find((d) => d.name === "BLUEPRINT")!.markdown!;
  assert.match(md, /Shared check.*R-001/);
  assert.ok(md.includes(item.expected));
  const { resolveChecks } = await import("./documents.ts");
  const { projectBrief } = await import("./delivery/contract.ts");
  assert.equal(projectBrief(draft, result).outcomes[0].specCheck, item.id);
  for (const change of [
    { specCheck: "R-002" },
    { action: "Different" },
    { expected: "Later" },
  ]) {
    const bad = { ...result, items: [{ ...result.items[0], ...change }] };
    assert.throws(() => resolveChecks(bad, draft));
    assert.throws(() => projectBrief(draft, bad));
  }
});

test("document timeouts retry only the interrupted draft with unchanged context", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "Timer for baking", async () => conversation);
  await turn(s, id, "Generate both documents", never);
  const seen = new Map<string, string>();
  const calls: string[] = [];
  await turn(s, id, "yes", async (input: any) => {
    calls.push(input.name);
    if (!seen.has(input.name)) {
      seen.set(input.name, JSON.stringify(input));
      throw Error(
        input.name === "SPEC" ? "Codex timed out" : "Codex disconnected",
      );
    }
    assert.equal(JSON.stringify(input), seen.get(input.name));
    if (input.name === "BLUEPRINT")
      assert.deepEqual(input.checkedSpecification, draft);
    return draft;
  });
  assert.deepEqual(calls, ["SPEC", "SPEC", "BLUEPRINT", "BLUEPRINT"]);
  assert.equal(s.docs().length, 2);
});
test("generation retry is bounded, respects cancellation and ignores other failures", async () => {
  const { retryGeneration } = await import("./retry-generation.ts");
  for (const [problem, abort, expected] of [
    ["Codex timed out", false, 2],
    ["Permission denied", false, 1],
    ["Codex timed out", true, 1],
  ] as const) {
    const c = new AbortController();
    let calls = 0;
    await assert.rejects(
      retryGeneration(c.signal, async () => {
        calls++;
        if (abort) c.abort(Error("stopped"));
        throw Error(problem);
      }),
      new RegExp(abort ? "stopped" : problem),
    );
    assert.equal(calls, expected);
  }
});

test("Run 39 drawing weights stay out of agent context while explicit geometry survives", async () => {
  const { projectBrief } = await import("./delivery/contract.ts");
  const visuals = structuredClone(web);
  visuals.pages[0].rows[1][0].placement = "Left edge at exactly 240px";
  const d = { ...draft, visuals };
  const page = projectBrief(d, d).visuals.pages[0];
  assert.doesNotMatch(JSON.stringify(page), /"weight"/);
  assert.equal(page.rows[1][0].placement, "Left edge at exactly 240px");
  assert.equal(page.rows[1][1].behavior, "Open details");
  assert.equal(visuals.pages[0].rows[1][1].weight, 3);
});

test("keyed blueprint inherits verified sources and keeps additional checks in specification order", async (t) => {
  const { s, id } = project(t);
  await turn(s, id, "Timer for baking", async () => conversation);
  await turn(s, id, "Generate both documents", never);
  const second = { ...item, id: "R-002", text: "Play a sound" };
  const spec = { ...structuredClone(draft), items: [item, second] };
  spec.visuals.connections[0].requirements.push(second.id);
  const implementation = {
    "R-002": {
      text: "Connect the sound",
      extraNotes: [],
      extraMessages: [1],
      additionalCheck: { action: "Mute audio", expected: "No sound" },
    },
    "R-001": "Use a clock",
  };
  const { items, visuals, ...header } = draft;
  await turn(s, id, "yes", async (input: any, guide, format: any) => {
    if (input.name === "SPEC") return spec;
    assert.deepEqual(format.properties.implementation.required, [
      "R-001",
      "R-002",
    ]);
    assert.equal(format.properties.implementation.additionalProperties, false);
    return { ...header, implementation };
  });
  const result = s.flow(id).blueprint!.items;
  assert.deepEqual(
    result.map((x) => x.id),
    ["R-001", "R-002"],
  );
  assert.deepEqual(result[0], {
    ...item,
    text: "Use a clock",
    specCheck: item.id,
  });
  assert.deepEqual(result[1], {
    ...second,
    text: "Connect the sound",
    action: "Mute audio",
    expected: "No sound",
  });
  const { expandBlueprint, validateDraft, resolveChecks } =
    await import("./documents.ts");
  for (const bad of [
    {},
    { "R-001": "only" },
    { "R-001": "one", "R-003": "unknown" },
  ]) {
    assert.throws(
      () =>
        expandBlueprint(
          { ...header, implementation: bad as Record<string, string> },
          spec,
        ),
      /exactly/,
    );
  }
  const invalid = expandBlueprint(
    {
      ...header,
      implementation: {
        ...implementation,
        "R-002": { ...implementation["R-002"], extraMessages: [999] },
      },
    },
    spec,
  );
  assert.throws(
    () => validateDraft(resolveChecks(invalid, spec), [], id, [1], spec),
    /valid user message/,
  );
});
test("conditional yes or no answers retain the whole condition without selecting an alternative", async () => {
  const { clarificationAnswer } = await import("./clarifications.ts");
  const answer = (subject: string, text: string) =>
    clarificationAnswer(
      { kind: "question", subject, prompt: subject, ids: [4] },
      text,
    );
  for (const subject of [
    "If a save fails, should we allow retry?",
    "When a job finishes, can we close the dialog?",
  ]) {
    for (const text of ["yes", "no"]) {
      const decision = answer(subject, text);
      assert.equal(decision?.notes[0].text, subject + " — " + text);
      assert.deepEqual(decision?.retire, [4]);
    }
  }
  for (const subject of [
    "If it fails, should we retry or close?",
    "When it ends, what should happen?",
    "If it fails, should we retry? Should we log it?",
  ])
    assert.equal(answer(subject, "yes"), undefined);
});
