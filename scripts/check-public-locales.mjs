import { stories } from "../src/content.js";
import assert from "node:assert/strict";
const base = process.argv[2] || "https://polygraphic.app";
const template = "world-the-lion-and-the-mouse";
async function read(path) {
  const start = Date.now();
  const response = await fetch(new URL(path, base));
  const data = await response.json();
  assert.equal(
    response.status,
    200,
    `${path}: ${data.error || response.status}`,
  );
  return { data, ms: Date.now() - start };
}
const config = (await read("/api/config")).data;
assert.equal(config.billingReady, false, "Stripe must remain disabled");
assert.equal(config.translationReady, true, "DeepL must be active");
let baseline, baselineDemo;
const results = [];
for (const lang of ["en", "fr", "de", "es", "pt", "it"]) {
  const library = await read("/api/library?lang=" + lang);
  const demo = await read("/api/demo?template=" + template + "&lang=" + lang);
  assert.equal(library.data.stories.length, stories.length);
  assert.equal(demo.data.slides.length, 6);
  assert.equal(demo.data.id, template);
  assert.equal(library.data.language, lang);
  assert.equal(demo.data.language || "en", lang);
  if (lang === "en") {
    baseline = library.data.stories;
    baselineDemo = demo.data;
  } else {
    assert.notEqual(
      demo.data.title,
      baselineDemo.title,
      "The sample story title must be translated",
    );
    assert.notEqual(
      demo.data.slides[1].body,
      baselineDemo.slides[1].body,
      "Slide body must be translated",
    );
    for (let i = 0; i < baseline.length; i++) {
      const source = baseline[i],
        translated = library.data.stories[i];
      assert.equal(translated.id, source.id);
      assert.equal(translated.type, source.type);
      assert.equal(translated.category, source.category);
      assert.equal(translated.cover?.src, source.cover?.src);
      assert.deepEqual(translated.source, source.source);
    }
  }
  results.push({
    language: lang,
    stories: library.data.stories.length,
    title: demo.data.title,
    slides: demo.data.slides.length,
    libraryMs: library.ms,
    demoMs: demo.ms,
  });
  console.log(JSON.stringify(results.at(-1)));
}
const images = new Set(
  baselineDemo.slides.flatMap((s) =>
    s.illustration ? [s.illustration.src] : [],
  ),
);
assert.equal(images.size, 3);
for (const src of images) {
  const r = await fetch(new URL(src, base), { method: "HEAD" });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /svg/);
}
console.log(
  JSON.stringify({
    passed: true,
    languages: results.length,
    public: true,
    billingReady: config.billingReady,
    illustrations: images.size,
  }),
);
