import type { JourneyMap } from "./journeys.ts";

export type Layout = {
  width: number;
  height: number;
  regions: {
    name: string;
    x: number;
    y: number;
    w: number;
    h: number;
    controls: string[];
  }[];
};
export type RuleClue = { text: string; source: string };
type View = JourneyMap["screens"][number];

export function layoutLines(layout?: Layout) {
  if (!layout?.regions.length) return [];
  const { width, height, regions } = layout;
  return [
    width + " × " + height + " px · positions from page top left",
    ...regions.map((r) => {
      const side =
        r.w > width * 0.75
          ? "wide"
          : r.x + r.w / 2 < width * 0.38
            ? "left"
            : r.x + r.w / 2 > width * 0.62
              ? "right"
              : "middle";
      const band =
        r.y >= height
          ? "below fold"
          : r.y < height * 0.25
            ? "top"
            : r.y > height * 0.7
              ? "bottom"
              : "middle";
      return (
        "[" +
        band +
        " · " +
        side +
        "] " +
        r.name +
        " (" +
        r.x +
        ", " +
        r.y +
        " · " +
        r.w +
        " × " +
        r.h +
        ")" +
        (r.controls.length ? " → " + r.controls.join(", ") : "")
      );
    }),
  ];
}
export function layoutPreview(layout?: Layout) {
  return layoutLines(layout)
    .slice(1, 5)
    .map((v) => v.split(" (")[0])
    .join("  ")
    .slice(0, 145);
}

export function changeBetween(from: View, to: View) {
  const added = (before: string[], after: string[]) =>
    after.filter((v) => !before.includes(v));
  const signals = (v: View) => [
    ...(v.signals ?? []),
    ...v.controls,
    ...(v.layout?.regions ?? [])
      .map((r) => r.name)
      .filter((n) =>
        ["form", "table", "dialog", "aside", "navigation", "nav"].includes(n),
      ),
  ];
  const shown = added(signals(from), signals(to)),
    gone = added(signals(to), signals(from));
  return (
    [
      from.title !== to.title ? "Opened " + to.title : "",
      shown.length ? "Appeared · " + shown.slice(0, 4).join(", ") : "",
      gone.length ? "Disappeared · " + gone.slice(0, 4).join(", ") : "",
    ]
      .filter(Boolean)
      .join(" / ") || "View changed"
  );
}
export function describePath(
  map: JourneyMap,
  path: JourneyMap["paths"][number],
) {
  const views = new Map(map.screens.map((s) => [s.id, s]));
  const steps = path.steps;
  const end = views.get(steps.at(-1)!)!;
  const result =
    steps.length > 2
      ? changeBetween(views.get(steps.at(-3)!)!, end)
      : "No visible outcome recorded";
  return {
    status: path.status,
    route: steps
      .map((v, i) => (i % 2 ? "[" + v + "]" : views.get(v)?.title))
      .join(" → "),
    result,
    end,
  };
}

// Keep horizontal placement proportional. Nested regions get their own
// line so overlapping labels never hide each other in a narrow terminal.
export function sketch(layout?: Layout) {
  if (!layout?.regions.length || !layout.width) return [];
  const rows: { y: number; line: string }[] = [];
  const col = (n: number) =>
    Math.max(0, Math.min(54, Math.round((n * 54) / layout.width)));
  for (const region of layout.regions) {
    const x = col(region.x),
      w = Math.max(region.name.length + 2, col(region.x + region.w) - x);
    const row = rows.at(-1);
    const box = "[" + region.name.padEnd(w - 2, "─") + "]";
    if (row && Math.abs(region.y - row.y) < 8 && row.line.length <= x)
      row.line = row.line.padEnd(x) + box;
    else rows.push({ y: region.y, line: " ".repeat(x) + box });
  }
  return rows.map((r) => r.line);
}
