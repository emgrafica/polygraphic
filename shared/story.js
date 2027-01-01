import { translateUI } from "./language.js";
import { TYPES, CATEGORIES } from "../src/theme.js";
export const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function validIllustration(value) {
  return (
    value &&
    typeof value === "object" &&
    typeof value.src === "string" &&
    value.src.length <= 240 &&
    /^\/story-art\/[a-z0-9-]+-[123]\.svg$/.test(value.src) &&
    typeof value.alt === "string" &&
    value.alt.trim().length > 0 &&
    value.alt.length <= 300 &&
    (value.caption === undefined ||
      (typeof value.caption === "string" && value.caption.length <= 200))
  );
}
export function validateStory(input) {
  if (!input || typeof input !== "object") {
    const error = new Error("Add your story details.");
    error.status = 400;
    throw error;
  }
  const invalid = (message) => {
    const error = new Error(message);
    error.status = 400;
    throw error;
  };
  const short = (v, max) =>
    typeof v === "string" && v.trim().length > 0 && v.length <= max;
  if (
    !short(input.title, 120) ||
    !short(input.description, 500) ||
    !Object.hasOwn(TYPES, input.type) ||
    !CATEGORIES.includes(input.category)
  )
    invalid("Add a title, description, story type, and category.");
  if (
    !Array.isArray(input.slides) ||
    input.slides.length < 2 ||
    input.slides.length > 40
  )
    invalid("A story needs 2–40 slides.");
  const slides = input.slides.map((s) => {
    if (
      !s ||
      !short(s.title, 180) ||
      typeof s.body !== "string" ||
      s.body.length > 3000 ||
      (s.notes !== undefined &&
        (typeof s.notes !== "string" || s.notes.length > 5000))
    )
      invalid("Check slide titles, body text, and speaker notes.");
    if (s.illustration !== undefined && !validIllustration(s.illustration))
      invalid("Choose a valid story illustration.");
    return {
      ...(s.illustration
        ? {
            illustration: {
              src: s.illustration.src,
              alt: s.illustration.alt.trim(),
              ...(s.illustration.caption
                ? { caption: s.illustration.caption.trim() }
                : {}),
            },
          }
        : {}),
      title: s.title.trim(),
      body: s.body.trim(),
      notes: s.notes?.trim() || "",
    };
  });
  if (
    input.language !== undefined &&
    !["en", "fr", "de", "es", "pt", "it"].includes(input.language)
  )
    invalid("Choose an available story language.");
  return {
    ...(input.language ? { language: input.language } : {}),
    title: input.title.trim(),
    description: input.description.trim(),
    type: input.type,
    category: input.category,
    slides,
  };
}
export function slideMarkup(story, { assetPrefix = "" } = {}) {
  const theme = TYPES[story.type];
  return story.slides
    .map((s, i) => {
      const art = validIllustration(s.illustration) ? s.illustration : null;
      return `<section class="${art ? "illustrated-slide" : "text-slide"}" data-background-color="${i % 2 ? "#f6f6f3" : theme.color}" style="color:${i % 2 ? "#141414" : theme.ink};--art-filter:${i % 2 || theme.ink !== "#ffffff" ? "none" : "invert(1)"}"><div class="slide-kicker">${escape(translateUI(story.type, story.language || "en"))} / emgrafica</div><div class="slide-layout"><div class="slide-copy"><h1>${escape(s.title)}</h1><p>${escape(s.body).replace(/\n/g, "<br>")}</p></div>${art ? `<figure class="slide-figure"><img src="${escape(assetPrefix + art.src)}" alt="${escape(art.alt)}" width="512" height="512"><figcaption>${escape(art.caption || "")}</figcaption></figure>` : ""}</div><aside class="notes">${escape(s.notes || "")}</aside></section>`;
    })
    .join("");
}
