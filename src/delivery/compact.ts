// Only the outgoing agent copy is modified. Keep the saved evidence verbatim.
const marker = "Computed styles, label overflow, scripts and resources ";

export function compactReadings(observation: {
  output: string;
  journey: { clicks: string[]; output: string }[];
  repeatedLayoutValues?: Record<string, unknown>;
}) {
  const values = new Map<string, number>();
  const lines = observation.output.split("\n");
  const layouts = new Map<number, Record<string, unknown>[]>();
  // Only process canonical JSON from the browser driver. Unknown log formats
  // stay verbatim. Resource order and mismatched measurements are significant.
  for (const [i, line] of lines.entries()) {
    if (!line.startsWith(marker)) continue;
    const raw = line.slice(marker.length);
    try {
      const rows = JSON.parse(raw);
      if (
        !Array.isArray(rows) ||
        JSON.stringify(rows) !== raw ||
        !rows.every((r) => r && typeof r === "object" && !Array.isArray(r))
      )
        continue;
      layouts.set(i, rows);
      for (const row of rows)
        for (const value of Object.values(row)) {
          const key = JSON.stringify(value);
          if (key.length >= 60) values.set(key, (values.get(key) ?? 0) + 1);
        }
    } catch {
      continue;
    }
  }
  const refs = new Map<string, string>();
  for (const [key, count] of values)
    if (count > 1) refs.set(key, "L" + (refs.size + 1));
  if (refs.size) {
    const table = Object.fromEntries(
      [...refs].map(([key, id]) => [id, JSON.parse(key)]),
    );
    const updated = lines.slice();
    for (const [i, rows] of layouts) {
      for (const row of rows)
        for (const [field, value] of Object.entries(row)) {
          const id = refs.get(JSON.stringify(value));
          if (id) row[field] = { layoutRef: id };
        }
      updated[i] = marker + JSON.stringify(rows);
    }
    const output = updated.join("\n");
    if (
      output.length + JSON.stringify(table).length + 60 <
      observation.output.length
    ) {
      observation.output = output;
      observation.repeatedLayoutValues = table;
    }
  }

  // Compress only a verified run of identical clicks, never digits inside
  // a displayed value. Preserve the actual and preceding displays exactly.
  for (const { clicks, output } of observation.journey) {
    if (!Array.isArray(clicks) || clicks.length < 24) continue;
    const prefix =
      clicks.join(" ") +
      " → " +
      JSON.stringify(output) +
      " expected " +
      JSON.stringify(output);
    const runs: { button: string; repeat: number }[] = [];
    for (const label of clicks) {
      const last = runs.at(-1);
      if (last && last.button === label) last.repeat++;
      else runs.push({ button: label, repeat: 1 });
    }
    const actions = "Clicks " + JSON.stringify(runs);
    if (actions.length >= clicks.join(" ").length) continue;
    observation.output = observation.output
      .split("\n")
      .map((line) => {
        if (
          line !== prefix &&
          !line.startsWith(prefix + " (preceding display ")
        )
          return line;
        return actions + line.slice(clicks.join(" ").length);
      })
      .join("\n");
  }
}

// Strip exact generated paragraphs only when their full content travels in
// the same task. Any custom instructions, links and new checks stay intact.
export function compactDesign(task: {
  design?: string;
  action?: string;
  expected?: string;
  outcome: { text?: string };
  acceptance?: import("./acceptance.ts").Acceptance;
}) {
  if (!task.design) return;
  const fragments: string[] = [];
  if (task.outcome.text)
    fragments.push("**Required behavior** — " + task.outcome.text);
  const a = task.acceptance;
  for (const ex of [
    task,
    ...(a ? [a.change, ...(a.preserve ?? []), a.blueprint] : []),
  ]) {
    if (ex?.action && ex.expected)
      fragments.push(
        "**Test** — " + ex.action + "\n\n**Expected result** — " + ex.expected,
      );
  }
  let body = "\n\n" + task.design.trim() + "\n\n";
  for (const text of fragments)
    body = body.replace("\n\n" + text + "\n\n", "\n\n");
  task.design = body.trim();
  if (!task.design) delete task.design;
}

// Keep every file, in order, and leave the approved brief and user exchanges
// intact. A plan repair may repeat the same reads in the graph and task.
export function shareReadSets(data: any) {
  const sets = new Map<
    string,
    Set<{ reads: string[] | { readSet: string } }>
  >();
  for (const tasks of [
    data.proposal?.tasks,
    data.previousProposal?.tasks,
    data.repair?.graph,
    data.repair?.tasks,
    data.prior,
  ]) {
    if (!Array.isArray(tasks)) continue;
    for (const t of tasks) {
      if (
        !Array.isArray(t?.reads) ||
        !t.reads.every((p: unknown) => typeof p === "string")
      )
        continue;
      const key = JSON.stringify(t.reads);
      if (key.length < 180) continue;
      if (!sets.has(key)) sets.set(key, new Set());
      sets.get(key)!.add(t);
    }
  }
  const shared: Record<string, string[]> = {};
  let index = 0;
  for (const [key, tasks] of sets) {
    if (tasks.size < 2) continue;
    const id = "F" + ++index;
    shared[id] = JSON.parse(key);
    for (const t of tasks) t.reads = { readSet: id };
  }
  if (index) data.sharedReadSets = shared;
}
