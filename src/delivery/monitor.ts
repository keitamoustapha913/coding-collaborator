import { watch, existsSync, type FSWatcher } from "node:fs";
import { join, dirname } from "node:path";
import { watched, type Project } from "./graph.ts";
import { signature } from "./workspace.ts";

// No agent runs while waiting. The monitor only wakes the scheduler if the
// contents of a file in a completed task's dependency set actually change.
export function monitor(root: string, p: Project, wake: () => void) {
  const handles: FSWatcher[] = [];
  let timer: NodeJS.Timeout | undefined;
  const inputs = p.tasks.filter(
    (t) => t.stage === "done" && t.origin !== "integration" && t.snapshot,
  );
  function changed() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        if (inputs.some((t) => signature(root, watched(t)) !== t.snapshot))
          wake();
      } catch {
        /* Out-of-scope paths require explicit intervention. */
      }
    }, 300);
  }
  const dirs = new Set<string>();
  for (const file of inputs.flatMap(watched)) {
    let dir = dirname(join(root, file));
    while (!existsSync(dir) && dir !== root) dir = dirname(dir);
    dirs.add(dir);
  }
  for (const dir of dirs) {
    try {
      const handle = watch(dir, { persistent: false }, changed);
      handle.on("error", changed);
      handles.push(handle);
    } catch {
      /* recheck on next terminal interaction */
    }
  }
  changed();
  return () => {
    clearTimeout(timer);
    handles.forEach((handle) => handle.close());
  };
}
