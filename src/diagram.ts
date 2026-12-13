import { stripVTControlCharacters } from "node:util";

export type Diagram = {
  title: string;
  steps: string[];
  branches: { when: string; then: string }[];
};

const label = (s: string) =>
  stripVTControlCharacters(s)
    .replace(/[\x00-\x1f\x7f-\x9f\s]+/gu, " ")
    .trim();
const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export function cells(s: string) {
  let total = 0;
  for (const { segment } of segments.segment(s)) {
    total +=
      /[\p{Emoji_Presentation}\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7af\uf900-\ufaff\uff01-\uff60\ufe0f]/u.test(
        segment,
      )
        ? 2
        : 1;
  }
  return total;
}
export function wrap(s: string, width: number) {
  const lines: string[] = [];
  let row = "";
  for (const word of s.split(" ")) {
    if (row && cells(row) + 1 + cells(word) > width) {
      lines.push(row);
      row = "";
    }
    if (row) row += " ";
    for (const { segment } of segments.segment(word)) {
      if (cells(row) + cells(segment) > width) {
        lines.push(row);
        row = "";
      }
      row += segment;
    }
  }
  if (row) lines.push(row);
  return lines;
}
export function renderDiagram(chart: Diagram | undefined, columns = 80) {
  if (!chart) return "";
  const steps = chart.steps.map(label).filter(Boolean);
  const forks = chart.branches.map(
    (b) => label(b.when) + " → " + label(b.then),
  );
  if (!steps.length && !forks.length) return "";
  const width = Math.min(100, Math.max(10, columns - 1));
  const rows = wrap(label(chart.title), width);
  const sizes = steps.map((s) => cells(s) + 4);
  if (
    steps.length &&
    !forks.length &&
    sizes.reduce((a, b) => a + b, 0) + 3 * (steps.length - 1) <= width
  ) {
    for (const [left, right] of [
      ["╭", "╮"],
      ["│", "│"],
      ["╰", "╯"],
    ]) {
      const mid = left === "│";
      rows.push(
        steps
          .map(
            (s, i) =>
              left + (mid ? " " + s + " " : "─".repeat(sizes[i] - 2)) + right,
          )
          .join(mid ? " → " : "   "),
      );
    }
  } else {
    const box = Math.min(width, Math.max(7, ...sizes));
    steps.forEach((s, i) => {
      if (i) rows.push("   ↓");
      rows.push("╭" + "─".repeat(box - 2) + "╮");
      for (const line of wrap(s, box - 4))
        rows.push("│ " + line + " ".repeat(box - 3 - cells(line)) + "│");
      rows.push("╰" + "─".repeat(box - 2) + "╯");
    });
    forks.forEach((s, i) => {
      const last = i === forks.length - 1;
      const lines = wrap(s, width - 6);
      lines.forEach((line, j) =>
        rows.push(
          "   " + (j ? (last ? "   " : "│  ") : last ? "└─ " : "├─ ") + line,
        ),
      );
    });
  }
  return rows.join("\n");
}
