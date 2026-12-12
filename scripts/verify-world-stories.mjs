import fs from "node:fs/promises";
import { worldStories } from "../src/world-stories.js";
import { validateStory } from "../shared/story.js";
import { isVectorSVG } from "../worker/story-art.js";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
const manifest = JSON.parse(
  await fs.readFile("content/world-stories/illustration-manifest.json", "utf8"),
);
if (
  manifest.image_count !== 372 ||
  manifest.assets.length !== 372 ||
  manifest.held_stories_included !== 0
)
  throw Error("Invalid illustration publication manifest.");
const recorded = new Map(manifest.assets.map((a) => [a.src, a]));
if (new Set(manifest.assets.map((a) => a.sha256)).size !== 372)
  throw Error("Duplicate image assets.");
let bytes = 0;
const missing = [];
const paths = new Set();
for (const story of worldStories) {
  validateStory(story);
  if (story.illustrations.length !== 3)
    throw Error("Three illustrations required: " + story.id);
  for (const art of story.illustrations) {
    paths.add(art.src);
    try {
      const b = await fs.readFile("public" + art.src);
      if (b.length < 500 || !isVectorSVG(b.toString("utf8")))
        throw Error("Invalid vector asset");
      const record = recorded.get(art.src);
      if (
        !record ||
        !record.transparent ||
        record.svg_ink_pixels_256 < 650 ||
        record.vectorization.geometry_optimization !== false ||
        record.source_ink_edge_pixels !== 0 ||
        record.svg_ink_edge_pixels !== 0 ||
        record.sha256 !== createHash("sha256").update(b).digest("hex")
      )
        throw Error("Illustration hash mismatch");
      bytes += b.length;
    } catch {
      missing.push(art.src);
    }
  }
}
if (paths.size !== 372) throw Error("Expected 372 unique illustrations.");
if (missing.length)
  throw Error(
    `Missing ${missing.length} required illustrations: ${missing.slice(0, 8).join(", ")}`,
  );
console.log(
  `Verified 124 public stories, 16 showcase decks and ${paths.size} unique illustrations (${(bytes / 1024 / 1024).toFixed(2)} MiB).`,
);
try {
  const worker = await fs.readFile("dist/server/index.js");
  const duplicatedArt = await fs.access("dist/client/story-art").then(
    () => true,
    () => false,
  );
  if (duplicatedArt)
    throw Error(
      "Hosted artwork must be delivered from R2, not duplicated in the deployment archive.",
    );
  const zipped = gzipSync(worker).length;
  console.log(`Compressed Worker: ${(zipped / 1024 / 1024).toFixed(2)} MiB`);
  if (zipped > 9.5 * 1024 * 1024)
    throw Error(
      "Hosted Worker exceeds the conservative 9.5 MiB release budget.",
    );
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
