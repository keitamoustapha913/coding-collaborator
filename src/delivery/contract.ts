import { layoutPages } from "../visuals.ts";
import type { Draft } from "../documents.ts";

// Only use a checked, sealed pair. Older sessions keep their Markdown path.
// Keep every decision, including differences between the test and acceptance
// criteria. The architecture and page layouts are shared by both documents.
export function projectBrief(spec: Draft, blueprint: Draft) {
  const { items, visuals, ...scope } = spec;
  const { items: designs, visuals: _, ...architecture } = blueprint;
  if (
    items.length !== designs.length ||
    items.some((item, i) => item.id !== designs[i].id)
  )
    throw Error("The blueprint does not match the approved requirements.");
  const outcomes = items.map((item, i) => {
    const design = designs[i];
    if (
      design.specCheck &&
      (design.specCheck !== item.id ||
        design.action !== item.action ||
        design.expected !== item.expected)
    )
      throw Error("The shared check no longer matches " + item.id);
    return {
      ...item,
      ...(design.specCheck ? { specCheck: design.specCheck } : {}),
      notes: [...new Set([...item.notes, ...design.notes])],
      messages: [...new Set([...item.messages, ...design.messages])],
      design: design.text,
      test: design.action === item.action ? undefined : design.action,
      testExpected:
        design.expected === item.expected ? undefined : design.expected,
    };
  });
  return {
    scope,
    architecture,
    visuals: { ...visuals, pages: layoutPages(visuals.pages) },
    outcomes,
  };
}

// Analysts inventory tools and services. Leave page geometry, source links
// and walkthrough diagrams to the planner and independent reviewer.
export function inventoryBrief(brief: ReturnType<typeof projectBrief>) {
  const { scope, architecture, visuals, outcomes } = brief;
  return {
    scope,
    architecture,
    kind: visuals.kind,
    connections: visuals.connections,
    outcomes: outcomes.map(({ notes, messages, ...item }) => item),
  };
}

// Give planning and its independent review the same original exchanges.
// Source IDs come from checked outcomes and active notes in this session.
// A follow-up after the saved pair cannot silently expand the project.
export function reviewedSources(
  store: import("../store.ts").Store,
  session: number,
  outcomes: Draft["items"],
  notes: import("../trace.ts").Note[],
) {
  const cited = new Set(outcomes.flatMap((item) => item.messages));
  for (const note of notes)
    if (note.session === session && note.scope !== "personal")
      cited.add(note.source);
  const personal = new Set(
    store.db
      .prepare(
        "SELECT source FROM notes WHERE scope='personal' AND source IN (SELECT id FROM messages WHERE session=?)",
      )
      .all(session)
      .map((row) => Number(row.source)),
  );
  const history = store.history(session, -1);
  return history.flatMap((message, i) => {
    const id = Number(message.id);
    if (message.role !== "user" || !cited.has(id) || personal.has(id))
      return [];
    const prior = history[i - 1];
    const priorUser = history[i - 2];
    // A reply such as “the second option” needs the question it answered.
    const prompt =
      prior?.role === "assistant" &&
      priorUser?.role === "user" &&
      !cited.has(Number(priorUser.id)) &&
      !personal.has(Number(priorUser.id))
        ? {
            reply: prior.body,
            question: prior.question,
            diagram: prior.diagram,
          }
        : undefined;
    const reply = history[i + 1];
    return [
      {
        id,
        prompt,
        original: message.body,
        discussion:
          reply?.role === "assistant"
            ? {
                reply: reply.body,
                question: reply.question,
                diagram: reply.diagram,
              }
            : undefined,
      },
    ];
  });
}
