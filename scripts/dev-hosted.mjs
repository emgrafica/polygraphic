import { canonicalIllustrationPath } from "../shared/illustration-paths.js";
import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Local adapter for the actual compiled Worker. Never connects to production D1.
const root = fileURLToPath(new URL("../", import.meta.url));
const port = Number(process.env.LOCAL_PORT || 4318);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("LOCAL_PORT must be a port number between 1 and 65535.");
const origin = `http://127.0.0.1:${port}`;
const databasePath = resolve(
  root,
  process.env.LOCAL_DATABASE_PATH || "data/hosted-local.sqlite",
);
await mkdir(dirname(databasePath), { recursive: true });
const db = new DatabaseSync(databasePath);
db.exec(
  "PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS _local_migrations(name TEXT PRIMARY KEY)",
);
const migrations = resolve(root, "drizzle");
for (const name of (await readdir(migrations))
  .filter((name) => name.endsWith(".sql"))
  .sort()) {
  if (db.prepare("SELECT name FROM _local_migrations WHERE name=?").get(name))
    continue;
  db.exec("BEGIN");
  try {
    db.exec(await readFile(resolve(migrations, name), "utf8"));
    db.prepare("INSERT INTO _local_migrations(name) VALUES(?)").run(name);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
const DB = {
  prepare(sql) {
    const statement = db.prepare(sql);
    return {
      bind(...values) {
        return {
          first: async () => statement.get(...values) || null,
          all: async () => ({ results: statement.all(...values) }),
          run: async () => ({
            meta: { changes: Number(statement.run(...values).changes) },
          }),
        };
      },
    };
  },
};
const { default: worker } = await import(
  new URL("../dist/server/index.js", import.meta.url)
);
const STORY_ART = {
  async get(key) {
    if (!/^story-art\/[a-z0-9-]+-[123]\.svg$/.test(key)) return null;
    try {
      const bytes = await readFile(
        resolve(root, "public", canonicalIllustrationPath("/" + key).slice(1)),
      );
      return {
        body: bytes,
        arrayBuffer: async () =>
          bytes.buffer.slice(
            bytes.byteOffset,
            bytes.byteOffset + bytes.byteLength,
          ),
      };
    } catch {
      return null;
    }
  },
};
const pending = new Set();
const context = {
  waitUntil(promise) {
    const task = Promise.resolve(promise).catch(() =>
      console.error("Local background task failed."),
    );
    pending.add(task);
    task.finally(() => pending.delete(task));
  },
};
const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 256000) {
        res.writeHead(413);
        res.end("Request too large");
        return;
      }
      chunks.push(chunk);
    }
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      // Production identity is supplied by Sites, never by browser headers.
      if (key.startsWith("oai-authenticated-") || value === undefined) continue;
      headers.set(key, Array.isArray(value) ? value.join(", ") : value);
    }
    const request = new Request(`${origin}${req.url}`, {
      method: req.method,
      headers,
      ...(!["GET", "HEAD"].includes(req.method)
        ? { body: Buffer.concat(chunks) }
        : {}),
    });
    // Deliberately omit production secrets: local tests do not send real emails.
    const response = await worker.fetch(
      request,
      { DB, STORY_ART, STORY_ART_READY: "1", KNOWLEDGE_ART_READY: "1" },
      context,
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(500);
    res.end("Local preview could not serve this request.");
  }
});
server.listen(port, "127.0.0.1", () => {
  console.log(`POLYGRAPHIC local preview: ${origin}`);
  console.log(
    "Local data only. Stripe and email delivery are disabled. Rebuild to see source edits.",
  );
});
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  server.close(async () => {
    await Promise.allSettled([...pending]);
    db.close();
  });
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
