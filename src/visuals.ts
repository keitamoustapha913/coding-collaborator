import { cells, wrap } from "./diagram.ts";

type Region = {
  label: string;
  weight: number;
  exampleLines: string[];
  placement: string;
  behavior: string;
  requirements: string[];
};
type Page = {
  name: string;
  entry: string;
  rows: Region[][];
  responsive: string;
  states: string;
};
// Region weights only drive the plain-text drawing. Keep approved sizing
// instructions in placement, responsive rules and requirement text.
export function layoutPages(pages: Page[]) {
  return pages.map((page) => ({
    ...page,
    rows: page.rows.map((row) => row.map(({ weight: _, ...region }) => region)),
  }));
}
type Edge = { from: string; to: string; flow: string; requirements: string[] };
export type Visuals = {
  kind: "ui" | "service";
  connections: Edge[];
  pages: Page[];
};

const str = { type: "string" };
const list = (items: object) => ({ type: "array", items });
const record = (properties: object) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
export const visualSchema = record({
  kind: { type: "string", enum: ["ui", "service"] },
  connections: list(
    record({ from: str, to: str, flow: str, requirements: list(str) }),
  ),
  pages: list(
    record({
      name: str,
      entry: str,
      rows: list(
        list(
          record({
            label: str,
            weight: { type: "integer" },
            exampleLines: list(str),
            placement: str,
            behavior: str,
            requirements: list(str),
          }),
        ),
      ),
      responsive: str,
      states: str,
    }),
  ),
});
export const visualInstructions = `Design the visuals from the agreed product, taking earlier conversation diagrams as evidence, not commitments.
Use kind ui for anything with a human-facing screen (including mixed frontend and API); service for headless work such as API only, library, background job. Respect requiredKind when set.
In ALL cases connections describe architecture and data flow. Use stable short component names, identical spelling for repeated nodes, direction from sender to receiver, flow says what data moves and when, using at most eight words per arrow. Include entry, processing, storage if any, return and failure paths. Include at least two links. Each connection and each region cites the relevant R-001 style requirement IDs in requirements. Cover EVERY requirement across connections and regions.
Service has pages []. For UI include EVERY page, important panel or dialog, in navigation order. Give each a name and entry (how reached, purpose and exit). Rows are top to bottom. Each row has 1–6 regions from left to right with a short visible label and integer weight 1–6 for relative width (1 and 3 means quarter and three quarters). Weights are drawing hints only. Put user-approved sizing constraints in the linked requirement and placement. Never derive a required ratio from a sketch. Group repeated keys into one region per row listing all controls in order in exampleLines. Use multiple rows for header, body and controls as needed. In exampleLines show 1–5 short lines of actual visible text per region (not descriptions). Use sample values and square brackets for controls, e.g. ["[Search bookmarks...]   [Clear]"] or ["Inbox (4)", "Travel (2)"]. For each region explain placement including alignment, order, sizing, content and exact controls. Behavior explains actions, destinations and feedback. Specify states (initial, empty, busy, error, success as applicable) and only the resizing behavior actually requested. Leave responsive empty if unspecified. Mark unconfirmed design details as proposals and distinguish them from decisions. No images, markup, diagram code or files. The app draws all diagrams.`;

const present = (value: string) =>
  typeof value === "string" &&
  !!value.trim() &&
  !/^(tbd|todo|n\/a)$/i.test(value.trim());
export function validateVisuals(
  v: Visuals,
  ids: Set<string>,
  required?: Visuals["kind"],
) {
  if (
    !v ||
    !["ui", "service"].includes(v.kind) ||
    (required && required !== v.kind)
  )
    throw Error("Provide visual design for " + (required || "the product"));
  if (!Array.isArray(v.connections) || v.connections.length < 2)
    throw Error("Architecture needs at least two connections.");
  const linked = new Set<string>();
  function refs(values: string[]) {
    if (
      !Array.isArray(values) ||
      !values.length ||
      values.some((id) => !ids.has(id))
    )
      throw Error("Every connection and region needs valid requirement IDs.");
    values.forEach((id) => linked.add(id));
  }
  for (const edge of v.connections) {
    if (![edge.from, edge.to, edge.flow].every(present))
      throw Error("Missing component or data flow.");
    refs(edge.requirements);
  }
  if (
    !Array.isArray(v.pages) ||
    (v.kind === "service" ? v.pages.length !== 0 : v.pages.length === 0)
  )
    throw Error("UI needs page layouts. Services must have none.");
  for (const page of v.pages) {
    if (
      ![page.name, page.entry, page.states].every(present) ||
      typeof page.responsive !== "string" ||
      !page.rows?.length
    )
      throw Error(
        "Include page navigation, states, layout and resizing rules.",
      );
    for (const row of page.rows) {
      if (!Array.isArray(row) || !row.length || row.length > 6)
        throw Error("Use one to six regions per row.");
      for (const r of row) {
        if (
          ![r.label, r.placement, r.behavior].every(present) ||
          !Array.isArray(r.exampleLines) ||
          !r.exampleLines.length ||
          !r.exampleLines.every(present) ||
          !Number.isInteger(r.weight) ||
          r.weight < 1 ||
          r.weight > 6
        )
          throw Error(
            "Every region needs a label, exampleLines, placement, behavior and weight 1–6.",
          );
        refs(r.requirements);
      }
    }
  }
  const missing = [...ids].filter((id) => !linked.has(id));
  if (missing.length)
    throw Error("Missing visual references for " + missing.join(", "));
}
const single = (s: string) => s.replace(/[\x00-\x1f\s]+/g, " ").trim();
const table = (s: string) => single(s).replace(/[\\|`<>[\]*_]/g, "\\$&");
const mermaid = (s: string) =>
  single(s).replace(/["#&<>|`%{}\\]/g, (c) => "#" + c.charCodeAt(0) + ";");
