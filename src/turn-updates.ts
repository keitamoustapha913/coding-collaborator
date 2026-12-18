import { AsyncLocalStorage } from "node:async_hooks";

// Scoped to one verifier request, including the time spent starting Codex.
export const turnUpdates = new AsyncLocalStorage<
  (send: (text: string) => void) => () => void
>();
