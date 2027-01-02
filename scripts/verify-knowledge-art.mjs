import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { knowledgeStories } from "../src/knowledge-stories.js";
import { isVectorSVG } from "../worker/story-art.js";
import { validateStory } from "../shared/story.js";
const manifest = JSON.parse(
  await fs.readFile("content/knowledge/illustration-manifest.json", "utf8"),
);
assert.equal(manifest.assets.length, 342);
assert.equal(manifest.image_count, 342);
assert.equal(manifest.held_stories_included, 0);
assert.equal(knowledgeStories.length, 114);
const byPath = new Map(manifest.assets.map((a) => [a.src, a]));
assert.equal(byPath.size, 342);
assert.equal(new Set(manifest.assets.map((a) => a.sha256)).size, 342);
let bytes = 0;
for (const story of knowledgeStories) {
  const valid = validateStory(story);
  assert.equal(story.illustrations.length, 3);
  assert.equal(
    new Set(
      valid.slides.filter((s) => s.illustration).map((s) => s.illustration.src),
    ).size,
    3,
  );
  assert.equal(story.cover.src, story.illustrations[0].src);
  for (const illustration of story.illustrations) {
    const asset = byPath.get(illustration.src);
    assert.equal(asset.story_id, story.id);
    assert.ok(asset.transparent && asset.background === null);
    assert.ok(
      asset.historical_context.period &&
        asset.historical_context.place &&
        asset.historical_context.sources.length,
    );
    assert.equal(asset.source_artwork_copied, false);
    assert.equal(asset.source_ink_edge_pixels, 0);
    assert.equal(asset.svg_ink_edge_pixels, 0);
    assert.ok(asset.svg_ink_pixels_256 >= 650);
    assert.equal(asset.vectorization.geometry_optimization, false);
    const data = await fs.readFile("public" + illustration.src);
    assert.ok(data.length >= 500 && data.length <= 4 * 1024 * 1024);
    assert.ok(isVectorSVG(data.toString("utf8")));
    assert.equal(asset.sha256, createHash("sha256").update(data).digest("hex"));
    assert.equal(asset.bytes, data.length);
    bytes += data.length;
    for (const lang of ["fr", "de", "es", "pt", "it"])
      assert.ok(
        asset.altByLanguage[lang]?.length <= 300 &&
          asset.altByLanguage[lang]?.length > 0,
      );
  }
}
console.log(
  JSON.stringify({
    passed: true,
    stories: 114,
    illustrations: 342,
    vectorOnly: true,
    transparent: true,
    unframed: true,
    eraContexts: 114,
    MiB: Number((bytes / 1024 / 1024).toFixed(2)),
  }),
);
