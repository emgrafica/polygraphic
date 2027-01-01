// Persist only supported data. Never accept executable configuration from stories.
export const THEMES = [
  "polygraphic",
  "black",
  "white",
  "league",
  "beige",
  "sky",
  "night",
  "serif",
  "simple",
  "solarized",
  "blood",
  "moon",
  "dracula",
  "black-contrast",
  "white-contrast",
];
export const TRANSITIONS = [
  "none",
  "fade",
  "slide",
  "convex",
  "concave",
  "zoom",
];
export const DEFAULT_PRESENTATION = Object.freeze({
  theme: "polygraphic",
  transition: "slide",
  backgroundTransition: "fade",
  transitionSpeed: "default",
  controls: true,
  progress: true,
  slideNumber: "c/t",
  touch: true,
  keyboard: true,
  overview: true,
  pause: true,
  help: true,
  hash: true,
  rtl: false,
  loop: false,
  autoSlide: 0,
  autoSlideStoppable: true,
  fragments: true,
  fragmentEffect: "fade-in",
  autoAnimate: true,
  notes: true,
  zoom: true,
  search: true,
  markdown: true,
  highlight: true,
  math: true,
  view: "slide",
  navigationMode: "default",
  width: 1280,
  height: 720,
  margin: 0.08,
  center: false,
  controlsLayout: "bottom-right",
  pdfSeparateFragments: false,
  display: "block",
  parallaxBackgroundImage: "",
  parallaxBackgroundSize: "",
  font: "Helvetica Neue",
  accent: "#f04c38",
  keyboardBindings: {},
});
export function safeURL(value) {
  if (
    typeof value !== "string" ||
    value.length > 1800 ||
    /[\u0000-\u0020\\]/.test(value)
  )
    return "";
  if (/^\/(?!\/)/.test(value)) return value;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password ? u.href : "";
  } catch {
    return "";
  }
}
export function presentationSettings(value = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) value = {};
  const out = { ...DEFAULT_PRESENTATION, keyboardBindings: {} };
  for (const key of Object.keys(out))
    if (typeof out[key] === "boolean" && typeof value[key] === "boolean")
      out[key] = value[key];
  const enums = {
    theme: THEMES,
    transition: TRANSITIONS,
    backgroundTransition: TRANSITIONS,
    transitionSpeed: ["default", "fast", "slow"],
    slideNumber: ["c/t", "c", "h.v", "h/v", "none"],
    fragmentEffect: [
      "fade-in",
      "fade-up",
      "fade-down",
      "fade-left",
      "fade-right",
      "grow",
      "shrink",
      "highlight-red",
      "highlight-blue",
      "current-visible",
    ],
    view: ["slide", "scroll"],
    navigationMode: ["default", "linear", "grid"],
    controlsLayout: ["bottom-right", "edges"],
    font: ["Helvetica Neue", "Arial", "Georgia", "monospace"],
  };
  for (const [key, allowed] of Object.entries(enums))
    if (allowed.includes(value[key])) out[key] = value[key];
  for (const [key, min, max] of [
    ["autoSlide", 0, 3600000],
    ["width", 640, 3840],
    ["height", 360, 2160],
    ["margin", 0, 0.2],
  ])
    if (typeof value[key] === "number" && Number.isFinite(value[key]))
      out[key] = Math.max(min, Math.min(max, value[key]));
  out.autoSlide =
    out.autoSlide > 0 ? Math.max(1000, Math.round(out.autoSlide)) : 0;
  out.parallaxBackgroundImage = safeURL(value.parallaxBackgroundImage);
  if (
    typeof value.parallaxBackgroundSize === "string" &&
    /^(?:\d{1,5}px|\d{1,3}%|auto) (?:\d{1,5}px|\d{1,3}%|auto)$/.test(
      value.parallaxBackgroundSize,
    )
  )
    out.parallaxBackgroundSize = value.parallaxBackgroundSize;
  if (/^#[a-f0-9]{6}$/i.test(value.accent)) out.accent = value.accent;
  const actions = [
    "next",
    "prev",
    "left",
    "right",
    "up",
    "down",
    "toggleOverview",
    "togglePause",
    "toggleFullscreen",
  ];
  if (value.keyboardBindings && typeof value.keyboardBindings === "object")
    for (const [key, action] of Object.entries(value.keyboardBindings))
      if (
        /^\d{1,3}$/.test(key) &&
        Number(key) <= 255 &&
        actions.includes(action)
      )
        out.keyboardBindings[key] = action;
  return out;
}
export function revealOptions(value, { reduced = false } = {}) {
  const p = presentationSettings(value),
    out = { ...p };
  for (const k of [
    "theme",
    "font",
    "accent",
    "notes",
    "zoom",
    "search",
    "markdown",
    "highlight",
    "math",
    "fragmentEffect",
    "keyboardBindings",
  ])
    delete out[k];
  out.slideNumber = p.slideNumber === "none" ? false : p.slideNumber;
  if (p.keyboard && Object.keys(p.keyboardBindings).length)
    out.keyboard = p.keyboardBindings;
  if (reduced) {
    out.transition = "none";
    out.backgroundTransition = "none";
    out.autoAnimate = false;
    out.autoSlide = 0;
  }
  out.postMessage = true;
  out.postMessageEvents = false;
  return out;
}
export function slideSettings(value = {}) {
  const s = {
    format: ["text", "markdown", "html"].includes(value.format)
      ? value.format
      : "text",
    vertical: !!value.vertical,
    fragment: !!value.fragment,
    layout: [
      "default",
      "r-stack",
      "r-hstack",
      "r-vstack",
      "r-fit-text",
      "r-stretch",
    ].includes(value.layout)
      ? value.layout
      : "default",
  };
  if (TRANSITIONS.includes(value.transition)) s.transition = value.transition;
  if (/^#[a-f0-9]{6}$/i.test(value.backgroundColor))
    s.backgroundColor = value.backgroundColor;
  if (
    typeof value.backgroundGradient === "string" &&
    value.backgroundGradient.length < 300 &&
    /^(linear|radial)-gradient\([a-z0-9#%.,\s()-]+\)$/i.test(
      value.backgroundGradient,
    )
  )
    s.backgroundGradient = value.backgroundGradient;
  for (const k of [
    "backgroundImage",
    "backgroundVideo",
    "backgroundIframe",
    "mediaURL",
  ])
    if (safeURL(value[k])) s[k] = safeURL(value[k]);
  s.backgroundRepeat = !!value.backgroundRepeat;
  s.mediaType = ["image", "video", "audio", "iframe"].includes(value.mediaType)
    ? value.mediaType
    : "image";
  if (
    typeof value.state === "string" &&
    /^[a-z][a-z0-9-]{0,59}$/.test(value.state)
  )
    s.state = value.state;
  if (
    typeof value.link === "string" &&
    /^#\/[0-9]{1,2}(?:\/[0-9]{1,2})?$/.test(value.link)
  )
    s.link = value.link;
  return s;
}
