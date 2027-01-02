import { stories } from "../src/content.js";
import { knowledgeStories } from "../src/knowledge-stories.js";
import test from "node:test";
import assert from "node:assert/strict";
import { worldStories } from "../src/world-stories.js";
import { validateStory, slideMarkup } from "../shared/story.js";
import { storyArtResponse, isVectorSVG } from "../worker/story-art.js";
import { createService } from "../worker/service.js";
import { unzipSync, strFromU8 } from "fflate";
import { readFile } from "node:fs/promises";

test("only the 124 screened profiles enter the public world-story library", async () => {
  const inputs = JSON.parse(
    await readFile(
      new URL(
        "../content/world-stories/reusable-profiles.json",
        import.meta.url,
      ),
    ),
  );
  assert.equal(worldStories.length, 124);
  assert.equal(
    worldStories.filter((s) => s.sampleKind === "presentation-example").length,
    16,
  );
  assert.equal(new Set(worldStories.map((s) => s.id)).size, 124);
  assert.equal(inputs.length, 124);
  for (const input of inputs) {
    assert.equal(input.reuse_status, "baseline_text_candidate");
    assert.equal(input.cultural_review_required, false);
  }
  assert.equal(
    worldStories.some((s) => s.title === "The Borah of Byamee"),
    false,
  );
  for (const story of worldStories) {
    const valid = validateStory(story);
    assert.equal(valid.slides.length, 6);
    const images = valid.slides.flatMap((s) =>
      s.illustration ? [s.illustration.src] : [],
    );
    assert.equal(new Set(images).size, 3);
    assert.equal(story.illustrations.length, 3);
  }
});
test("public presentation content is available without an account and billing stays disabled", async () => {
  const api = createService();
  const env = { STRIPE_SECRET_KEY: "must-not-enable-billing" };
  const call = (path) =>
    api(new Request("https://polygraphic.app" + path), env);
  for (const story of worldStories.filter(
    (s) => s.sampleKind === "presentation-example",
  )) {
    const r = await call("/api/demo?template=" + story.id);
    assert.equal(r.status, 200);
    const loaded = await r.json();
    assert.equal(loaded.id, story.id);
    assert.equal(loaded.slides.filter((s) => s.illustration).length, 3);
  }
  assert.equal((await (await call("/api/config")).json()).billingReady, false);
  assert.equal((await call("/api/billing/checkout")).status, 403);
  assert.equal(
    (await call("/api/demo?template=world-the-borah-of-byamee")).status,
    404,
  );
});
test("illustrated rendering and validation cannot load arbitrary external or traversing paths", () => {
  const base = structuredClone(worldStories[0]);
  for (const src of [
    "https://tracker.example/a.svg",
    "/story-art/../../secret-1.svg",
    "javascript:alert(1)",
    "//example.com/test-1.svg",
  ]) {
    const bad = structuredClone(base);
    bad.slides[0].illustration.src = src;
    assert.throws(() => validateStory(bad));
  }
  const story = validateStory(base);
  const online = slideMarkup(story),
    offline = slideMarkup(story, { assetPrefix: "." });
  assert.match(online, /class="slide-figure"/);
  assert.match(offline, /src="\.\/story-art\//);
  story.slides[0].illustration.alt = "<script>alert(1)</script>";
  assert.doesNotMatch(slideMarkup(story), /<script>alert/);
  assert.match(slideMarkup(story), /&lt;script&gt;/);
});

test("illustrated templates survive saving, service restart, public sharing and self-contained ZIP export", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { readdir } = await import("node:fs/promises");
  const db = new DatabaseSync(":memory:");
  try {
    for (const name of (
      await readdir(new URL("../drizzle/", import.meta.url))
    ).sort())
      db.exec(
        await readFile(new URL("../drizzle/" + name, import.meta.url), "utf8"),
      );
    const DB = {
      prepare(sql) {
        const stmt = db.prepare(sql);
        return {
          bind(...values) {
            return {
              first: async () => stmt.get(...values) || null,
              all: async () => ({ results: stmt.all(...values) }),
              run: async () => ({
                meta: { changes: Number(stmt.run(...values).changes) },
              }),
            };
          },
        };
      },
    };

    const source = worldStories[0],
      assets = {};
    for (const art of source.illustrations)
      assets[art.src] = {
        base64: false,
        body: (
          await readFile(new URL("../public" + art.src, import.meta.url))
        ).toString("utf8"),
      };
    let api = createService(
      {
        "player-template.html":
          '<html lang="en"><div class="slides"></div><script type="application/json" id="story-data">{}</script></html>',
        "reveal.js": "test runtime",
        "deck.css": "test style",
      },
      {},
    );
    const call = (path, { method = "GET", cookie, body } = {}) =>
      api(
        new Request("https://polygraphic.app" + path, {
          method,
          headers: {
            ...(cookie ? { Cookie: cookie } : {}),
            ...(!["GET", "HEAD"].includes(method)
              ? {
                  Origin: "https://polygraphic.app",
                  "Content-Type": "application/json",
                }
              : {}),
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
        {
          DB,
          STORY_ART_READY: "1",
          STORY_ART: {
            async get(key) {
              const asset =
                assets["/" + key.replace(/-([123])\.svg$/, "-natural-$1.svg")];
              if (!asset) return null;
              const bytes = Buffer.from(asset.body);
              return {
                arrayBuffer: async () =>
                  bytes.buffer.slice(
                    bytes.byteOffset,
                    bytes.byteOffset + bytes.byteLength,
                  ),
              };
            },
          },
        },
      );
    const me = await call("/api/me"),
      cookie = me.headers.get("set-cookie").split(";")[0];
    const created = await call("/api/stories", {
      method: "POST",
      cookie,
      body: { templateId: source.id },
    });
    assert.equal(created.status, 201);
    const draft = await created.json();
    draft.title = "An illustrated story of my own";
    draft.slides[0].body = "Edited text with its original illustration.";
    const saved = await call("/api/stories/" + draft.id, {
      method: "PUT",
      cookie,
      body: draft,
    });
    assert.equal(saved.status, 200);
    api = createService(
      {
        "player-template.html":
          '<html lang="en"><div class="slides"></div><script type="application/json" id="story-data">{}</script></html>',
        "reveal.js": "test runtime",
        "deck.css": "test style",
      },
      {},
    );
    const preview = await (
      await call("/api/preview/" + draft.id, { cookie })
    ).json();
    assert.equal(preview.title, draft.title);
    assert.deepEqual(
      preview.slides[0].illustration,
      source.slides[0].illustration,
    );
    assert.equal(
      (
        await call("/api/stories/" + draft.id + "/publish", {
          method: "POST",
          cookie,
          body: {},
        })
      ).status,
      200,
    );
    const publicStory = await (await call("/api/public/" + draft.id)).json();
    assert.equal(publicStory.slides.filter((s) => s.illustration).length, 3);
    const exported = await call("/api/stories/" + draft.id + "/download", {
      cookie,
    });
    assert.equal(exported.status, 200);
    const files = unzipSync(new Uint8Array(await exported.arrayBuffer()));
    assert.equal(
      Object.keys(files).filter((k) => k.startsWith("story-art/")).length,
      3,
    );
    assert.match(strFromU8(files["index.html"]), /src="\.\/story-art\//);
    for (const art of source.illustrations)
      assert.deepEqual(
        files[art.src.slice(1)],
        Uint8Array.from(Buffer.from(assets[art.src].body, "utf8")),
      );
  } finally {
    db.close();
  }
});

test("SVG bucket bootstrap hides unready examples and upload is temporary, bounded and restricted to screened vector assets", async () => {
  const source = worldStories[0].illustrations[0].src;
  const svg = await readFile(
    new URL("../public" + source, import.meta.url),
    "utf8",
  );
  assert.ok(isVectorSVG(svg));
  const stored = new Map();
  const bucket = {
    async put(k, body) {
      stored.set(k, body);
    },
    async get(k) {
      const body = stored.get(k);
      return body ? { body, httpEtag: '"test"' } : null;
    },
  };
  const env = { STORY_ART: bucket, POLY_STORY_ART_UPLOAD_TOKEN: "test-token" };
  const api = createService();
  let library = await (
    await api(new Request("https://polygraphic.app/api/library"), env)
  ).json();
  assert.equal(library.stories.length, 12 + knowledgeStories.length);
  assert.equal(
    (
      await api(
        new Request(
          "https://polygraphic.app/api/demo?template=" + worldStories[0].id,
        ),
        env,
      )
    ).status,
    404,
  );
  env.STORY_ART_READY = "1";
  library = await (
    await api(new Request("https://polygraphic.app/api/library"), env)
  ).json();
  assert.equal(library.stories.length, stories.length);
  const upload = (body, token = "test-token", path = source) =>
    storyArtResponse(
      new Request("https://polygraphic.app/_studio" + path, {
        method: "PUT",
        headers: { Authorization: "Bearer " + token },
        body,
      }),
      env,
    );
  assert.equal((await upload(svg, "wrong-token")).status, 404);
  assert.equal(
    (await upload(svg, "test-token", "/story-art/held-1.svg")).status,
    404,
  );
  assert.equal(
    (await upload(svg.replace("</svg>", '<image href="data:fake"/></svg>')))
      .status,
    400,
  );
  assert.equal(
    (await upload(svg.replace("</svg>", "<script>alert(1)</script></svg>")))
      .status,
    400,
  );
  assert.equal((await upload("x".repeat(4 * 1024 * 1024 + 1))).status, 413);
  assert.equal((await upload(svg)).status, 204);
  const audit = await storyArtResponse(
    new Request("https://polygraphic.app/_studio" + source, {
      headers: { Authorization: "Bearer test-token" },
    }),
    env,
  );
  assert.equal(audit.status, 200);
  const integrity = await audit.json();
  const { createHash } = await import("node:crypto");
  assert.equal(
    integrity.sha256,
    createHash("sha256").update(svg).digest("hex"),
  );
  assert.equal(integrity.bytes, Buffer.byteLength(svg));
  const served = await storyArtResponse(
    new Request("https://polygraphic.app" + source),
    env,
  );
  assert.equal(served.headers.get("Content-Type"), "image/svg+xml");
  assert.equal(await served.text(), svg);
  assert.equal(
    (
      await storyArtResponse(
        new Request("https://polygraphic.app" + source, {
          headers: { "If-None-Match": '"test"' },
        }),
        env,
      )
    ).status,
    304,
  );
  delete env.POLY_STORY_ART_UPLOAD_TOKEN;
  assert.equal((await upload(svg)).status, 404);
});

test("artwork is unframed ink and legacy saved illustration URLs resolve to the new contours", async () => {
  const { canonicalIllustrationPath } =
    await import("../shared/illustration-paths.js");
  const src = worldStories[0].illustrations[0].src;
  assert.match(src, /-natural-1\.svg$/);
  const legacy = src.replace("-natural-1.svg", "-1.svg");
  assert.equal(canonicalIllustrationPath(legacy), src);
  const svg = await readFile(
    new URL("../public" + src, import.meta.url),
    "utf8",
  );
  assert.ok(isVectorSVG(svg));
  assert.equal(
    isVectorSVG(
      svg.replace("</svg>", '<path fill="#fff" d="M0 0h1024v1024H0z"/></svg>'),
    ),
    false,
  );
  assert.equal(
    isVectorSVG(
      svg.replace("</svg>", '<rect width="1024" height="1024"/></svg>'),
    ),
    false,
  );
  assert.equal(
    isVectorSVG(svg.replace("</svg>", '<g clip-path="url(#frame)"></g></svg>')),
    false,
  );
  let requested;
  const env = {
    STORY_ART: {
      async get(key) {
        requested = key;
        return { body: svg };
      },
    },
  };
  const response = await storyArtResponse(
    new Request("https://polygraphic.app" + legacy),
    env,
  );
  assert.equal(response.status, 200);
  assert.equal(requested, legacy.slice(1));
  assert.equal(await response.text(), svg);
});
