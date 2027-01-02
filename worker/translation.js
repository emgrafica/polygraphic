// DeepL credentials and all provider requests stay in the Worker.
import cacheCarryovers from "./public-cache-carryovers.json" with { type: "json" };
import { localizeKnowledgeArtwork } from "../shared/knowledge-art-language.js";
export const translationLanguages = ["en", "fr", "de", "es", "pt", "it"];
export const translationReady = (env) => Boolean(env.DEEPL_API_KEY);
const error = (status, message) =>
  Object.assign(new Error(message), { status });
export function targetLanguage(value) {
  const code = String(value || "en").toLowerCase();
  if (!translationLanguages.includes(code))
    throw error(400, "Choose an available translation language.");
  return code;
}
const digest = async (value) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
// Only editorial/public catalogue material is cached. Private drafts are never cached here.
export async function translateContent(
  content,
  target,
  env,
  { publicCache = false, fetcher = fetch } = {},
) {
  target = targetLanguage(target);
  if (!translationReady(env))
    throw error(
      503,
      "Story translation is not available yet. Original story text is shown.",
    );
  const output = structuredClone(content),
    refs = [],
    texts = [];
  const add = (object, key) => {
    if (
      typeof object?.[key] === "string" &&
      object[key].trim() &&
      !/^https?:\/\//.test(object[key])
    ) {
      refs.push([object, key]);
      texts.push(object[key]);
    }
  };
  const art = (item) => {
    add(item, "alt");
    add(item, "caption");
  };
  for (const story of Array.isArray(output) ? output : [output]) {
    // Editorial illustration descriptions have authored locale dictionaries.
    // Keep established narrative cache keys and DeepL usage unchanged when
    // adding artwork. Customers' own illustrations still follow normal translation.
    const authoredArt = publicCache && story.sampleKind === "knowledge-story";
    story.language = target;
    ["title", "description", "question", "geography", "tradition"].forEach(
      (key) => add(story, key),
    );
    if (!authoredArt) {
      art(story.cover);
      story.illustrations?.forEach(art);
    }
    story.slides?.forEach((slide) => {
      ["title", "body", "notes"].forEach((key) => add(slide, key));
      if (!authoredArt) art(slide.illustration);
    });
  }
  const key = publicCache
    ? await digest(JSON.stringify({ version: 1, target, texts }))
    : null;
  // Carry over only exact, unchanged editorial strings. The manifest contains
  // hashes and source-index mappings, never the superseded source text.
  const carryover = key
    ? cacheCarryovers.find((group) => group.keys[target]?.to === key)
    : null;
  const previousKey = carryover?.keys[target].from;
  const removePrevious = async () => {
    if (previousKey)
      await env.DB.prepare("DELETE FROM story_translations WHERE cache_key=?")
        .bind(previousKey)
        .run();
  };
  const valid = (value, length) =>
    Array.isArray(value) &&
    value.length === length &&
    value.every((text) => typeof text === "string");
  const bySource = new Map();
  if (key) {
    const cached = await env.DB.prepare(
      "SELECT content FROM story_translations WHERE cache_key=?",
    )
      .bind(key)
      .first();
    if (cached && cached.content) {
      const translated = JSON.parse(cached.content);
      if (valid(translated, refs.length)) {
        translated.forEach((value, i) => (refs[i][0][refs[i][1]] = value));
        await removePrevious();
        return publicCache ? localizeKnowledgeArtwork(output, target) : output;
      }
    }
    if (carryover && carryover.indices.length === texts.length) {
      const previous = await env.DB.prepare(
        "SELECT content FROM story_translations WHERE cache_key=?",
      )
        .bind(previousKey)
        .first();
      if (previous?.content) {
        let translated;
        try {
          translated = JSON.parse(previous.content);
        } catch {
          /* Regenerate malformed cache data. */
        }
        if (valid(translated, carryover.previousLength))
          carryover.indices.forEach((oldIndex, index) => {
            if (
              Number.isInteger(oldIndex) &&
              oldIndex >= 0 &&
              oldIndex < translated.length
            )
              bySource.set(texts[index], translated[oldIndex]);
          });
      }
    }
  }
  const uniqueTexts = [...new Set(texts)].filter((text) => !bySource.has(text));
  const characters = uniqueTexts.reduce((sum, text) => sum + text.length, 0);
  const configured = Number(env.DEEPL_DAILY_CHARACTER_LIMIT || 400000);
  const limit =
    Number.isSafeInteger(configured) && configured > 0 ? configured : 400000;
  if (characters > limit)
    throw error(
      429,
      "The daily translation allowance has been reached. Please try again tomorrow.",
    );
  const reserved = await env.DB.prepare(
    "INSERT INTO translation_usage(day,characters) VALUES(?,?) ON CONFLICT(day) DO UPDATE SET characters=characters+excluded.characters WHERE characters+excluded.characters<=? RETURNING characters",
  )
    .bind(new Date().toISOString().slice(0, 10), characters, limit)
    .first();
  if (!reserved)
    throw error(
      429,
      "The daily translation allowance has been reached. Please try again tomorrow.",
    );
  const monthlyValue = Number(env.DEEPL_MONTHLY_CHARACTER_LIMIT || 500000);
  const monthlyLimit =
    Number.isSafeInteger(monthlyValue) && monthlyValue > 0
      ? monthlyValue
      : 500000;
  if (characters > monthlyLimit)
    throw error(
      429,
      "The monthly translation allowance has been reached. Please try again next month.",
    );
  const monthly = await env.DB.prepare(
    "INSERT INTO translation_usage(day,characters) VALUES(?,?) ON CONFLICT(day) DO UPDATE SET characters=characters+excluded.characters WHERE characters+excluded.characters<=? RETURNING characters",
  )
    .bind(
      "month:" + new Date().toISOString().slice(0, 7),
      characters,
      monthlyLimit,
    )
    .first();
  if (!monthly)
    throw error(
      429,
      "The monthly translation allowance has been reached. Please try again next month.",
    );
  const translated = [];
  // DeepL accepts at most 50 text items per request; split by byte budget too.
  let batch = [],
    bytes = 0;
  const send = async () => {
    if (!batch.length) return;
    const host = env.DEEPL_API_KEY.endsWith(":fx")
      ? "https://api-free.deepl.com"
      : "https://api.deepl.com";
    const response = await fetcher(host + "/v2/translate", {
      method: "POST",
      headers: {
        Authorization: "DeepL-Auth-Key " + env.DEEPL_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: batch,
        target_lang:
          target === "en"
            ? "EN-GB"
            : target === "pt"
              ? "PT-PT"
              : target.toUpperCase(),
        preserve_formatting: true,
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok)
      throw error(
        503,
        "Translation is temporarily unavailable. Your original story is safe. Please try again later.",
      );
    const result = await response.json();
    if (
      !Array.isArray(result.translations) ||
      result.translations.length !== batch.length ||
      result.translations.some((t) => typeof t.text !== "string")
    )
      throw error(
        503,
        "The translation could not be read. Your original story is safe.",
      );
    translated.push(...result.translations.map((t) => t.text));
    batch = [];
    bytes = 0;
  };
  try {
    for (const text of uniqueTexts) {
      const size = new TextEncoder().encode(JSON.stringify(text)).length;
      if (batch.length === 50 || bytes + size > 100000) await send();
      batch.push(text);
      bytes += size;
    }
    await send();
  } catch (cause) {
    if (cause.status) throw cause;
    throw error(
      503,
      "Translation is temporarily unavailable. Your original story is safe.",
    );
  }
  uniqueTexts.forEach((text, i) => bySource.set(text, translated[i]));
  const expanded = texts.map((text) => bySource.get(text));
  expanded.forEach((value, i) => (refs[i][0][refs[i][1]] = value));
  if (key)
    await env.DB.prepare(
      "INSERT OR REPLACE INTO story_translations(cache_key,content,created) VALUES(?,?,?)",
    )
      .bind(key, JSON.stringify(expanded), Date.now())
      .run();
  await removePrevious();
  return publicCache ? localizeKnowledgeArtwork(output, target) : output;
}
