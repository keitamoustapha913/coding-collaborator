import { createHash, randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";

// Supplementary diagnostics for a Python check that already has a private
// scratch directory. Never emit paths, credentials or application data.
// The post-run directory check happens BEFORE the controller removes scratch.
export function storageProbe(scratch: string, script: string) {
  if (
    !/sqlite3|deliberator_(?:runner|asgi)/.test(script) ||
    /^\s*from __future__ import/m.test(script)
  )
    return;
  const nonce = randomUUID();
  const hook = String.raw`
import os,sys,hashlib,threading
root=os.path.realpath(${JSON.stringify(scratch)})
local=threading.local()
seen=set()
def digest(s):
    return hashlib.sha256(os.fsencode("${nonce}"+s)).hexdigest()
def observe(event,args):
    if event not in ("sqlite3.connect","sqlite3.connect/handle"): return
    try:
        if event=="sqlite3.connect":
            local.path=None
            file=os.path.realpath(os.fsdecode(args[0]))
            if file.startswith(root+os.sep) and not os.path.lexists(file):
                local.path=file
            return
        file=getattr(local,"path",None)
        local.path=None
        if not file or file in seen or len(seen)>=32 or not os.path.isfile(file): return
        seen.add(file)
        top=os.path.relpath(file,root).split(os.sep)[0]
        os.write(2,("\x1e${nonce}:"+digest(top)+":"+digest(file)+"\x1f").encode("ascii"))
    except Exception:
        pass
sys.addaudithook(observe)
`;
  return {
    prefix: "exec(" + JSON.stringify(hook) + ", {})\n",
    read(stderr: string) {
      const files = new Map<string, string>();
      const clean = stderr.replace(
        new RegExp(
          "\\x1e" + nonce + ":([a-f0-9]{64}):([a-f0-9]{64})\\x1f",
          "g",
        ),
        (_, top, file) => {
          files.set(file, top);
          return "";
        },
      );
      if (!files.size) return { stderr: clean };
      const present = new Set(
        readdirSync(scratch).map((name) =>
          createHash("sha256")
            .update(nonce + name)
            .digest("hex"),
        ),
      );
      return {
        stderr: clean,
        storage: {
          newScratchSQLiteFiles: files.size,
          absentBeforeControllerCleanup: [...files.values()].filter(
            (top) => !present.has(top),
          ).length,
        },
      };
    },
  };
}
