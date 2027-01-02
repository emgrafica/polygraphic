// Authoring only: collect completed per-image receipts after visual review.
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
const work = path.resolve("../../work/knowledge-illustrations");
const ledger = JSON.parse(
  await fs.readFile("research/knowledge/review-ledger.json", "utf8"),
);
const approved = ledger.items.filter((s) => s.decision === "approved");
const assets = [];
const contexts = [];
const plans = new Map();
for (const name of ["systems", "society", "traditions"]) {
  const file = JSON.parse(
    await fs.readFile(path.join(work, name + "-plan.json"), "utf8"),
  );
  for (const plan of Array.isArray(file) ? file : file.stories)
    plans.set(plan.story_id, plan);
}
for (const story of approved) {
  for (const position of [1, 2, 3]) {
    const receipt = JSON.parse(
      await fs.readFile(
        path.join(work, "receipts", `${story.id}-era-${position}.json`),
        "utf8",
      ),
    );
    if (receipt.story_id !== story.id || receipt.position !== position)
      throw Error("Receipt identity mismatch");
    const svg = await fs.readFile("public" + receipt.src);
    if (createHash("sha256").update(svg).digest("hex") !== receipt.sha256)
      throw Error("Receipt hash mismatch: " + receipt.id);
    const plan = plans.get(story.id);
    receipt.historical_context.clothing_and_material_culture =
      plan.clothing_and_material_culture || plan.context;
    assets.push(receipt);
  }
  contexts.push({
    story_id: story.id,
    title: story.title,
    ...assets.at(-1).historical_context,
    scenes: assets
      .slice(-3)
      .map((a) => ({ position: a.position, role: a.role, description: a.alt })),
  });
}
if (assets.length !== 342 || new Set(assets.map((a) => a.sha256)).size !== 342)
  throw Error("Expected 342 distinct original illustrations");
await fs.writeFile(
  "content/knowledge/illustration-manifest.json",
  JSON.stringify(
    {
      edition: "1.0",
      story_count: 114,
      image_count: 342,
      held_stories_included: 0,
      generator_mode: "built-in",
      colour_treatment:
        "Pure black ink paths with transparent negative space; no backing, frame or geometric crop",
      source_artwork_copied: false,
      assets,
    },
    null,
    2,
  ) + "\n",
);
await fs.writeFile(
  "research/knowledge/illustration-contexts.json",
  JSON.stringify(
    {
      edition: "1.0",
      scope:
        "Formative settings for imagined original illustrations. Dates and places identify the selected context, not a claim that every tradition has a single origin. Figures are anonymous; no source artwork is copied.",
      stories: contexts,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  JSON.stringify({
    stories: contexts.length,
    illustrations: assets.length,
    heldPublished: 0,
  }),
);
