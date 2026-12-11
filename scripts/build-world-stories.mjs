import fs from "node:fs/promises";
import path from "node:path";
const read = async (f) => JSON.parse(await fs.readFile(f, "utf8"));
const profiles = await read("content/world-stories/reusable-profiles.json");
const examples = await read("content/world-stories/presentation-examples.json");
const sources = new Map(
  (await read("content/world-stories/source-editions.json")).map((s) => [
    s.source_id,
    s,
  ]),
);
const exampleMap = new Map(examples.map((x) => [x.story_id, x.story]));
const taxonomy = (form) =>
  ["fable", "parable", "wisdom_tale", "animal_tale"].includes(form)
    ? "Fables & wisdom"
    : [
          "myth",
          "creation_myth",
          "celestial_myth",
          "legend",
          "historical_legend",
        ].includes(form)
      ? "Myths & legends"
      : [
            "fairy_tale",
            "literary_fairy_tale",
            "wonder_tale",
            "folktale",
            "origin_tale",
          ].includes(form)
        ? "Fairy tales"
        : "Literature & journeys";
const output = [];
for (const p of profiles) {
  if (
    p.reuse_status !== "baseline_text_candidate" ||
    p.cultural_review_required ||
    !p.synopsis ||
    p.publication_ready_worldwide !== false
  )
    throw Error(
      "Only the explicitly screened, non-held text candidate pool may be published.",
    );
  const source = sources.get(p.source_ids[0]);
  if (!source) throw Error("Missing source: " + p.title);
  if (source.ireland_uk_text_screen !== "baseline_text_candidate")
    throw Error("Held edition cannot supply a public template: " + p.title);
  const illustration = (i) => ({
    src: `/story-art/${p.story_id}-natural-${i}.svg`,
    alt: `${["Opening frontispiece", "Key scene", "Closing vignette"][i - 1]} for ${p.title}`,
    caption: "Original pen-and-ink illustration · emgrafica",
  });
  const parts = p.synopsis.split(/(?<=[.!?])\s+/);
  const base = exampleMap.get(p.story_id) || {
    title: p.title,
    description: p.synopsis,
    type: "Learning",
    category: "Culture",
    slides: [
      {
        title: p.title,
        body: "A story about " + p.themes.slice(0, 3).join(", ") + ".",
      },
      { title: "The situation", body: parts[0] },
      {
        title: "The turning point",
        body: parts.slice(1, -1).join(" ") || parts.at(-1),
      },
      { title: "What changes", body: parts.at(-1) },
      { title: "A question to carry forward", body: p.ethical_question },
      {
        title: "Story and source",
        body: p.tradition + "\n" + source.source_url,
      },
    ],
  };
  const slides = base.slides.map((s, i) => ({
    ...s,
    ...(i === 0
      ? {
          body:
            p.themes
              .slice(0, 3)
              .map((t) => t[0].toUpperCase() + t.slice(1))
              .join(". ") + ".",
        }
      : {}),
    notes:
      (s.notes ? s.notes + "\n\n" : "") +
      `Source: ${source.title}. ${source.source_url}\nTradition / author: ${p.tradition}. Original short editorial adaptation for POLYGRAPHIC; interpretations can differ.`,
    ...([0, 2, 3].includes(i)
      ? { illustration: illustration({ 0: 1, 2: 2, 3: 3 }[i]) }
      : {}),
  }));
  output.push({
    id: "world-" + p.story_id,
    title: p.title,
    type: taxonomy(p.form),
    category: "Culture",
    description: p.synopsis,
    duration: "6 min",
    featured: exampleMap.has(p.story_id),
    access: "demo",
    sampleKind: exampleMap.has(p.story_id)
      ? "presentation-example"
      : "world-story",
    geography: p.geographic_focus_continent,
    tradition: p.tradition,
    form: p.form,
    themes: p.themes,
    characters: p.characters,
    question: p.ethical_question,
    source: {
      title: source.title,
      url: source.source_url,
      locator: p.source_locator,
    },
    cover: illustration(1),
    illustrations: [1, 2, 3].map(illustration),
    slides,
  });
}
output.sort((a, b) => Number(b.featured) - Number(a.featured));
await fs.writeFile(
  "src/world-stories.js",
  "// Generated from screened reusable profiles. Held research is excluded.\nexport const worldStories = " +
    JSON.stringify(output, null, 2) +
    ";\n",
);
await fs.writeFile(
  "content/world-stories/publication-manifest.json",
  JSON.stringify(
    {
      edition: "1.0",
      profileCount: output.length,
      presentationExamples: examples.length,
      illustrationsRequired: output.length * 3,
      sourceEditionCount: sources.size,
      heldProfilesPublished: 0,
      sourceHeadingCandidatesPublished: 0,
      rightsScope:
        "Text candidates screened for U.S. and general Ireland/UK term rules; worldwide clearance not asserted. See documentation.",
      storyIds: output.map((s) => s.id),
    },
    null,
    2,
  ) + "\n",
);
console.log(
  `Built ${output.length} reusable public stories, including ${examples.length} presentation examples.`,
);
