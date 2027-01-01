import { slideMarkup, escape } from "./story.js";
export function standaloneHTML(story, template) {
  if (!template)
    throw new Error("The presentation export build is unavailable.");
  return template
    .replace(
      '<div class="slides"></div>',
      () =>
        '<div class="slides">' +
        slideMarkup(story, { assetPrefix: "." }) +
        "</div>",
    )
    .replace(
      "<title>POLYGRAPHIC presentation</title>",
      () => "<title>" + escape(story.title) + "</title>",
    )
    .replace(
      /<script type="application\/json" id="story-data">[\s\S]*?<\/script>/,
      () =>
        `<script type="application/json" id="story-data">${JSON.stringify(story).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026")}</script>`,
    )
    .replaceAll('"/assets/', '"./assets/')
    .replace('<html lang="en">', `<html lang="${story.language || "en"}">`);
}
