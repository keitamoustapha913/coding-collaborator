import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { Store } from "./store.ts";
import { guide } from "./navigation.ts";
import { pendingReadback, readback } from "./readback.ts";
import { turn } from "./workflow.ts";

const signal = new AbortController().signal;
const never = async () => {
  throw Error("unexpected model call");
};
function example(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "del-meaning-"));
  const s = new Store(root, process.cwd());
  const id = s.start("Timer");
  t.after(() => {
    s.db.close();
    rmSync(root, { recursive: true, force: true });
  });
  return { s, id };
}
test("a misunderstood instruction stays out of project memory until the corrected read-back is confirmed", async (t) => {
  const { s, id } = example(t);
  const first = await readback(
    s,
    id,
    "Make the timer quiet",
    signal,
    async () => ({
      summary: "You want all notifications turned off.",
      question: "",
    }),
  );
  assert.ok("reply" in first && first.reply.includes("Did I get that right"));
  assert.equal(s.history(id).length, 0);
  await readback(s, id, "no", signal, never);
  assert.ok("reply" in (await readback(s, id, "yes", signal, never)));
  const revised = await readback(
    s,
    id,
    "Keep visual alerts",
    signal,
    async (input: any) => {
      assert.match(input.previous, /notifications/);
      assert.equal(input.correction, "Keep visual alerts");
      return {
        summary:
          "The timer should flash when it finishes, without playing a sound.",
        question: "",
      };
    },
  );
  assert.ok("reply" in revised && revised.reply.includes("flash"));
  assert.equal(s.notes(id).length, 0);
  const resumed = new Store(s.root, s.project);
  try {
    assert.match(guide(resumed, id).hint, /flash/);
    const approved = await readback(resumed, id, "yes", signal, never);
    assert.ok("prompt" in approved);
    assert.equal(pendingReadback(resumed, id), undefined);
    await assert.rejects(
      turn(resumed, id, approved.prompt, never, approved.meaning),
    );
    await turn(resumed, id, "retry", async (input: any) => {
      assert.match(input.confirmedUnderstanding, /without playing/);
      return {
        reply: "Here’s the example.",
        context: "hybrid",
        mode: "adaptive",
        notes: [],
        retire: [],
      };
    });
    assert.match(
      String(resumed.history(id)[0].body),
      /Confirmed meaning.*flash/,
    );
  } finally {
    resumed.db.close();
  }
});

test("questions, cancellation, stale state and ambiguity cannot confirm an instruction", async (t) => {
  const { s, id } = example(t);
  assert.deepEqual(await readback(s, id, "Why use a timer?", signal, never), {
    prompt: "Why use a timer?",
  });
  await readback(s, id, "Make it faster", signal, async () => ({
    summary: "",
    question: "Shorter timer or quicker response?",
  }));
  assert.match(guide(s, id).hint, /Shorter/);
  assert.ok("reply" in (await readback(s, id, "yes", signal, never)));
  await readback(s, id, "cancel", signal, never);
  assert.equal(pendingReadback(s, id), undefined);
  await readback(s, id, "Make it green", signal, async () => ({
    summary: "The timer should appear green.",
    question: "",
  }));
  s.checkpoint(id, { phase: "example" });
  const stale = await readback(s, id, "yes", signal, never);
  assert.ok("reply" in stale && stale.reply.includes("changed"));
});

test("the terminal restates a mobile choice and accepts corrections before the separate document review", (t) => {
  const { s, id } = example(t);
  const cli = (input: string) =>
    spawnSync(process.execPath, ["main.ts"], {
      input,
      encoding: "utf8",
      env: { ...process.env, PATH: "", DELIBERATOR_HOME: s.root },
    });
  const first = cli(
    "Write both documents for a calculator web app for desktop and mobile browsers\n2\n/exit\n",
  );
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /physical phone[\s\S]*Did I get that right/);
  assert.equal(s.notes(id + 1).length, 0);
  const second = cli("/resume\n2\nno\n1\nyes\n/exit\n");
  assert.match(
    second.stdout,
    /What did I get wrong[\s\S]*touch emulation only[\s\S]*Step 2\/6/,
  );
  assert.equal(s.flow(id + 1).phase, "review");
  assert.equal(s.docs(id + 1).length, 0);
  assert.equal(s.notes(id + 1).length, 1);
  assert.match(s.notes(id + 1)[0].text, /touch emulation/);
});

test("a negative correction cannot be turned into confirmation of the excluded choice", async (t) => {
  const { s, id } = example(t);
  await turn(s, id, "Generate both documents for a mobile website", never);
  await readback(s, id, "2", signal, never);
  assert.ok(pendingReadback(s, id));
  const result = await readback(s, id, "no real phone", signal, never);
  assert.ok("reply" in result && result.reply.includes("decide later"));
  assert.equal(pendingReadback(s, id), undefined);
  assert.equal(s.notes(id).length, 0);
});

test("a timed out discovery readback retries the same interpretation without accepting it", async (t) => {
  const { s, id } = example(t);
  let calls = 0;
  const result = await readback(
    s,
    id,
    "Make the timer quiet",
    signal,
    async () => {
      if (++calls === 1) throw Error("Codex timed out");
      return { summary: "Silence the timer.", question: "" };
    },
  );
  assert.equal(calls, 2);
  assert.ok("reply" in result && result.reply.includes("Silence the timer."));
  assert.equal(s.history(id).length, 0);
  assert.ok(pendingReadback(s, id));
});
