import { knowledgeArtAlts } from "../src/knowledge-art-locales.js";
const captions = {
  fr: "Illustration originale à la plume et à l’encre · emgrafica",
  de: "Originalillustration mit Feder und Tusche · emgrafica",
  es: "Ilustración original a pluma y tinta · emgrafica",
  pt: "Ilustração original a pena e tinta · emgrafica",
  it: "Illustrazione originale a penna e inchiostro · emgrafica",
};
export function localizeKnowledgeArtwork(content, language) {
  const art = (item) => {
    const alt = item && knowledgeArtAlts[item.src]?.[language];
    if (alt) item.alt = alt;
    if (item?.caption && captions[language])
      item.caption = item.caption.replace(
        "Original pen-and-ink illustration · emgrafica",
        captions[language],
      );
  };
  for (const story of Array.isArray(content) ? content : [content]) {
    if (story.sampleKind !== "knowledge-story") continue;
    art(story.cover);
    story.illustrations?.forEach(art);
    story.slides?.forEach((slide) => art(slide.illustration));
  }
  return content;
}
