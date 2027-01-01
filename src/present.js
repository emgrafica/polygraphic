import { connectLive } from "./live-presentation.js";
import {
  language,
  languageOptions,
  initPreferences,
  setLanguage,
  t,
} from "./preferences.js";
import { createDeck, addPresentationTools } from "./deck-runtime.js";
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
    const config = await fetch("/api/config")
      .then((r) => r.json())
      .catch(() => ({ translationReady: false }));
    const selected =
      !params.has("preview") || params.has("lang") ? language() : "en";
    const lang = config.translationReady ? selected : "en";
    if (!embedded) {
      const picker = document.createElement("label");
      picker.className = "presentation-language";
      picker.innerHTML = `Language <select id="presentation-language" aria-label="Presentation language">${languageOptions(lang)}</select>`;
      $("#fullscreen").before(picker);
      $("#presentation-language").disabled = !config.translationReady;
      $("#presentation-language").title = config.translationReady
        ? "Translate presentation with DeepL"
        : "Story translation is not available yet.";
      $("#presentation-language").onchange = (event) => {
        const url = new URL(location.href);
        url.searchParams.set("lang", event.target.value);
        setLanguage(event.target.value, { updateUrl: false });
        location.href = url.href;
      };
      initPreferences();
    }
    let endpoint =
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
    if (params.has("live"))
      endpoint = "/api/live/" + encodeURIComponent(params.get("live"));
    const originalEndpoint = endpoint;
    if (
      !params.has("live") &&
      (lang !== "en" || (config.translationReady && params.has("lang")))
    )
      endpoint +=
        (endpoint.includes("?") ? "&" : "?") +
        "lang=" +
        encodeURIComponent(lang);
    let response;
    try {
      response = await fetch(endpoint);
    } catch {
      if (endpoint === originalEndpoint)
        throw new Error(
          t("Translation is unavailable. Showing the original story."),
        );
    }
    if (!response?.ok && endpoint !== originalEndpoint) {
      response = await fetch(originalEndpoint);
      if (!embedded) {
        const notice = document.createElement("p");
        notice.className = "presentation-translation-status";
        notice.setAttribute("role", "status");
        notice.textContent = t(
          "Translation is unavailable. Showing the original story.",
        );
        document.body.append(notice);
      }
    }
    const payload = await response.json();
    const story = params.has("live") ? payload.story : payload;
    if (!response.ok) throw new Error(payload.error);
    const displayedLanguage = story.language || "en";
    if ($("#presentation-language"))
      $("#presentation-language").value = displayedLanguage;
    if (!embedded && !params.has("preview"))
      $(".present-bar a").href = `/?lang=${language()}`;
    document.title = `${story.title} — POLYGRAPHIC`;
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
    const { deck, settings } = await createDeck(story, { embedded });
    document.querySelector(".slides").lang = displayedLanguage;
    if (!embedded) addPresentationTools(deck, settings);
    if (params.has("live")) {
      if ($("#presentation-language"))
        $("#presentation-language").disabled = true;
      connectLive(deck, { session: params.get("live") });
    }
    if (params.has("host"))
      connectLive(deck, { session: params.get("host"), host: true });
    const labels = {
      ".navigate-right": "Next slide",
      ".navigate-left": "Previous slide",
      ".navigate-up": "Previous slide",
      ".navigate-down": "Next slide",
    };
    for (const [selector, label] of Object.entries(labels))
      $(selector)?.setAttribute("aria-label", t(label));
  } catch (error) {
    $(".reveal").hidden = true;
    $("#presentation-error").innerHTML =
      `<h1>This story is taking a pause.</h1><p>${esc(error.message)}</p><a href="/">Explore the story library</a>`;
  }
}
init();
