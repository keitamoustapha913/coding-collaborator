#!/usr/bin/env node
// Keep this entry point valid CommonJS even on Node 12. Only a recent
// runtime should load the TypeScript modules and built-in SQLite.
const [major, minor] = process.versions.node.split(".").map(Number);
if (major > 24 || (major === 24 && minor >= 12)) {
  import("./src/main.ts").catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
} else {
  const { spawnSync } = require("child_process");
  const { join } = require("path");
  const child = spawnSync("/bin/sh", [join(__dirname, "deliberator")], {
    stdio: "inherit",
  });
  if (child.error) throw child.error;
  process.exitCode = child.status == null ? 1 : child.status;
}
