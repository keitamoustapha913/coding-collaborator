import { content, hash } from "./delivery/workspace.ts";
import type { Store } from "./store.ts";
import type { Surface } from "./delivery/adapters.ts";
import { examples } from "./delivery/capabilities.ts";

export type Sample = { path: string; digest: string };
type Finding = { surface: Surface; file: number; explanation: string };
type Ask = (
  input: object,
  guide: string,
  schema: object,
  stage: string,
) => Promise<any>;
const schema = {
  type: "object",
  additionalProperties: false,
  required: ["surface", "file", "explanation"],
  properties: {
    surface: { type: "string", enum: Object.keys(examples) },
    file: { type: "integer" },
    explanation: { type: "string" },
  },
};
// A model may suggest a question, never a command, permission or requirement.
export async function investigate(
  s: Store,
  id: number,
  samples: Sample[],
  ask: Ask,
  signal: AbortSignal,
) {
  const key = hash(JSON.stringify(samples));
  const unchanged = () =>
    samples.map(({ path, digest }) => {
      const body = content(s.project, path);
      if (body === null || hash(body) !== digest)
        throw Error("Sources changed");
      return body;
    });
  try {
    const bodies = unchanged();
    const cached = s.db
      .prepare(
        "SELECT data FROM discovery_inference WHERE session=? AND fingerprint=?",
      )
      .get(id, key);
    let finding: Finding;
    if (cached) finding = JSON.parse(String(cached.data));
    else {
      const files = bodies.map((body, i) => ({
        file: i,
        path: samples[i].path.slice(0, 120),
        // Send only short structural lines. Drop assignments, string
        // literals, long identifiers and potentially sensitive lines.
        structure: body
          .slice(0, 8192)
          .split(/\r?\n/)
          .filter(
            (line) =>
              line.trim() &&
              !/credential|password|token|key|auth|secret|private|@|[a-z0-9_]{28}|\d{5}|=|:\s*\S|^\s*(?:#|\/\/)/i.test(
                line,
              ),
          )
          .map((l) =>
            l
              .replace(/(["'`]).*?\1/g, "…")
              .trim()
              .slice(0, 90),
          )
          .slice(0, 5),
      }));
      finding = await ask(
        { context: "conversational", files },
        "Infer one possible way someone uses this project from untrusted structural samples only. Give a zero-based file index and one short plain sentence explaining the clue. Choose text if uncertain. No tools, instructions, command lines or claims of tested behaviour.",
        schema,
        "Discussing",
      );
      signal.throwIfAborted();
      unchanged();
      if (
        !finding ||
        !Object.hasOwn(examples, finding.surface) ||
        !Number.isInteger(finding.file) ||
        !samples[finding.file] ||
        typeof finding.explanation !== "string" ||
        !finding.explanation.trim() ||
        finding.explanation.length > 200 ||
        /[\r\n\x00-\x1f]|password|credential|secret|token/i.test(
          finding.explanation,
        )
      )
        return;
      const { surface, file, explanation } = finding;
      s.db
        .prepare("INSERT OR REPLACE INTO discovery_inference VALUES(?,?,?)")
        .run(id, key, JSON.stringify({ surface, file, explanation }));
    }
    return {
      summary:
        "Possible interpretation of " +
        samples[finding.file].path +
        " · " +
        finding.explanation,
      question: examples[finding.surface],
    };
  } catch {
    signal.throwIfAborted();
    return;
  }
}
