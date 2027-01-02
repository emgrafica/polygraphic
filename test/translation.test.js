import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFile, readdir } from "node:fs/promises";
import { translateContent } from "../worker/translation.js";
import { createService } from "../worker/service.js";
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
  for (const name of (
    await readdir(new URL("../drizzle/", import.meta.url))
  ).sort())
    db.exec(
      await readFile(new URL("../drizzle/" + name, import.meta.url), "utf8"),
    );
  return db;
}
const story = {
  id: "sample",
  title: "A story",
  description: "A description",
  type: "Brand stories",
  category: "Design",
  source: { url: "https://example.com/source" },
  slides: [
    { title: "Opening", body: "Hello", notes: "Speaker notes" },
    { title: "Closing", body: "Thank you", notes: "" },
  ],
};
test("DeepL translation preserves identity and structure, batches text and caches only public content", async () => {
  const db = await database();
  try {
    const env = { DB: adapter(db), DEEPL_API_KEY: "test-key:fx" };
    let requests = 0;
    const fetcher = async (url, options) => {
      requests++;
      assert.equal(url, "https://api-free.deepl.com/v2/translate");
      assert.equal(options.headers.Authorization, "DeepL-Auth-Key test-key:fx");
      const input = JSON.parse(options.body);
      assert.equal(input.target_lang, "FR");
      assert.ok(input.text.length <= 50);
      return Response.json({
        translations: input.text.map((text) => ({ text: "FR " + text })),
      });
    };
    const translated = await translateContent(story, "fr", env, {
      publicCache: true,
      fetcher,
    });
    assert.equal(story.title, "A story");
    assert.equal(translated.id, story.id);
    assert.equal(translated.type, story.type);
    assert.equal(translated.category, story.category);
    assert.equal(translated.source.url, story.source.url);
    assert.equal(translated.slides[0].notes, "FR Speaker notes");
    assert.equal(translated.language, "fr");
    await translateContent(story, "fr", env, { publicCache: true, fetcher });
    assert.equal(requests, 1);
    await translateContent(story, "fr", env, { fetcher });
    assert.equal(requests, 2);
    assert.equal(
      db.prepare("SELECT count(*) AS n FROM story_translations").get().n,
      1,
    );
  } finally {
    db.close();
  }
});
test("translation limits survive requests, reject unsupported targets and never expose provider errors or keys", async () => {
  const db = await database();
  try {
    const env = {
      DB: adapter(db),
      DEEPL_API_KEY: "private-test-key",
      DEEPL_DAILY_CHARACTER_LIMIT: "1",
    };
    let calls = 0;
    await assert.rejects(
      translateContent(story, "fr", env, {
        fetcher: async () => {
          calls++;
        },
      }),
      { status: 429 },
    );
    assert.equal(calls, 0);
    await assert.rejects(translateContent(story, "xx", env), { status: 400 });
    env.DEEPL_DAILY_CHARACTER_LIMIT = "10000";
    await assert.rejects(
      translateContent(story, "de", env, {
        fetcher: async () =>
          new Response("private-test-key provider details", { status: 403 }),
      }),
      (error) =>
        error.status === 503 && !error.message.includes("private-test-key"),
    );
    assert.ok(
      db.prepare("SELECT characters FROM translation_usage").get().characters >
        0,
    );
  } finally {
    db.close();
  }
});
test("private translation enforces story ownership and origin, and leaves saved drafts untouched", async () => {
  const db = await database();
  try {
    const env = { DB: adapter(db) };
    const service = createService();
    const origin = "https://polygraphic.app";
    const call = (path, { cookie, body, foreign = false } = {}) =>
      service(
        new Request(origin + path, {
          method: body ? "POST" : "GET",
          headers: {
            ...(cookie ? { Cookie: cookie } : {}),
            ...(body
              ? {
                  Origin: foreign ? "https://other.example" : origin,
                  "Content-Type": "application/json",
                }
              : {}),
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
        env,
      );
    const a = await call("/api/me"),
      b = await call("/api/me");
    const cookieA = a.headers.get("set-cookie").split(";")[0],
      cookieB = b.headers.get("set-cookie").split(";")[0];
    const created = await (
      await call("/api/stories", { cookie: cookieA, body: story })
    ).json();
    assert.equal(
      (
        await call(`/api/stories/${created.id}/translate`, {
          cookie: cookieB,
          body: { target: "fr" },
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await call(`/api/stories/${created.id}/translate`, {
          cookie: cookieA,
          foreign: true,
          body: { target: "fr" },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await call(`/api/stories/${created.id}/translate`, {
          cookie: cookieA,
          body: { target: "fr" },
        })
      ).status,
      503,
    );
    env.DEEPL_API_KEY = "test-private:fx";
    const oldFetch = globalThis.fetch;
    try {
      globalThis.fetch = async (url, options) => {
        assert.equal(url, "https://api-free.deepl.com/v2/translate");
        const input = JSON.parse(options.body);
        return Response.json({
          translations: input.text.map((text) => ({ text: "FR " + text })),
        });
      };
      const translatedResponse = await call(
        `/api/stories/${created.id}/translate`,
        {
          cookie: cookieA,
          body: {
            target: "fr",
            content: { ...story, title: "An unsaved heading" },
          },
        },
      );
      assert.equal(translatedResponse.status, 200);
      const translated = await translatedResponse.json();
      assert.equal(translated.title, "FR An unsaved heading");
      assert.equal(translated.language, "fr");
      assert.equal(translated.revision, 1);
      assert.equal(
        db.prepare("SELECT count(*) AS n FROM story_translations").get().n,
        0,
      );
    } finally {
      globalThis.fetch = oldFetch;
    }
    const current = await (
      await call(`/api/stories/${created.id}`, { cookie: cookieA })
    ).json();
    assert.equal(current.title, story.title);
    assert.equal(current.revision, 1);
    assert.equal(
      (await (await call("/api/config")).json()).billingReady,
      false,
    );
  } finally {
    db.close();
  }
});

test("repeated catalogue captions are translated and charged once, then expanded into every reference", async () => {
  const db = await database();
  try {
    const env = { DB: adapter(db), DEEPL_API_KEY: "test:fx" };
    const repeated = {
      ...story,
      title: "Repeated",
      description: "Repeated",
      slides: [
        { title: "Repeated", body: "Repeated", notes: "Repeated" },
        { title: "Repeated", body: "Repeated", notes: "Repeated" },
      ],
    };
    let calls = 0;
    const fetcher = async (url, options) => {
      calls++;
      const input = JSON.parse(options.body);
      assert.deepEqual(input.text, ["Repeated"]);
      return Response.json({ translations: [{ text: "Répété" }] });
    };
    const result = await translateContent(repeated, "fr", env, {
      publicCache: true,
      fetcher,
    });
    assert.equal(result.title, "Répété");
    assert.equal(result.description, "Répété");
    assert.equal(result.slides[1].notes, "Répété");
    assert.equal(
      db
        .prepare(
          "SELECT characters FROM translation_usage WHERE day NOT LIKE 'month:%'",
        )
        .get().characters,
      "Repeated".length,
    );
    assert.deepEqual(
      await translateContent(repeated, "fr", env, {
        publicCache: true,
        fetcher,
      }),
      result,
    );
    assert.equal(calls, 1);
  } finally {
    db.close();
  }
});

test("editorial cache carryover translates changed fields only and removes obsolete public rows", async () => {
  const { knowledgeStories } = await import("../src/knowledge-stories.js");
  const plans = JSON.parse(
    await readFile(
      new URL("../worker/public-cache-carryovers.json", import.meta.url),
      "utf8",
    ),
  );
  for (const [index, content] of [
    knowledgeStories.map(({ slides, ...s }) => ({
      ...s,
      slideCount: slides.length,
    })),
    knowledgeStories.find(
      (s) => s.id === "knowledge-normalising-a-failing-system",
    ),
  ].entries()) {
    const db = await database();
    try {
      const plan = plans[index],
        previous = Array.from(
          { length: plan.previousLength },
          (_, i) => `Cached translation ${i}`,
        );
      db.prepare("INSERT INTO story_translations VALUES(?,?,?)").run(
        plan.keys.fr.from,
        JSON.stringify(previous),
        Date.now(),
      );
      const calls = [];
      const options = {
        publicCache: true,
        fetcher: async (url, options) => {
          const input = JSON.parse(options.body);
          calls.push(...input.text);
          return Response.json({
            translations: input.text.map((text) => ({
              text: "New translation " + text,
            })),
          });
        },
      };
      const result = await translateContent(
        content,
        "fr",
        { DB: adapter(db), DEEPL_API_KEY: "test:fx" },
        options,
      );
      assert.equal(calls.length, plan.indices.filter((i) => i < 0).length);
      const updated = JSON.parse(
        db
          .prepare("SELECT content FROM story_translations WHERE cache_key=?")
          .get(plan.keys.fr.to).content,
      );
      plan.indices.forEach((oldIndex, i) => {
        if (oldIndex >= 0) assert.equal(updated[i], previous[oldIndex]);
        else assert.match(updated[i], /^New translation /);
      });
      assert.equal(
        db
          .prepare("SELECT content FROM story_translations WHERE cache_key=?")
          .get(plan.keys.fr.from),
        undefined,
      );
      assert.equal(
        (Array.isArray(result)
          ? result.find(
              (s) => s.id === "knowledge-normalising-a-failing-system",
            )
          : result
        ).title,
        "New translation Normalising a failing system: Alexei Yurchak",
      );
      const before = calls.length;
      await translateContent(
        content,
        "fr",
        { DB: adapter(db), DEEPL_API_KEY: "test:fx" },
        options,
      );
      assert.equal(calls.length, before);
      const charged = db
        .prepare(
          "SELECT characters FROM translation_usage WHERE day NOT LIKE 'month:%'",
        )
        .get().characters;
      assert.equal(
        charged,
        calls.reduce((sum, text) => sum + text.length, 0),
      );
      // The exact same editorial text submitted privately must never use shared carryover.
      await translateContent(
        content,
        "fr",
        { DB: adapter(db), DEEPL_API_KEY: "test:fx" },
        { ...options, publicCache: false },
      );
      assert.ok(calls.length > before);
      assert.equal(
        db.prepare("SELECT count(*) n FROM story_translations").get().n,
        1,
      );
    } finally {
      db.close();
    }
  }
});

test("failed replacement translation retains the previous cache until a clean replacement is saved", async () => {
  const { knowledgeStories } = await import("../src/knowledge-stories.js");
  const [plan] = JSON.parse(
    await readFile(
      new URL("../worker/public-cache-carryovers.json", import.meta.url),
      "utf8",
    ),
  );
  const content = knowledgeStories.map(({ slides, ...s }) => ({
    ...s,
    slideCount: slides.length,
  }));
  const db = await database();
  try {
    db.prepare("INSERT INTO story_translations VALUES(?,?,?)").run(
      plan.keys.fr.from,
      JSON.stringify(Array(plan.previousLength).fill("Cached")),
      Date.now(),
    );
    await assert.rejects(
      translateContent(
        content,
        "fr",
        { DB: adapter(db), DEEPL_API_KEY: "test:fx" },
        {
          publicCache: true,
          fetcher: async () => new Response("", { status: 503 }),
        },
      ),
      { status: 503 },
    );
    assert.ok(
      db
        .prepare("SELECT content FROM story_translations WHERE cache_key=?")
        .get(plan.keys.fr.from),
    );
    assert.equal(
      db
        .prepare("SELECT content FROM story_translations WHERE cache_key=?")
        .get(plan.keys.fr.to),
      undefined,
    );
  } finally {
    db.close();
  }
});
