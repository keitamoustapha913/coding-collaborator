import { content } from "./workspace.ts";

// Reviewer text is advisory. Only the existing product inventory can authorize
// a path. Never resolve a basename by guessing between multiple directories.
export function recoverSources(
  root: string,
  inventory: string[],
  sources: { path: string; content: string | null }[],
  review: { missingFiles?: string[]; reason?: string; correction?: string },
) {
  const known = new Set(inventory),
    seen = new Set(sources.map((s) => s.path));
  const named = new Set(
    Array.isArray(review.missingFiles) ? review.missingFiles : [],
  );
  for (const path of [review.reason, review.correction]
    .join(" ")
    .split(/[\s"'`()[\]{}<>,:;]+/)) {
    const clean = path.replace(/\.$/, "").replace(/^\.\//, "");
    if (clean.includes(".") || clean.includes("/")) named.add(clean);
  }
  const loaded: string[] = [];
  let remaining = 24000;
  for (const path of named) {
    if (loaded.length >= 6) break;
    if (
      !known.has(path) ||
      seen.has(path) ||
      /(?:secret|credential|password|private.key|token|\.env\b)/i.test(path)
    )
      continue;
    try {
      const text = content(root, path);
      if (text === null || Buffer.byteLength(text) > remaining) continue;
      remaining -= Buffer.byteLength(text);
      sources.push({ path, content: text });
      loaded.push(path);
      seen.add(path);
    } catch {
      /* Missing, linked or non-text files stay unresolved. */
    }
  }
  return loaded;
}
