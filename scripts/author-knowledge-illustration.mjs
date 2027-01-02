// Optional authoring step: trace one original generated PNG into ink-only SVG.
// Normal builds use committed SVGs; this command never calls an image provider.
// Usage: node scripts/author-knowledge-illustration.mjs PNG PLAN STORY_ID POSITION
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { isVectorSVG } from "../worker/story-art.js";
const repo = fileURLToPath(new URL("../", import.meta.url));
const work = path.resolve(repo, "../../work/knowledge-illustrations");
const authoringModules = path.resolve(
  repo,
  "../../work/polygraphic-illustrations/tools/node_modules",
);
const { default: sharp } = await import(
  pathToFileURL(path.join(authoringModules, "sharp/dist/index.mjs"))
);
const { default: vectorizer } = await import(
  pathToFileURL(path.join(authoringModules, "@neplex/vectorizer/index.js"))
);
const [source, planPath, storyId, positionString] = process.argv.slice(2);
const position = Number(positionString);
if (
  !source ||
  !planPath ||
  !/^knowledge-[a-z0-9-]+$/.test(storyId || "") ||
  ![1, 2, 3].includes(position)
)
  throw Error("Supply PNG, plan file, approved story ID and position 1–3.");
const ledger = JSON.parse(
  await fs.readFile(
    path.join(repo, "research/knowledge/review-ledger.json"),
    "utf8",
  ),
);
const story = ledger.items.find(
  (s) => s.id === storyId && s.decision === "approved",
);
if (!story) throw Error("Artwork may only be authored for approved stories.");
const planFile = JSON.parse(await fs.readFile(planPath, "utf8"));
const plan = (Array.isArray(planFile) ? planFile : planFile.stories).find(
  (s) => s.story_id === storyId,
);
const scene = plan?.scenes.find((s) => Number(s.position) === position);
if (
  !scene?.prompt ||
  !scene.alt ||
  !plan.period ||
  !plan.place ||
  !plan.sources?.length
)
  throw Error("Missing era, checked reference, prompt or alt text.");
for (const language of ["fr", "de", "es", "pt", "it"])
  if (!scene.altByLanguage?.[language])
    throw Error("Missing authored accessibility translation: " + language);
const png = await fs.readFile(source);
const raw = await sharp(png)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
let sourceEdgeInk = 0;
for (let y = 0; y < raw.info.height; y++)
  for (let x = 0; x < raw.info.width; x++) {
    const i = (y * raw.info.width + x) * 4;
    if (
      raw.data[i + 3] > 64 &&
      (raw.data[i] + raw.data[i + 1] + raw.data[i + 2]) / 3 < 175 &&
      (x === 0 ||
        y === 0 ||
        x === raw.info.width - 1 ||
        y === raw.info.height - 1)
    )
      sourceEdgeInk++;
  }
if (sourceEdgeInk)
  throw Error(
    "Source ink touches the canvas; regenerate the complete figure: " +
      storyId +
      "/" +
      position,
  );
const { data, info } = await sharp(png)
  .flatten({ background: "white" })
  .resize({
    width: 1024,
    height: 1024,
    fit: "inside",
    withoutEnlargement: true,
  })
  .grayscale()
  .threshold(175)
  .png()
  .toBuffer({ resolveWithObject: true });
const { vectorize, ColorMode, Hierarchical, PathSimplifyMode } = vectorizer;
let svg = await vectorize(data, {
  colorMode: ColorMode.Binary,
  hierarchical: Hierarchical.Stacked,
  filterSpeckle: 2,
  colorPrecision: 3,
  layerDifference: 24,
  mode: PathSimplifyMode.Spline,
  cornerThreshold: 60,
  lengthThreshold: 3,
  maxIterations: 4,
  spliceThreshold: 45,
  pathPrecision: 2,
});
svg = svg
  .replace(
    "<svg ",
    `<svg fill-rule="evenodd" viewBox="-32 -32 ${info.width + 64} ${info.height + 64}" `,
  )
  .replace(/width="[^"]+"/, `width="${info.width + 64}"`)
  .replace(/height="[^"]+"/, `height="${info.height + 64}"`)
  .replace(/>\s+</g, "><")
  .replace(/<\?xml[\s\S]*?\?>/g, "")
  .replace(/<!--[\s\S]*?-->/g, "")
  .replace(/\sversion="[^"]*"/g, "")
  .trim();
