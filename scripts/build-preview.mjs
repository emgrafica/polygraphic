import { build } from "vite";
import { mkdir, writeFile } from "node:fs/promises";
import { stories } from "../src/content.js";

// A deliberately read-only deployment. No database, credentials, billing SDK,
// or account endpoints are included in the published static output.
process.env.VITE_PREVIEW_ONLY = "true";
await build();
await mkdir("dist/preview/templates", { recursive: true });
const save = (name, value) =>
  writeFile(`dist/preview/${name}.json`, JSON.stringify(value));
await save("library", {
  stories: stories.map(({ slides, ...story }) => ({
    ...story,
    slideCount: slides.length,
  })),
});
await save("demo", stories[0]);
for (const story of stories) await save(`templates/${story.id}`, story);
console.log("Read-only preview built. Payments and accounts are disabled.");
