import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const base = process.argv[2] || "https://polygraphic.app";
const ledger = JSON.parse(
  await readFile(
    new URL("../research/knowledge/review-ledger.json", import.meta.url),
  ),
);
const approved = ledger.items.filter((r) => r.decision === "approved"),
  held = ledger.items.filter((r) => r.decision === "held");
async function read(path, status = 200) {
  const r = await fetch(new URL(path, base));
  assert.equal(r.status, status, `${path}: expected${status}, got${r.status}`);
  return status === 200 ? r.json() : null;
}
const config = await read("/api/config");
assert.equal(config.billingReady, false);
const library = await read("/api/library");
const requireArtwork = process.argv.includes("--artwork");
assert.equal(library.stories.length, 250);
const collection = library.stories.filter(
  (s) => s.sampleKind === "knowledge-story",
);
assert.equal(collection.length, 114);
assert.deepEqual(
  collection.map((s) => s.id).sort(),
  approved.map((s) => s.id).sort(),
);
for (const r of held) assert.ok(!JSON.stringify(library).includes(r.id));
let cursor = 0,
  passed = 0;
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (cursor < approved.length) {
      const r = approved[cursor++];
      const story = await read("/api/demo?template=" + r.id);
      assert.equal(story.id, r.id);
      assert.equal(story.slides.length, 6);
      if (requireArtwork) {
        assert.equal(story.illustrations.length, 3);
        assert.equal(
          new Set(
            story.slides
              .filter((s) => s.illustration)
              .map((s) => s.illustration.src),
          ).size,
          3,
        );
        for (const art of story.illustrations) {
          const response = await fetch(new URL(art.src, base), {
            method: "HEAD",
          });
          assert.equal(response.status, 200, art.src);
          assert.match(response.headers.get("content-type"), /image\/svg\+xml/);
        }
      }
      assert.ok(story.sources.every((s) => /^https?:\/\//.test(s.url)));
      passed++;
    }
  }),
);
await Promise.all(held.map((r) => read("/api/demo?template=" + r.id, 404)));
for (const path of [
  "/research/knowledge/review-ledger.json",
  "/research/knowledge/compendium.sqlite3",
  "/research/knowledge/candidate-registry.json",
])
  await read(path, 404);
console.log(
  JSON.stringify({
    passed: true,
    publicStories: library.stories.length,
    approvedDecks: passed,
    slides: passed * 6,
    heldBlocked: held.length,
    researchFilesPublic: false,
    billingReady: false,
    ...(requireArtwork ? { knowledgeIllustrations: 342 } : {}),
  }),
);
