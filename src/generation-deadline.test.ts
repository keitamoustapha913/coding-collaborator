import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appServer, generationDeadline } from "./server.ts";

test("continuous notifications cannot extend a generation beyond its absolute deadline", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "stream-deadline-"));
  const path = process.env.PATH;
  t.after(() => {
    process.env.PATH = path;
    rmSync(dir, { recursive: true, force: true });
  });
  writeFileSync(
    join(dir, "codex"),
    `#!${process.execPath}
const readline=require("node:readline")
readline.createInterface({input:process.stdin}).on("line",line=>{
 const p=JSON.parse(line)
 if(p.method==="initialize")console.log(JSON.stringify({id:p.id,result:{}}))
 if(p.method==="turn/start")setInterval(()=>console.log(JSON.stringify({method:"item/agentMessage/delta",params:{threadId:"test",delta:"a"}})),10)
})
`,
    { mode: 0o700 },
  );
  process.env.PATH = dir + ":" + path;
  let seen = 0;
  await assert.rejects(
    appServer(
      dir,
      [],
      AbortSignal.timeout(3000),
      (request) => request("turn/start", { threadId: "test" }, true),
      () => {
        seen++;
      },
      undefined,
      500,
    ),
    /Codex timed out/,
  );
  assert.ok(seen > 2);
  assert.ok(
    generationDeadline("planner", '{"repair":{}}') <
      generationDeadline("planner", '{"repair":{},"rebuild":true}'),
  );
});

test("a live verifier update targets its own active turn without restarting it", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "active-verifier-"));
  const prior = process.env.PATH;
  t.after(() => {
    process.env.PATH = prior;
    rmSync(dir, { recursive: true, force: true });
  });
  writeFileSync(
    join(dir, "codex"),
    `#!${process.execPath}
const readline=require("node:readline");
let starts=0
readline.createInterface({input:process.stdin}).on("line",line=>{
 const p=JSON.parse(line)
 if(p.method==="initialize")console.log(JSON.stringify({id:p.id,result:{}}))
 if(p.method==="turn/start"){starts++; console.log(JSON.stringify({id:p.id,result:{turn:{id:"active"}}}))}
 if(p.method==="turn/steer"){
  console.log(JSON.stringify({id:p.id,result:{}}))
  console.log(JSON.stringify({method:"turn/completed",params:{threadId:"thread",turn:{starts,...p.params}}}))
 }
})`,
    { mode: 0o700 },
  );
  process.env.PATH = dir;
  let released = false;
  const turn = await appServer(
    dir,
    [],
    new AbortController().signal,
    (r) => r("turn/start", { threadId: "thread" }, true),
    undefined,
    undefined,
    4000,
    (send) => {
      send("hint");
      return () => {
        released = true;
      };
    },
  );
  assert.deepEqual(turn, {
    starts: 1,
    threadId: "thread",
    expectedTurnId: "active",
    input: [{ type: "text", text: "hint" }],
  });
  assert.ok(released);
});

test("only isolated background final authoring receives the longer bounded deadline", () => {
  const job = {
    draftOnly: true,
    task: { origin: "integration" },
    isolateScenarios: true,
    finalChecklist: ["change"],
  };
  const deadline = (fields: object) =>
    generationDeadline("verifier", JSON.stringify({ ...job, ...fields }));
  assert.equal(deadline({}), 315000);
  for (const fields of [
    { draftOnly: false },
    { task: { origin: "planned" } },
    { isolateScenarios: false },
    { finalChecklist: [] },
    { repairTemplate: {} },
  ])
    assert.equal(deadline(fields), 240000);
  assert.equal(generationDeadline("reviewer", JSON.stringify(job)), 240000);
});

test("late peer hints do not interrupt a streaming verifier draft", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "streaming-verifier-"));
  const prior = process.env.PATH;
  t.after(() => {
    process.env.PATH = prior;
    rmSync(dir, { recursive: true, force: true });
  });
  writeFileSync(
    join(dir, "codex"),
    `#!${process.execPath}
const readline=require("node:readline");
let hints=0;
readline.createInterface({input:process.stdin}).on("line",line=>{
 const p=JSON.parse(line);
 if(p.method==="initialize")console.log(JSON.stringify({id:p.id,result:{}}));
 if(p.method==="turn/start"){
  console.log(JSON.stringify({id:p.id,result:{turn:{id:"active"}}}));
  console.log(JSON.stringify({method:"item/agentMessage/delta",params:{threadId:"thread",delta:"{"}}));
  setTimeout(()=>console.log(JSON.stringify({method:"turn/completed",params:{threadId:"thread",turn:{hints}}})),100);
 }
 if(p.method==="turn/steer")hints++;
})`,
    { mode: 0o700 },
  );
  process.env.PATH = dir;
  let deliver: ((text: string) => void) | undefined;
  let attempted = false;
  const turn = await appServer(
    dir,
    [],
    new AbortController().signal,
    (r) => r("turn/start", { threadId: "thread" }, true),
    (method) => {
      if (method === "item/agentMessage/delta" && deliver) {
        attempted = true;
        deliver("late hint");
      }
    },
    undefined,
    4000,
    (send) => {
      deliver = send;
      return () => {
        deliver = undefined;
      };
    },
  );
  assert.ok(attempted);
  assert.deepEqual(turn, { hints: 0 });
});
