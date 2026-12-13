import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { join, extname, dirname, basename } from "node:path";
import { once } from "node:events";
import { safePath } from "./workspace.ts";

export function localPage(url: string) {
  try {
    const page = new URL(url);
    return (
      ["http:", "https:"].includes(page.protocol) &&
      ["localhost", "127.0.0.1", "[::1]"].includes(page.hostname) &&
      !page.username &&
      !page.password
    );
  } catch {
    return false;
  }
}

const mime = new Map(
  Object.entries({
    ".html": "text/html",
    ".css": "text/css",
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
    ".ico": "image/x-icon",
  }),
);

// Serve only static web assets directly from a plain HTML project for this check.
export async function preview(root: string, entry?: string, original?: string) {
  const configured = process.env.DELIBERATOR_PREVIEW_URL;
  if (configured) {
    if (!localPage(configured))
      throw Error(
        "DELIBERATOR_PREVIEW_URL must be a local HTTP or HTTPS address.",
      );
    return { url: configured, close() {} };
  }
  if (entry) {
    const file = safePath(root, entry);
    if (!/\.html?$/i.test(entry) || !existsSync(file)) return;
    root = dirname(file);
  } else if (
    !existsSync(join(root, "index.html")) ||
    existsSync(join(root, "package.json"))
  )
    return;
  const page = entry ? basename(entry) : "index.html";
  const server = createServer((req, res) => {
    try {
      if (req.headers.host !== host || req.method !== "GET") throw Error();
      const path = decodeURIComponent(req.url!.split("?")[0].slice(1)) || page;
      const type = mime.get(extname(path));
      if (!type) throw Error();
      const file = safePath(root, path);
      if (path === "favicon.ico" && !existsSync(file)) {
        res.writeHead(204).end();
        return;
      }
      const data =
        path === page && original !== undefined ? original : readFileSync(file);
      res
        .writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" })
        .end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw Error("No preview address");
  }
  const host = "127.0.0.1:" + address.port;
  return {
    url:
      "http://" +
      host +
      "/" +
      (page === "index.html" ? "" : encodeURIComponent(page)),
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}
