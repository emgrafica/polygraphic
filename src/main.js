import {
  FACETS,
  matchesFacets,
  matchesCollection,
  searchText,
  normaliseSearch,
  readFacets,
  writeFacets,
  hasFacets,
  facetLabel,
} from "../shared/library-facets.js";
import { renderFacets, renderFacetChips } from "./faceted-search.js";
import "./faceted-search.css";
import {
  settingsMarkup,
  bindSettings,
  slideSettingsMarkup,
  bindSlideSettings,
} from "./presentation-settings.js";
import "./presentation-settings.css";
import {
  languageControls,
  hasExplicitLanguage,
  languageName,
  initPreferences,
  language,
  languageOptions,
  setLanguage,
  t,
} from "./preferences.js";
import { storySharing, copyStoryLink } from "./story-sharing.js";
import "./style.css";
import { createLibraryGrid, libraryLayout } from "./library-grid.js";
import { TYPES, CATEGORIES } from "./theme.js";
const PREVIEW_ONLY = import.meta.env.VITE_PREVIEW_ONLY === "true";
const HOSTED_TEST = import.meta.env.VITE_HOSTED_TEST === "true";
const $ = (s) => document.querySelector(s);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const icons = {
  search:
    '<svg viewBox="0 0 24 24" fill="none"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none"><rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><rect x="14" y="14" width="6" height="6"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none"><path d="M4 5h16M4 12h16M4 19h16"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="m9 5 11 7-11 7z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14"/></svg>',
};
let state = {
  stories: [],
  user: null,
  billingReady: false,
  testing: false,
  type: "All stories",
  category: "",
  collection: "",
  facets: {},
  search: "",
  sort: "featured",
  view: "grid",
  page: "library",
  expanded: null,
};
let libraryGrid = null;
let originalLibrary = [],
  translationRequest = 0;
const libraryTranslations = new Map();
function contentLanguageStatus(kind = "ready") {
  state.translationStatus = kind;
  const note = $("[data-translation-status]");
  if (!note) return;
  note.hidden = kind === "ready";
  note.lang = language();
  note.textContent =
    kind === "loading"
      ? t("Translating the library…")
      : t("Translation unavailable. Stories shown in {language}.", {
          language: languageName(state.contentLanguage || "en", language()),
        });
  note.setAttribute("role", "status");
  note.setAttribute("aria-live", "polite");
  $("#story-grid")?.setAttribute("aria-busy", String(kind === "loading"));
}
window.addEventListener("polygraphic:language", () => applyLibraryLanguage());
async function applyLibraryLanguage() {
  const request = ++translationRequest,
    lang = language();
  if (state.page === "library" && libraryGrid) {
    libraryGrid.destroy();
    libraryGrid = null;
    $("#story-grid").innerHTML = "";
    renderLibrary(true);
  }
  if (!state.translationReady && lang !== "en") {
    contentLanguageStatus("error");
    return;
  }
  contentLanguageStatus(lang === "en" ? "ready" : "loading");
  try {
    if (lang !== "en" && !libraryTranslations.has(lang)) {
      const pending = api("/api/library?lang=" + lang)
        .then((data) => data.stories)
        .catch((error) => {
          libraryTranslations.delete(lang);
          throw error;
        });
      libraryTranslations.set(lang, pending);
    }
    const stories =
      lang === "en" ? originalLibrary : await libraryTranslations.get(lang);
    if (request !== translationRequest) return;
    state.stories = stories;
    state.contentLanguage = lang;
    if (state.page === "library") {
      libraryGrid?.destroy();
      libraryGrid = null;
      $("#story-grid").innerHTML = "";
      renderLibrary(true);
    }
    contentLanguageStatus("ready");
  } catch (error) {
    if (request === translationRequest) {
      contentLanguageStatus("error");
      toast(error.message);
    }
  }
}
function showTranslation() {
  modal(
    `<div class="modal-eyebrow">POLYGRAPHIC / DEEPL</div><h2>${t("Translate story")}</h2><p>Choose the language for the public library and live presentations. Your original story stays intact.</p><label>${t("Language")}<select id="story-language">${languageOptions()}</select></label>${!state.translationReady ? `<p class="translation-note">${t("Story translation is not available yet. Original story text is shown.")}</p>` : ""}<button id="apply-story-language" class="button primary" ${state.translationReady ? "" : "disabled"}>Translate and view</button>`,
  );
  $("#apply-story-language").onclick = () => {
    setLanguage($("#story-language").value);
    closeModal();
  };
}
let editor = null,
  activeSlide = 0,
  dirty = false,
  modalCleanup = null;
let editVersion = 0;
async function api(path, options = {}) {
  if (PREVIEW_ONLY) {
    if (path === "/api/me") return { user: null };
    if (path === "/api/config") return { billingReady: false };
    if (path === "/api/library") path = "/preview/library.json";
    else
      throw new Error(
        "This preview includes the library and live presentations. Accounts and payments are disabled.",
      );
  }
  const res = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const data = await res.json();
  if (!res.ok) {
    const e = new Error(data.error || "Please try again.");
    e.status = res.status;
    throw e;
  }
  return data;
}
const toast = (message) => {
  $("#toast").textContent = message;
  $("#toast").classList.add("visible");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $("#toast").classList.remove("visible"), 4500);
};
function closeModal() {
  if (dirty && !confirm("Close this story and discard unsaved changes?"))
    return;
  dirty = false;
  $("#modal").close();
  modalCleanup?.();
  modalCleanup = null;
}
function modal(html, wide = false) {
  modalCleanup?.();
  modalCleanup = null;
  const el = $("#modal");
  el.className = wide ? "wide" : "";
  el.innerHTML = `<button class="close-modal icon-button" aria-label="Close dialog">×</button>${html}`;
  el.querySelector(".close-modal").onclick = closeModal;
  if (!el.open) el.showModal();
  el.scrollTop = 0;
}
$("#modal").addEventListener("cancel", (e) => {
  e.preventDefault();
  closeModal();
});
window.addEventListener("beforeunload", (event) => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = "";
  }
});

