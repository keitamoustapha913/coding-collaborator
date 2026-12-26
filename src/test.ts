import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { Store } from "./store.ts";
import { preview } from "./server.ts";
import type { Response } from "./protocol.ts";

const answer: Response = {
  reply: "OK",
  mode: "critic",
  context: "hybrid",
  notes: [],
  retire: [],
  documents: [],
};
function fixture(t: import("node:test").TestContext) {
  const home = mkdtempSync(join(tmpdir(), "del-test-"));
  const s = new Store(home, "project");
  t.after(() => {
    s.db.close();
    rmSync(home, { recursive: true, force: true });
  });
  return s;
}
test("partial JSON never prints metadata or incomplete escapes", () => {
  const text = 'Line\n"quote" \\ and 🌍';
  const raw = JSON.stringify({ reply: text, notes: ["private"] });
  for (let i = 0; i < raw.length; i++)
    assert.ok(text.startsWith(preview(raw.slice(0, i))));
  assert.equal(preview(raw), text);
  assert.equal(preview('{"reply":"hi\\u00'), "hi");
});
test("session, project and personal scopes survive restart independently", (t) => {
  const s = fixture(t);
  const id = s.start("First");
  s.save(id, s.log(id, "hello"), {
    ...answer,
    notes: ["session", "project", "personal"].map((scope) => ({
      scope,
      text: scope,
      reason: "test",
      kind: "preference",
    })),
  });
  const second = s.start("Next");
  assert.deepEqual(
    s.notes(second).map((n) => n.scope),
    ["project", "personal"],
  );
  const restored = new Store(s.root, "project");
  assert.equal(restored.sessions()[1].mode, "critic");
  assert.equal(restored.history(id).length, 2);
  assert.equal(restored.notes(id).length, 3);
  restored.db.close();
  const other = new Store(s.root, "other");
  assert.deepEqual(
    other.notes(other.start("Other")).map((n) => n.scope),
    ["personal"],
  );
  other.db.close();
});
test("retirement preserves provenance and interrupted prompts", (t) => {
  const s = fixture(t),
    id = s.start("Test");
  s.save(id, s.log(id, "maybe"), {
    ...answer,
    notes: [
      { scope: "session", text: "tags", kind: "alternative", reason: "maybe" },
    ],
  });
  s.save(id, s.log(id, "drop it"), { ...answer, retire: [1] });
  assert.equal(s.notes(id).length, 0);
  assert.equal(s.db.prepare("select retired from notes").get()?.retired, 3);
  s.log(id, "pending");
  assert.equal(s.input(id).prompt, "pending");
});
test("revisions include manual edits in context and leave existing files intact", (t) => {
  const s = fixture(t),
    id = s.start("draft");
  const generate = () =>
    s.save(id, s.log(id, "generate"), {
      ...answer,
      documents: [{ name: "SPEC", markdown: "draft" }],
    })[0];
  const first = generate();
  writeFileSync(first, "edited");
  assert.equal(s.input(id).drafts[0].markdown, "edited");
  assert.notEqual(generate(), first);
  assert.equal(readFileSync(first, "utf8"), "edited");
  assert.equal(s.docs().length, 1);
});
test("permissions and session navigation need no Codex model turn", (t) => {
  const s = fixture(t);
  s.project = process.cwd();
  s.log(s.start("Saved"), "unfinished prompt");
  const result = spawnSync(process.execPath, ["main.ts"], {
    input:
      "/help\n/spec\n/permissions\n2\n/permissions 3\nno\n/new\n/resume\n1\n/exit\n",
    encoding: "utf8",
    env: { ...process.env, PATH: "", DELIBERATOR_HOME: s.root },
  });
  assert.equal(result.status, 0);
  assert.match(
    result.stdout,
    /Available commands  \/new   \/resume   \/help   \/exit/,
  );
  assert.match(result.stdout, /Permissions unchanged · Approve for me/);
  assert.match(result.stdout, /4. Read Only/);
  assert.match(result.stdout, /unfinished prompt/);
});

test("node main.ts falls back from the system Node to bundled Node on Linux", (t) => {
  const system = spawnSync("/usr/bin/node", ["-p", "process.versions.node"], {
    encoding: "utf8",
  });
  if (
    system.status !== 0 ||
    parseInt(system.stdout) >= 24 ||
    spawnSync("/usr/lib/chatgpt/resources/node", ["-v"]).status !== 0
  ) {
    return t.skip("Requires an older system Node and the ChatGPT runtime");
  }
  const result = spawnSync("/usr/bin/node", ["main.ts"], {
    input: "/exit\n",
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: "/usr/bin:/bin",
      DELIBERATOR_HOME: fixture(t).root,
    },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /What are we thinking about today/);
});

test("the model receives the actual saved path when asked about a document", (t) => {
  const s = fixture(t);
  const id = s.start("Calculator");
  const [path] = s.save(id, s.log(id, "Write a spec"), {
    ...answer,
    documents: [{ name: "SPEC", markdown: "# Calculator" }],
  });
  s.log(id, "Where is it?");
  assert.equal(s.input(id).drafts[0].path, path);
});

