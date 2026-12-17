import { retryGeneration } from "../retry-generation.ts";
import type { Store } from "../store.ts";
import type { Agent } from "./agents.ts";
import { hash } from "./workspace.ts";

// Persist generated drafts and correction feedback, never review verdicts,
// workspace contents, tool permissions or approval state.
export function planningCheckpoint(
  s: Store,
  id: number,
  digest: string,
  ask: Agent,
  notify: (message: string) => void,
) {
  s.db.exec(
    "CREATE TABLE IF NOT EXISTS planning_progress(session INTEGER PRIMARY KEY, digest TEXT, data TEXT)",
  );
  const row = s.db
    .prepare("SELECT data FROM planning_progress WHERE session=? AND digest=?")
    .get(id, digest);
  type Entry = { key: string; value: any };
  const progress: {
    files?: string[];
    analyst?: Entry;
    planner?: Entry;
    feedback?: Entry;
  } = row ? JSON.parse(String(row.data)) : {};
  const save = () =>
    s.db
      .prepare(
        "INSERT OR REPLACE INTO planning_progress(session,digest,data) VALUES(?,?,?)",
      )
      .run(id, digest, JSON.stringify(progress));
  const call: Agent = async (role, data, signal) => {
    signal.throwIfAborted();
    if (role !== "analyst" && role !== "planner")
      return ask(role, data, signal);
    const key = hash(JSON.stringify(data));
    if (progress[role]?.key === key) {
      notify(
        "Resuming saved " +
          (role === "analyst" ? "inventory" : "plan") +
          " after checking its inputs",
      );
      return structuredClone(progress[role]!.value);
    }
    if (role === "analyst") delete progress.planner;
    delete progress.feedback;
    let request = data;
    const value = await retryGeneration(
      signal,
      () => ask(role, request, signal),
      () => {
        if (role === "planner" && "repair" in data && !("rebuild" in data)) {
          request = { ...data, rebuild: true };
          notify(
            "Planning repair interrupted. Rebuilding the same sections with independent guidance.",
          );
          return;
        }
        notify(
          "Connection interrupted. Retrying the same " +
            (role === "analyst" ? "inventory" : "plan") +
            " request once.",
        );
      },
    );
    progress[role] = { key, value: structuredClone(value) };
    save();
    return value;
  };
  return {
    call,
    files: progress.files ?? [],
    remember(paths: string[]) {
      progress.files = paths;
      save();
    },
    feedback: (key: string) =>
      progress.feedback?.key === key ? progress.feedback.value : undefined,
    correct(key: string, value: unknown) {
      progress.feedback = { key, value };
      save();
    },
    clear() {
      s.db.prepare("DELETE FROM planning_progress WHERE session=?").run(id);
    },
  };
}
