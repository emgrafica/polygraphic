import {
  DEFAULT_PRESENTATION,
  THEMES,
  TRANSITIONS,
  presentationSettings,
  slideSettings,
} from "../shared/presentation.js";
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const select = (key, label, values, p) =>
  `<label>${label}<select data-setting="${key}" aria-label="${esc(label)}">${values.map((v) => `<option value="${esc(v)}" ${p[key] === v ? "selected" : ""}>${esc(v === "polygraphic" ? "POLYGRAPHIC" : v)}</option>`).join("")}</select></label>`;
const check = (key, label, p, hint = "") =>
  `<label class="setting-switch"><input type="checkbox" data-setting="${key}" aria-label="${esc(label)}" ${p[key] ? "checked" : ""}><span>${label}${hint ? `<small>${hint}</small>` : ""}</span></label>`;
const field = (key, label, p, type = "text", extra = "") =>
  `<label>${label}<input type="${type}" data-setting="${key}" aria-label="${esc(label)}" value="${esc(p[key])}" ${extra}></label>`;
export function settingsMarkup(value) {
  const p = presentationSettings(value);
  return `<div class="presentation-builder"><div class="settings-intro"><span class="eyebrow">PRESENTATION SETTINGS / STUDIO</span><h3>Your story. Your way.</h3><p>Start with the essentials. Open advanced settings whenever you need more control. Available free during testing; Studio is €10/month when payments launch.</p></div><div class="settings-grid">${select("theme", "Visual theme", THEMES, p)}${select("transition", "Slide transition", TRANSITIONS, p)}${select("transitionSpeed", "Transition speed", ["default", "fast", "slow"], p)}${select("view", "Presentation style", ["slide", "scroll"], p)}${check("zoom", "Click to zoom", p, "Alt-click (Ctrl-click on Linux). Click again to return.")}${check("search", "Search slides", p, "Ctrl+Shift+F during your presentation.")}${check("notes", "Speaker view", p, "Press S for notes, timer and next slide.")}${check("fragments", "Step-by-step reveals", p, "Enable fragments on individual slides below.")}${check("controls", "Navigation arrows", p)}${check("progress", "Progress bar", p)}${select("slideNumber", "Slide numbers", ["c/t", "c", "h.v", "h/v", "none"], p)}${check("rtl", "Right-to-left layout", p)}</div><details class="advanced-settings"><summary>Advanced settings</summary><h4>Motion & timing</h4><div class="settings-grid">${select("backgroundTransition", "Background transition", TRANSITIONS, p)}${select("fragmentEffect", "Fragment effect", ["fade-in", "fade-up", "fade-down", "fade-left", "fade-right", "grow", "shrink", "highlight-red", "highlight-blue", "current-visible"], p)}${check("autoAnimate", "Auto-animate matching elements", p)}${field("autoSlide", "Auto-advance (milliseconds; 0 = off)", p, "number", 'min="0" max="3600000" step="1000"')}${check("autoSlideStoppable", "Stop auto-advance on interaction", p)}${check("loop", "Loop presentation", p)}</div><h4>Navigation & accessibility</h4><div class="settings-grid">${["touch", "keyboard", "overview", "pause", "help", "hash", "center", "pdfSeparateFragments"].map((k) => check(k, { touch: "Touch / swipe navigation", keyboard: "Keyboard navigation", overview: "Overview (Esc / O)", pause: "Pause / blackout (B / .)", help: "Keyboard help (?)", hash: "Direct slide links", center: "Centre content vertically", pdfSeparateFragments: "Print each fragment separately" }[k], p)).join("")}${select("controlsLayout", "Arrow placement", ["bottom-right", "edges"], p)}${select("navigationMode", "Navigation order", ["default", "linear", "grid"], p)}</div><h4>Authoring plugins</h4><div class="settings-grid">${check("markdown", "Markdown", p)}${check("highlight", "Code highlighting", p)}${check("math", "Maths (KaTeX)", p)}</div><p class="small-label">All six official plugins are included. Maths is served locally. Reduced-motion preferences override animation and automatic advance.</p><h4>Canvas & style</h4><div class="settings-grid">${field("width", "Canvas width", p, "number", 'min="640" max="3840"')}${field("height", "Canvas height", p, "number", 'min="360" max="2160"')}${field("margin", "Canvas margin (0–0.2)", p, "number", 'min="0" max="0.2" step="0.01"')}${select("font", "Font", ["Helvetica Neue", "Arial", "Georgia", "monospace"], p)}${field("accent", "Accent colour", p, "color")}${field("parallaxBackgroundImage", "Parallax image (HTTPS URL)", p, "url")}${field("parallaxBackgroundSize", "Parallax size, e.g. 2400px 1200px", p)}</div><label>Custom keyboard bindings (keycode → action)<textarea data-keyboard-bindings spellcheck="false" placeholder='{"78":"next","80":"prev"}'>${esc(JSON.stringify(p.keyboardBindings, null, 2))}</textarea></label><p class="small-label">Actions: next, prev, left, right, up, down, toggleOverview, togglePause, toggleFullscreen. No JavaScript required.</p><p data-settings-error role="alert"></p></details><div class="settings-reference"><h4>Present & share</h4><p>Use the presentation toolbar for speaker view, search, overview and PDF export. Start an audience session from your editor to synchronise slides across devices. A session shares the story for 24 hours; you can stop it earlier.</p><p>HTML and Markdown are supported per slide. Layout helpers, internal links, slide states, backgrounds, media and vertical stacks are edited alongside the slide. Unsafe scripts are removed.</p><a href="/reveal-features.html" target="_blank" rel="noopener">Full feature & licensing reference</a></div><button type="button" class="text-button" data-reset-presentation>Restore recommended settings</button></div>`;
}
export function bindSettings(root, value, onChange) {
  let current = presentationSettings(value);
  const update = () => {
    const draft = { ...current };
    root
      .querySelectorAll("[data-setting]")
      .forEach(
        (e) =>
          (draft[e.dataset.setting] =
            e.type === "checkbox"
              ? e.checked
              : e.type === "number"
                ? Number(e.value)
                : e.value),
      );
    const bindings = root.querySelector("[data-keyboard-bindings]");
    try {
      draft.keyboardBindings = JSON.parse(bindings.value || "{}");
      if (
        !draft.keyboardBindings ||
        typeof draft.keyboardBindings !== "object" ||
        Array.isArray(draft.keyboardBindings)
      )
        throw Error();
      root.querySelector("[data-settings-error]").textContent = "";
    } catch {
      root.querySelector("[data-settings-error]").textContent =
        "Enter a JSON object of keycodes and supported actions.";
      return;
    }
    current = presentationSettings(draft);
    onChange(current);
  };
  root
    .querySelectorAll("[data-setting], [data-keyboard-bindings]")
    .forEach((e) => e.addEventListener("change", update));
  root.querySelector("[data-reset-presentation]").onclick = () => {
    current = presentationSettings(DEFAULT_PRESENTATION);
    root.innerHTML = settingsMarkup(current);
    bindSettings(root, current, onChange);
    onChange(current);
  };
}
export function slideSettingsMarkup(value) {
  const p = slideSettings(value);
  return `<details class="slide-advanced"><summary>Slide layout, content & effects</summary><div class="settings-grid">${select("format", "Content format", ["text", "markdown", "html"], p)}${select("layout", "Layout helper", ["default", "r-stack", "r-hstack", "r-vstack", "r-fit-text", "r-stretch"], p)}${check("vertical", "Nest below previous horizontal slide", p)}${check("fragment", "Reveal paragraphs step by step", p)}${select("transition", "Slide transition", ["inherit", ...TRANSITIONS], { ...p, transition: p.transition || "inherit" })}${field("state", "Slide state (CSS class)", p)}${field("link", "Internal slide link, e.g. #/2/1", p)}${field("backgroundColor", "Background colour (hex, optional)", p)}${field("backgroundGradient", "Background gradient (optional)", p)}${field("backgroundImage", "Background image URL", p, "url")}${check("backgroundRepeat", "Tile background image", p)}${field("backgroundVideo", "Background video URL", p, "url")}${field("backgroundIframe", "Background iframe URL", p, "url")}${select("mediaType", "Media type", ["image", "video", "audio", "iframe"], p)}${field("mediaURL", "Media URL (HTTPS or site path)", p, "url")}</div><p class="small-label">HTML allows safe formatting, links, code and layout classes. Scripts, custom CSS, forms and event handlers are removed. Markdown supports code fences and maths: \\(x^2\\). Use data-id on matching HTML elements for auto-animate; fragment and data-fragment-index for custom reveals. External media loads from its host when the slide becomes visible.</p></details>`;
}
export function bindSlideSettings(root, value, onChange) {
  root.querySelectorAll("[data-setting]").forEach(
    (e) =>
      (e.onchange = () => {
        const s = { ...slideSettings(value) };
        root
          .querySelectorAll("[data-setting]")
          .forEach(
            (el) =>
              (s[el.dataset.setting] =
                el.type === "checkbox" ? el.checked : el.value),
          );
        onChange(slideSettings(s));
      }),
  );
}
