import "./build-world-stories.mjs";
import "./build-knowledge-stories.mjs";
import { build as viteBuild } from "vite";
import { build as bundle } from "esbuild";
import { readFile, readdir, mkdir, cp, rm } from "node:fs/promises";
import { extname, join } from "node:path";
import { createHash } from "node:crypto";
delete process.env.VITE_PREVIEW_ONLY;
process.env.VITE_HOSTED_TEST = "true";
await rm("dist", { recursive: true, force: true });
await viteBuild({ base: "./", build: { outDir: "dist/client" } });
// Keep maths fully self-hosted, including its fonts. No runtime CDN requests.
await mkdir("dist/client/vendor/katex/dist/contrib", { recursive: true });
for (const name of ["katex.min.js", "katex.min.css"])
  await cp(
    "node_modules/katex/dist/" + name,
    "dist/client/vendor/katex/dist/" + name,
  );
await cp(
  "node_modules/katex/dist/contrib/auto-render.min.js",
  "dist/client/vendor/katex/dist/contrib/auto-render.min.js",
);
await cp(
  "node_modules/katex/dist/fonts",
  "dist/client/vendor/katex/dist/fonts",
  { recursive: true },
);
const assets = {};
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
  ".json": "application/json",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};
async function collect(directory, prefix = "") {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const key = `${prefix}/${entry.name}`,
      path = join(directory, entry.name);
    if (key === "/story-art") continue;
    if (entry.isDirectory()) await collect(path, key);
    else
      assets[key] = {
        body: [".avif", ".woff", ".woff2", ".ttf"].includes(extname(path))
          ? (await readFile(path)).toString("base64")
          : await readFile(path, "utf8"),
        base64: [".avif", ".woff", ".woff2", ".ttf"].includes(extname(path)),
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
projectAssets["player-template.html"] = await readFile(
  "dist/client/export.html",
  "utf8",
);
for (const [key, asset] of Object.entries(assets))
  if (
    key.startsWith("/assets/") ||
    key.startsWith("/vendor/") ||
    key.startsWith("/licenses/")
  )
    projectAssets[key.slice(1)] = asset.base64
      ? { body: asset.body, base64: true }
      : asset.body;
for (const [name, path] of [
  ["LICENSE.katex.txt", "node_modules/katex/LICENSE"],
  ["LICENSE.dompurify.txt", "node_modules/dompurify/LICENSE"],
  [
    "LICENSE.league-gothic.txt",
    "node_modules/reveal.js/dist/theme/fonts/league-gothic/LICENSE",
  ],
  [
    "LICENSE.source-sans-pro.txt",
    "node_modules/reveal.js/dist/theme/fonts/source-sans-pro/LICENSE",
  ],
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