import { renderDiagram } from "./diagram.ts";
const picture = {
  title: "Fix a mistake",
  steps: ["Enter 8 ÷ 0", "Change 0 to 2", "See 4"],
  branches: [],
};
test("illustrations fit wide and narrow terminals and keep branches distinct", () => {
  assert.match(
    renderDiagram(picture, 80),
    /│ Enter 8 ÷ 0 │ → │ Change 0 to 2 │/,
  );
  const narrow = renderDiagram(
    {
      ...picture,
      branches: [
        { when: "Yes", then: "Keep the result" },
        { when: "No", then: "Try again" },
      ],
    },
    19,
  );
  assert.match(narrow, /↓/);
  assert.match(narrow, /├─ Yes/);
  assert.match(narrow, /└─ No/);
  for (const line of narrow.split("\n")) assert.ok(line.length < 19, line);
  assert.equal(renderDiagram(undefined), "");
});
test("resuming restores the picture and open choice until answered", (t) => {
  const s = fixture(t),
    id = s.start("calc");
  const check = "Automatically select the zero?";
  for (let i = 0; i < 2; i++)
    s.save(id, s.log(id, "show me"), { ...answer, diagram: picture, check });
  assert.deepEqual(s.history(id).at(-1)?.diagram, picture);
  assert.equal(s.history(id).at(-1)?.question, check);
  assert.equal(s.notes(id).length, 1);
  s.save(id, s.log(id, "yes"), { ...answer, retire: [s.notes(id)[0].id] });
  assert.equal(s.notes(id).length, 0);
});
test("paired documents link the original discussion and exclude private notes", (t) => {
  const s = fixture(t),
    id = s.start("calc");
  const source = s.log(id, "Keep it editable");
  const [spec, plan] = s.save(id, source, {
    ...answer,
    diagram: picture,
    notes: [
      {
        scope: "project",
        kind: "requirement",
        text: "Keep it editable",
        reason: "Correction",
      },
      {
        scope: "personal",
        kind: "preference",
        text: "private preference",
        reason: "private",
      },
    ],
    documents: [
      { name: "SPEC", markdown: "R-001 [NEW1]" },
      { name: "BLUEPRINT", markdown: "R-001 [NEW1]" },
    ],
  });
  assert.deepEqual(s.warnings, []);
  for (const path of [spec, plan]) {
    const text = readFileSync(path, "utf8");
    assert.match(text, /\[N1\]\(#note-1\)/);
    assert.ok(text.includes('id="note-1"'));
    assert.ok(text.includes("Message " + source));
    assert.ok(text.includes(path === spec ? "(BLUEPRINT.md)" : "(SPEC.md)"));
    assert.doesNotMatch(text, /private preference/);
    assert.ok(text.includes("Enter 8 ÷ 0"));
  }
  writeFileSync(spec, readFileSync(spec, "utf8") + "Manual addition");
  const draft = s.input(id).drafts.find((d) => d.name === "SPEC")!.markdown!;
  assert.ok(draft.includes("Manual addition"));
  assert.doesNotMatch(draft, /Discussion map/);
  for (let i = 0; i < 45; i++) s.log(id, "More");
  assert.equal(s.original(source)?.body, "Keep it editable");
  s.project = "different";
  assert.equal(s.original(source), undefined);
});
test("review flags missing requirements, unlinked decisions and invented sources", (t) => {
  const s = fixture(t),
    id = s.start("test");
  s.save(id, s.log(id, "test"), {
    ...answer,
    notes: [
      {
        scope: "project",
        kind: "decision",
        text: "save locally",
        reason: "offline",
      },
    ],
    documents: [
      { name: "SPEC", markdown: "R-002 [N999]" },
      { name: "BLUEPRINT", markdown: "R-001" },
    ],
  });
  const warnings = s.warnings.join("\n");
  assert.match(warnings, /Missing from the blueprint — R-002/);
  assert.match(warnings, /Missing from the specification — R-001/);
  assert.match(warnings, /Check the source for N999/);
  assert.match(warnings, /belong in the draft — N1/);
});

test("terminal navigation opens review without a model and never approves it by advancing", (t) => {
  const s = fixture(t);
  s.project = process.cwd();
  const id = s.start("Timer");
  s.save(id, s.log(id, "Make a timer"), answer);
  s.checkpoint(id, { phase: "example" });
  const result = spawnSync(process.execPath, ["main.ts"], {
    input: "/resume\n1\nwhat’s next?\nnext\nnext\n/resume\n1\n/exit\n",
    encoding: "utf8",
    env: { ...process.env, PATH: "", DELIBERATOR_HOME: s.root },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Step 1\/6.*example.*next/i);
  assert.match(result.stdout, /Step 2\/6.*yes/);
  assert.doesNotMatch(result.stdout, /Error:|Step 3/);
  assert.equal(s.flow(id).phase, "review");
  assert.equal(s.docs().length, 0);
  assert.deepEqual(
    s
      .history(id)
      .filter((m) => m.role === "user")
      .map((m) => m.body),
    ["Make a timer", "generate both documents"],
  );
});
