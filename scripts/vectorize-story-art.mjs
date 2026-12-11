// Optional illustration authoring step. Normal builds use the committed SVGs.
// Usage: node scripts/vectorize-story-art.mjs /path/to/original-pngs /path/to/tools/node_modules
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { isVectorSVG } from "../worker/story-art.js";
const [source, tools] = process.argv.slice(2);
if (!source || !tools)
  throw Error(
    "Supply the original PNG directory and isolated authoring node_modules directory.",
  );
const { default: sharp } = await import(
  pathToFileURL(path.resolve(tools, "sharp/dist/index.mjs"))
);
const { default: vectorizer } = await import(
  pathToFileURL(path.resolve(tools, "@neplex/vectorizer/index.js"))
);
const { vectorize, optimize, ColorMode, Hierarchical, PathSimplifyMode } =
  vectorizer;
const manifestPath = "content/world-stories/illustration-manifest.json";
const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
for (const asset of manifest.assets) {
  const png = await fs.readFile(path.join(source, asset.id + ".png"));
  if (
    createHash("sha256").update(png).digest("hex") !== asset.original_png_sha256
  )
    throw Error("Original PNG hash mismatch: " + asset.id);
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
    .replace("<svg ", `<svg viewBox="0 0 ${info.width} ${info.height}" `)
    .replace(
      /(<svg[^>]*>)/,
      '$1<path fill="#fff" d="M0 0h' +
        info.width +
        "v" +
        info.height +
        'H0z"/>',
    );
  svg = await optimize(svg, { multipass: true, multipassIterations: 2 });
  if (!isVectorSVG(svg)) throw Error("Invalid vector artwork: " + asset.id);
  await fs.writeFile("public" + asset.src, svg);
  Object.assign(asset, {
    width: info.width,
    height: info.height,
    bytes: Buffer.byteLength(svg),
    sha256: createHash("sha256").update(svg).digest("hex"),
  });
  asset.vectorization.paths = (svg.match(/<path/g) || []).length;
  console.log(asset.id);
}
await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
