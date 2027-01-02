import {
  translateContent,
  translationReady,
  targetLanguage,
} from "./translation.js";
import { illustrationStorageKey } from "../shared/illustration-paths.js";
import { catalogueReady, availableKnowledgeArtwork } from "./story-art.js";
import { stories } from "../src/content.js";
import { standaloneHTML } from "../shared/export.js";
import { validateStory, slideMarkup, escape } from "../shared/story.js";
import { zipSync, strToU8 } from "fflate";
import { accountIdentity } from "./identity.js";
import { emailAuth, emailIdentity } from "./email-auth.js";
import { mailReady } from "./mail.js";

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
export function createService(
  projectAssets = {},
  authOptions = {},
  illustrationAssets = {},
) {
  // Only short-lived throttling lives in memory. All draft and workspace records
  // live in D1; a new Worker instance keeps access to the same saved stories.
  const sessionRates = new Map();
  return async function api(request, env, context) {
    try {
      const url = new URL(request.url),
        path = url.pathname,
        method = request.method;
      const available = catalogueReady(env)
        ? stories
        : stories.filter((s) => !s.id.startsWith("world-"));
      const catalogue = available.map((story) =>
        availableKnowledgeArtwork(story, env),
      );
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
          accounts: true,
          emailReady: mailReady(env),
          translationReady: translationReady(env),
          translationProvider: "DeepL",
          membershipPrice: { amount: 10, currency: "EUR", interval: "month" },
        });
      if (path === "/api/library" && method === "GET") {
        const lang = targetLanguage(url.searchParams.get("lang"));
        let summaries = catalogue.map(({ slides, ...s }) => ({
          ...s,
          slideCount: slides.length,
        }));
        if (lang !== "en") {
          // Preserve the existing narrative cache when adding an independent collection.
          const legacy = summaries.filter(
            (s) => s.sampleKind !== "knowledge-story",
          );
          const knowledge = summaries.filter(
            (s) => s.sampleKind === "knowledge-story",
          );
          const translated = await translateContent(legacy, lang, env, {
            publicCache: true,
          });
          const newIdeas = knowledge.length
            ? await translateContent(knowledge, lang, env, {
                publicCache: true,
              })
            : [];
          summaries = [...translated, ...newIdeas];
        }
        return json({ stories: summaries, language: lang });
      }
      if (path === "/api/demo" && method === "GET") {
        const templateId = url.searchParams.get("template");
        const story = templateId
          ? catalogue.find((s) => s.id === templateId)
          : catalogue[0];
        if (!story) fail(404, "This library story is not available.");
        const lang = targetLanguage(url.searchParams.get("lang"));
        return json(
          lang === "en"
            ? story
            : await translateContent(story, lang, env, { publicCache: true }),
        );
      }
      const liveMatch = path.match(/^\/api\/live\/([a-f0-9-]{36})$/);
      if (liveMatch && method === "GET") {
        const row = await env.DB.prepare(
          "SELECT l.state,l.expires,l.updated,d.content FROM story_live_sessions l JOIN story_drafts d ON d.id=l.story_id WHERE l.id=? AND l.expires>?",
        )
          .bind(liveMatch[1], Date.now())
          .first();
        if (!row) fail(404, "This audience session has ended.");
        const content = JSON.parse(row.content);
        content.slides.forEach((s) => (s.notes = ""));
        return json({
          state: JSON.parse(row.state),
          expires: row.expires,
          updated: row.updated,
          ...(url.searchParams.has("state") ? {} : { story: content }),
        });
      }
      const shared = path.match(/^\/api\/public\/([\w-]+)$/);
      if (shared && method === "GET") {
        const row = await env.DB.prepare(
          "SELECT content FROM story_drafts WHERE id=? AND published=1",
        )
          .bind(shared[1])
          .first();
        if (!row) fail(404, "This presentation is not available.");
        const content = JSON.parse(row.content);
        const lang = targetLanguage(
          url.searchParams.get("lang") || content.language,
        );
        return json(
          lang === (content.language || "en")
            ? content
            : await translateContent(content, lang, env),
        );
      }
      if (path.startsWith("/api/auth/") && method === "POST") {
        const result = await emailAuth(
          request,
          env,
          ["/logout", "/resend-verification"].some((suffix) =>
            path.endsWith(suffix),
          )
            ? {}
            : await body(request),
          { ...authOptions, context },
        );
        return json(result.data, 200, result.headers);
      }
      const token = (request.headers.get("Cookie") || "")
        .split(";")
        .map((s) => s.trim())
        .find((s) => s.startsWith(`${cookieName}=`))
        ?.slice(cookieName.length + 1);
      const account =
        (await emailIdentity(request, env)) || accountIdentity(request);
      const browserWorkspace =
        token && /^[a-f0-9]{64}$/.test(token)
          ? await env.DB.prepare(
              "SELECT id,account_id FROM story_workspaces WHERE token_hash=?",
            )
              .bind(await hash(token))
              .first()
          : null;
      const findAccountWorkspace = () =>
        env.DB.prepare(
          "SELECT id FROM story_workspaces WHERE account_id=? ORDER BY created,id LIMIT 1",
        )
          .bind(account.id)
          .first();
      let workspace = account
        ? await findAccountWorkspace()
        : browserWorkspace && browserWorkspace.account_id === null
          ? browserWorkspace
          : null;
      if (path === "/api/me" && method === "GET") {
        const headers = {};
        if (account) {
          let linkedDrafts = 0;
          if (browserWorkspace && browserWorkspace.account_id === null) {
            const count = await env.DB.prepare(
              "SELECT COUNT(*) AS count FROM story_drafts WHERE workspace_id=?",
            )
              .bind(browserWorkspace.id)
              .first();
            const claimed = await env.DB.prepare(
              "UPDATE story_workspaces SET account_id=? WHERE id=? AND account_id IS NULL",
            )
              .bind(account.id, browserWorkspace.id)
              .run();
            if (claimed.meta.changes) linkedDrafts = count.count;
          }
          workspace = await findAccountWorkspace();
          if (!workspace) {
            const id = crypto.randomUUID();
            await env.DB.prepare(
              "INSERT INTO story_workspaces(id,token_hash,created,account_id) VALUES(?,?,?,?)",
            )
              .bind(
                id,
                `account:${crypto.randomUUID()}`,
                Date.now(),
                account.id,
              )
              .run();
            workspace = await findAccountWorkspace();
          }
          return json({
            user: { ...account, account: true, plan: "test", testing: true },
            linkedDrafts,
          });
        }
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
              account: false,
            },
          },
          200,
          headers,
        );
      }
      if (!workspace)
        fail(401, "Open the library in this browser to access your workspace.");
      const scope = account
        ? "workspace_id IN (SELECT id FROM story_workspaces WHERE account_id=?)"
        : "workspace_id IN (SELECT id FROM story_workspaces WHERE id=? AND account_id IS NULL)";
      const scopeKey = account?.id || workspace.id;
      if (liveMatch && ["PUT", "DELETE"].includes(method)) {
        const owner = await env.DB.prepare(
          `SELECT l.id FROM story_live_sessions l JOIN story_drafts d ON d.id=l.story_id WHERE l.id=? AND d.${scope} AND l.expires>?`,
        )
          .bind(liveMatch[1], scopeKey, Date.now())
          .first();
        if (!owner) fail(404, "This audience session has ended.");
        if (method === "DELETE") {
          await env.DB.prepare(
            "UPDATE story_live_sessions SET expires=0 WHERE id=?",
          )
            .bind(liveMatch[1])
            .run();
          return json({ stopped: true });
        }
        const input = await body(request),
          state = {};
        for (const [k, min, max] of [
          ["indexh", 0, 39],
          ["indexv", 0, 39],
          ["indexf", -1, 200],
        ]) {
          if (!Number.isInteger(input[k]) || input[k] < min || input[k] > max)
            fail(400, "Choose a valid slide state.");
          state[k] = input[k];
        }
        await env.DB.prepare(
          "UPDATE story_live_sessions SET state=?,updated=? WHERE id=?",
        )
          .bind(JSON.stringify(state), Date.now(), liveMatch[1])
          .run();
        return json({ ok: true });
      }
      if (path === "/api/stories" && method === "GET") {
        const rows = await env.DB.prepare(
          `SELECT * FROM story_drafts WHERE ${scope} ORDER BY updated DESC`,
        )
          .bind(scopeKey)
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
          template = catalogue.find((s) => s.id === input?.templateId);
        const lang = targetLanguage(input.lang);
        const content = validateStory(
          template && lang !== "en"
            ? await translateContent(template, lang, env, { publicCache: true })
            : template || input,
        );
        const count = await env.DB.prepare(
          `SELECT COUNT(*) AS count FROM story_drafts WHERE ${scope}`,
        )
          .bind(scopeKey)
          .first();
        if (count.count >= 100)
          fail(
            400,
            "Your workspace has 100 stories. Remove a draft before adding another.",
          );
        const id = crypto.randomUUID(),
          updated = Date.now();
        const inserted = await env.DB.prepare(
          `INSERT INTO story_drafts(id,workspace_id,content,published,revision,updated) SELECT ?,id,?,0,1,? FROM story_workspaces WHERE id=? AND ${account ? "account_id=?" : "account_id IS NULL"}`,
        )
          .bind(
            id,
            JSON.stringify(content),
            updated,
            workspace.id,
            ...(account ? [account.id] : []),
          )
          .run();
        if (!inserted.meta.changes)
          fail(
            401,
            "Your workspace changed. Reload the library before creating a story.",
          );
        return json(
          { ...content, id, published: false, revision: 1, updated },
          201,
        );
      }
      const match = path.match(
        /^\/api\/(stories|preview)\/([\w-]+)(?:\/(publish|download|translate|live))?$/,
      );
      if (match) {
        const row = await env.DB.prepare(
          `SELECT * FROM story_drafts WHERE id=? AND ${scope}`,
        )
          .bind(match[2], scopeKey)
          .first();
        if (!row) fail(404, "Story not found.");
        const content = JSON.parse(row.content),
          action = match[3];
        if (match[1] === "preview" && !action && method === "GET") {
          const lang = targetLanguage(
            url.searchParams.get("lang") || content.language,
          );
          const translated =
            lang === (content.language || "en")
              ? content
              : await translateContent(content, lang, env);
          return json({ ...translated, previewLimited: false });
        }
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
            `UPDATE story_drafts SET content=?,revision=revision+1,updated=? WHERE id=? AND ${scope} AND revision=?`,
          )
            .bind(
              JSON.stringify(next),
              Date.now(),
              row.id,
              scopeKey,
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
            `DELETE FROM story_drafts WHERE id=? AND ${scope}`,
          )
            .bind(row.id, scopeKey)
            .run();
          return json({ ok: true });
        }
        if (action === "translate" && method === "POST") {
          const input = await body(request);
          const source = validateStory(input.content || content);
          const translated = await translateContent(
            source,
            targetLanguage(input.target),
            env,
          );
          return json({
            ...translated,
            id: row.id,
            revision: row.revision,
            published: !!row.published,
          });
        }
        if (action === "live" && method === "POST") {
          const id = crypto.randomUUID(),
            now = Date.now();
          // One active session per story bounds storage and avoids conflicting presenters.
          const prior = await env.DB.prepare(
            "SELECT id FROM story_live_sessions WHERE story_id=?",
          )
            .bind(row.id)
            .all();
          for (const old of prior.results)
            await env.DB.prepare("DELETE FROM story_live_sessions WHERE id=?")
              .bind(old.id)
              .run();
          await env.DB.prepare(
            "INSERT INTO story_live_sessions(id,story_id,expires,updated) VALUES(?,?,?,?)",
          )
            .bind(id, row.id, now + 86400000, now)
            .run();
          return json({ id, expires: now + 86400000 });
        }
        if (action === "publish" && method === "POST") {
          await env.DB.prepare(
            `UPDATE story_drafts SET published=1 WHERE id=? AND ${scope}`,
          )
            .bind(row.id, scopeKey)
            .run();
          return json({ url: `${url.origin}/present.html?share=${row.id}` });
        }
        if (action === "download" && method === "GET") {
          const files = {
            "index.html": strToU8(
              standaloneHTML(content, projectAssets["player-template.html"]),
            ),
            "README.txt": strToU8(
              "POLYGRAPHIC / emgrafica\nServe this folder over HTTP, for example: npx serve . Then open the local URL. Arrow keys navigate; F opens full screen; Esc shows overview; S opens speaker notes. Use Presentation tools for search and PDF export. All settings are saved per story. Do not open via file://; browser modules require HTTP.\nIncludes reveal.js under its MIT license.\nContact studio@emgrafica.com\n",
            ),
          };
          for (const [name, text] of Object.entries(projectAssets))
            if (name !== "player-template.html")
              files[name] = text.base64
                ? Uint8Array.from(atob(text.body), (c) => c.charCodeAt(0))
                : strToU8(text);
          for (const slide of content.slides) {
            if (slide.illustration) {
              const src = slide.illustration.src;
              const asset = illustrationAssets[src];
              const stored =
                !asset && env.STORY_ART
                  ? await env.STORY_ART.get(illustrationStorageKey(src))
                  : null;
              if (!asset && !stored)
                fail(
                  503,
                  "A story illustration is unavailable. Try again shortly.",
                );
              files[src.slice(1)] = asset
                ? asset.base64
                  ? Uint8Array.from(atob(asset.body), (c) => c.charCodeAt(0))
                  : strToU8(asset.body)
                : new Uint8Array(await stored.arrayBuffer());
            }
          }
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
