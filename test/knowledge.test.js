import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { knowledgeStories } from "../src/knowledge-stories.js";
import { stories } from "../src/content.js";
import { createService } from "../worker/service.js";
import { validateStory, slideMarkup } from "../shared/story.js";
import {
  matchesFacets,
  facetCounts,
  readFacets,
  writeFacets,
  matchesCollection,
  searchText,
} from "../shared/library-facets.js";
const ledger = JSON.parse(
  await readFile(
    new URL("../research/knowledge/review-ledger.json", import.meta.url),
  ),
);
test("the institutional-ritual lesson uses its independent academic source and media analysis stays held", () => {
  const story = knowledgeStories.find(
    (s) => s.id === "knowledge-normalising-a-failing-system",
  );
  assert.equal(story.title, "Normalising a failing system: Alexei Yurchak");
  assert.deepEqual(story.knowledge.thinkers, ["Alexei Yurchak"]);
  assert.equal(story.sources.length, 1);
  assert.match(story.sources[0].url, /^https:\/\/press\.princeton\.edu\//);
  assert.match(story.sources[0].title, /^Everything Was Forever/);
  assert.equal(story.slides[4].title, "Keep the interpretation bounded");
  assert.match(story.slides[5].notes, /Everything Was Forever/);
  assert.deepEqual(story.aliases, [story.title]);
  const held = ledger.items.find(
    (s) => s.id === "knowledge-critical-reading-of-audiovisual-arguments",
  );
  assert.equal(held.decision, "held");
  assert.equal(held.slides.length, 0);
  assert.deepEqual(held.thinkers, []);
  assert.equal(
    held.sources[0].url,
    "https://www.unesco.org/en/media-information-literacy",
  );
});
test("all 139 candidates have explicit decisions; only 114 original approved decks ship", () => {
  assert.equal(ledger.items.length, 139);
  assert.equal(new Set(ledger.items.map((r) => r.id)).size, 139);
  const approved = ledger.items.filter((r) => r.decision === "approved"),
    held = ledger.items.filter((r) => r.decision === "held");
  assert.equal(approved.length, 114);
  assert.equal(held.length, 25);
  assert.equal(knowledgeStories.length, 114);
  assert.equal(stories.length, 250);
  for (const row of ledger.items) {
    assert.ok(row.reason);
    assert.ok(row.sources.length);
    assert.equal(row.reviewedAt, "2027-01-02");
    for (const src of row.sources) {
      assert.ok(src.verification);
      assert.match(src.url, /^https?:\/\//);
    }
  }
  for (const row of held) {
    assert.equal(row.slides.length, 0);
    assert.ok(!JSON.stringify(knowledgeStories).includes(row.id));
  }
  for (const story of knowledgeStories) {
    assert.equal(story.slides.length, 6);
    assert.ok(story.sources.length);
    assert.equal(story.rights.sourceMediaIncluded, false);
    assert.ok(story.knowledge.knowledgeForm);
    assert.equal(validateStory(story).slides.length, 6);
    assert.doesNotMatch(slideMarkup(story), /<script/);
  }
});
test("public library and every approved demo are anonymous; held IDs cannot launch", async () => {
  const service = createService(),
    env = { STORY_ART_READY: "1", STRIPE_SECRET_KEY: "must-not-enable" };
  const call = (path) =>
    service(new Request("https://polygraphic.app" + path), env);
  const library = await (await call("/api/library")).json();
  assert.equal(library.stories.length, 250);
  for (const story of knowledgeStories) {
    const res = await call("/api/demo?template=" + story.id);
    assert.equal(res.status, 200);
    assert.equal((await res.json()).slides.length, 6);
  }
  for (const row of ledger.items.filter((r) => r.decision === "held"))
    assert.equal((await call("/api/demo?template=" + row.id)).status, 404);
  assert.equal((await (await call("/api/config")).json()).billingReady, false);
});
test("facets combine OR within a group and AND across groups with disjunctive counts", () => {
  const a = {
    id: "a",
    sampleKind: "knowledge-story",
    title: "Gödel",
    themes: ["reasoning"],
    knowledge: {
      domain: "Logic",
      thinkers: ["Kurt Gödel"],
      evidenceStatus: "formal-with-assumptions",
    },
  };
  const b = {
    id: "b",
    sampleKind: "knowledge-story",
    title: "Game",
    themes: ["cooperation"],
    knowledge: {
      domain: "Strategy",
      thinkers: ["John Nash"],
      evidenceStatus: "model-with-assumptions",
    },
  };
  const c = {
    id: "c",
    sampleKind: "world-story",
    form: "myth",
    title: "Tradition",
    geography: "Europe",
    themes: ["cooperation"],
  };
  assert.ok(matchesFacets(a, { domain: ["Logic", "Strategy"] }));
  assert.ok(matchesFacets(b, { domain: ["Logic", "Strategy"] }));
  assert.ok(
    !matchesFacets(a, {
      domain: ["Logic", "Strategy"],
      theme: ["cooperation"],
    }),
  );
  assert.ok(
    matchesFacets(b, { domain: ["Logic", "Strategy"], theme: ["cooperation"] }),
  );
  assert.deepEqual(
    facetCounts(
      [a, b, c],
      { domain: ["Logic"], theme: ["cooperation"] },
      "domain",
    ),
    [
      ["Strategy", 1],
      ["Logic", 0],
    ].sort((a, b) => a[0].localeCompare(b[0])),
  );
  assert.ok(matchesCollection(a, "knowledge"));
  assert.ok(!matchesCollection(a, "world"));
  assert.ok(matchesCollection(c, "world"));
  assert.ok(!matchesCollection(a, "studio"));
  assert.ok(searchText(a).includes("godel"));
  assert.ok(searchText(b).includes("john nash"));
  const selected = {
      thinker: ["Kurt Gödel", "John Nash"],
      theme: ["care & justice"],
    },
    params = writeFacets(new URLSearchParams(), selected);
  const parsed = readFacets(new URLSearchParams(params.toString()));
  assert.deepEqual(parsed.thinker, selected.thinker);
  assert.deepEqual(parsed.theme, selected.theme);
});

test("new facet labels and metadata values have dictionaries in all five translated locales", async () => {
  const { messages } = await import("../src/locales.js");
  const { FACETS, facetValues, facetLabel } =
    await import("../shared/library-facets.js");
  const labels = new Set([
    "Ideas, theories & wisdom",
    "Science & systems",
    "Thinking tools",
    "Philosophy & wisdom",
    "Culture & critique",
    "Explore by subject, thinker and theme",
    "Sources & perspective",
    ...Object.values(FACETS).map((v) => v.label),
  ]);
  for (const story of knowledgeStories)
    for (const key of Object.keys(FACETS).filter((k) => k !== "thinker"))
      for (const value of facetValues(story, key))
        labels.add(facetLabel(value));
  for (const locale of ["fr", "de", "es", "pt", "it"])
    for (const label of labels)
      assert.ok(messages[locale][label], `${locale}: ${label}`);
});

test("offline research database matches the reviewed ledger and contains no customer records", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { createHash } = await import("node:crypto");
  const db = new DatabaseSync(
    new URL("../research/knowledge/compendium.sqlite3", import.meta.url),
    { readOnly: true },
  );
  try {
    assert.equal(
      db.prepare("SELECT COUNT(*) AS n FROM candidates").get().n,
      139,
    );
    assert.equal(
      db.prepare("SELECT COUNT(*) AS n FROM approved_candidates").get().n,
      114,
    );
    assert.equal(
      db.prepare("SELECT COUNT(*) AS n FROM held_candidates").get().n,
      25,
    );
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sources").get().n, 140);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM slides").get().n, 684);
    const source = await readFile(
      new URL("../research/knowledge/review-ledger.json", import.meta.url),
    );
    assert.equal(
      db.prepare("SELECT value FROM metadata WHERE key='source_sha256'").get()
        .value,
      createHash("sha256").update(source).digest("hex"),
    );
    assert.ok(
      !db
        .prepare("SELECT name FROM sqlite_master WHERE name='story_workspaces'")
        .get(),
    );
  } finally {
    db.close();
  }
});

test("search tolerates common apostrophe/hyphen forms and retains renamed candidate aliases", () => {
  assert.ok(searchText({ title: "Occam’s razor" }).includes("occams razor"));
  assert.ok(
    searchText({ title: "Jean-François Lyotard" }).includes("jean francois"),
  );
  assert.ok(
    searchText(
      knowledgeStories.find(
        (s) =>
          s.id ===
          "knowledge-african-philosophical-traditions-community-specific-research",
      ),
    ).includes("african philosophical"),
  );
});