const refs = (ids: string[]) =>
  ids.map((id) => "[" + id + "](#" + id.toLowerCase() + ")").join(", ");
function architecture(edges: Edge[]) {
  const nodes = new Map<string, string>();
  function node(s: string) {
    const key = single(s);
    if (!nodes.has(key)) nodes.set(key, "C" + (nodes.size + 1));
    return nodes.get(key)!;
  }
  // Keep the graph legible. The adjacent table preserves the complete text.
  function arrow(text: string) {
    const words = single(text).split(" ");
    return mermaid(words.slice(0, 9).join(" ") + (words.length > 9 ? "…" : ""));
  }
  const links = edges.map(
    (e, i) =>
      "  " +
      node(e.from) +
      ' -->|"' +
      (i + 1) +
      ". " +
      arrow(e.flow) +
      '"| ' +
      node(e.to),
  );
  return [
    "```mermaid",
    "flowchart TD",
    ...[...nodes].map(
      ([label, id]) => "  " + id + '["' + mermaid(label) + '"]',
    ),
    ...links,
    "```",
  ].join("\n");
}
// Keep borders aligned even when neighbouring rows have different proportions.
export function wireframe(page: Page) {
  const out: string[] = [];
  let index = 0;
  for (const row of page.rows) {
    const total = row.reduce((n, r) => n + r.weight, 0);
    const available = 77 - row.length;
    const widths = row.map((r) =>
      Math.max(8, Math.floor((available * r.weight) / total)),
    );
    let balance = available - widths.reduce((a, b) => a + b, 0);
    while (balance) {
      const widest = widths.indexOf(Math.max(...widths));
      const delta = Math.sign(balance);
      widths[widest] += delta;
      balance -= delta;
    }
    const lines = row.map((r, i) =>
      [
        ++index + ". " + r.label,
        ...r.exampleLines.filter((line) => single(line) !== single(r.label)),
      ].flatMap((line) =>
        wrap(single(line).replaceAll("`", "'"), widths[i] - 2),
      ),
    );
    const border = "+" + widths.map((w) => "-".repeat(w)).join("+") + "+";
    if (out.length) {
      const previous = out.pop()!;
      out.push(
        [...border].map((c, i) => (previous[i] === "+" ? "+" : c)).join(""),
      );
    } else out.push(border);
    for (let i = 0; i < Math.max(...lines.map((l) => l.length)); i++) {
      out.push(
        "|" +
          lines
            .map((l, j) => {
              const line = l[i] || "";
              return " " + line + " ".repeat(widths[j] - 1 - cells(line));
            })
            .join("|") +
          "|",
      );
    }
    out.push(border);
  }
  return out.join("\n");
}
export function illustrations(v: Visuals) {
  const sections = [
    "## Architecture and data flow",
    architecture(v.connections),
    [
      "| Step | From | What happens | To | Requirements |",
      "| --- | --- | --- | --- | --- |",
      ...v.connections.map(
        (e, i) =>
          '| <a id="flow-' +
          (i + 1) +
          '"></a>' +
          (i + 1) +
          " | " +
          table(e.from) +
          " | " +
          table(e.flow) +
          " | " +
          table(e.to) +
          " | " +
          refs(e.requirements) +
          " |",
      ),
    ].join("\n"),
  ];
  if (v.pages.length)
    sections.push(
      "## Screen layouts",
      "Read rows from top to bottom and regions from left to right. Sample content illustrates the layout. Brackets indicate controls. Widths are approximate. Sketch ratios are illustrative. Only explicitly agreed dimensions are mandatory. The placement rules below each sketch take precedence.",
    );
  for (const [i, p] of v.pages.entries()) {
    sections.push(
      '<a id="screen-' + (i + 1) + '"></a>',
      "### Screen " + (i + 1) + " · " + table(p.name),
      p.entry,
      "```text\n" + wireframe(p) + "\n```",
    );
    let num = 0;
    const rows = [
      "| Region | Row · column | Illustrative width | Placement and content | Interaction | Requirements |",
      "| --- | --- | --- | --- | --- | --- |",
    ];
    p.rows.forEach((row, y) => {
      const total = row.reduce((n, r) => n + r.weight, 0);
      row.forEach((r, x) =>
        rows.push(
          '| <a id="screen-' +
            (i + 1) +
            "-region-" +
            ++num +
            '"></a>' +
            num +
            ". " +
            table(r.label) +
            " | " +
            (y + 1) +
            " · " +
            (x + 1) +
            " | " +
            r.weight +
            "/" +
            total +
            " | " +
            table(r.placement) +
            " | " +
            table(r.behavior) +
            " | " +
            refs(r.requirements) +
            " |",
        ),
      );
    });
    sections.push(
      rows.join("\n"),
      "**Screen states** — " + p.states,
      ...(p.responsive.trim() ? ["**Small screens** — " + p.responsive] : []),
    );
  }
  return sections.join("\n\n");
}
export function related(v: Visuals, id: string) {
  return [
    ...v.connections.flatMap((e, i) =>
      e.requirements.includes(id)
        ? ["[Flow " + (i + 1) + "](#flow-" + (i + 1) + ")"]
        : [],
    ),
    ...v.pages.flatMap((p, i) =>
      p.rows
        .flat()
        .flatMap((r, j) =>
          r.requirements.includes(id)
            ? [
                "[Screen " +
                  (i + 1) +
                  " · region " +
                  (j + 1) +
                  "](#screen-" +
                  (i + 1) +
                  "-region-" +
                  (j + 1) +
                  ")",
              ]
            : [],
        ),
    ),
  ].join(" · ");
}
