import type { Store } from "./store.ts";
import type { Note } from "./trace.ts";
import type { Response } from "./protocol.ts";
import { mobileChoice, requestedScope } from "./delivery/browser-plan.ts";

export type Clarification = {
  kind: "mobile" | "question" | "assumption" | "contradiction";
  prompt: string;
  subject: string;
  ids: number[];
};
const mobileReason =
  "Confirmed how to check the mobile layout during requirements review.";
const deferredReason = "Deliberately left open during requirements review.";
const mobile =
  /\b(?:mobile (?:web(?:site|app)?s?|browsers?|layouts?|viewports?|screens?|devices?|verification|checks?|testing)|(?:on|for|support|check|test) (?:a |an )?(?:mobile|phones?|smartphones?|small screens?)|touchscreen browser)\b/i;
const web = /\b(?:web(?:site|app)?s?|browser[s]?|html|responsive|viewport)\b/i;
const mobileQuestion =
  "How should we check the mobile layout?\n1 · Simulate a phone screen and taps in a desktop browser.\n2 · Test on a real phone as well.\nOr say “decide later” to leave the method open.";
const mobileAnswers = {
  responsive:
    "Check the mobile layout in a desktop browser using responsive mode and touch emulation only.",
  physical: "Check the layout in a desktop browser and on a physical phone.",
};

function explicitChoice(text: string) {
  if (
    text.includes("?") ||
    /\b(?:either|maybe|not sure|what if|could we|why|explain)\b/i.test(text)
  )
    return;
  // An unrelated list ("no accounts or installations") is not a choice
  // between real hardware and emulation.
  const choices = text
    .split(/\bor\b/i)
    .map(mobileChoice)
    .filter(Boolean);
  if (new Set(choices).size > 1) return;
  return mobileChoice(text);
}

export function confirmedMobile(notes: Note[]) {
  const decision = notes.findLast(
    (n) => n.kind === "decision" && n.reason === mobileReason,
  );
  return decision && mobileChoice(decision.text);
}

// Record a clear choice even when it came before the app needed to ask.
export function recordMobileChoice(
  store: Store,
  id: number,
  original: string,
  data: Response,
) {
  const active = store
    .notes(id)
    .filter((n) => n.session === id && n.reason === mobileReason);
  if (
    /\b(?:remove|drop|cancel|skip|exclude) (?:the )?mobile (?:verification|checks?|testing|requirement)\b/i.test(
      original,
    ) &&
    !original.includes("?")
  ) {
    data.retire = [...new Set([...data.retire, ...active.map((n) => n.id)])];
    return;
  }
  const mode = explicitChoice(original);
  if (!mode) return;
  const discussion = store
    .conversation(id)
    .filter((m) => m.role === "user")
    .map((m) => m.body.split("\nConfirmed meaning — ")[0])
    .join("\n");
  if (
    !web.test(discussion) ||
    (!mobile.test(requestedScope(discussion)) && !active.length)
  )
    return;
  if (
    confirmedMobile(active) === mode &&
    !active.some((n) => data.retire.includes(n.id))
  )
    return;
  data.retire = [...data.retire, ...active.map((n) => n.id)];
  data.notes = [
    ...data.notes,
    {
      kind: "decision",
      scope: "session",
      text: mobileAnswers[mode],
      reason: mobileReason,
    },
  ];
}

export function outstanding(
  store: Store,
  id: number,
  since?: number,
): Clarification | undefined {
  const notes = store
    .notes(id)
    .filter((n) => n.session === id && n.scope !== "personal");
  const open = notes.filter(
    (n) =>
      (!since || n.source >= since) &&
      n.reason !== deferredReason &&
      ["contradiction", "question", "assumption"].includes(n.kind),
  );
  const messages = store
    .conversation(id)
    .filter((m) => m.role === "user")
    .map((m) => m.body.split("\nConfirmed meaning — ")[0]);
  const scope = [
    ...messages,
    ...notes
      .filter((n) => n.kind === "requirement" || n.kind === "scope")
      .map((n) => n.text),
  ].join("\n");
  const related = open.filter(
    (n) =>
      mobile.test(n.text) &&
      /\b(?:emulat\w*|simulat\w*|physical|real|actual)\b/i.test(n.text),
  );
  if (
    web.test(scope) &&
    mobile.test(requestedScope(scope)) &&
    !confirmedMobile(notes) &&
    !notes.some(
      (n) => n.reason === deferredReason && n.text === "Mobile layout checks",
    ) &&
    !/\b(?:desktop only|no mobile|without mobile|api only|headless)\b/i.test(
      scope,
    )
  ) {
    return {
      kind: "mobile",
      prompt: mobileQuestion,
      subject: "Mobile layout checks",
      ids: related.map((n) => n.id),
    };
  }
  for (const kind of ["contradiction", "question", "assumption"] as const) {
    const item = open.find((n) => n.kind === kind);
    if (!item) continue;
    const subject = item.text.trim();
    const prompt =
      kind === "assumption"
        ? "I’m assuming this is true. " +
          subject +
          "\nIs that right, or what should change?"
        : kind === "contradiction"
          ? subject + "\nWhich should we follow?"
          : subject.endsWith("?")
            ? subject
            : subject + "\nWhat should we do here?";
    return {
      kind,
      subject,
      prompt,
      ids: open
        .filter((n) => n.text.trim().toLowerCase() === subject.toLowerCase())
        .map((n) => n.id),
    };
  }
}

export function clarificationAnswer(
  q: Clarification,
  answer: string,
): Pick<Response, "notes" | "retire"> | undefined {
  const text = answer.trim().replace(/[.!]+$/, "");
  if (
    /^(?:why|explain|help|can you|could you|i don.t understand|what does|what is|how do|how would|not sure|i.m not sure|i don.t know|maybe|not yet|ok|continue|next|go ahead|proceed|approved|looks good|yes,? go ahead)\b/i.test(
      text,
    ) ||
    text.includes("?")
  )
    return;
  const defer = /^(?:leave (?:it |this )?open|decide later|defer)$/i.test(text);
  let decision: string;
  let reason = "Confirmed during requirements review.";
  if (q.kind === "mobile" && !defer) {
    const mode =
      /^(?:1|one|first|option 1|desktop|browser|emulation|responsive)$/i.test(
        text,
      )
        ? "responsive"
        : /^(?:2|two|second|option 2|both|phone|on my phone)$/i.test(text)
          ? "physical"
          : explicitChoice(text);
    if (!mode) return;
    decision = mobileAnswers[mode];
    reason = mobileReason;
  } else if (defer) {
    decision = q.subject;
    reason = deferredReason;
  } else {
    const yes =
      /^(?:yes|yes please|correct|confirm|confirmed|that.s right)$/i.test(text);
    const no = /^(?:no|nope)$/i.test(text);
    const binary =
      q.kind === "question" &&
      /^(?:(?:if|when)\s+[^,?!;:]+,\s*)?(?:can|will|do|does|should|is|are|must|would)\b/i.test(q.subject) &&
      !/\?.+\S/.test(q.subject) &&
      !/\bor\b/i.test(q.subject);
    if ((yes || no) && !binary && !(yes && q.kind === "assumption")) return;
    decision =
      yes && q.kind === "assumption" ? q.subject : q.subject + " — " + answer;
  }
  return {
    retire: q.ids,
    notes: [
      {
        scope: "session",
        kind: defer ? "question" : "decision",
        text: decision,
        reason,
      },
    ],
  };
}
