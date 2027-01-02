import { readFile, writeFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { validateStory } from "../shared/story.js";
const read = async (p) => JSON.parse(await readFile(p, "utf8"));
const ledger = await read("research/knowledge/review-ledger.json"),
  registry = await read("research/knowledge/candidate-registry.json");
assert.equal(ledger.items.length, 139);
assert.equal(registry.candidates.length, 139);
assert.equal(new Set(ledger.items.map((r) => r.id)).size, 139);
const approved = [],
  held = [];
for (const r of ledger.items) {
  assert.ok(registry.candidates.some((s) => s.id === r.id));
  assert.ok(["approved", "held"].includes(r.decision));
  assert.ok(r.reason && r.sources.length);
  for (const source of r.sources) {
    const url = new URL(source.url);
    assert.ok(["https:", "http:"].includes(url.protocol));
    assert.ok(source.title && source.verification && source.sourceRights);
  }
  if (r.decision === "held") {
    assert.equal(r.slides?.length || 0, 0);
    held.push(r.id);
    continue;
  }
  assert.equal(r.rightsReview.status, "approved_for_original_summary");
  assert.equal(r.rightsReview.basis, "original_explanation_of_ideas");
  assert.equal(r.slides.length, 6);
  assert.ok(r.description && r.question);
  assert.ok(
    r.formFacet && r.evidenceFacet && r.periodFacet && r.regionsFacet.length,
  );
  const type = [
    "scientific-model",
    "research-framework",
    "formal-result",
  ].includes(r.formFacet)
    ? "Science & systems"
    : ["heuristic", "strategic-game", "thought-experiment"].includes(
          r.formFacet,
        )
      ? "Thinking tools"
      : ["philosophical-position", "ethical-teaching"].includes(r.formFacet)
        ? "Philosophy & wisdom"
        : "Culture & critique";
  const category =
    type === "Science & systems"
      ? "Science"
      : type === "Philosophy & wisdom"
        ? r.formFacet === "ethical-teaching"
          ? "Ethics"
          : "Philosophy"
        : type === "Thinking tools"
          ? "Strategy"
          : "Society";
  const sourceNotes = r.sources.map((s) => `${s.title} — ${s.url}`).join("\n");
  const slides = r.slides.map((s, i) => ({
    ...s,
    notes:
      (s.notes || "") +
      (i === 5
        ? "\n\nOriginal POLYGRAPHIC explanation and invented illustration. Linked sources retain separate rights; no source text or media is republished.\n" +
          sourceNotes
        : ""),
  }));
  const core = validateStory({
    title: r.title,
    description: r.cardDescription || r.description,
    type,
    category,
    slides,
  });
  const story = {
    id: r.id,
    ...core,
    duration: "4 min",
    featured: false,
    access: "demo",
    sampleKind: "knowledge-story",
    aliases: [...new Set([r.candidateTitle, ...(r.aliases || [])])].filter(
      Boolean,
    ),
    collection: "ideas-theories-wisdom",
    geography: r.regionsFacet.join(" · "),
    tradition: r.domain,
    form: r.formFacet,
    themes: r.themes,
    characters: [],
    question: r.question,
    source: {
      title: r.sources[0].title,
      url: r.sources[0].url,
      locator: r.scope || r.title,
    },
    sources: r.sources.map((s) => ({ title: s.title, url: s.url })),
    illustrations: [],
    knowledge: {
      domain: r.domain,
      domainId: r.domain_id,
      knowledgeForm: r.formFacet,
      evidenceStatus: r.evidenceFacet,
      thinkers: r.thinkers || [],
      regions: r.regionsFacet,
      period: r.periodFacet,
      context: r.geography,
      scope:
        r.scope ||
        r.scopeReview?.boundary ||
        "Focused original introduction; follow linked sources for context and alternative interpretations.",
    },
    rights: {
      basis: "Original explanation; reference-only sources",
      reviewedAt: r.reviewedAt,
      sourceMediaIncluded: false,
    },
  };
  approved.push(story);
}
assert.equal(approved.length, ledger.approved);
assert.equal(held.length, ledger.held);
const serialized = JSON.stringify(approved);
for (const id of held)
  assert.ok(!serialized.includes(id), `Held id leaked: ${id}`);
await mkdir("content/knowledge", { recursive: true });
await writeFile(
  "src/knowledge-stories.js",
  "// Generated from explicitly approved original explanations. Held research is excluded.\nexport const knowledgeStories = " +
    JSON.stringify(approved, null, 2) +
    ";\n",
);
await writeFile(
  "content/knowledge/publication-manifest.json",
  JSON.stringify(
    {
      edition: ledger.edition,
      reviewedAt: ledger.reviewedAt,
      reviewed: 139,
      approved: approved.length,
      held: held.length,
      slides: approved.length * 6,
      storyIds: approved.map((s) => s.id),
      rightsScope:
        "Original explanatory text and invented examples only. Linked sources are references, not republished or declared public domain.",
    },
    null,
    2,
  ) + "\n",
);
console.log(
  `Knowledge collection: ${approved.length} approved original stories; ${held.length} held; ${approved.length * 6} slides.`,
);
