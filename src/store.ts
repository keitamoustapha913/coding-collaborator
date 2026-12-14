import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { discussionMap, draftBody, type Note } from "./trace.ts";
import { join, relative } from "node:path";
import { randomUUID } from "node:crypto";
import type { Flow } from "./workflow.ts";
import type { Response } from "./protocol.ts";

export class Store {
  db: DatabaseSync;
  warnings: string[] = [];
  root: string;
  project: string;
  constructor(root: string, project: string) {
    this.root = root;
    this.project = project;
    mkdirSync(root, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(join(root, "history.sqlite"));
    this.db.exec(`
      PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS sessions(id INTEGER PRIMARY KEY,project TEXT,title TEXT,mode TEXT DEFAULT 'adaptive',context TEXT DEFAULT 'hybrid');
      CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,session INTEGER,role TEXT,body TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY,source INTEGER,scope TEXT,kind TEXT,text TEXT,reason TEXT,retired INTEGER);
      CREATE TABLE IF NOT EXISTS illustrations(message INTEGER PRIMARY KEY,diagram TEXT,question TEXT);
      CREATE TABLE IF NOT EXISTS implementations(session INTEGER PRIMARY KEY,data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS readbacks(session INTEGER PRIMARY KEY,data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS discovery_modules(session INTEGER,run INTEGER,key TEXT,data TEXT,PRIMARY KEY(session,run,key));
      CREATE TABLE IF NOT EXISTS discovery_active(session INTEGER PRIMARY KEY,run INTEGER);
      CREATE TABLE IF NOT EXISTS discovery_rules(source INTEGER PRIMARY KEY,key TEXT);
      CREATE TABLE IF NOT EXISTS discovery_inference(session INTEGER,fingerprint TEXT,data TEXT,PRIMARY KEY(session,fingerprint));
      CREATE TABLE IF NOT EXISTS discovery_answers(source INTEGER PRIMARY KEY,key TEXT);
      CREATE TABLE IF NOT EXISTS workflows(session INTEGER PRIMARY KEY,state TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS docs(id INTEGER PRIMARY KEY,source INTEGER,name TEXT,path TEXT);
    `);
  }
  start(title: string) {
    return Number(
      this.db
        .prepare("INSERT INTO sessions(project,title) VALUES(?,?)")
        .run(this.project, title.slice(0, 70)).lastInsertRowid,
    );
  }
  sessions() {
    return this.db
      .prepare("SELECT * FROM sessions WHERE project=? ORDER BY id DESC")
      .all(this.project);
  }
  log(session: number, body: string, role = "user") {
    return Number(
      this.db
        .prepare("INSERT INTO messages(session,role,body) VALUES(?,?,?)")
        .run(session, role, body).lastInsertRowid,
    );
  }
  original(id: number) {
    return this.db
      .prepare(
        "SELECT m.session,m.body FROM messages m JOIN sessions s ON m.session=s.id WHERE m.id=? AND s.project=? AND m.role='user'",
      )
      .get(id, this.project);
  }
  history(session: number, limit = 40) {
    return this.db
      .prepare(
        "SELECT m.id,m.role,m.body,i.diagram,i.question FROM messages m LEFT JOIN illustrations i ON m.id=i.message WHERE m.session=? ORDER BY m.id DESC LIMIT ?",
      )
      .all(session, limit)
      .reverse()
      .map((m) => ({
        id: m.id,
        role: m.role,
        body: m.body,
        question: m.question,
        diagram: m.diagram ? JSON.parse(String(m.diagram)) : undefined,
      }));
  }
  notes(session: number) {
    return this.db
      .prepare(
        `SELECT n.id,n.source,m.session,n.scope,n.kind,n.text,n.reason FROM notes n
      JOIN messages m ON m.id=n.source JOIN sessions s ON s.id=m.session
      WHERE n.retired IS NULL AND (n.scope='personal' OR (n.scope='project' AND s.project=?) OR s.id=?)
      ORDER BY n.id`,
      )
      .all(this.project, session) as Note[];
  }
  flow(session: number): Flow {
    const row = this.db
      .prepare("SELECT state FROM workflows WHERE session=?")
      .get(session);
    return row ? JSON.parse(String(row.state)) : { phase: "discussion" };
  }
  checkpoint(session: number, flow: Flow) {
    this.db
      .prepare("INSERT OR REPLACE INTO workflows VALUES(?,?)")
      .run(session, JSON.stringify(flow));
  }
  conversation(session: number) {
    return this.db
      .prepare(
        "SELECT m.id,m.role,m.body,i.question FROM messages m LEFT JOIN illustrations i ON m.id=i.message WHERE m.session=? ORDER BY m.id",
      )
      .all(session) as {
      id: number;
      role: string;
      body: string;
      question: string | null;
    }[];
  }
  pictures(session: number) {
    const rows = this.db
      .prepare(
        `WITH turns AS (
      SELECT id, role, lag(id) OVER (ORDER BY id) AS source FROM messages WHERE session=?
    ) SELECT t.source,i.diagram FROM turns t JOIN illustrations i ON t.id=i.message
      WHERE t.role='assistant' AND t.source IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM docs WHERE source=t.source)
      AND NOT EXISTS (SELECT 1 FROM notes WHERE source=t.source AND scope='personal')
      ORDER BY t.id`,
      )
      .all(session);
    const seen = new Set<string>();
    return rows.flatMap((row) => {
      const raw = String(row.diagram);
      if (seen.has(raw)) return [];
      seen.add(raw);
      const chart = JSON.parse(raw);
      return chart && (chart.steps.length || chart.branches.length)
        ? [{ source: Number(row.source), chart }]
        : [];
    });
  }
  docs(session?: number) {
    return this.db
      .prepare(
        `SELECT d.name,d.path,d.source,m.session FROM docs d JOIN messages m ON m.id=d.source
      JOIN sessions s ON s.id=m.session WHERE s.project=? AND (? IS NULL OR m.session=?) ORDER BY d.id DESC`,
      )
      .all(this.project, session ?? null, session ?? null)
      .filter((d, i, all) => all.findIndex((x) => x.name === d.name) === i);
  }
  drafts(session: number) {
    return this.docs(session).map((d) => {
      try {
        return {
          name: d.name,
          path: d.path,
          markdown: draftBody(readFileSync(String(d.path), "utf8")).replace(
            /\[N(\d+)\]\(#note-\d+\)/g,
            "[N$1]",
          ),
        };
      } catch {
        return { name: d.name, unavailable: true };
      }
    });
  }
  previous(session: number) {
    return this.db
      .prepare(
        "SELECT session FROM messages m JOIN sessions s ON s.id=m.session WHERE project=? AND session<>? ORDER BY m.id DESC LIMIT 1",
      )
      .get(this.project, session);
  }
  input(session: number) {
    const { mode, context } = this.sessions().find((s) => s.id === session)!;
    // Keep the entire exchange, including the pictures that explain older
    // answers. The recent window is a presentation boundary only.
    const transcript = this.history(session, -1);
    const history = transcript.slice(-40);
    const prompt = history.pop()!.body;
    const drafts = this.drafts(session);
    return {
      originalRequest: transcript[0]?.body,
      olderDiscussion: transcript.slice(0, Math.max(0, transcript.length - 40)),
      mode,
      context,
      history,
      notes: this.notes(session).filter(
        (n) => n.session === session || n.kind === "preference",
      ),
      drafts,
      prompt,
    };
  }
  save(
    session: number,
    source: number,
    data: Response,
    flow?: Flow,
    beforeCommit?: () => void,
  ) {
    this.warnings = [];
    const active = new Set(this.notes(session).map((n) => n.id));
    const paths: string[] = [];
    this.db.exec("BEGIN IMMEDIATE");
    try {
      if (flow && this.flow(session).pending !== source)
        throw Error("Another turn changed this session. Resume to see it.");
      const message = this.log(session, data.reply, "assistant");
      if (data.diagram || data.check)
        this.db
          .prepare("INSERT INTO illustrations VALUES(?,?,?)")
          .run(message, JSON.stringify(data.diagram ?? null), data.check ?? "");
      this.db
        .prepare("UPDATE sessions SET mode=?,context=? WHERE id=?")
        .run(data.mode, data.context, session);
      for (const id of data.retire)
        if (active.has(id))
          this.db
            .prepare(
              "UPDATE notes SET retired=? WHERE id=? AND retired IS NULL",
            )
            .run(source, id);
      const added: number[] = [];
      for (const n of data.notes)
        added.push(
          Number(
            this.db
              .prepare(
                "INSERT INTO notes(source,scope,kind,text,reason) VALUES(?,?,?,?,?)",
              )
              .run(source, n.scope, n.kind, n.text, n.reason).lastInsertRowid,
          ),
        );
      const question = data.check?.trim();
      if (
        question &&
        !data.notes.some((n) => n.kind === "question") &&
        !this.notes(session).some(
          (n) => n.kind === "question" && n.text.trim() === question,
        )
      ) {
        this.db
          .prepare(
            "INSERT INTO notes(source,scope,kind,text,reason) VALUES(?, 'session', 'question', ?, ?)",
          )
          .run(
            source,
            question,
            "Asked during the discussion. Awaiting your answer.",
          );
      }
      const dir = join(
        this.root,
        "documents",
        String(session),
        source + "-" + randomUUID().slice(0, 8),
      );
      const previous = data.documents.length ? this.docs(session) : [];
      for (const d of data.documents) {
        if (!["SPEC", "BLUEPRINT"].includes(d.name) || !d.markdown.trim())
          throw Error("Invalid document");
        mkdirSync(dir, { recursive: true, mode: 0o700 });
        const path = join(dir, d.name + ".md");
        const other = data.documents.find((x) => x.name !== d.name);
        let peer = other
          ? { name: other.name, path: other.name + ".md", body: other.markdown }
          : undefined;
        const prior = previous.find(
          (x) => x.name !== d.name && x.session === session,
        );
        if (!peer && prior) {
          try {
            peer = {
              name: prior.name as "SPEC" | "BLUEPRINT",
              path: relative(dir, String(prior.path)),
              body: readFileSync(String(prior.path), "utf8"),
            };
          } catch {
            this.warnings.push(
              "The earlier companion document could not be opened.",
            );
          }
        }
        const mapped = discussionMap(
          d.markdown,
          d.name,
          session,
          this.notes(session),
          added,
          data.diagram,
          peer,
          this.pictures(session).filter((p) => p.source !== source),
        );
        this.warnings.push(...mapped.warnings.map((w) => d.name + " · " + w));
        writeFileSync(path, mapped.text, { flag: "wx", mode: 0o600 });
        paths.push(path);
        this.db
          .prepare("INSERT INTO docs(source,name,path) VALUES(?,?,?)")
          .run(source, d.name, path);
      }
      if (beforeCommit) {
        const original = data.reply;
        beforeCommit();
        if (data.reply !== original)
          this.db
            .prepare("UPDATE messages SET body=? WHERE id=?")
            .run(data.reply, message);
      }
      if (flow) this.checkpoint(session, flow);
      this.db.exec("COMMIT");
      return paths;
    } catch (error) {
      this.db.exec("ROLLBACK");
      for (const path of paths) rmSync(path, { force: true });
      throw error;
    }
  }
}
