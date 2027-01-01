import { presentationSettings, slideSettings } from "./presentation.js";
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
      settings: slideSettings(s.settings),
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
    presentation: presentationSettings(input.presentation),
    title: input.title.trim(),
    description: input.description.trim(),
    type: input.type,
    category: input.category,
    slides,
  };
}
export function slideMarkup(story, { assetPrefix = "" } = {}) {
  const theme = TYPES[story.type],
    p = presentationSettings(story.presentation);
  const render = (s, i) => {
    const art = validIllustration(s.illustration) ? s.illustration : null,
      o = slideSettings(s.settings);
    const attrs = {
      id: `slide-${i + 1}`,
      "data-state": o.state,
      "data-transition": o.transition,
    };
    if (p.theme === "polygraphic")
      attrs["data-background-color"] = i % 2 ? "#f6f6f3" : theme.color;
    if (o.backgroundColor) attrs["data-background-color"] = o.backgroundColor;
    if (o.backgroundGradient)
      attrs["data-background-gradient"] = o.backgroundGradient;
    if (o.backgroundImage) {
      attrs["data-background-image"] = o.backgroundImage;
      if (o.backgroundRepeat) {
        attrs["data-background-repeat"] = "repeat";
        attrs["data-background-size"] = "auto";
      }
    }
    if (o.backgroundVideo) attrs["data-background-video"] = o.backgroundVideo;
    if (o.backgroundIframe) {
      attrs["data-background-iframe"] = o.backgroundIframe;
      attrs["data-background-interactive"] = "";
    }
    if (p.autoAnimate) attrs["data-auto-animate"] = "";
    const attributes = Object.entries(attrs)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${k}="${escape(v)}"`)
      .join(" ");
    const ink =
      p.theme === "polygraphic"
        ? `color:${i % 2 ? "#141414" : theme.ink};`
        : "";
    const body =
      o.format === "text"
        ? s.body
            .split(/\n\s*\n/)
            .map(
              (text, j) =>
                `<p ${o.fragment && p.fragments ? `class="fragment ${p.fragmentEffect}" data-fragment-index="${j}"` : ""}>${escape(text).replace(/\n/g, "<br>")}</p>`,
            )
            .join("")
        : `<div class="authored-content" data-format="${o.format}">${escape(s.body)}</div>`;
    const media = o.mediaURL
      ? o.mediaType === "image"
        ? `<img class="story-media" data-src="${escape(o.mediaURL)}" alt="${escape(s.title)}">`
        : o.mediaType === "iframe"
          ? `<iframe class="story-media" data-src="${escape(o.mediaURL)}" title="${escape(s.title)}" sandbox="allow-scripts allow-presentation" referrerpolicy="no-referrer" allow="fullscreen"></iframe>`
          : `<${o.mediaType} class="story-media" data-src="${escape(o.mediaURL)}" controls preload="none"></${o.mediaType}>`
      : "";
    return `<section ${attributes} class="${art ? "illustrated-slide" : "text-slide"}" style="${ink}--art-filter:${i % 2 || theme.ink !== "#ffffff" ? "none" : "invert(1)"}"><div class="slide-kicker">${escape(translateUI(story.type, story.language || "en"))} / emgrafica</div><div class="slide-layout"><div class="slide-copy ${o.layout === "default" ? "" : o.layout}"><h1 data-id="heading">${escape(s.title)}</h1><div data-id="body">${body}</div>${o.link ? `<a href="${escape(o.link)}">${escape(translateUI("Next slide", story.language || "en"))}</a>` : ""}${media}</div>${art ? `<figure class="slide-figure"><img src="${escape(assetPrefix + art.src)}" alt="${escape(art.alt)}" width="512" height="512"><figcaption>${escape(art.caption || "")}</figcaption></figure>` : ""}</div><aside class="notes">${escape(s.notes || "")}</aside></section>`;
  };
  const groups = [];
  story.slides.forEach((s, i) => {
    if (slideSettings(s.settings).vertical && groups.length)
      groups[groups.length - 1].push(render(s, i));
    else groups.push([render(s, i)]);
  });
  return groups
    .map((g) =>
      g.length > 1
        ? `<section class="vertical-stack">${g.join("")}</section>`
        : g[0],
    )
    .join("");
}
