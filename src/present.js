import Reveal from "reveal.js";
import Notes from "reveal.js/plugin/notes/notes.esm.js";
import "reveal.js/dist/reveal.css";
import "./deck.css";
import { TYPES } from "./theme.js";
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const params = new URLSearchParams(location.search),
  embedded = params.has("embed");
if (embedded) document.body.classList.add("embedded");
function $(s) {
  return document.querySelector(s);
}
$("#fullscreen").onclick = () => document.documentElement.requestFullscreen?.();
async function init() {
  try {
    const endpoint =
      import.meta.env.VITE_PREVIEW_ONLY === "true"
        ? params.has("template")
          ? `/preview/templates/${encodeURIComponent(params.get("template"))}.json`
          : "/preview/demo.json"
        : params.has("share")
          ? `/api/public/${encodeURIComponent(params.get("share"))}`
          : params.has("preview")
            ? `/api/preview/${encodeURIComponent(params.get("preview"))}`
            : import.meta.env.VITE_HOSTED_TEST === "true" &&
                params.has("template")
              ? `/api/demo?template=${encodeURIComponent(params.get("template"))}`
              : "/api/demo";
    const response = await fetch(endpoint),
      story = await response.json();
    if (!response.ok) throw new Error(story.error);
    document.title = `${story.title} — Digital Stories`;
    $("#deck-name").textContent = story.title;
    if (import.meta.env.VITE_HOSTED_TEST === "true" && params.has("preview")) {
      const back = $(".present-bar a");
      back.textContent = "Back to editing";
      back.href = `/?view=mine&edit=${encodeURIComponent(params.get("preview"))}`;
    }
    if (story.previewLimited) {
      $("#deck-name").textContent += " · First two slides";
      $("#fullscreen").hidden = true;
    }
    const theme = TYPES[story.type];
    $(".slides").innerHTML = story.slides
      .map(
        (s, i) =>
          `<section data-background-color="${i % 2 ? "#f6f6f3" : theme.color}" style="color:${i % 2 ? "#141414" : theme.ink}"><div class="slide-kicker">${esc(story.type)} / emgrafica</div><h1>${esc(s.title)}</h1><p>${esc(s.body).replace(/\n/g, "<br>")}</p><aside class="notes">${esc(s.notes)}</aside></section>`,
      )
      .join("");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const deck = new Reveal($(".reveal"), {
      embedded: true,
      hash: !embedded,
      keyboardCondition: embedded ? "focused" : null,
      slideNumber: "c/t",
      transition: reduced ? "none" : "slide",
      width: 1280,
      height: 720,
      margin: 0.08,
      plugins: [Notes],
      controls: true,
      progress: true,
      center: false,
      help: true,
    });
    await deck.initialize();
  } catch (error) {
    $(".reveal").hidden = true;
    $("#presentation-error").innerHTML =
      `<h1>This story is taking a pause.</h1><p>${esc(error.message)}</p><a href="/">Explore the story library</a>`;
  }
}
init();
