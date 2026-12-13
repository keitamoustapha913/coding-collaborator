import { renderDiagram, type Diagram } from "./diagram.ts";

export type Note = {
  id: number;
  source: number;
  session: number;
  scope: string;
  kind: string;
  text: string;
  reason: string;
};
export const marker = "<!-- deliberator:map -->";
const end = "<!-- /deliberator:map -->";
export function draftBody(text: string) {
  const start = text.indexOf(marker);
  if (start < 0) return text;
  const finish = text.indexOf(end, start);
  return (
    text.slice(0, start) + (finish < 0 ? "" : text.slice(finish + end.length))
  );
}
const plain = (s: string) =>
  s
    .replace(/\s+/g, " ")
    .replace(/[\\`*_<>[\]|]/g, "\\$&")
    .trim();

export function requirements(text: string) {
  return new Set(text.match(/\b(?:R|REQ)-\d+\b/g) ?? []);
}

export function discussionMap(
  markdown: string,
  name: string,
  session: number,
  notes: Note[],
  added: number[],
  diagram: Diagram | undefined,
  peer?: { name: string; path: string; body: string },
  pictures: { source: number; chart: Diagram }[] = [],
) {
  const active = new Map(
    notes.filter((n) => n.scope !== "personal").map((n) => [n.id, n]),
  );
  const cited = new Set<number>();
  const warnings: string[] = [];
  // Turn model references into local links only after SQLite assigned IDs.
  const body = draftBody(markdown)
    .trimEnd()
    .replace(/\[(N|NEW)(\d+)\](?:\(#note-\d+\))?/g, (_, kind, num) => {
      const id = kind === "N" ? Number(num) : added[Number(num) - 1];
      if (!active.has(id)) {
        warnings.push("Check the source for " + kind + num);
        return "**Source needs review**";
      }
      cited.add(id);
      return "[N" + id + "](#note-" + id + ")";
    });
  // Index only the generated source lines. Mentions in diagrams are not evidence.
  const backLinks = new Map<number, string[]>();
  let requirement = "";
  for (const line of body.split("\n")) {
    if (line.startsWith("## "))
      requirement = /^## (R(?:EQ)?-\d+)$/.exec(line)?.[1] ?? "";
    if (!requirement || !line.startsWith("Sources · ")) continue;
    for (const [, id] of line.matchAll(/\[N(\d+)\]\(#note-\d+\)/g)) {
      const links = backLinks.get(Number(id)) ?? [];
      links.push("[" + requirement + "](#" + requirement.toLowerCase() + ")");
      backLinks.set(Number(id), links);
    }
  }
  const selected = [...active.values()].filter(
    (n) => n.session === session || cited.has(n.id),
  );
  const ownNotes = selected.filter((n) => n.session === session);
  const parts = [
    body,
    marker,
    "## Discussion map",
    ownNotes.length +
      " active session notes · " +
      ownNotes.filter((n) => n.kind === "decision").length +
      " decisions · " +
      ownNotes.filter((n) => n.kind === "requirement").length +
      " requirement notes · " +
      pictures.length +
      (pictures.length === 1 ? " earlier sketch" : " earlier sketches"),
  ];

  if (peer) {
    parts.push("[Open the " + peer.name.toLowerCase() + "](" + peer.path + ")");
    const own = requirements(body),
      other = requirements(draftBody(peer.body));
    const [spec, plan] = name === "SPEC" ? [own, other] : [other, own];
    if (!spec.size)
      warnings.push(
        "No numbered requirements found to compare across documents.",
      );
    const missing = [...spec].filter((id) => !plan.has(id));
    const extra = [...plan].filter((id) => !spec.has(id));
    if (missing.length)
      warnings.push("Missing from the blueprint — " + missing.join(", "));
    if (extra.length)
      warnings.push("Missing from the specification — " + extra.join(", "));
  }
  const picture = renderDiagram(diagram, 72);
  if (picture) parts.push("```text\n" + picture + "\n```");
  const gaps = selected.filter(
    (n) =>
      !cited.has(n.id) &&
      ["decision", "requirement", "constraint", "scope"].includes(n.kind),
  );
  if (gaps.length)
    warnings.push(
      "Check whether these notes belong in the draft — " +
        gaps.map((n) => "N" + n.id).join(", "),
    );
  if (!cited.size && !/Sources · Message \d+/.test(body))
    warnings.push("No discussion notes were linked in the draft.");
  if (warnings.length)
    parts.push(
      "### Check before relying on this draft\n\n" +
        warnings.map((w) => "- " + w).join("\n"),
    );
  if (selected.length)
    parts.push(
      "To read the original wording, ask Deliberator “Show message " +
        selected[0].source +
        "” in this project.",
    );
  const groups = [
    [
      "Decisions and requirements",
      ["decision", "requirement", "constraint", "scope"],
    ],
    ["Still open", ["question", "contradiction", "assumption"]],
    [
      "Other ideas and consequences",
      ["alternative", "implication", "preference"],
    ],
  ] as const;
  for (const [title, kinds] of groups) {
    const members = selected.filter((n) =>
      (kinds as readonly string[]).includes(n.kind),
    );
    if (!members.length) continue;
    parts.push("### " + title);
    for (const n of members) {
      parts.push(
        '<a id="note-' +
          n.id +
          '"></a>\n\n**N' +
          n.id +
          " · " +
          n.kind +
          "** — " +
          plain(n.text) +
          (n.reason ? "\n\n" + plain(n.reason) : "") +
          (backLinks.has(n.id)
            ? "\n\nApplies to " + backLinks.get(n.id)!.join(", ")
            : "") +
          "\n\n_Session " +
          n.session +
          " · Message " +
          n.source +
          " · " +
          (cited.has(n.id) ? "Linked in draft" : "For review") +
          "_",
      );
    }
  }
  if (pictures.length) {
    parts.push(
      "## Earlier discussion sketches",
      "These examples record how ideas evolved. They may include alternatives that were later rejected. Follow the numbered requirements and current design above when they differ.",
    );
    for (const { source, chart } of pictures) {
      const linked = selected
        .filter((n) => n.source === source)
        .map((n) => "[N" + n.id + "](#note-" + n.id + ")");
      const diagramText = renderDiagram(chart, 72).replaceAll("```", "ˋˋˋ");
      parts.push(
        "### Message " +
          source +
          (linked.length ? " · " + linked.join(" · ") : ""),
        "```text\n" + diagramText + "\n```",
      );
    }
  }
  parts.push(end);
  return { text: parts.join("\n\n") + "\n", warnings };
}