function header() {
  return `<header class="header"><a class="wordmark" href="/${hasExplicitLanguage() ? "?lang=" + language() : ""}" aria-label="POLYGRAPHIC home"><span>POLYGRAPHIC<small>by emgrafica</small></span></a><nav aria-label="Main navigation"><button data-page="library" class="nav-link ${state.page === "library" ? "active" : ""}">Library</button><button data-action="how" class="nav-link">How it works</button><button data-action="membership" class="nav-link">Membership</button><button data-page="mine" class="nav-link ${state.page === "mine" ? "active" : ""}">My stories</button></nav>${HOSTED_TEST && !state.user?.account ? accountSignInLink("Sign in").replace("button primary", "header-signin") : ""}<button data-action="create" class="button primary">${icons.plus} Create a story</button><button data-action="account" class="account-button" aria-label="${state.user ? "Your account" : "Sign in"}"><svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-3a7 7 0 0 1 14 0v3"/></svg></button></header>${languageControls()}`;
}
function accountSignInLink(label = "Sign in with email") {
  return `<button class="button primary" data-action="account">${label}</button>`;
}
function accountStatus() {
  if (state.user?.account)
    return `<section class="account-sync" aria-label="Account sync"><div><strong>Your stories, on every device.</strong><p>Signed in as ${esc(state.user.email)}. Your saved stories are available wherever you sign in.</p></div><button class="button" data-action="account">Your account</button></section>`;
  return `<section class="account-sync" aria-label="Account sync"><div><strong>Take your stories with you.</strong><p>Sign in to link this browser’s drafts to your account and access them on any device.</p></div>${accountSignInLink()}</section>`;
}
function shell() {
  libraryGrid?.destroy();
  libraryGrid = null;
  $("#app").innerHTML =
    `${header()}<main id="main">${state.page === "library" ? `<section class="hero"><div><div class="eyebrow"><span class="red-rule"></span>A LIBRARY OF POSSIBILITIES</div><h1>Stories worth telling<span class="title-dot">.</span></h1></div><div class="hero-aside"><span class="edition">A new chapter in digital storytelling</span><p>Find your narrative. Make it your own.<br>Turn a presentation into an experience.</p><button class="demo-link" data-action="demo"><span class="play-circle">${icons.play}</span> Take the live demo <span class="small-label">No sign-up needed</span></button></div></section><section aria-label="Story library" class="library"><div class="library-heading"><h2>The story library <span>${state.stories.length.toString().padStart(2, "0")}</span></h2><p>A starting point for your next great story.</p></div><section class="knowledge-intro"><div><h3>Ideas, theories &amp; wisdom</h3><p>Explore ideas that change how you see the world.</p></div><button class="button" id="explore-knowledge">Explore the collection <span>${state.stories.filter((s) => s.sampleKind === "knowledge-story").length}</span></button></section><p class="translation-note" data-translation-status hidden></p><div class="type-filters" aria-label="Story types"></div><div class="tools"><label class="search">${icons.search}<input id="search" type="search" placeholder="Find a story, idea, or keyword…" aria-label="Filter by keyword"></label><div class="select-wrap collection"><select id="collection" aria-label="Filter by collection"><option value="">All collections</option><option value="knowledge">Ideas, theories &amp; wisdom</option><option value="world">World stories</option><option value="showcase">16 presentation examples</option><option value="studio">Studio templates</option></select></div><div class="select-wrap"><select id="category" aria-label="Filter by category"><option value="">All categories</option>${CATEGORIES.map((c) => `<option>${c}</option>`).join("")}</select></div><div class="select-wrap sort"><select id="sort" aria-label="Sort stories"><option value="featured">Featured first</option><option value="az">Title: A–Z</option><option value="short">Shortest first</option></select></div><div class="view-toggle" aria-label="Display style"><button data-view="grid" class="icon-button" aria-label="Grid view">${icons.grid}</button><button data-view="list" class="icon-button" aria-label="List view">${icons.list}</button></div></div><details class="faceted-search"><summary>Explore by subject, thinker and theme</summary><p>Choose several options in one group to broaden your search. Combine groups to refine it.</p><div id="library-facets"></div></details><div id="facet-chips" class="facet-chips" aria-label="Active filters"></div><div class="results-line"><span id="result-count" role="status" aria-live="polite"></span><button id="clear" class="text-button" hidden>Clear filters</button><span class="colour-note"><i></i> Colour coded by story type</span></div><div class="library-grid-shell"><div id="story-grid" class="story-grid"></div></div><div id="library-empty" class="empty" hidden><h3>No stories found.</h3><p>Try a different keyword, story type, or category.</p><button class="button" id="reset-empty">Reset filters</button></div></section><section class="closing"><span class="eyebrow">FROM IDEA TO AUDIENCE</span><h2>Your story.<br>Your stage.</h2><div><p>Build with intention. Present with confidence.<br>Beautiful, interactive stories, ready for the web.</p><button data-action="create" class="button primary">Create your first story</button><span class="small-label">Start with a free draft. Publish with Studio.</span></div></section>` : `<section class="my-stories"><div class="eyebrow">YOUR CREATIVE SPACE</div><div class="page-title"><h1>My stories<span class="title-dot">.</span></h1><button data-action="create" class="button primary">${icons.plus} New story</button></div><p>From a first thought to a finished presentation.</p><div id="my-content"></div></section>`}</main><footer><a class="footer-brand" href="/${hasExplicitLanguage() ? "?lang=" + language() : ""}">POLYGRAPHIC <span>/ emgrafica</span></a><p>A little structure. A lot of possibility.</p><button class="cookie-settings" data-cookie-settings>Cookie settings</button><a href="mailto:studio@emgrafica.com">Let’s talk</a><span>© ${new Date().getFullYear()} emgrafica</span></footer>`;
  $("#app")
    .querySelectorAll("[data-page]")
    .forEach((b) => (b.onclick = () => navigate(b.dataset.page)));
  wireActions($("#app"));
  if (HOSTED_TEST) {
    const note = document.querySelector(".closing .small-label");
    if (note)
      note.textContent =
        "€10 / month · Free during testing. Payments are disabled.";
    const membership = document.querySelector('nav [data-action="membership"]');
    if (membership) membership.textContent = "€10 / month";
    const workspace = document.querySelector(".account-button");
    if (workspace)
      workspace.setAttribute(
        "aria-label",
        state.user?.account ? "Your account" : "Sign in to sync",
      );
    if (state.page === "mine") {
      document.querySelector(".my-stories>p").textContent = state.user?.account
        ? "Saved to your account. Pick up your stories on any browser or device."
        : "Saved online in this browser’s workspace. Sign in to sync your stories across devices.";
      $("#my-content").insertAdjacentHTML("beforebegin", accountStatus());
      wireActions($(".account-sync"));
    }
  }
  if (PREVIEW_ONLY) {
    document
      .querySelectorAll('[data-page="mine"],.account-button')
      .forEach((el) => (el.hidden = true));
    document.querySelectorAll('[data-action="create"]').forEach((el) => {
      el.textContent = "Try the live demo";
    });
    const note = document.querySelector(".closing .small-label");
    if (note)
      note.textContent =
        "Preview the library and presentations. Payments are disabled.";
  }
  if (state.page === "library") {
    $("#explore-knowledge").onclick = () => {
      state.collection = "knowledge";
      state.type = "All stories";
      state.category = "";
      state.search = "";
      state.facets = {};
      $("#collection").value = "knowledge";
      $("#category").value = "";
      $("#search").value = "";
      renderLibrary();
      $(".faceted-search").open = true;
    };
    $("#search").value = state.search;
    $("#category").value = state.category;
    $("#collection").value = state.collection;
    $("#sort").value = state.sort;
    $("#search").oninput = (e) => {
      state.search = e.target.value;
      renderLibrary();
    };
    $("#collection").onchange = (e) => {
      state.collection = e.target.value;
      renderLibrary();
    };
    $("#category").onchange = (e) => {
      state.category = e.target.value;
      renderLibrary();
    };
    $("#sort").onchange = (e) => {
      state.sort = e.target.value;
      renderLibrary();
    };
    $("#clear").onclick = () => {
      state.type = "All stories";
      state.category = "";
      state.collection = "";
      state.search = "";
      state.facets = {};
      $("#search").value = "";
      $("#category").value = "";
      $("#collection").value = "";
      renderLibrary();
    };
    document.querySelectorAll("[data-view]").forEach(
      (b) =>
        (b.onclick = () => {
          state.view = b.dataset.view;
          renderLibrary();
        }),
    );
    renderLibrary(true);
  } else renderMine();
}
function navigate(page) {
  state.page = page;
  const params = new URLSearchParams();
  if (page === "mine") params.set("view", "mine");
  if (hasExplicitLanguage()) params.set("lang", language());
  history.replaceState(null, "", "/" + (params.size ? "?" + params : ""));
  shell();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function storyArtwork(story, index) {
  return story.cover
    ? `<span class="card-art"><img src="${esc(story.cover.src)}" alt="${esc(story.cover.alt)}" width="512" height="512" loading="lazy" decoding="async"></span>`
    : motif(index);
}
function motif(index) {
  return `<span class="motif motif-${index % 6}" aria-hidden="true">${Array.from({ length: 6 }, () => "<i></i>").join("")}</span>`;
}
function renderLibrary(keepExpanded = false) {
  const grid = $("#story-grid");
  grid.lang = state.contentLanguage || "en";
  const translationStatus = $("[data-translation-status]");
  contentLanguageStatus(state.translationStatus || "ready");
  if (!keepExpanded) state.expanded = null;
  const types = ["All stories", ...Object.keys(TYPES)];
  if (!$(".type-filters").children.length)
    $(".type-filters").innerHTML = types
      .map(
        (t) =>
          `<button class="filter ${state.type === t ? "selected" : ""}" data-type="${t}" aria-pressed="${state.type === t}">${t !== "All stories" ? `<i style="background:${TYPES[t].color}"></i>` : ""}${t}<span>${t === "All stories" ? state.stories.length : state.stories.filter((s) => s.type === t).length}</span></button>`,
      )
      .join("");
  document.querySelectorAll("[data-type]").forEach(
    (b) =>
      (b.onclick = () => {
        state.type = b.dataset.type;
        renderLibrary();
      }),
  );
  document.querySelectorAll("[data-type]").forEach((button) => {
    const selected = button.dataset.type === state.type;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  const query = normaliseSearch(state.search).trim();
  const base = state.stories.filter(
    (s) =>
      (state.type === "All stories" || s.type === state.type) &&
      (!state.category || s.category === state.category) &&
      matchesCollection(s, state.collection) &&
      (!query ||
        (
          searchText(s) +
          " " +
          normaliseSearch(t(s.type) + " " + t(s.category))
        ).includes(query)),
  );
  let filtered = base.filter((s) => matchesFacets(s, state.facets));
  const onFacets = (selected) => {
    state.facets = selected;
    renderLibrary();
  };
  renderFacets($("#library-facets"), base, state.facets, onFacets);
  renderFacetChips($("#facet-chips"), state.facets, onFacets);
  filtered.sort(
    state.sort === "az"
      ? (a, b) => a.title.localeCompare(b.title, language())
      : state.sort === "short"
        ? (a, b) => parseInt(a.duration) - parseInt(b.duration)
        : (a, b) => Number(b.featured) - Number(a.featured),
  );
  if (!filtered.some((story) => story.id === state.expanded))
    state.expanded = null;
  $("#result-count").textContent = t(
    query
      ? filtered.length === 1
        ? "{count} story matching “{query}”"
        : "{count} stories matching “{query}”"
      : filtered.length === 1
        ? "{count} story to explore"
        : "{count} stories to explore",
    { count: filtered.length, query: state.search },
  );
  $("#clear").hidden = !(
    state.type !== "All stories" ||
    state.category ||
    state.collection ||
    state.search ||
    hasFacets(state.facets)
  );
  document.querySelectorAll("[data-view]").forEach((b) => {
    b.classList.toggle("selected", b.dataset.view === state.view);
    b.setAttribute("aria-pressed", String(b.dataset.view === state.view));
  });
  $("#story-grid").className =
    `story-grid ${state.view === "list" ? "list-view" : ""}`;
  libraryGrid ||= createLibraryGrid(grid);
  libraryGrid.update(state.stories, filtered, state, (story, open) =>
    open
      ? inlineStory(story, state.stories.indexOf(story), filtered)
      : libraryCard(story),
  );
  $("#library-empty").hidden = filtered.length > 0;
  $("#reset-empty").onclick = () => $("#clear").click();
  grid.onclick = async (event) => {
    const button = event.target.closest("button");
    if (!button || !grid.contains(button)) return;
    if (button.hasAttribute("data-story")) expandStory(button.dataset.story);
    else if (button.hasAttribute("data-inline-close")) expandStory(null);
    else if (button.hasAttribute("data-inline-neighbour"))
      expandStory(button.dataset.inlineNeighbour);
    else if (button.hasAttribute("data-inline-play")) showDemo(state.expanded);
    else if (button.hasAttribute("data-inline-translate")) showTranslation();
    else if (button.hasAttribute("data-inline-use"))
      createStory(state.expanded);
    else if (button.hasAttribute("data-inline-copy")) {
      if (await copyStoryLink(button.dataset.shareUrl)) {
        toast(t("Story link copied."));
      } else {
        modal(
          `<div class="modal-eyebrow">SHARE THIS STORY</div><h2>Copy story link</h2><p>Select and copy this public link.</p><label>Story link<input id="story-share-url" type="url" readonly value="${esc(button.dataset.shareUrl)}"></label>`,
        );
        $("#story-share-url").focus();
        $("#story-share-url").select();
      }
    }
  };
  grid.onkeydown = (event) => {
    if (event.key === "Escape" && state.expanded) {
      event.preventDefault();
      expandStory(null);
    } else if (
      event.target.classList.contains("expanded-story") &&
      ["ArrowLeft", "ArrowRight"].includes(event.key)
    ) {
      event.preventDefault();
      const current = filtered.findIndex(
        (story) => story.id === state.expanded,
      );
      const offset = event.key === "ArrowRight" ? 1 : -1;
      expandStory(
        filtered[(current + offset + filtered.length) % filtered.length].id,
      );
    }
  };
  const params = new URLSearchParams();
  if (hasExplicitLanguage()) params.set("lang", language());
  if (libraryLayout === "b") params.set("layout", "b");
  if (state.type !== "All stories") params.set("type", state.type);
  if (state.category) params.set("category", state.category);
  if (state.collection) params.set("collection", state.collection);
  if (state.search) params.set("q", state.search);
  writeFacets(params, state.facets);
  if (state.expanded) params.set("story", state.expanded);
  history.replaceState(null, "", `/${params.size ? "?" + params : ""}`);
}
function libraryCard(s) {
  const theme = TYPES[s.type],
    index = state.stories.indexOf(s),
    badge =
      s.sampleKind === "knowledge-story"
        ? "Ideas, theories & wisdom"
        : s.sampleKind === "presentation-example"
          ? "Presentation example"
          : s.sampleKind === "world-story"
            ? "World story"
            : s.access === "demo"
              ? "Live demo"
              : "Story template";
  return `<button class="story-card" data-story="${s.id}" aria-expanded="false" style="--card:${theme.color};--ink:${theme.ink};--art-filter:${theme.ink === "#ffffff" ? "invert(1)" : "none"}" aria-label="${esc(t("Explore {title}", { title: s.title }))}"><span class="card-top"><span>${String(index + 1).padStart(2, "0")} / ${esc(t(s.category))}</span><span class="card-badge">${esc(t(badge))}</span></span>${storyArtwork(s, index)}<span class="card-title">${esc(s.title)}</span><span class="card-description">${esc(s.description)}</span><span class="card-bottom"><span>${esc(t(s.type))}</span><span>${esc(t("{count} slides", { count: s.slideCount }))} <span class="divider">/</span> ${esc(s.duration)}</span></span><span class="card-hover">${esc(t("Explore story"))} ${icons.plus}</span></button>`;
}
function knowledgeContext(story) {
  const k = story.knowledge;
  const illustrations = story.illustrations?.length
    ? `<div class="story-scene-strip" aria-label="${t("Story illustrations")}">${story.illustrations
        .slice(1)
        .map(
          (art) =>
            `<img src="${esc(art.src)}" alt="${esc(art.alt)}" width="512" height="512" loading="lazy" decoding="async">`,
        )
        .join("")}</div>`
    : "";
  return `<div class="knowledge-context"><h3>${t("A question to carry forward")}</h3><p>${esc(story.question)}</p><div class="knowledge-meta"><span>${esc(t(facetLabel(k.knowledgeForm)))}</span><span>${esc(t(facetLabel(k.evidenceStatus)))}</span></div><p>${esc(t(k.domain))}${k.thinkers.length ? " · " + esc(k.thinkers.join(", ")) : ""}</p>${illustrations}<h3>${t("Sources & perspective")}</h3><ul>${story.sources.map((source) => `<li><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.title)}</a></li>`).join("")}</ul><p>${t("An original explanation with an invented example. Linked sources retain their own rights.")}</p><p>${t("This is a focused introduction. Follow the sources for assumptions, context and alternative interpretations.")}</p></div>`;
}
function inlineStory(story, index, filtered) {
  const theme = TYPES[story.type],
    position = filtered.findIndex((s) => s.id === story.id),
    prev = filtered[(position - 1 + filtered.length) % filtered.length],
    next = filtered[(position + 1) % filtered.length];
  const context =
    story.sampleKind === "knowledge-story"
      ? knowledgeContext(story)
      : story.question
        ? `<h3>${t("A question to carry forward")}</h3><p>${esc(story.question)}</p><p class="story-context">${esc(story.tradition)} · ${esc(story.geography)}</p><p class="story-source"><a href="${esc(story.source.url)}" target="_blank" rel="noopener noreferrer">${t("Read the source")}</a></p><div class="story-scene-strip" aria-label="${t("Story illustrations")}">${story.illustrations
            .slice(1)
            .map(
              (art) =>
                `<img src="${esc(art.src)}" alt="${esc(art.alt)}" width="512" height="512" loading="lazy">`,
            )
            .join("")}</div>`
        : `<h3>${t("The story structure")}</h3><p>${t("Set the scene. Develop a point of view. Give your audience a clear next step.")}</p>`;
  return `<section class="story-card expanded-story" tabindex="-1" role="region" aria-label="${esc(t("{title} overview", { title: story.title }))}" style="--card:${theme.color};--ink:${theme.ink};--art-filter:${theme.ink === "#ffffff" ? "invert(1)" : "none"}"><div class="inline-story-main"><div class="eyebrow">${String(index + 1).padStart(2, "0")} / ${esc(t(story.type))}</div><div class="inline-story-heading">${storyArtwork(story, index)}<h2>${esc(story.title)}</h2><p>${esc(t(story.category))} · ${esc(t("{count} slides", { count: story.slideCount }))} · ${esc(story.duration)}</p></div></div><div class="inline-summary"><h3>${t("Overview")}</h3><p>${esc(story.description)}</p>${context}<dl><div><dt>${t("Story type")}</dt><dd>${esc(t(story.type))}</dd></div><div><dt>${t("Category")}</dt><dd>${esc(t(story.category))}</dd></div><div><dt>${t("Format")}</dt><dd>${t("Interactive presentation")}</dd></div></dl><p class="inline-note">${t(PREVIEW_ONLY ? "Free to explore. No sign-in. Payments are disabled." : HOSTED_TEST ? "Save your own version and launch it for free during testing." : "Make this story your own, then publish with Studio.")}</p></div><div class="inline-controls"><div class="inline-actions">${PREVIEW_ONLY || HOSTED_TEST || story.access === "demo" ? '<button class="button inline-primary" data-inline-play>Play presentation</button>' : ""}${!PREVIEW_ONLY ? '<button class="button inline-primary" data-inline-use>Use this template</button>' : ""}<button class="button inline-primary" data-inline-translate>Translate story</button></div>${storySharing(story)}<div class="inline-pagination"><button data-inline-neighbour="${prev?.id || ""}" class="inline-control" aria-label="Previous story" ${prev ? "" : "disabled"}>Previous</button><button data-inline-neighbour="${next?.id || ""}" class="inline-control" aria-label="Next story" ${next ? "" : "disabled"}>Next</button><button data-inline-close class="inline-control inline-close" aria-label="Close expanded story">Close <span aria-hidden="true">×</span></button></div></div></section>`;
}
function expandStory(id) {
  const previous = state.expanded;
  state.expanded = id;
  renderLibrary(true);
  const target = id
    ? document.querySelector(".expanded-story")
    : document.querySelector(`[data-story="${previous}"]`);
  target?.focus({ preventScroll: true });
}

function wireActions(root) {
  root.querySelectorAll("[data-action]").forEach(
    (b) =>
      (b.onclick = () =>
        ({
          demo: showDemo,
          create: () => createStory(),
          how: showHow,
          membership: showMembership,
          account: showAccount,
        })[b.dataset.action]?.()),
  );
}
function showDemo(templateId) {
  const story = templateId
    ? state.stories.find((s) => s.id === templateId)
    : null;
  const presentationURL = `/present.html?demo=1&lang=${language()}${story ? `&template=${encodeURIComponent(story.id)}` : ""}`;
  modal(
    `<div class="modal-eyebrow">THE PUBLIC DEMO / POLYGRAPHIC</div><div class="modal-title"><h2 data-no-translate>${story ? esc(story.title) : esc(t("A story, in motion."))}</h2><a class="button" href="${presentationURL}" target="_blank" rel="noopener">Open presentation</a></div><iframe title="Live POLYGRAPHIC presentation demo" src="${presentationURL}&embed=1" allow="fullscreen" class="demo-frame"></iframe><p class="muted">${t(PREVIEW_ONLY ? "This is a read-only preview. Accounts, editing, and payments are disabled." : "Click the slides, then use your arrow keys. Esc opens the overview. Your own story starts with a template.")}</p>${PREVIEW_ONLY ? "" : '<button data-action="create" class="button primary">Make it your own</button>'}`,
    true,
  );
  wireActions($("#modal"));
  if (HOSTED_TEST && story)
    $('#modal [data-action="create"]').onclick = () => createStory(story.id);
}
function storyDetail(id) {
  const s = state.stories.find((s) => s.id === id),
    theme = TYPES[s.type];
  modal(
    `<div class="story-detail"><div class="detail-art" style="--card:${theme.color};--ink:${theme.ink};--art-filter:${theme.ink === "#ffffff" ? "invert(1)" : "none"}"><span class="eyebrow">${esc(s.type)}</span>${storyArtwork(s, state.stories.indexOf(s))}<h2>${esc(s.title)}</h2><span>${s.slideCount} slides / ${s.duration}</span></div><div class="detail-copy"><div class="eyebrow">A STARTING POINT, MADE YOURS</div><h2>Every great story starts somewhere.</h2><p>${esc(s.description)}</p><dl><div><dt>Story type</dt><dd>${esc(s.type)}</dd></div><div><dt>Category</dt><dd>${esc(s.category)}</dd></div><div><dt>Format</dt><dd>Interactive web presentation</dd></div></dl><button id="use-template" class="button primary">Use this template</button>${s.access === "demo" ? '<button data-action="demo" class="button">Play the live demo</button>' : ""}<p class="small-label">${HOSTED_TEST ? "Create, save and present for free during testing." : "Free to draft. Studio membership to publish and download."}</p></div></div>`,
    true,
  );
  $("#use-template").onclick = () => createStory(id);
  if (PREVIEW_ONLY) {
    $("#use-template").textContent = "Play this story";
    $(".detail-copy .small-label").textContent =
      "Read-only preview. Accounts and payments are disabled.";
  }
  wireActions($("#modal"));
}
function showHow() {
  if (HOSTED_TEST) {
    modal(
      '<div class="modal-eyebrow">FROM IDEA TO AUDIENCE</div><h2>Make the story yours.</h2><div class="steps"><article><span>Choose your starting point</span><p>Use a library template or create a blank story.</p></article><article><span>Edit and save</span><p>Add slides, change the text and colour type, and write speaker notes. Save changes to keep your draft online. Sign in with email to access your stories across devices.</p></article><article><span>Launch your presentation</span><p>Launch a full reveal.js presentation, download an independent project, or choose Publish public link to share with others. Everything is free during testing.</p></article></div><button data-action="create" class="button primary">Create a story</button>',
    );
    wireActions($("#modal"));
    return;
  }
  modal(
    `<div class="modal-eyebrow">THE PROCESS</div><h2>From idea to audience.</h2><div class="steps"><article><span>Find a starting point</span><p>Explore the library by story type, subject, or keyword. Choose a structure that fits what you want to say.</p></article><article><span>Make it your own</span><p>Create a free account. Edit your slides, add your voice, and save your work as a private draft.</p></article><article><span>Take the stage</span><p>With Studio membership, publish a shareable web presentation or download an independent reveal.js project.</p></article></div><button data-action="create" class="button primary">Start your story</button>`,
  );
  wireActions($("#modal"));
}
function showMembership() {
  if (HOSTED_TEST) {
    modal(
      '<div class="modal-eyebrow">POLYGRAPHIC MEMBERSHIP</div><h2>Your words. Any audience.</h2><p class="membership-amount">€10 / month</p><p>A simple home for the spoken and written word. Create your story repository, shape your narrative and present it online.</p><p class="muted">Story creation, editing, full presentations and project downloads are free while we test. Stripe is disabled.</p><p>Sign in with email to sync your private stories across browsers and devices. You can also try editing in a browser workspace without signing in. The library and demo remain public.</p><button class="button primary" data-action="create">Create a story</button>',
    );
    wireActions($("#modal"));
    return;
  }
  if (PREVIEW_ONLY) {
    modal(
      '<div class="modal-eyebrow">PREVIEW ACCESS</div><h2>Explore freely.</h2><p class="muted">The story library and live presentations are ready to try. Payments, accounts, and editing are disabled in this preview.</p><button class="button primary" data-action="demo">Play the live demo</button>',
    );
    wireActions($("#modal"));
    return;
  }
  modal(
    `<div class="modal-eyebrow">MEMBERSHIP</div><h2>Your next chapter.</h2><p class="muted">A free space to find your story.<br>A professional stage when you’re ready to share it.</p><div class="plans"><article><span class="eyebrow">EXPLORER</span><h3>Start with an idea.</h3><strong>Free</strong><ul><li>Explore every story template</li><li>Watch the public live demo</li><li>Create and edit private drafts</li><li>Save up to 100 stories</li></ul><button data-action="create" class="button">Create a free draft</button></article><article class="studio-plan"><span class="eyebrow">STUDIO</span><h3>Make it a live story.</h3><strong>${state.billingReady ? "Subscription" : "Opening soon"}</strong><ul><li>Everything in Explorer</li><li>Full-screen presentations</li><li>Publish stories with a shareable link</li><li>Download a reveal.js 5 project</li><li>Speaker notes and PDF print layout</li></ul><button id="subscribe" class="button primary">${state.user?.plan === "studio" ? "Manage subscription" : state.billingReady ? "Continue to secure checkout" : "Enquire about Studio"}</button><span class="small-label">${state.billingReady ? "Price and billing terms are shown at checkout." : "Speak to the studio about membership."}</span></article></div><p class="small-label">Published links remain available while your Studio subscription is active. Downloaded projects remain yours.</p>`,
    true,
  );
  wireActions($("#modal"));
  $("#subscribe").onclick = async () => {
    if (!state.billingReady) {
      window.location.href =
        "mailto:studio@emgrafica.com?subject=Digital%20Stories%20Studio%20membership";
      return;
    }
    if (!state.user) return showAuth("signup", showMembership);
    const btn = $("#subscribe");
    btn.disabled = true;
    try {
      const d = await api(
        state.user.plan === "studio"
          ? "/api/billing/portal"
          : "/api/billing/checkout",
        { method: "POST" },
      );
      window.location.href = d.url;
    } catch (e) {
      toast(e.message);
      btn.disabled = false;
    }
  };
}
function showAuth(
  mode = "login",
  after = () => {
    shell();
  },
  link = false,
) {
  modal(
    `<div class="modal-eyebrow">YOUR STORY STARTS HERE</div><h2>${mode === "signup" ? "A space for your stories." : "Welcome back."}</h2><p class="muted">${mode === "signup" ? "Create a free account to build and save your stories." : "Sign in with email to pick up where you left off. No ChatGPT account needed."}</p><form id="auth-form"><label>Email address<input name="email" type="email" autocomplete="email" placeholder="you@yourstudio.com" required maxlength="254"></label><label>Password<input name="password" type="password" autocomplete="${mode === "signup" ? "new-password" : "current-password"}" placeholder="At least 12 characters" minlength="12" maxlength="128" required></label><p class="form-error" role="alert"></p><button class="button primary" type="submit">${mode === "signup" ? "Create free account" : "Sign in"}</button></form>${mode === "login" && HOSTED_TEST ? '<button type="button" id="forgot-password" class="text-button">Forgot your password?</button>' : ""}<p class="auth-switch">${mode === "signup" ? "Already have an account?" : "New to POLYGRAPHIC?"} <button id="switch-auth" class="text-button">${mode === "signup" ? "Sign in" : "Create an account"}</button></p><p class="small-label">Your email and stories are stored privately for this service. Verification and password-reset links expire and can be used once. Contact studio@emgrafica.com for account support.</p>`,
  );
  if ($("#forgot-password")) $("#forgot-password").onclick = showForgotPassword;
  $("#switch-auth").onclick = () =>
    showAuth(mode === "signup" ? "login" : "signup", after, link);
  $("#auth-form").onsubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget,
      button = form.querySelector("button");
    button.disabled = true;
    try {
      const data = await api(`/api/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify({
          ...Object.fromEntries(new FormData(form)),
          ...(link ? { link: true } : {}),
        }),
      });
      state.user = HOSTED_TEST ? (await api("/api/me")).user : data.user;
      closeModal();
      shell();
      after();
      if (HOSTED_TEST && mode === "signup") {
        showVerificationNotice(data.verificationSent);
        return;
      }
      toast(
        mode === "signup" ? "Your creative space is ready." : "Welcome back.",
      );
    } catch (error) {
      form.querySelector(".form-error").textContent = error.message;
      button.disabled = false;
    }
  };
}
function showVerificationNotice(sent) {
  modal(
    `<div class="modal-eyebrow">YOUR EMAIL</div><h2>${sent ? "Check your inbox." : "Verify your email."}</h2><p>${sent ? "We sent a verification link to your email address. It expires in 24 hours." : "Your account is ready. Request a verification link to confirm your email address."}</p><p>You can keep editing your private drafts while you verify.</p><p class="form-error" role="alert"></p><button id="send-verification" class="button primary">${sent ? "Resend verification email" : "Send verification email"}</button>`,
  );
  $("#send-verification").onclick = resendVerification;
}
async function resendVerification(event) {
  const button = event?.currentTarget;
  if (button) button.disabled = true;
  try {
    await api("/api/auth/resend-verification", { method: "POST" });
    toast("Verification email sent. Check your inbox and spam folder.");
    if (button) button.textContent = "Verification email sent";
  } catch (e) {
    if ($("#modal .form-error"))
      $("#modal .form-error").textContent = e.message;
    else toast(e.message);
    if (button) button.disabled = false;
  }
}
function showForgotPassword(email = "") {
  if (typeof email !== "string") email = "";
  modal(
    `<div class="modal-eyebrow">ACCOUNT RECOVERY</div><h2>Find your way back.</h2><p>Enter your account email. If it is registered, we’ll send a password-reset link valid for 30 minutes.</p><form id="recovery-form"><label>Email address<input name="email" type="email" autocomplete="email" required maxlength="254" value="${esc(email)}"></label><p class="form-error" role="alert"></p><button class="button primary" type="submit">Send reset link</button></form><button id="back-to-signin" class="text-button">Back to sign in</button>`,
  );
  $("#back-to-signin").onclick = () => showAuth("login");
  $("#recovery-form").onsubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget,
      button = form.querySelector("button");
    button.disabled = true;
    try {
      const result = await api("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      modal(
        `<div class="modal-eyebrow">CHECK YOUR INBOX</div><h2>A link back to your stories.</h2><p>${esc(result.message)}</p><p>Check your spam folder too. You can close this window and keep browsing the public library.</p>`,
      );
    } catch (e) {
      form.querySelector(".form-error").textContent = e.message;
      button.disabled = false;
    }
  };
}
function showEmailLink(kind, token) {
  if (kind === "verify") {
    modal(
      `<div class="modal-eyebrow">YOUR EMAIL</div><h2>Confirm your email.</h2><p>Confirm this address for your POLYGRAPHIC account.</p><p class="form-error" role="alert"></p><button id="confirm-email" class="button primary">Verify email address</button>`,
    );
    $("#confirm-email").onclick = async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await api("/api/auth/verify", {
          method: "POST",
          body: JSON.stringify({ token }),
        });
        state.user = (await api("/api/me")).user;
        shell();
        modal(
          `<div class="modal-eyebrow">EMAIL VERIFIED</div><h2>You’re all set.</h2><p>Your email address is verified. Sign in to access your saved stories.</p><button id="verified-signin" class="button primary">Continue</button>`,
        );
        $("#verified-signin").onclick = () =>
          state.user?.account
            ? (closeModal(), navigate("mine"))
            : showAuth("login");
      } catch (e) {
        $("#modal .form-error").textContent = e.message;
        button.disabled = false;
      }
    };
    return;
  }
  modal(
    `<div class="modal-eyebrow">RESET YOUR PASSWORD</div><h2>A fresh start.</h2><form id="reset-password-form"><label>New password<input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><label>Confirm new password<input type="password" name="confirmPassword" autocomplete="new-password" minlength="12" maxlength="128" required></label><p class="form-error" role="alert"></p><button class="button primary" type="submit">Save new password</button></form><p class="small-label">Use 12 to 128 characters. This will sign out all existing sessions.</p><button id="fresh-reset" class="text-button">Request a new reset link</button>`,
  );
  $("#fresh-reset").onclick = () => showForgotPassword();
  $("#reset-password-form").onsubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget,
      button = form.querySelector("button");
    button.disabled = true;
    try {
      await api("/api/auth/reset", {
        method: "POST",
        body: JSON.stringify({
          ...Object.fromEntries(new FormData(form)),
          token,
        }),
      });
      state.user = (await api("/api/me")).user;
      shell();
      showAuth("login");
      toast("Password updated. Sign in with your new password.");
    } catch (e) {
      form.querySelector(".form-error").textContent = e.message;
      button.disabled = false;
    }
  };
}
function showAccount() {
  if (HOSTED_TEST) {
    if (!state.user?.account) return showAuth("login");
    const emailAccount = state.user.provider === "email";
    modal(
      `<div class="modal-eyebrow">YOUR POLYGRAPHIC ACCOUNT</div><h2>Your stories travel with you.</h2><p>${esc(state.user.email)}</p>${emailAccount ? `<p>${state.user.emailVerified ? "Email verified." : "Your email is not verified yet."}</p>${!state.user.emailVerified ? '<button id="resend-verification" class="button">Send verification email</button>' : ""}<button id="request-password-reset" class="text-button">Reset password</button>` : ""}<p>Sign in on another device to access your saved stories. Drafts stay private unless you publish a public link.</p><div class="button-row"><button id="open-workspace" class="button primary">My stories</button>${emailAccount ? "" : '<button id="add-email" class="button">Add email sign-in</button>'}<button id="email-signout" class="button">Sign out</button></div><p class="small-label">All story tools are free during testing. Stripe is disabled.</p>`,
    );
    if ($("#resend-verification"))
      $("#resend-verification").onclick = resendVerification;
    if ($("#request-password-reset"))
      $("#request-password-reset").onclick = () =>
        showForgotPassword(state.user.email);
    $("#open-workspace").onclick = () => {
      closeModal();
      navigate("mine");
    };
    if ($("#add-email"))
      $("#add-email").onclick = () => showAuth("signup", undefined, true);
    $("#email-signout").onclick = async () => {
      try {
        await api("/api/auth/logout", { method: "POST" });
        if (!emailAccount) {
          location.href = "/signout-with-chatgpt?return_to=%2F%3Fview%3Dmine";
          return;
        }
        state.user = (await api("/api/me")).user;
        closeModal();
        shell();
        toast("You’ve signed out.");
      } catch (e) {
        toast(e.message);
      }
    };
    return;
  }
  if (!state.user) return showAuth();
  modal(
    `<div class="modal-eyebrow">YOUR ACCOUNT</div><h2>${state.user.plan === "studio" ? "Studio member." : "Room to create."}</h2><p>${esc(state.user.email)}</p><p class="muted">${state.user.plan === "studio" ? "Your stories are ready for their audience." : "You’re on Explorer. Build freely, then join Studio to publish."}</p><div class="button-row"><button data-action="membership" class="button primary">${state.user.plan === "studio" ? "Manage membership" : "Explore Studio"}</button><button id="account-stories" class="button">My stories</button><button id="signout" class="button">Sign out</button></div>`,
  );
  wireActions($("#modal"));
  $("#account-stories").onclick = () => {
    closeModal();
    navigate("mine");
  };
  $("#signout").onclick = async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
      state.user = null;
      closeModal();
      shell();
      toast("You’ve signed out.");
    } catch (e) {
      toast(e.message);
    }
  };
}
async function createStory(templateId) {
  if (PREVIEW_ONLY) return showDemo(templateId);
  if (!state.user) return showAuth("signup", () => createStory(templateId));
  if (!templateId) {
    modal(
      `<div class="modal-eyebrow">A BLANK PAGE. A NEW POSSIBILITY.</div><h2>What’s your story?</h2><form id="new-story"><label>Story title<input name="title" placeholder="Give your idea a name" maxlength="120" required></label><label>Story type<select name="type">${Object.keys(
        TYPES,
      )
        .map((t) => `<option>${t}</option>`)
        .join(
          "",
        )}</select></label><label>Category<select name="category">${CATEGORIES.map((c) => `<option>${c}</option>`).join("")}</select></label><label>A short description<textarea name="description" placeholder="What will your audience discover?" required maxlength="500"></textarea></label><p class="form-error" role="alert"></p><button class="button primary">Create story</button></form>`,
    );
    $("#new-story").onsubmit = async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      form.querySelector("button").disabled = true;
      try {
        const input = {
          ...Object.fromEntries(new FormData(form)),
          slides: [
            {
              title: form.elements.title.value,
              body: "Set the scene. Why does this story matter?",
              notes: "",
            },
            {
              title: "A new possibility.",
              body: "Make your central idea clear.",
              notes: "",
            },
          ],
        };
        const story = await api("/api/stories", {
          method: "POST",
          body: JSON.stringify(input),
        });
        openPresentationBuilder(story);
      } catch (error) {
        form.querySelector(".form-error").textContent = error.message;
        form.querySelector("button").disabled = false;
      }
    };
    return;
  }
  try {
    const story = await api("/api/stories", {
      method: "POST",
      body: JSON.stringify({
        templateId,
        lang: state.translationReady ? language() : "en",
      }),
    });
    openPresentationBuilder(story);
  } catch (e) {
    toast(e.message);
  }
}
async function renderMine() {
  const container = $("#my-content");
  if (!state.user) {
    container.innerHTML = `<div class="empty"><h2>A home for your ideas.</h2><p>Sign in to build, edit, and share your digital stories.</p><button class="button primary" id="mine-signin">Sign in</button></div>`;
    $("#mine-signin").onclick = () => showAuth("login", renderMine);
    return;
  }
  container.innerHTML = '<p class="muted">Opening your library…</p>';
  try {
    const data = await api("/api/stories");
    if (!data.stories.length) {
      container.innerHTML = `<div class="empty"><h2>Your first story is waiting.</h2><p>Start from a template or give a new idea a blank page.</p><button data-action="create" class="button primary">Create a story</button></div>`;
      wireActions(container);
      return;
    }
    container.innerHTML = data.stories
      .map(
        (s) =>
          `<article class="draft-row"><span class="draft-swatch" style="background:${TYPES[s.type].color}"></span><div><h3>${esc(s.title)}</h3><p>${esc(s.type)} · ${s.slides.length} slides · ${s.published ? "Published" : "Private draft"}</p></div>${HOSTED_TEST ? `<a class="button" href="/present.html?preview=${s.id}" target="_blank" rel="noopener">Launch</a>` : ""}<button class="button edit-draft" data-id="${s.id}">Edit story</button><button class="text-button delete-draft" data-id="${s.id}" aria-label="Delete ${esc(s.title)}">Delete</button></article>`,
      )
      .join("");
    container.querySelectorAll(".edit-draft").forEach(
      (b) =>
        (b.onclick = async () => {
          try {
            openEditor(await api(`/api/stories/${b.dataset.id}`));
          } catch (e) {
            toast(e.message);
          }
        }),
    );
    container.querySelectorAll(".delete-draft").forEach(
      (b) =>
        (b.onclick = async () => {
          if (
            !confirm("Delete this story? Its published link will stop working.")
          )
            return;
          try {
            await api(`/api/stories/${b.dataset.id}`, { method: "DELETE" });
            renderMine();
          } catch (e) {
            toast(e.message);
          }
        }),
    );
  } catch (e) {
    container.innerHTML = `<p role="alert">${esc(e.message)}</p>`;
  }
}
function openPresentationBuilder(story) {
  let value = story.presentation,
    step = 2;
  const draw = () => {
    modal(
      `<div class="builder-wizard"><div class="eyebrow">CREATE A POLYGRAPHIC</div><nav class="wizard-steps" aria-label="Creation progress"><span>1 · Story ✓</span><span ${step === 2 ? 'aria-current="step"' : ""}>2 · Presentation ${step === 3 ? "✓" : ""}</span><span ${step === 3 ? 'aria-current="step"' : ""}>3 · Review</span></nav><h2>${step === 2 ? "Set your stage." : "Ready to make it yours."}</h2>${step === 2 ? '<div id="wizard-settings">' + settingsMarkup(value) + "</div>" : `<p><strong>${esc(story.title)}</strong></p><p>Your presentation settings are ready. Next, write your slides, add speaker notes and launch a private preview. You can edit every setting later.</p><p>Visual theme: ${esc(value?.theme || "polygraphic")} · Transition: ${esc(value?.transition || "slide")}</p>`}<p class="form-error" role="alert"></p><div class="button-row"><button id="wizard-back" class="button">${step === 2 ? "Use recommended settings" : "Back to settings"}</button><button id="wizard-next" class="button primary">${step === 2 ? "Review setup" : "Start writing"}</button></div></div>`,
      true,
    );
    if (step === 2)
      bindSettings($("#wizard-settings"), value, (v) => (value = v));
    $("#wizard-back").onclick = () => {
      if (step === 2) {
        openEditor(story);
        return;
      }
      step = 2;
      draw();
    };
    $("#wizard-next").onclick = async () => {
      if (step === 2) {
        step = 3;
        draw();
        return;
      }
      $("#wizard-next").disabled = true;
      try {
        const saved = await api(`/api/stories/${story.id}`, {
          method: "PUT",
          body: JSON.stringify({ ...story, presentation: value }),
        });
        openEditor(saved);
      } catch (e) {
        $(".builder-wizard .form-error").textContent = e.message;
        $("#wizard-next").disabled = false;
      }
    };
  };
  draw();
}
function openEditor(story) {
  editor = structuredClone(story);
  activeSlide = 0;
  dirty = false;
  editVersion = 0;
  drawEditor();
}
function drawEditor() {
  modal(
    `<div class="editor-header"><div><div class="eyebrow">${editor.published ? "PUBLISHED STORY" : "PRIVATE DRAFT"}</div><h2>${esc(editor.title)}</h2></div><button id="save-story" class="button primary">Save changes</button></div><div class="editor-meta"><label>Title<input id="edit-title" value="${esc(editor.title)}" maxlength="120" required></label><label>Type<select id="edit-type">${Object.keys(
      TYPES,
    )
      .map(
        (t) => `<option ${t === editor.type ? "selected" : ""}>${t}</option>`,
      )
      .join(
        "",
      )}</select></label><label>Category<select id="edit-category">${CATEGORIES.map((c) => `<option ${c === editor.category ? "selected" : ""}>${c}</option>`).join("")}</select></label><label class="description-field">Description<textarea id="edit-description" maxlength="500">${esc(editor.description)}</textarea></label></div><div class="editor-body"><aside class="slide-list" aria-label="Slides"></aside><div class="slide-editor"></div></div><div class="editor-footer"><p id="save-status" role="status">Changes are saved only when you choose Save.</p><div class="button-row"><button id="preview-story" class="button">Preview draft</button><button id="publish-story" class="button primary">Publish story</button><button id="download-story" class="button">Download project</button></div></div><p class="form-error" id="editor-error" role="alert"></p>`,
    true,
  );
  const settingsPanel = document.createElement("details");
  settingsPanel.id = "story-presentation-settings";
  settingsPanel.className = "story-presentation-settings";
  settingsPanel.innerHTML =
    '<summary>Presentation settings · Studio</summary><div id="editor-presentation-settings">' +
    settingsMarkup(editor.presentation) +
    "</div>";
  $(".editor-meta").after(settingsPanel);
  bindSettings(
    $("#editor-presentation-settings"),
    editor.presentation,
    (value) => {
      editor.presentation = value;
      markDirty();
    },
  );
  const translationTools = document.createElement("section");
  translationTools.className = "draft-translation";
  translationTools.innerHTML = `<h3>${t("Translate story")}</h3><div class="translation-tools"><label>${t("Language")} <select id="draft-language">${languageOptions()}</select></label><button id="translate-draft" class="button" ${state.translationReady ? "" : "disabled"}>Translate draft</button></div><p class="small-label">${state.translationReady ? "Text and speaker notes are sent to DeepL when you choose Translate draft. Review the translation before saving. Your saved version stays unchanged until you save." : t("Story translation is not available yet. Original story text is shown.")}</p><p id="translation-error" role="status"></p>`;
  $(".editor-meta").after(translationTools);
  $("#translate-draft").onclick = async () => {
    const button = $("#translate-draft"),
      before = editVersion,
      storyId = editor.id;
    button.disabled = true;
    $("#translation-error").textContent = "Translating…";
    try {
      const translated = await api(`/api/stories/${storyId}/translate`, {
        method: "POST",
        body: JSON.stringify({
          target: $("#draft-language").value,
          content: editor,
        }),
      });
      if (!$("#translate-draft") || editor.id !== storyId) return;
      if (editVersion !== before)
        throw new Error(
          "You edited the story during translation. Your edits are safe. Translate again when ready.",
        );
      editor = { ...editor, ...translated, revision: editor.revision };
      markDirty();
      drawEditor();
      toast("Translation ready to review. Save changes to keep it.");
    } catch (error) {
      if ($("#translation-error"))
        $("#translation-error").textContent = error.message;
    } finally {
      if (button.isConnected) button.disabled = !state.translationReady;
    }
  };
  const updateMeta = () => {
    editor.title = $("#edit-title").value;
    editor.type = $("#edit-type").value;
    editor.category = $("#edit-category").value;
    editor.description = $("#edit-description").value;
    markDirty();
    renderSlideEditor();
  };
  ["#edit-title", "#edit-type", "#edit-category", "#edit-description"].forEach(
    (sel) => ($(sel).oninput = updateMeta),
  );
  $("#save-story").onclick = () => saveEditor();
  if (HOSTED_TEST) {
    const launch = document.createElement("button");
    launch.className = "button primary";
    launch.id = "launch-story";
    launch.textContent = "Launch presentation";
    $(".editor-footer .button-row").prepend(launch);
    launch.onclick = async () => {
      if (await saveEditor())
        location.href = `/present.html?preview=${editor.id}`;
    };
    $("#publish-story").textContent = "Publish public link";
  }
  if (HOSTED_TEST) {
    const live = document.createElement("button");
    live.id = "start-live";
    live.className = "button";
    live.textContent = "Start audience session";
    $(".editor-footer .button-row").append(live);
    live.onclick = () => {
      const dialog = document.createElement("dialog");
      dialog.className = "live-confirm";
      dialog.innerHTML =
        '<h2>Present together.</h2><p>Anyone with the audience link can view this story and follow your slides for 24 hours. Speaker notes stay private. Stripe is disabled during testing.</p><div class="button-row"><button class="button" data-cancel>Cancel</button><button class="button primary" data-start>Start session</button></div><p role="alert"></p>';
      document.body.append(dialog);
      dialog.showModal();
      dialog.querySelector("[data-cancel]").onclick = () => dialog.remove();
      dialog.querySelector("[data-start]").onclick = async () => {
        try {
          if (!(await saveEditor())) return;
          const session = await api(`/api/stories/${editor.id}/live`, {
            method: "POST",
          });
          dialog.innerHTML =
            '<h2>Your audience link.</h2><label>Share this link<input readonly id="audience-url"></label><p>This link expires in 24 hours. Keep the presenter window open to lead.</p><div class="button-row"><a class="button primary" id="lead-session" target="_blank" rel="noopener">Open presenter</a><button class="button" data-stop>Stop session</button><button class="button" data-close>Close</button></div>';
          dialog.querySelector("#audience-url").value =
            location.origin + "/present.html?live=" + session.id;
          dialog.querySelector("#lead-session").href =
            "/present.html?preview=" + editor.id + "&host=" + session.id;
          dialog.querySelector("[data-stop]").onclick = async () => {
            try {
              await api("/api/live/" + session.id, { method: "DELETE" });
              dialog.remove();
              toast("Audience session stopped.");
            } catch (e) {
              toast(e.message);
            }
          };
          dialog.querySelector("[data-close]").onclick = () => dialog.remove();
        } catch (e) {
          dialog.querySelector('[role="alert"]').textContent = e.message;
        }
      };
    };
  }
  $("#preview-story").onclick = async () => {
    if (await saveEditor()) {
      modalCleanup = null;
      modal(
        `<div class="modal-eyebrow">PRIVATE DRAFT PREVIEW</div><h2>${esc(editor.title)}</h2><iframe class="demo-frame" title="Your draft preview" src="/present.html?preview=${editor.id}&embed=1" allow="fullscreen"></iframe><p class="muted">${HOSTED_TEST ? "Your full presentation is ready to preview. It stays private unless you publish a public link." : "This private preview shows the first two slides on Explorer. Studio membership unlocks full presentations, publishing and project downloads."}</p><button id="return-editor" class="button primary">Back to editing</button>`,
        true,
      );
      $("#return-editor").onclick = () => drawEditor();
    }
  };
  const requirePaid = () => {
    if (state.testing || state.user.plan === "studio") return true;
    if (dirty) {
      toast("Save your changes before exploring membership.");
      return false;
    }
    showMembership();
    return false;
  };
  $("#publish-story").onclick = async () => {
    if (!requirePaid()) return;
    if (!(await saveEditor())) return;
    try {
      const data = await api(`/api/stories/${editor.id}/publish`, {
        method: "POST",
      });
      editor.published = true;
      modal(
        `<div class="modal-eyebrow">READY FOR YOUR AUDIENCE</div><h2>Your story is live.</h2><p>Share this link or launch your presentation.</p><label>Presentation link<input id="share-url" readonly value="${esc(data.url)}"></label><div class="button-row"><button id="copy-link" class="button">Copy link</button><a class="button primary" href="${esc(data.url)}" target="_blank" rel="noopener">Launch presentation</a><button id="edit-again" class="button">Keep editing</button></div>`,
      );
      $("#copy-link").onclick = async () => {
        try {
          await navigator.clipboard.writeText(data.url);
          toast("Link copied.");
        } catch {
          $("#share-url").select();
          toast("Select and copy your presentation link.");
        }
      };
      $("#edit-again").onclick = drawEditor;
    } catch (e) {
      toast(e.message);
    }
  };
  $("#download-story").onclick = async () => {
    if (!requirePaid()) return;
    if (!(await saveEditor())) return;
    try {
      const res = await fetch(`/api/stories/${editor.id}/download`);
      if (!res.ok) throw new Error((await res.json()).error);
      const url = URL.createObjectURL(await res.blob()),
        a = document.createElement("a");
      a.href = url;
      a.download = "digital-story.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      toast(e.message);
    }
  };
  renderSlideList();
  renderSlideEditor();
}
function markDirty() {
  dirty = true;
  editVersion++;
  if ($("#save-status"))
    $("#save-status").textContent = "You have unsaved changes.";
}
function renderSlideList() {
  const list = $(".slide-list");
  list.innerHTML =
    editor.slides
      .map(
        (s, i) =>
          `<button class="slide-item ${i === activeSlide ? "selected" : ""}" data-slide="${i}" aria-current="${i === activeSlide ? "step" : "false"}"><span>${String(i + 1).padStart(2, "0")}</span>${esc(s.title)}</button>`,
      )
      .join("") + '<button id="add-slide" class="button">+ Add slide</button>';
  list.querySelectorAll("[data-slide]").forEach(
    (b) =>
      (b.onclick = () => {
        activeSlide = Number(b.dataset.slide);
        renderSlideList();
        renderSlideEditor();
      }),
  );
  $("#add-slide").disabled = editor.slides.length >= 40;
  $("#add-slide").onclick = () => {
    editor.slides.push({
      title: "A new chapter.",
      body: "Your next idea goes here.",
      notes: "",
    });
    activeSlide = editor.slides.length - 1;
    markDirty();
    renderSlideList();
    renderSlideEditor();
  };
}
function renderSlideEditor() {
  const s = editor.slides[activeSlide],
    theme = TYPES[editor.type];
  $(".slide-editor").innerHTML =
    `<div class="slide-preview" style="background:${activeSlide % 2 ? "#f6f6f3" : theme.color};color:${activeSlide % 2 ? "#141414" : theme.ink};--art-filter:${activeSlide % 2 || theme.ink !== "#ffffff" ? "none" : "invert(1)"}"><span>${esc(editor.type)} / emgrafica</span>${s.illustration ? `<img class="editor-illustration" src="${esc(s.illustration.src)}" alt="${esc(s.illustration.alt)}" width="512" height="512">` : ""}<h3>${esc(s.title)}</h3><p>${esc(s.body)}</p></div>${s.illustration ? '<button id="remove-illustration" class="text-button">Remove illustration from this slide</button>' : ""}<label>Slide heading<input id="slide-title" value="${esc(s.title)}" maxlength="180" required></label><label>Slide text<textarea id="slide-body" maxlength="3000">${esc(s.body)}</textarea></label><label>Speaker notes<textarea id="slide-notes" maxlength="5000" placeholder="Only you see these in speaker view.">${esc(s.notes)}</textarea></label><div class="button-row"><button id="move-up" class="button" ${activeSlide === 0 ? "disabled" : ""}>Move earlier</button><button id="move-down" class="button" ${activeSlide === editor.slides.length - 1 ? "disabled" : ""}>Move later</button><button id="remove-slide" class="text-button" ${editor.slides.length <= 2 ? "disabled" : ""}>Remove slide</button></div>`;
  const advanced = document.createElement("div");
  advanced.className = "slide-settings-panel";
  advanced.innerHTML = slideSettingsMarkup(s.settings);
  $(".slide-editor").append(advanced);
  bindSlideSettings(advanced, s.settings, (value) => {
    s.settings = value;
    markDirty();
  });
  const imported = document.createElement("label");
  imported.textContent = "Import slide text (Markdown / HTML / plain text)";
  const file = document.createElement("input");
  file.type = "file";
  file.accept = ".md,.markdown,.html,.txt";
  imported.append(file);
  advanced.append(imported);
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    if (f.size > 12000) {
      toast("Choose a text file below 12 KB.");
      return;
    }
    const text = await f.text();
    if (text.length > 3000) {
      toast("Keep slide content below 3,000 characters.");
      return;
    }
    s.body = text;
    s.settings = {
      ...s.settings,
      format: /\.html$/i.test(f.name)
        ? "html"
        : /\.md$|\.markdown$/i.test(f.name)
          ? "markdown"
          : "text",
    };
    markDirty();
    renderSlideEditor();
  };
  for (const [id, key] of [
    ["slide-title", "title"],
    ["slide-body", "body"],
    ["slide-notes", "notes"],
  ])
    $("#" + id).oninput = (e) => {
      s[key] = e.target.value;
      markDirty();
      const preview = $(".slide-preview");
      preview.querySelector("h3").textContent = s.title;
      preview.querySelector("p").textContent = s.body;
      renderSlideList();
    };
  if ($("#remove-illustration"))
    $("#remove-illustration").onclick = () => {
      delete s.illustration;
      markDirty();
      renderSlideEditor();
    };
  const move = (delta) => {
    const target = activeSlide + delta;
    [editor.slides[activeSlide], editor.slides[target]] = [
      editor.slides[target],
      editor.slides[activeSlide],
    ];
    activeSlide = target;
    markDirty();
    renderSlideList();
    renderSlideEditor();
  };
  $("#move-up").onclick = () => move(-1);
  $("#move-down").onclick = () => move(1);
  $("#remove-slide").onclick = () => {
    editor.slides.splice(activeSlide, 1);
    activeSlide = Math.min(activeSlide, editor.slides.length - 1);
    markDirty();
    renderSlideList();
    renderSlideEditor();
  };
}
async function saveEditor() {
  const button = $("#save-story");
  if (button) button.disabled = true;
  const generation = editVersion;
  const snapshot = structuredClone(editor);
  try {
    const saved = await api(`/api/stories/${snapshot.id}`, {
      method: "PUT",
      body: JSON.stringify(snapshot),
    });
    if (generation !== editVersion) {
      editor.revision = saved.revision;
      editor.published = saved.published;
      if ($("#save-status"))
        $("#save-status").textContent =
          "Earlier changes saved. You have newer unsaved edits.";
      return false;
    }
    editor = saved;
    dirty = false;
    if ($(".slide-editor")) {
      renderSlideList();
      renderSlideEditor();
    }
    if ($("#save-status")) $("#save-status").textContent = "All changes saved.";
    if ($("#editor-error")) $("#editor-error").textContent = "";
    if (state.page === "mine") renderMine();
    return true;
  } catch (e) {
    if ($("#editor-error")) $("#editor-error").textContent = e.message;
    else toast(e.message);
    return false;
  } finally {
    if (button) button.disabled = false;
  }
}

async function init() {
  const authLink = new URLSearchParams(location.hash.slice(1));
  const authKind = authLink.has("verify")
    ? "verify"
    : authLink.has("reset")
      ? "reset"
      : null;
  const authToken = authKind ? authLink.get(authKind) : null;
  if (authKind)
    history.replaceState(null, "", location.pathname + location.search);
  try {
    const [library, account, config] = await Promise.all([
      api("/api/library"),
      api("/api/me"),
      api("/api/config"),
    ]);
    const params = new URLSearchParams(location.search);
    originalLibrary = library.stories;
    state = {
      ...state,
      stories: library.stories,
      user: account.user,
      billingReady: config.billingReady,
      testing: config.testing === true,
      emailReady: config.emailReady === true,
      translationReady: config.translationReady === true,
      contentLanguage: "en",
      type: TYPES[params.get("type")] ? params.get("type") : "All stories",
      category: CATEGORIES.includes(params.get("category"))
        ? params.get("category")
        : "",
      collection: ["knowledge", "world", "showcase", "studio"].includes(
        params.get("collection"),
      )
        ? params.get("collection")
        : "",
      facets: readFacets(params),
      search: params.get("q") || "",
      page: !PREVIEW_ONLY && params.get("view") === "mine" ? "mine" : "library",
      expanded: library.stories.some(
        (story) => story.id === params.get("story"),
      )
        ? params.get("story")
        : null,
    };
    shell();
    initPreferences();
    if (language() !== "en") void applyLibraryLanguage();
    if (state.page === "library" && state.expanded) {
      requestAnimationFrame(() => {
        if ($("#modal").open) return;
        const selected = document.querySelector(".expanded-story");
        selected?.focus({ preventScroll: true });
        selected?.scrollIntoView({ block: "start" });
      });
    }
    if (HOSTED_TEST && authKind) showEmailLink(authKind, authToken);
    if (HOSTED_TEST && account.linkedDrafts > 0)
      toast(
        `${account.linkedDrafts} ${account.linkedDrafts === 1 ? "draft linked" : "drafts linked"} to your account. Your stories now work across devices.`,
      );
    if (HOSTED_TEST && params.has("edit")) {
      try {
        openEditor(
          await api(`/api/stories/${encodeURIComponent(params.get("edit"))}`),
        );
      } catch (e) {
        toast(e.message);
      }
    }
    if (params.get("checkout") === "success") {
      toast(
        "Checking your membership. Access updates after payment confirmation.",
      );
      let attempts = 0;
      const timer = setInterval(async () => {
        try {
          state.user = (await api("/api/me")).user;
          if (state.user?.plan === "studio") {
            clearInterval(timer);
            toast("Studio is ready. Your next chapter starts here.");
            shell();
          } else if (++attempts >= 15) clearInterval(timer);
        } catch {
          clearInterval(timer);
        }
      }, 2000);
    }
    if (params.get("checkout") === "cancelled")
      toast("Checkout cancelled. Your drafts are still here.");
  } catch (e) {
    $("#app").innerHTML =
      `<main class="startup-error"><h1>Let’s try that again.</h1><p>${esc(e.message)}</p><button class="button primary" id="retry">Reload library</button></main>`;
    $("#retry").onclick = init;
  }
}
// Email apps may reuse an existing tab, changing only its URL fragment.
window.addEventListener("hashchange", () => {
  if (HOSTED_TEST && /^#(?:verify|reset)=/.test(location.hash)) init();
});
init();
