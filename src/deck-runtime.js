import Reveal from "reveal.js";
import Notes from "reveal.js/plugin/notes/notes.esm.js";
import Zoom from "reveal.js/plugin/zoom/zoom.esm.js";
import Search from "reveal.js/plugin/search/search.esm.js";
import Markdown from "reveal.js/plugin/markdown/markdown.esm.js";
import Highlight from "reveal.js/plugin/highlight/highlight.esm.js";
import { KaTeX } from "reveal.js/plugin/math/katex.js";
import { translateUI } from "../shared/language.js";
import DOMPurify from "dompurify";
import "reveal.js/dist/reveal.css";
import "reveal.js/plugin/highlight/monokai.css";
import "./deck.css";
import { slideMarkup } from "../shared/story.js";
import { presentationSettings, revealOptions } from "../shared/presentation.js";
const themes = import.meta.glob("/node_modules/reveal.js/dist/theme/*.css", {
  query: "?raw",
  import: "default",
  eager: true,
});
export async function createDeck(
  story,
  { embedded = false, standalone = false } = {},
) {
  const p = presentationSettings(story.presentation),
    reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.body.dataset.theme = p.theme;
  document.documentElement.style.setProperty("--poly-font", p.font);
  document.documentElement.style.setProperty("--poly-accent", p.accent);
  if (p.theme !== "polygraphic") {
    const style = document.createElement("style");
    // Use POLYGRAPHIC's selected system font; themes must never call Google Fonts.
    style.textContent =
      themes[`/node_modules/reveal.js/dist/theme/${p.theme}.css`].replace(
        /@import[^;]+;/g,
        "",
      ) +
      "\n:root{--r-heading-font:var(--poly-font);--r-main-font:var(--poly-font);}";
    document.head.append(style);
  }
  document.querySelector(".slides").innerHTML = slideMarkup(story, {
    assetPrefix: standalone ? "." : "",
  });
  const markdown = Markdown();
  const renderer = new markdown.marked.Renderer();
  renderer.code = (code, info = "") => {
    const safe = code.replace(
        /[&<>"']/g,
        (c) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[c],
      ),
      focus = info.match(/\[([\d,| -]+)\]/)?.[1],
      lang = info
        .replace(/\[[^\]]*\]/g, "")
        .trim()
        .replace(/[^a-z0-9-]/gi, "");
    return `<pre><code class="language-${lang}" ${focus ? `data-line-numbers="${focus}"` : ""}>${safe}</code></pre>`;
  };
  markdown.marked.setOptions({ renderer });
  for (const el of document.querySelectorAll(".authored-content")) {
    const source = el.textContent;
    const html =
      el.dataset.format === "markdown"
        ? p.markdown
          ? markdown.marked.parse(source)
          : `<pre>${source.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`
        : source;
    el.innerHTML = DOMPurify.sanitize(html, {
      ALLOWED_TAGS: [
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "p",
        "br",
        "strong",
        "em",
        "b",
        "i",
        "u",
        "s",
        "ul",
        "ol",
        "li",
        "blockquote",
        "pre",
        "code",
        "span",
        "div",
        "a",
        "table",
        "thead",
        "tbody",
        "tr",
        "th",
        "td",
        "sup",
        "sub",
        "hr",
        "math",
        "mrow",
        "mi",
        "mn",
        "mo",
        "ms",
        "mtext",
        "mfrac",
        "msqrt",
        "mroot",
        "msub",
        "msup",
        "msubsup",
        "munder",
        "mover",
        "munderover",
        "mtable",
        "mtr",
        "mtd",
        "mfenced",
        "mspace",
        "semantics",
        "annotation",
      ],
      ALLOWED_ATTR: [
        "class",
        "href",
        "title",
        "data-id",
        "data-fragment-index",
        "data-line-numbers",
        "data-ln-start-from",
        "data-trim",
        "data-noescape",
      ],
      ALLOW_DATA_ATTR: false,
    });
  }
  // Sandboxed external background frames, including those created lazily by Reveal.
  const secureFrames = () =>
    document.querySelectorAll(".reveal iframe").forEach((el) => {
      el.setAttribute("sandbox", "allow-scripts allow-presentation");
      el.setAttribute("referrerpolicy", "no-referrer");
    });
  const observer = new MutationObserver(secureFrames);
  observer.observe(document.querySelector(".reveal"), {
    childList: true,
    subtree: true,
  });
  const plugins = [
    ...(p.notes ? [Notes] : []),
    ...(p.zoom ? [Zoom] : []),
    ...(p.search ? [Search] : []),
    ...(p.markdown ? [markdown] : []),
    ...(p.highlight ? [Highlight] : []),
    ...(p.math ? [KaTeX] : []),
  ];
  const deck = new Reveal(document.querySelector(".reveal"), {
    ...revealOptions(p, { reduced }),
    embedded: true,
    hash: !embedded && p.hash,
    keyboardCondition: embedded ? "focused" : null,
    plugins,
    katex: {
      local: new URL("./vendor/katex", document.baseURI).href,
      trust: false,
      strict: "warn",
    },
  });
  await deck.initialize();
  window.Reveal = deck;
  deck.on("destroy", () => observer.disconnect());
  return { deck, settings: p };
}
export function addPresentationTools(deck, p) {
  const bar = document.querySelector(".present-bar");
  if (!bar) return;
  const tr = (k) => translateUI(k, document.documentElement.lang);
  const tools = document.createElement("details");
  tools.className = "present-tools";
  tools.innerHTML = '<summary></summary><div class="present-tool-menu"></div>';
  tools.querySelector("summary").textContent = tr("Presentation tools");
  const menu = tools.querySelector("div");
  const button = (label, fn) => {
    const b = document.createElement("button");
    b.textContent = tr(label);
    b.onclick = () => {
      tools.open = false;
      fn();
    };
    menu.append(b);
  };
  if (p.notes) button("Speaker view (S)", () => deck.getPlugin("notes").open());
  if (p.search) button("Search slides", () => deck.getPlugin("search").open());
  if (p.overview) button("Slide overview", () => deck.toggleOverview());
  if (p.pause) button("Pause / blackout", () => deck.togglePause());
  button("Print / Save PDF", () => {
    if (new URLSearchParams(location.search).has("print-pdf")) window.print();
    else {
      const u = new URL(location.href);
      u.searchParams.set("print-pdf", "");
      location.href = u.href;
    }
  });
  const hint = document.createElement("p");
  hint.textContent = tr(
    p.zoom
      ? "Alt-click to zoom (Ctrl-click on Linux). Esc opens overview. ? shows keyboard help."
      : "? shows keyboard help.",
  );
  menu.append(hint);
  bar.append(tools);
}
