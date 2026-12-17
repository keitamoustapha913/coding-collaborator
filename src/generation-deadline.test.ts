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
