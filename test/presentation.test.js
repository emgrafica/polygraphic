import test from "node:test";
import assert from "node:assert/strict";
import {
  presentationSettings,
  revealOptions,
  slideSettings,
  safeURL,
} from "../shared/presentation.js";
import { validateStory, slideMarkup } from "../shared/story.js";
import { standaloneHTML } from "../shared/export.js";
const story = {
  title: "A new idea",
  description: "An original test story.",
  type: "Brand stories",
  category: "Design",
  slides: [
    {
      title: "Start",
      body: "First paragraph.\n\nSecond paragraph.",
      notes: "Private notes",
    },
    { title: "Detail", body: "Some detail", settings: { vertical: true } },
    { title: "End", body: "A new possibility." },
  ],
};
test("legacy stories receive all six plugins and safe presentation defaults", () => {
  const s = validateStory(story);
  for (const k of ["notes", "zoom", "search", "markdown", "highlight", "math"])
    assert.equal(s.presentation[k], true);
  assert.equal(s.presentation.autoSlide, 0);
  assert.equal(s.presentation.loop, false);
  assert.equal(s.slides[1].settings.vertical, true);
});
test("settings preserve supported changes and reject executable, inherited and invalid config", () => {
  const p = presentationSettings({
    theme: "moon",
    zoom: false,
    autoSlide: 1,
    width: 100000,
    margin: -2,
    plugins: ["bad"],
    keyboardBindings: { 78: "next", 80: "alert(1)", 999: "prev" },
    parallaxBackgroundImage: "javascript:alert(1)",
    font: "x; color:red",
    accent: "red",
  });
  assert.equal(p.theme, "moon");
  assert.equal(p.zoom, false);
  assert.equal(p.width, 3840);
  assert.equal(p.margin, 0);
  assert.equal(p.autoSlide, 1000);
  assert.deepEqual(p.keyboardBindings, { 78: "next" });
  assert.equal(p.plugins, undefined);
  assert.equal(p.parallaxBackgroundImage, "");
  assert.equal(p.accent, "#f04c38");
  assert.equal(safeURL("//evil.com"), "");
  assert.equal(safeURL("https://user:pass@example.com"), "");
  assert.equal(
    safeURL("https://example.com/image.jpg"),
    "https://example.com/image.jpg",
  );
});
test("reduced motion overrides timing and all transitions without changing saved settings", () => {
  const p = presentationSettings({ autoSlide: 5000, transition: "zoom" }),
    opts = revealOptions(p, { reduced: true });
  assert.equal(opts.autoSlide, 0);
  assert.equal(opts.transition, "none");
  assert.equal(opts.backgroundTransition, "none");
  assert.equal(opts.autoAnimate, false);
  assert.equal(p.autoSlide, 5000);
});
test("vertical stacks, fragments, backgrounds, states and escaped authored markup are rendered", () => {
  const s = validateStory({
    ...story,
    slides: story.slides.map((s, i) => ({
      ...s,
      settings: {
        ...s.settings,
        ...(i === 0
          ? {
              fragment: true,
              backgroundImage: "https://example.com/image.jpg",
              state: "opening",
            }
          : {}),
      },
    })),
  });
  const html = slideMarkup(s);
  assert.match(html, /class="vertical-stack"/);
  assert.match(html, /data-state="opening"/);
  assert.match(html, /class="fragment fade-in"/);
  assert.match(html, /data-background-image="https:\/\/example.com/);
  assert.match(html, /data-auto-animate/);
  assert.match(
    slideMarkup({
      ...s,
      slides: [
        {
          title: "HTML",
          body: "<script>alert(1)</script><b>Text</b>",
          settings: { format: "html" },
        },
      ],
    }),
    /&lt;script&gt;/,
  );
  assert.equal(
    slideSettings({ backgroundVideo: "javascript:alert(1)" }).backgroundVideo,
    undefined,
  );
});
test("standalone JSON cannot escape its inert script block and remains parseable", () => {
  const s = { ...story, title: "</script><script>alert(1)</script>" },
    html = standaloneHTML(
      s,
      '<html lang="en"><script type="application/json" id="story-data">\n  {}\n</script>',
    );
  assert.doesNotMatch(html, /<script>alert/);
  const json = html.match(/id="story-data">([\s\S]*)<\/script>/)[1];
  assert.equal(JSON.parse(json).title, s.title);
});
