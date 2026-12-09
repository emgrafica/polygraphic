import { stories } from "../src/content.js";
import { validateStory, slideMarkup, escape } from "../shared/story.js";
import { zipSync, strToU8 } from "fflate";

const cookieName = "story_workspace";
const year = 365 * 24 * 60 * 60;
const fail = (status, message) => {
  const error = new Error(message);
  error.status = status;
  throw error;
};
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
async function hash(value) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
}
async function body(request) {
  let length = 0;
  const chunks = [];
  const reader = request.body?.getReader();
  if (!reader) fail(400, "Add your story details.");
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 256000) {
      await reader.cancel();
      fail(413, "Your story is too large. Keep it below 256 KB.");
    }
    chunks.push(value);
  }
  const data = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.length;
  }
  try {
    return JSON.parse(new TextDecoder().decode(data));
  } catch {
    fail(400, "The story data could not be read.");
  }
}
export function createService(projectAssets = {}) {
  // Only short-lived throttling lives in memory. All draft and workspace records
  // live in D1; a new Worker instance keeps access to the same saved stories.
  const sessionRates = new Map();
  return async function api(request, env) {
    try {
      const url = new URL(request.url),
        path = url.pathname,
        method = request.method;
      if (path.startsWith("/api/billing/"))
        return json({ error: "Stripe is disabled during testing." }, 403);
      if (
        !["GET", "HEAD"].includes(method) &&
        request.headers.get("Origin") !== url.origin
      )
        fail(403, "This request must come from this site.");
      if (path === "/api/config" && method === "GET")
        return json({
          billingReady: false,
          testing: true,
          browserWorkspace: true,
        });
      if (path === "/api/library" && method === "GET")
        return json({
          stories: stories.map(({ slides, ...s }) => ({
            ...s,
            slideCount: slides.length,
          })),
        });
      if (path === "/api/demo" && method === "GET") {
        const story =
          stories.find((s) => s.id === url.searchParams.get("template")) ||
          stories[0];
        return json(story);
      }
      const shared = path.match(/^\/api\/public\/([\w-]+)$/);
      if (shared && method === "GET") {
        const row = await env.DB.prepare(
          "SELECT content FROM story_drafts WHERE id=? AND published=1",
        )
          .bind(shared[1])
          .first();
        if (!row) fail(404, "This presentation is not available.");
        return json(JSON.parse(row.content));
      }
      const token = (request.headers.get("Cookie") || "")
        .split(";")
        .map((s) => s.trim())
        .find((s) => s.startsWith(`${cookieName}=`))
        ?.slice(cookieName.length + 1);
      let workspace =
        token && /^[a-f0-9]{64}$/.test(token)
          ? await env.DB.prepare(
              "SELECT id FROM story_workspaces WHERE token_hash=?",
            )
              .bind(await hash(token))
              .first()
          : null;
      if (path === "/api/me" && method === "GET") {
        const headers = {};
        if (!workspace) {
          const ip = request.headers.get("CF-Connecting-IP") || "local";
          const now = Date.now();
          for (const [key, value] of sessionRates)
            if (value.until < now) sessionRates.delete(key);
          const rate = sessionRates.get(ip) || {
            count: 0,
            until: now + 3600000,
          };
          if (++rate.count > 30)
            fail(429, "Too many new workspaces. Please try again later.");
          sessionRates.set(ip, rate);
          const secret = Array.from(
            crypto.getRandomValues(new Uint8Array(32)),
            (v) => v.toString(16).padStart(2, "0"),
          ).join("");
          workspace = { id: crypto.randomUUID() };
          await env.DB.prepare(
            "INSERT INTO story_workspaces(id,token_hash,created) VALUES(?,?,?)",
          )
            .bind(workspace.id, await hash(secret), now)
            .run();
          headers["Set-Cookie"] =
            `${cookieName}=${secret}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${year}${url.protocol === "https:" ? "; Secure" : ""}`;
        }
        return json(
          {
            user: {
              id: workspace.id,
              name: "Your browser workspace",
              plan: "test",
              testing: true,
            },
          },
          200,
          headers,
        );
      }
      if (!workspace)
        fail(401, "Open the library in this browser to access your workspace.");
      if (path === "/api/stories" && method === "GET") {
        const rows = await env.DB.prepare(
          "SELECT * FROM story_drafts WHERE workspace_id=? ORDER BY updated DESC",
        )
          .bind(workspace.id)
          .all();
        return json({
          stories: rows.results.map((row) => ({
            ...JSON.parse(row.content),
            id: row.id,
            published: !!row.published,
            revision: row.revision,
            updated: row.updated,
          })),
        });
      }
      if (path === "/api/stories" && method === "POST") {
        const input = await body(request),
          template = stories.find((s) => s.id === input?.templateId),
          content = validateStory(template || input);
        const count = await env.DB.prepare(
          "SELECT COUNT(*) AS count FROM story_drafts WHERE workspace_id=?",
        )
          .bind(workspace.id)
          .first();
        if (count.count >= 100)
          fail(
            400,
            "Your workspace has 100 stories. Remove a draft before adding another.",
          );
        const id = crypto.randomUUID(),
          updated = Date.now();
        await env.DB.prepare(
          "INSERT INTO story_drafts(id,workspace_id,content,published,revision,updated) VALUES(?,?,?,0,1,?)",
        )
          .bind(id, workspace.id, JSON.stringify(content), updated)
          .run();
        return json(
          { ...content, id, published: false, revision: 1, updated },
          201,
        );
      }
      const match = path.match(
        /^\/api\/(stories|preview)\/([\w-]+)(?:\/(publish|download))?$/,
      );
      if (match) {
        const row = await env.DB.prepare(
          "SELECT * FROM story_drafts WHERE id=? AND workspace_id=?",
        )
          .bind(match[2], workspace.id)
          .first();
        if (!row) fail(404, "Story not found.");
        const content = JSON.parse(row.content),
          action = match[3];
        if (match[1] === "preview" && !action && method === "GET")
          return json({ ...content, previewLimited: false });
        if (match[1] !== "stories") fail(404, "Not found.");
        if (!action && method === "GET")
          return json({
            ...content,
            id: row.id,
            published: !!row.published,
            revision: row.revision,
            updated: row.updated,
          });
        if (!action && method === "PUT") {
          const input = await body(request),
            next = validateStory(input);
          if (!Number.isInteger(input.revision))
            fail(400, "Reload the latest version of this story before saving.");
          const result = await env.DB.prepare(
            "UPDATE story_drafts SET content=?,revision=revision+1,updated=? WHERE id=? AND workspace_id=? AND revision=?",
          )
            .bind(
              JSON.stringify(next),
              Date.now(),
              row.id,
              workspace.id,
              input.revision,
            )
            .run();
          if (!result.meta.changes)
            fail(
              409,
              "This story changed in another tab. Your edits are still open. Copy them before reopening the latest saved version.",
            );
          return json({
            ...next,
            id: row.id,
            published: !!row.published,
            revision: input.revision + 1,
          });
        }
        if (!action && method === "DELETE") {
          await env.DB.prepare(
            "DELETE FROM story_drafts WHERE id=? AND workspace_id=?",
          )
            .bind(row.id, workspace.id)
            .run();
          return json({ ok: true });
        }
        if (action === "publish" && method === "POST") {
          await env.DB.prepare(
            "UPDATE story_drafts SET published=1 WHERE id=? AND workspace_id=?",
          )
            .bind(row.id, workspace.id)
            .run();
          return json({ url: `${url.origin}/present.html?share=${row.id}` });
        }
        if (action === "download" && method === "GET") {
          const files = {
            "index.html": strToU8(
              `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(content.title)}</title><link rel="stylesheet" href="reveal.css"><link rel="stylesheet" href="deck.css"></head><body><div class="reveal"><div class="slides">${slideMarkup(content)}</div></div><script src="reveal.js"></script><script src="notes.js"></script><script>Reveal.initialize({hash:true,slideNumber:'c/t',plugins:[RevealNotes],transition:'slide'});</script></body></html>`,
            ),
            "README.txt": strToU8(
              "Digital Stories / emgrafica\nOpen index.html to present. Arrow keys navigate; F opens full screen; Esc shows overview; S opens speaker notes.\nIncludes reveal.js under its MIT license.\nContact studio@emgrafica.com\n",
            ),
          };
          for (const [name, text] of Object.entries(projectAssets))
            files[name] = strToU8(text);
          const archive = zipSync(files);
          return new Response(archive, {
            headers: {
              "Content-Type": "application/zip",
              "Content-Disposition": `attachment; filename="${content.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.zip"`,
              "Cache-Control": "no-store",
            },
          });
        }
      }
      return json({ error: "Not found." }, 404);
    } catch (error) {
      if (!error.status) console.error("Story service error", error.message);
      return json(
        {
          error: error.status
            ? error.message
            : "Your story could not be saved right now. Please try again.",
        },
        error.status || 500,
      );
    }
  };
}
