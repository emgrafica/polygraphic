import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { unzipSync, strFromU8 } from "fflate";
import { knowledgeStories } from "../src/knowledge-stories.js";
import { createService } from "../worker/service.js";
import { isVectorSVG, storyArtResponse } from "../worker/story-art.js";
import {
  illustrationPaths,
  illustrationStorageKey,
} from "../shared/illustration-paths.js";
import { validateStory, slideMarkup } from "../shared/story.js";
import { translateContent } from "../worker/translation.js";
const manifest = JSON.parse(
  await readFile(
    new URL("../content/knowledge/illustration-manifest.json", import.meta.url),
    "utf8",
  ),
);
const carries = JSON.parse(
  await readFile(
    new URL("../worker/public-cache-carryovers.json", import.meta.url),
    "utf8",
  ),
);
function adapter(db) {
  return {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {
        bind(...args) {
          return {
            first: async () => stmt.get(...args) || null,
            run: async () => ({
              meta: { changes: Number(stmt.run(...args).changes) },
            }),
            all: async () => ({ results: stmt.all(...args) }),
          };
        },
      };
    },
  };
}
async function database() {
  const db = new DatabaseSync(":memory:");
  for (const file of (
    await readdir(new URL("../drizzle/", import.meta.url))
  ).sort())
    db.exec(
      await readFile(new URL("../drizzle/" + file, import.meta.url), "utf8"),
    );
  return db;
}
test("all approved knowledge lessons have three unique period-context SVGs and held lessons have none", async () => {
  assert.equal(manifest.assets.length, 342);
  assert.equal(manifest.held_stories_included, 0);
  assert.equal(new Set(manifest.assets.map((a) => a.sha256)).size, 342);
  const approved = new Set(knowledgeStories.map((s) => s.id));
  for (const a of manifest.assets) {
    assert.ok(approved.has(a.story_id));
    assert.ok(a.transparent && a.background === null);
    assert.ok(
      a.historical_context.period &&
        a.historical_context.place &&
        a.historical_context.origin_note &&
        a.historical_context.sources.length,
    );
    assert.ok(illustrationPaths.has(a.src));
    assert.equal(illustrationStorageKey(a.src), a.src.slice(1));
    const data = await readFile(new URL("../public" + a.src, import.meta.url));
    assert.ok(isVectorSVG(data.toString()));
    assert.equal(createHash("sha256").update(data).digest("hex"), a.sha256);
    assert.equal(a.source_ink_edge_pixels, 0);
    assert.equal(a.svg_ink_edge_pixels, 0);
  }
  for (const story of knowledgeStories) {
    assert.equal(story.illustrations.length, 3);
    assert.equal(story.cover.src, story.illustrations[0].src);
    const valid = validateStory(story);
    assert.equal(valid.slides.filter((s) => s.illustration).length, 3);
    assert.equal(
      (slideMarkup(valid).match(/class="slide-figure"/g) || []).length,
      3,
    );
  }
});
test("staging artwork never hides knowledge stories or breaks the anonymous demo", async () => {
  const api = createService(),
    env = {
      STORY_ART: {},
      STORY_ART_READY: "1",
      STRIPE_SECRET_KEY: "must-stay-disabled",
    };
  const get = (path) => api(new Request("https://polygraphic.app" + path), env);
  let library = await (await get("/api/library")).json();
  assert.equal(library.stories.length, 250);
  const id = knowledgeStories[0].id;
  let demo = await (await get("/api/demo?template=" + id)).json();
  assert.equal(demo.slides.length, 6);
  assert.equal(demo.illustrations.length, 0);
  assert.ok(demo.slides.every((s) => !s.illustration));
  env.KNOWLEDGE_ART_READY = "1";
  demo = await (await get("/api/demo?template=" + id)).json();
  assert.equal(demo.illustrations.length, 3);
  assert.equal(demo.slides.filter((s) => s.illustration).length, 3);
  assert.equal((await (await get("/api/config")).json()).billingReady, false);
});
test("new public artwork descriptions use authored locales without changing warmed DeepL catalogue/deck caches", async () => {
  const contents = [
    knowledgeStories.map(({ slides, ...s }) => ({
      ...s,
      slideCount: slides.length,
    })),
    knowledgeStories.find(
      (s) => s.id === "knowledge-normalising-a-failing-system",
    ),
  ];
  for (const [index, content] of contents.entries())
    for (const lang of ["fr", "de", "es", "pt", "it"]) {
      const db = await database();
      try {
        const plan = carries[index],
          cached = Array.from(
            { length: plan.indices.length },
            (_, i) => "Cached " + i,
          );
        db.prepare("INSERT INTO story_translations VALUES(?,?,?)").run(
          plan.keys[lang].to,
          JSON.stringify(cached),
          Date.now(),
        );
        const result = await translateContent(
          content,
          lang,
          { DB: adapter(db), DEEPL_API_KEY: "test:fx" },
          {
            publicCache: true,
            fetcher: () => {
              throw Error("Artwork must not invalidate story translations");
            },
          },
        );
        const stories = Array.isArray(result) ? result : [result];
        for (const story of stories) {
          const source =
            content instanceof Array
              ? content.find((s) => s.id === story.id)
              : content;
          for (const [i, art] of story.illustrations.entries()) {
            const record = manifest.assets.find((a) => a.src === art.src);
            assert.equal(art.alt, record.altByLanguage[lang]);
            assert.equal(art.src, source.illustrations[i].src);
            assert.ok(
              !art.caption.includes("Original pen-and-ink illustration"),
            );
          }
        }
        assert.equal(
          db.prepare("SELECT count(*) n FROM translation_usage").get().n,
          0,
        );
      } finally {
        db.close();
      }
    }
});
test("illustrated knowledge templates retain all three SVGs through saving, publishing and R2-backed export", async () => {
  const db = await database(),
    source = knowledgeStories[0];
  try {
    const bytes = new Map();
    for (const art of source.illustrations)
      bytes.set(
        art.src.slice(1),
        await readFile(new URL("../public" + art.src, import.meta.url)),
      );
    const env = {
      DB: adapter(db),
      STORY_ART_READY: "1",
      KNOWLEDGE_ART_READY: "1",
      STORY_ART: {
        get: async (key) => {
          const data = bytes.get(key);
          return data
            ? {
                body: data,
                arrayBuffer: async () =>
                  data.buffer.slice(
                    data.byteOffset,
                    data.byteOffset + data.byteLength,
                  ),
              }
            : null;
        },
      },
    };
    let api = createService({
      "player-template.html":
        '<html lang="en"><div class="slides"></div><script type="application/json" id="story-data">{}</script></html>',
    });
    let cookie = "";
    const call = (path, body, method = body ? "POST" : "GET") =>
      api(
        new Request("https://polygraphic.app" + path, {
          method,
          headers: {
            Cookie: cookie,
            Origin: "https://polygraphic.app",
            "Content-Type": "application/json",
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
        env,
      );
    cookie = (await call("/api/me")).headers.get("set-cookie").split(";")[0];
    const created = await call("/api/stories", { templateId: source.id });
    assert.equal(created.status, 201);
    const draft = await created.json();
    draft.title = "My illustrated knowledge lesson";
    draft.slides[1].body = "An edited explanation.";
    assert.equal(
      (await call("/api/stories/" + draft.id, draft, "PUT")).status,
      200,
    );
    api = createService({
      "player-template.html":
        '<html lang="en"><div class="slides"></div><script type="application/json" id="story-data">{}</script></html>',
    });
    const preview = await (await call("/api/preview/" + draft.id)).json();
    assert.equal(preview.slides.filter((s) => s.illustration).length, 3);
    assert.equal(
      (await call("/api/stories/" + draft.id + "/publish", {})).status,
      200,
    );
    const exported = await call("/api/stories/" + draft.id + "/download");
    assert.equal(exported.status, 200);
    const files = unzipSync(new Uint8Array(await exported.arrayBuffer()));
    assert.equal(
      Object.keys(files).filter((k) => k.startsWith("story-art/")).length,
      3,
    );
    assert.match(strFromU8(files["index.html"]), /src="\.\/story-art\//);
    for (const [key, data] of bytes)
      assert.deepEqual(files[key], Uint8Array.from(data));
    const svg = await storyArtResponse(
      new Request("https://polygraphic.app" + source.cover.src),
      env,
    );
    assert.equal(svg.status, 200);
    assert.match(svg.headers.get("Content-Type"), /svg/);
  } finally {
    db.close();
  }
});
