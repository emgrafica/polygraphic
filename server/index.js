import {
  canonicalIllustrationPath,
  illustrationPaths,
} from "../shared/illustration-paths.js";
import { standaloneHTML } from "../shared/export.js";
import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { readFile, mkdir, readdir } from "node:fs/promises";
import { dirname, resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import Stripe from "stripe";
import { zipSync, strToU8 } from "fflate";
import { stories, TYPES, CATEGORIES } from "../src/content.js";
import {
  hashPassword,
  checkPassword,
  digest,
  validateStory,
  slideMarkup,
  escape,
} from "./model.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
try {
  process.loadEnvFile(resolve(ROOT, ".env"));
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
export async function createApp(options = {}) {
  const production = process.env.NODE_ENV === "production";
  const baseURL = process.env.APP_URL || "http://localhost:3000";
  if (production && !baseURL.startsWith("https://"))
    throw new Error("Production APP_URL must use HTTPS.");
  const dbPath =
    options.database ||
    process.env.DATABASE_PATH ||
    resolve(ROOT, "data/storytelling.sqlite");
  if (dbPath !== ":memory:")
    await mkdir(dirname(resolve(dbPath)), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,password TEXT NOT NULL,plan TEXT NOT NULL DEFAULT 'free',stripe_sub TEXT,stripe_customer TEXT);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS stories(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),content TEXT NOT NULL,published INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,created INTEGER NOT NULL);
  `);
  const stripe =
    options.stripe ||
    (process.env.STRIPE_SECRET_KEY
      ? new Stripe(process.env.STRIPE_SECRET_KEY)
      : null);
  const billingReady = Boolean(
    stripe && process.env.STRIPE_PRICE_ID && process.env.STRIPE_WEBHOOK_SECRET,
  );
  // The trusted reveal speaker window inherits this page's CSP. Allow its exact
  // bundled script by hash without enabling arbitrary inline scripts.
  const speakerHTML = await readFile(
    resolve(ROOT, "node_modules/reveal.js/plugin/notes/speaker-view.html"),
    "utf8",
  );
  const speakerHashes = [
    ...speakerHTML.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),
  ]
    .map(
      (m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`,
    )
    .join(" ");
  const rates = new Map();
  const vite = options.dev
    ? await (
        await import("vite")
      ).createServer({
        root: ROOT,
        server: { middlewareMode: true },
        appType: "mpa",
      })
    : null;
  const json = (res, status, data) => {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(data));
  };
  const readBody = async (req) => {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 256000) {
        const e = new Error("Request is too large.");
        e.status = 413;
        throw e;
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  };
  const publicUser = (u) =>
    u ? { id: u.id, email: u.email, plan: u.plan } : null;
  const handler = async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    if (production) {
      res.setHeader(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains",
      );
      res.setHeader(
        "Content-Security-Policy",
        `default-src 'self'; script-src 'self' ${speakerHashes}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src 'self'; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self' https://checkout.stripe.com https://billing.stripe.com`,
      );
    }
    try {
      const url = new URL(req.url, baseURL),
        path = url.pathname,
        method = req.method;
      if (path.startsWith("/api/")) {
        if (method !== "GET" && path !== "/api/billing/webhook") {
          const origin = req.headers.origin;
          if (
            (origin && origin !== new URL(baseURL).origin) ||
            (!origin && production)
          )
            return json(res, 403, {
              error: "This request must come from this site.",
            });
        }
        if (path === "/api/billing/webhook" && method === "POST") {
          if (!billingReady)
            return json(res, 503, { error: "Billing is not configured." });
          const raw = await readBody(req);
          let event;
          try {
            event = stripe.webhooks.constructEvent(
              raw,
              req.headers["stripe-signature"],
              process.env.STRIPE_WEBHOOK_SECRET,
            );
          } catch {
            return json(res, 400, { error: "Invalid webhook signature." });
          }
          if (db.prepare("SELECT id FROM events WHERE id=?").get(event.id))
            return json(res, 200, { received: true });
          // Re-fetch current subscription state so delayed events cannot restore cancelled access.
          let sub;
          if (
            event.type === "checkout.session.completed" &&
            event.data.object.subscription
          )
            sub = await stripe.subscriptions.retrieve(
              event.data.object.subscription,
            );
          else if (event.type.startsWith("customer.subscription."))
            sub = await stripe.subscriptions.retrieve(event.data.object.id);
          if (sub) {
            const allowed = sub.items.data.some(
              (item) => item.price.id === process.env.STRIPE_PRICE_ID,
            );
            const paid = allowed && ["active", "trialing"].includes(sub.status);
            const userId = sub.metadata.userId;
            if (userId)
              db.prepare(
                "UPDATE users SET plan=?,stripe_sub=?,stripe_customer=? WHERE id=?",
              ).run(
                paid ? "studio" : "free",
                sub.id,
                typeof sub.customer === "string"
                  ? sub.customer
                  : sub.customer.id,
                userId,
              );
          }
          db.prepare("INSERT OR IGNORE INTO events VALUES(?,?)").run(
            event.id,
            Date.now(),
          );
          return json(res, 200, { received: true });
        }
        const token = (req.headers.cookie || "")
          .split(";")
          .map((x) => x.trim())
          .find((x) => x.startsWith("session="))
          ?.slice(8);
        const user = token
          ? db
              .prepare(
                "SELECT users.* FROM users JOIN sessions ON sessions.user_id=users.id WHERE sessions.token=? AND sessions.expires>?",
              )
              .get(digest(token), Date.now())
          : null;
        if (path === "/api/config")
          return json(res, 200, {
            billingReady,
            types: TYPES,
            categories: CATEGORIES,
          });
        if (path === "/api/me")
          return json(res, 200, { user: publicUser(user) });
        if (path === "/api/library" && method === "GET")
          return json(res, 200, {
            stories: stories.map(({ slides, ...s }) => ({
              ...s,
              slideCount: slides.length,
            })),
          });
        if (path === "/api/demo" && method === "GET") {
          const templateId = url.searchParams.get("template");
          const story = templateId
            ? stories.find((s) => s.id === templateId && s.access === "demo")
            : stories[0];
          return story
            ? json(res, 200, story)
            : json(res, 404, { error: "This library story is not available." });
        }
        if (
          ["/api/auth/signup", "/api/auth/login"].includes(path) &&
          method === "POST"
        ) {
          const key = req.socket.remoteAddress,
            now = Date.now();
          for (const [k, v] of rates) if (v.until < now) rates.delete(k);
          const rate = rates.get(key) || { count: 0, until: now + 900000 };
          rates.set(key, rate);
          if (++rate.count > 30)
            return json(res, 429, {
              error: "Too many attempts. Please try again in 15 minutes.",
            });
          const input = JSON.parse((await readBody(req)).toString()) || {};
          const email =
            typeof input.email === "string"
              ? input.email.trim().toLowerCase()
              : "";
          if (
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
            email.length > 254 ||
            typeof input.password !== "string" ||
            input.password.length < 12 ||
            input.password.length > 128
          )
            return json(res, 400, {
              error: "Enter a valid email and a password of 12–128 characters.",
            });
          let account = db
            .prepare("SELECT * FROM users WHERE email=?")
            .get(email);
          if (path.endsWith("signup")) {
            if (account)
              return json(res, 409, {
                error: "Unable to create that account. Try signing in.",
              });
            const id = randomUUID();
            db.prepare(
              "INSERT INTO users(id,email,password) VALUES(?,?,?)",
            ).run(id, email, await hashPassword(input.password));
            account = db.prepare("SELECT * FROM users WHERE id=?").get(id);
          } else if (
            !account ||
            !(await checkPassword(input.password, account.password))
          )
            return json(res, 401, { error: "Email or password is incorrect." });
          const session = randomBytes(32).toString("hex");
          db.prepare("DELETE FROM sessions WHERE expires<?").run(now);
          db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
            digest(session),
            account.id,
            now + 604800000,
          );
          res.setHeader(
            "Set-Cookie",
            `session=${session}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${production ? "; Secure" : ""}`,
          );
          return json(res, 200, { user: publicUser(account) });
        }
        if (path === "/api/auth/logout" && method === "POST") {
          if (token)
            db.prepare("DELETE FROM sessions WHERE token=?").run(digest(token));
          res.setHeader(
            "Set-Cookie",
            "session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0",
          );
          return json(res, 200, { ok: true });
        }
        const shared = path.match(/^\/api\/public\/([\w-]+)$/);
        if (shared && method === "GET") {
          const row = db
            .prepare(
              "SELECT stories.content FROM stories JOIN users ON users.id=stories.user_id WHERE stories.id=? AND stories.published=1 AND users.plan='studio'",
            )
            .get(shared[1]);
          return row
            ? json(res, 200, JSON.parse(row.content))
            : json(res, 404, { error: "This presentation is not available." });
        }
        if (!user)
          return json(res, 401, {
            error: "Sign in to save and build your stories.",
          });
        const preview = path.match(/^\/api\/preview\/([\w-]+)$/);
        if (preview && method === "GET") {
          const row = db
            .prepare("SELECT content FROM stories WHERE id=? AND user_id=?")
            .get(preview[1], user.id);
          if (!row) return json(res, 404, { error: "Story not found." });
          const story = JSON.parse(row.content);
          const previewLimited = user.plan !== "studio";
          return json(res, 200, {
            ...story,
            slides: previewLimited ? story.slides.slice(0, 2) : story.slides,
            previewLimited,
          });
        }
        if (path === "/api/billing/checkout" && method === "POST") {
          if (!billingReady)
            return json(res, 503, {
              error:
                "Online subscriptions are not open yet. Contact studio@emgrafica.com to arrange access.",
            });
          if (user.plan === "studio")
            return json(res, 409, {
              error: "You already have Studio access. Use Manage subscription.",
            });
          const session = await stripe.checkout.sessions.create(
            {
              mode: "subscription",
              line_items: [{ price: process.env.STRIPE_PRICE_ID, quantity: 1 }],
              ...(user.stripe_customer
                ? { customer: user.stripe_customer }
                : { customer_email: user.email }),
              client_reference_id: user.id,
              subscription_data: { metadata: { userId: user.id } },
              success_url: `${baseURL}/?checkout=success`,
              cancel_url: `${baseURL}/?checkout=cancelled`,
            },
            {
              idempotencyKey: `checkout-${user.id}-${Math.floor(Date.now() / 300000)}`,
            },
          );
          return json(res, 200, { url: session.url });
        }
        if (path === "/api/billing/portal" && method === "POST") {
          if (!billingReady || !user.stripe_customer)
            return json(res, 400, {
              error: "No subscription is connected to this account.",
            });
          const portal = await stripe.billingPortal.sessions.create({
            customer: user.stripe_customer,
            return_url: baseURL,
          });
          return json(res, 200, { url: portal.url });
        }
        if (path === "/api/stories" && method === "GET") {
          const rows = db
            .prepare(
              "SELECT * FROM stories WHERE user_id=? ORDER BY updated DESC",
            )
            .all(user.id);
          return json(res, 200, {
            stories: rows.map((r) => ({
              ...JSON.parse(r.content),
              id: r.id,
              published: !!r.published,
              updated: r.updated,
            })),
          });
        }
        if (path === "/api/stories" && method === "POST") {
          const input = JSON.parse((await readBody(req)).toString()) || {},
            template = stories.find((s) => s.id === input.templateId);
          const content = validateStory(template || input),
            id = randomUUID();
          const count = db
            .prepare("SELECT COUNT(*) AS count FROM stories WHERE user_id=?")
            .get(user.id).count;
          if (count >= 100)
            return json(res, 400, {
              error:
                "Your library is full. Remove a draft before creating another story.",
            });
          db.prepare("INSERT INTO stories VALUES(?,?,?,0,?)").run(
            id,
            user.id,
            JSON.stringify(content),
            Date.now(),
          );
          return json(res, 201, { ...content, id, published: false });
        }
        const match = path.match(
          /^\/api\/stories\/([\w-]+)(?:\/(publish|download))?$/,
        );
        if (match) {
          const row = db
            .prepare("SELECT * FROM stories WHERE id=? AND user_id=?")
            .get(match[1], user.id);
          if (!row) return json(res, 404, { error: "Story not found." });
          const content = JSON.parse(row.content),
            action = match[2];
          if (action && user.plan !== "studio")
            return json(res, 402, {
              error:
                "Studio access is required to publish and download presentations.",
            });
          if (action === "publish" && method === "POST") {
            db.prepare(
              "UPDATE stories SET published=1,updated=? WHERE id=?",
            ).run(Date.now(), row.id);
            return json(res, 200, {
              url: `${baseURL}/present.html?share=${row.id}`,
            });
          }
          if (action === "download" && method === "GET") {
            const theme = await readFile(resolve(ROOT, "src/deck.css"), "utf8");
            const files = {
              "index.html": strToU8(
                standaloneHTML(
                  content,
                  await readFile(
                    resolve(ROOT, "dist/client/export.html"),
                    "utf8",
                  ),
                ),
              ),
              "deck.css": strToU8(theme),
              "README.txt": strToU8(
                "POLYGRAPHIC / emgrafica\nOpen index.html to present. Arrow keys navigate; F opens full screen; Esc shows overview; S opens speaker notes (best served over HTTP).\nContact: studio@emgrafica.com\nIncludes reveal.js under its MIT license.\n",
              ),
            };
            for (const [name, file] of [
              ["reveal.js", "dist/reveal.js"],
              ["reveal.css", "dist/reveal.css"],
              ["notes.js", "plugin/notes/notes.js"],
              ["LICENSE.reveal.txt", "LICENSE"],
            ])
              files[name] = new Uint8Array(
                await readFile(resolve(ROOT, "node_modules/reveal.js", file)),
              );
            async function addAssets(dir, prefix) {
              for (const e of await readdir(dir, { withFileTypes: true })) {
                const path = resolve(dir, e.name),
                  key = prefix + "/" + e.name;
                if (e.isDirectory()) await addAssets(path, key);
                else files[key] = new Uint8Array(await readFile(path));
              }
            }
            await addAssets(resolve(ROOT, "dist/client/assets"), "assets");
            await addAssets(resolve(ROOT, "dist/client/vendor"), "vendor");
            await addAssets(resolve(ROOT, "dist/client/licenses"), "licenses");
            for (const [name, path] of [
              ["LICENSE.katex.txt", "node_modules/katex/LICENSE"],
              ["LICENSE.dompurify.txt", "node_modules/dompurify/LICENSE"],
              [
                "LICENSE.league-gothic.txt",
                "node_modules/reveal.js/dist/theme/fonts/league-gothic/LICENSE",
              ],
              [
                "LICENSE.source-sans-pro.txt",
                "node_modules/reveal.js/dist/theme/fonts/source-sans-pro/LICENSE",
              ],
            ])
              files[name] = new Uint8Array(await readFile(resolve(ROOT, path)));
            for (const slide of content.slides) {
              if (slide.illustration) {
                const key = slide.illustration.src.slice(1);
                files[key] = new Uint8Array(
                  await readFile(
                    resolve(
                      ROOT,
                      "public",
                      canonicalIllustrationPath(slide.illustration.src).slice(
                        1,
                      ),
                    ),
                  ),
                );
              }
            }
            res.writeHead(200, {
              "Content-Type": "application/zip",
              "Content-Disposition": `attachment; filename="${content.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.zip"`,
              "Cache-Control": "no-store",
            });
            return res.end(Buffer.from(zipSync(files)));
          }
          if (!action && method === "GET")
            return json(res, 200, {
              ...content,
              id: row.id,
              published: !!row.published,
            });
          if (!action && method === "PUT") {
            const updated = validateStory(
              JSON.parse((await readBody(req)).toString()),
            );
            db.prepare("UPDATE stories SET content=?,updated=? WHERE id=?").run(
              JSON.stringify(updated),
              Date.now(),
              row.id,
            );
            return json(res, 200, {
              ...updated,
              id: row.id,
              published: !!row.published,
            });
          }
          if (!action && method === "DELETE") {
            db.prepare("DELETE FROM stories WHERE id=?").run(row.id);
            return json(res, 200, { ok: true });
          }
        }
        return json(res, 404, { error: "Not found." });
      }
      if (illustrationPaths.has(path) && ["GET", "HEAD"].includes(method)) {
        const bytes = await readFile(
          resolve(ROOT, "public", canonicalIllustrationPath(path).slice(1)),
        );
        res.writeHead(200, {
          "Content-Type": "image/svg+xml",
          "Cache-Control": "public,max-age=3600",
        });
        return res.end(method === "HEAD" ? undefined : bytes);
      }
      if (vite)
        return vite.middlewares(req, res, () => {
          res.writeHead(404);
          res.end("Not found");
        });
      if (!["GET", "HEAD"].includes(method)) {
        res.writeHead(405);
        return res.end();
      }
      const decoded = decodeURIComponent(path),
        file = resolve(
          ROOT,
          "dist",
          decoded === "/" ? "index.html" : `.${decoded}`,
        );
      if (!file.startsWith(resolve(ROOT, "dist") + sep)) {
        res.writeHead(403);
        return res.end();
      }
      let data;
      try {
        data = await readFile(file);
      } catch {
        res.writeHead(404);
        return res.end("Not found");
      }
      const mime = {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".svg": "image/svg+xml",
        ".avif": "image/avif",
        ".json": "application/json",
        ".woff2": "font/woff2",
      };
      res.writeHead(200, {
        "Content-Type": mime[extname(file)] || "application/octet-stream",
        "Cache-Control": file.includes("/assets/")
          ? "public,max-age=31536000,immutable"
          : "no-cache",
      });
      res.end(method === "HEAD" ? undefined : data);
    } catch (error) {
      const status = error.status || (error instanceof SyntaxError ? 400 : 500);
      if (status === 500) console.error(error.message);
      json(res, status, {
        error:
          status === 500
            ? "Something went wrong. Please try again."
            : error.message,
      });
    }
  };
  return {
    handler,
    db,
    close: async () => {
      await vite?.close();
      db.close();
    },
  };
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const app = await createApp({ dev: process.argv.includes("--dev") });
  const server = http.createServer(app.handler);
  const port = Number(process.env.PORT) || 3000;
  server.listen(
    port,
    process.env.HOST ||
      (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1"),
    () => console.log(`POLYGRAPHIC ready at http://localhost:${port}`),
  );
  const stop = () =>
    server.close(async () => {
      await app.close();
      process.exit(0);
    });
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
