// A terminal preference, never model input or a persistent elevation.
export const modes = [
  "Ask for approval",
  "Approve for me",
  "Full Access",
  "Read Only",
] as const;
export type PermissionMode = (typeof modes)[number];
let mode: PermissionMode = modes[0];
export function permissionMode() {
  return mode;
}
export function automaticGrant(grant: string) {
  if (mode === modes[2]) return true;
  if (mode === modes[3]) return false;
  return (
    mode === modes[1] && (grant === "workspace-write" || grant === "browser")
  );
}
export function permissionMenu() {
  let selecting = false,
    confirm = false;
  const respond = (text: string, queued = false) => {
    const match = /^\/permissions(?:\s+(.+))?$/i.exec(text);
    if (!match && !selecting && !confirm) return;
    if (queued) return "Change permissions at the live prompt.";
    const wasConfirm = confirm;
    selecting = confirm = false;
    if (match && !match[1]) {
      selecting = true;
      return [
        "Permissions · this terminal only",
        ...modes.map(
          (m, i) =>
            i +
            1 +
            ". " +
            m +
            (m === mode ? " (current)" : "") +
            " — " +
            [
              "Ask before granting verification access beyond assigned edits.",
              "Approve workspace writes and local browser checks. Ask about network and providers.",
              "Unrestricted verification commands, including internet and files outside the project.",
              "Discuss and plan. Block implementation and execution.",
            ][i],
        ),
        "Choose 1–4 or press Enter to cancel. Starting work still requires approval.",
      ].join("\n");
    }
    const answer = match?.[1] ?? text;
    const choice =
      wasConfirm && !match
        ? /^yes$/i.test(answer)
          ? modes[2]
          : undefined
        : modes.find(
            (m, i) =>
              answer.toLowerCase().replaceAll("-", " ") === m.toLowerCase() ||
              answer === String(i + 1),
          );
    if (!choice) return "Permissions unchanged · " + mode;
    if (choice === modes[2] && (!wasConfirm || match)) {
      confirm = true;
      return "Full Access lets verification commands edit files outside this workspace and access the internet without further permission prompts. Use only with trusted projects. Enable for this terminal? Type yes to confirm.";
    }
    mode = choice;
    return "Permissions · " + mode + " · this terminal only";
  };
  return Object.assign(respond, { pending: () => confirm || selecting });
}
