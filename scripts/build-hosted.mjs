import "./build-world-stories.mjs";
import { build as viteBuild } from "vite";
import { build as bundle } from "esbuild";
import { readFile, readdir, mkdir, cp, rm } from "node:fs/promises";
import { extname, join } from "node:path";
import { createHash } from "node:crypto";
delete process.env.VITE_PREVIEW_ONLY;
process.env.VITE_HOSTED_TEST = "true";
await rm("dist", { recursive: true, force: true });
await viteBuild({ build: { outDir: "dist/client" } });
const assets = {};
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
  ".json": "application/json",
};
async function collect(directory, prefix = "") {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const key = `${prefix}/${entry.name}`,
      path = join(directory, entry.name);
    if (key === "/story-art") continue;
    if (entry.isDirectory()) await collect(path, key);
    else
      assets[key] = {
        body:
          extname(path) === ".avif"
            ? (await readFile(path)).toString("base64")
            : await readFile(path, "utf8"),
        base64: extname(path) === ".avif",
        type: types[extname(path)] || "text/plain",
      };
  }
}
await collect("dist/client");
const projectAssets = {};
for (const [name, path] of [
  ["deck.css", "src/deck.css"],
  ["reveal.js", "node_modules/reveal.js/dist/reveal.js"],
  ["reveal.css", "node_modules/reveal.js/dist/reveal.css"],
  ["notes.js", "node_modules/reveal.js/plugin/notes/notes.js"],
  ["LICENSE.reveal.txt", "node_modules/reveal.js/LICENSE"],
])
  projectAssets[name] = await readFile(path, "utf8");
const speakerHTML = await readFile(
  "node_modules/reveal.js/plugin/notes/speaker-view.html",
  "utf8",
);
const speakerHashes = [
  ...speakerHTML.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),
]
  .map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`)
  .join(" ");
await mkdir("dist/server", { recursive: true });
await bundle({
  entryPoints: ["worker/index.js"],
  outfile: "dist/server/index.js",
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  minify: true,
  plugins: [
    {
      name: "site-assets",
      setup(build) {
        build.onResolve({ filter: /^site-assets$/ }, () => ({
          path: "site-assets",
          namespace: "assets",
        }));
        build.onLoad({ filter: /.*/, namespace: "assets" }, () => ({
          contents: `export const assets=${JSON.stringify(assets)};export const projectAssets=${JSON.stringify(projectAssets)};export const speakerHashes=${JSON.stringify(speakerHashes)};`,
          loader: "js",
        }));
      },
    },
  ],
});
// Artwork is served from R2; do not duplicate it in the bounded hosting archive.
await rm("dist/client/story-art", { recursive: true, force: true });
await mkdir("dist/.openai", { recursive: true });
await cp(".openai/hosting.json", "dist/.openai/hosting.json");
console.log(
  `Hosted test build ready: ${Object.keys(assets).length} assets, durable drafts, Stripe disabled.`,
);
