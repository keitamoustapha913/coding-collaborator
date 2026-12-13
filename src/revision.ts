export type Section =
  "requirements" | "specification" | "blueprint" | "documents";
export type Revision = {
  section: Section;
  requirement?: string;
  changes: number[];
};

export function revisionRequest(text: string) {
  const request = text
    .trim()
    .replace(
      /^(?:no[, ]+)?(?:please |i (?:want|need|would like) to |i['’]d like to |(?:can|could) (?:we|you|i) )?/i,
      "",
    );
  if (
    /^(?:(?:go )?back|(?:return|go back|back) (?:to )?before planning)[.!?]?$/i.test(
      request,
    )
  )
    return { section: "documents" as const, edit: false };
  const match =
    /^(?:(go back to|back to|return to|revisit|reopen|edit|revise|correct|fix|change|update|modify|amend|remove|delete|add to) )?(?:(?:the|my|a) )?(specifications?|specs?|blueprints?|requirements?|documents?|(?:req|r)-\d+)\b(?: stage)?(.*)$/i.exec(
      request,
    );
  if (!match) return;
  const [, verb, name, tail] = match;
  const numbered = /^(?:req|r)-/i.test(name);
  if (
    !verb &&
    !!tail.trim() &&
    !/^\s*[:—-]|^\s+(?:should|must|needs? to|is wrong)\b/i.test(tail)
  )
    return;
  const section: Section = /^spec/i.test(name)
    ? "specification"
    : /^blue/i.test(name)
      ? "blueprint"
      : /^doc/i.test(name)
        ? "documents"
        : "requirements";
  const edit =
    !!tail.replace(/^[\s:,.?!—-]+/, "") ||
    (numbered && /^(?:remove|delete)$/i.test(verb));
  return {
    section,
    edit,
    requirement: numbered ? name.toUpperCase() : undefined,
  };
}

export function revisionHint({ section, requirement }: Revision) {
  if (requirement)
    return "What would you like to change about " + requirement + "?";
  if (section === "documents")
    return "What would you like to change — the requirements, specification or blueprint?";
  return "What would you like to change in the " + section + "?";
}