if (
  !isVectorSVG(svg) ||
  /fill="#fff/i.test(svg) ||
  Buffer.byteLength(svg) > 4 * 1024 * 1024
)
  throw Error("Invalid or oversized vector artwork.");
const rendered = await sharp(Buffer.from(svg))
  .resize(256, 256, { fit: "fill" })
  .ensureAlpha()
  .raw()
  .toBuffer();
let edge = 0,
  ink = 0;
const bounds = { minX: 256, minY: 256, maxX: 0, maxY: 0 };
for (let y = 0; y < 256; y++)
  for (let x = 0; x < 256; x++)
    if (rendered[(y * 256 + x) * 4 + 3] > 32) {
      ink++;
      bounds.minX = Math.min(bounds.minX, x);
      bounds.minY = Math.min(bounds.minY, y);
      bounds.maxX = Math.max(bounds.maxX, x);
      bounds.maxY = Math.max(bounds.maxY, y);
      if (x < 2 || y < 2 || x > 253 || y > 253) edge++;
    }
if (edge || ink < 650)
  throw Error(
    "Invalid ink bounds: " + edge + " edge pixels; " + ink + " ink pixels.",
  );
const id = `${storyId}-era-${position}`,
  src = `/story-art/${id}.svg`;
for (const directory of ["originals", "receipts", "previews"])
  await fs.mkdir(path.join(work, directory), { recursive: true });
await fs.mkdir(path.join(repo, "public/story-art"), { recursive: true });
await fs.copyFile(source, path.join(work, "originals", id + ".png"));
await fs.writeFile(path.join(repo, "public", src), svg);
await sharp(Buffer.from(svg))
  .resize(400, 400, { fit: "inside" })
  .png()
  .toFile(path.join(work, "previews", id + ".png"));
const hash = (b) => createHash("sha256").update(b).digest("hex");
const receipt = {
  id,
  story_id: storyId,
  story_title: story.title,
  position,
  role: scene.role,
  src,
  alt: scene.alt,
  altByLanguage: scene.altByLanguage,
  width: info.width + 64,
  height: info.height + 64,
  bytes: Buffer.byteLength(svg),
  sha256: hash(svg),
  original_png_sha256: hash(png),
  generator: "Built-in image_gen",
  prompt: scene.prompt,
  generated_on: new Date().toISOString().slice(0, 10),
  format: "SVG",
  transparent: true,
  background: null,
  source_artwork_copied: false,
  source_ink_edge_pixels: sourceEdgeInk,
  svg_ink_edge_pixels: edge,
  svg_ink_pixels_256: ink,
  ink_bounds_256: bounds,
  composition:
    "Whole figures and objects; natural silhouettes; no frame, panel or geometric crop",
  historical_context: {
    period: plan.period,
    place: plan.place,
    context: plan.context,
    origin_note: plan.origin_note,
    sources: plan.sources,
  },
  vectorization: {
    engine: "@neplex/vectorizer 0.1.0",
    source_size_limit: 1024,
    threshold: 175,
    filter_speckle: 2,
    path_precision: 2,
    paths: (svg.match(/<path/g) || []).length,
    transparent_padding: 32,
    fill_rule: "evenodd",
    geometry_optimization: false,
  },
};
await fs.writeFile(
  path.join(work, "receipts", id + ".json"),
  JSON.stringify(receipt, null, 2) + "\n",
);
console.log(
  JSON.stringify({
    id,
    src,
    bytes: receipt.bytes,
    paths: receipt.vectorization.paths,
    edge,
    ink,
  }),
);
