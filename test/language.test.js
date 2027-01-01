import test from "node:test";
import assert from "node:assert/strict";
import {
  chooseLanguage,
  supportedLanguage,
  translateUI,
  languages,
} from "../shared/language.js";
import { slideMarkup } from "../shared/story.js";
import { messages } from "../src/locales.js";
test("all six browser regional locales resolve, with explicit link and consented preference precedence", () => {
  for (const [code, regional] of Object.entries({
    en: "en-GB",
    fr: "fr-FR",
    de: "de-DE",
    es: "es-ES",
    pt: "pt-BR",
    it: "it-IT",
  }))
    assert.equal(chooseLanguage({ browserLanguages: [regional, "en"] }), code);
  assert.equal(
    chooseLanguage({
      requested: "DE-de",
      remembered: "fr",
      browserLanguages: ["it-IT"],
    }),
    "de",
  );
  assert.equal(
    chooseLanguage({ remembered: "pt", browserLanguages: ["fr-FR"] }),
    "pt",
  );
  assert.equal(
    chooseLanguage({
      requested: "unsupported",
      browserLanguages: ["ja-JP", "es-MX"],
    }),
    "es",
  );
  assert.equal(chooseLanguage({ browserLanguages: ["ja-JP"] }), "en");
  assert.equal(supportedLanguage("PT_br"), "pt");
});
test("public taxonomy, counts, accessibility and demo controls have dictionaries in every translated locale", () => {
  for (const locale of Object.keys(languages).filter((l) => l !== "en")) {
    for (const key of [
      "Myths & legends",
      "Fables & wisdom",
      "Presentation example",
      "{count} slides",
      "{count} stories to explore",
      "Filter by keyword",
      "Full screen",
      "Presentation language",
      "Next slide",
      "Previous slide",
      "Story type",
    ])
      assert.ok(messages[locale][key], `${locale}: ${key}`);
    assert.ok(
      translateUI("{count} stories to explore", locale, {
        count: 136,
      }).includes("136"),
    );
    assert.ok(
      translateUI("Explore {title}", locale, { title: "A <story>" }).includes(
        "A <story>",
      ),
    );
  }
});
test("translated presentations localize taxonomy while retaining canonical theme and escaping authored text", () => {
  for (const language of Object.keys(languages)) {
    const story = {
      language,
      type: "Myths & legends",
      slides: [
        { title: "<script>story</script>", body: "Words", notes: "Notes" },
      ],
    };
    const html = slideMarkup(story);
    assert.ok(
      html.includes(translateUI(story.type, language).replaceAll("&", "&amp;")),
    );
    assert.match(html, /#045AE6/);
    assert.match(html, /&lt;script&gt;/);
    assert.equal(story.type, "Myths & legends");
  }
});
