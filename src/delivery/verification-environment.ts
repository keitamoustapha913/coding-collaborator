import { createRequire } from "node:module";
import type { Browser, BrowserContext } from "playwright";
import { preview } from "./preview.ts";

type Site = Awaited<ReturnType<typeof preview>>;
type State = Awaited<ReturnType<BrowserContext["storageState"]>>;
const require = createRequire(import.meta.url);

// One owner per implementation run. Pool processes, never pages. Browser
// contexts are disposable and external application servers are never stopped.
export class VerificationEnvironment {
  private browsers = new Map<string, Promise<Browser>>();
  private sites = new Map<string, Promise<Site>>();
  private states = new Map<string, Promise<State>>();
  private closed = false;
  private cleanup?: Promise<void>;
  private signal: AbortSignal;
  private abort = () => {
    void this.close();
  };
  constructor(signal: AbortSignal) {
    signal.throwIfAborted();
    this.signal = signal;
    signal.addEventListener("abort", this.abort, { once: true });
  }
  private check() {
    this.signal.throwIfAborted();
    if (this.closed) throw Error("Verification environment closed");
  }
  async browser(chrome: string) {
    this.check();
    let pending = this.browsers.get(chrome);
    if (!pending) {
      const { chromium } = require("playwright") as typeof import("playwright");
      pending = chromium.launch({ executablePath: chrome, headless: true });
      this.browsers.set(chrome, pending);
      const remove = () => {
        if (this.browsers.get(chrome) === pending) this.browsers.delete(chrome);
      };
      void pending.then((b) => b.once("disconnected", remove), remove);
    }
    const browser = await pending;
    this.check();
    return browser;
  }
  async site(root: string, entry?: string) {
    this.check();
    const key = JSON.stringify([
      root,
      entry,
      process.env.DELIBERATOR_PREVIEW_URL,
    ]);
    let pending = this.sites.get(key);
    if (!pending) {
      pending = preview(root, entry);
      this.sites.set(key, pending);
      const remove = () => {
        if (this.sites.get(key) === pending) this.sites.delete(key);
      };
      void pending.then((site) => {
        if (!site) remove();
      }, remove);
    }
    const site = await pending;
    this.check();
    return site;
  }
  async session(key: string, create: () => Promise<State>) {
    this.check();
    let pending = this.states.get(key);
    if (!pending) {
      pending = create();
      if (this.states.size >= 16)
        this.states.delete(this.states.keys().next().value!);
      this.states.set(key, pending);
      void pending.catch(() => {
        if (this.states.get(key) === pending) this.states.delete(key);
      });
    }
    const state = await pending;
    this.check();
    return structuredClone(state);
  }
  hasSession(key: string) {
    return this.states.has(key);
  }
  forget(key: string) {
    this.states.delete(key);
  }
  close() {
    if (this.cleanup) return this.cleanup;
    this.closed = true;
    this.signal.removeEventListener("abort", this.abort);
    this.states.clear();
    this.cleanup = Promise.allSettled([
      ...[...this.sites.values()].map(async (x) => (await x)?.close()),
      ...[...this.browsers.values()].map(async (x) => (await x).close()),
    ]).then(() => {
      this.sites.clear();
      this.browsers.clear();
    });
    return this.cleanup;
  }
}
