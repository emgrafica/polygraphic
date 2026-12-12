import "./preferences.css";
import { messages } from "./locales.js";
import { escape } from "../shared/story.js";
export const languages = {
  en: "English",
  fr: "Français",
  de: "Deutsch",
  es: "Español",
  pt: "Português",
  it: "Italiano",
};
const preferenceKey = "polygraphic_language";
const cookieKey = "polygraphic_cookie_choice";
let choice = document.cookie
  .split("; ")
  .find((v) => v.startsWith(cookieKey + "="))
  ?.split("=")[1];
if (!["language", "necessary"].includes(choice)) choice = undefined;
let remembered;
try {
  if (choice === "language") remembered = localStorage.getItem(preferenceKey);
} catch {
  /* Storage may be blocked. */
}
const browserLanguages = navigator.languages?.length
  ? navigator.languages
  : [navigator.language || "en"];
const supported = (value) =>
  String(value || "")
    .toLowerCase()
    .split("-")[0];
const requested = new URLSearchParams(location.search).get("lang");
let current = Object.hasOwn(languages, requested)
  ? requested
  : Object.hasOwn(languages, remembered)
    ? remembered
    : browserLanguages
        .map(supported)
        .find((l) => Object.hasOwn(languages, l)) || "en";
export const language = () => current;
export const t = (value) => messages[current]?.[value] || value;
export function languageOptions(selected = current) {
  return Object.entries(languages)
    .map(
      ([code, name]) =>
        `<option value="${code}"${code === selected ? " selected" : ""}>${name}</option>`,
    )
    .join("");
}
export function languageControls() {
  return `<div class="language-bar"><div class="language-picker"><label for="site-language">Language</label><select id="site-language" aria-label="Language">${languageOptions()}</select><span class="language-origin">Browser language: ${escape(browserLanguages[0])}</span></div><button class="membership-price" data-action="membership">€10 / month <span>· Free during testing. Payments are disabled.</span></button></div>`;
}
const originals = new WeakMap();
const protectedContent =
  ".story-grid,.draft-row,.slide-preview,.slide-list,.editor-header h2,.slides,#deck-name,input,textarea,script,style,svg,[data-no-translate]";
export function translateInterface(root = document.body) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (
      node.parentElement?.closest(protectedContent) &&
      !node.parentElement.closest(".inline-controls")
    )
      continue;
    const previous = originals.get(node);
    const original =
      previous && node.nodeValue === previous.rendered
        ? previous.original
        : node.nodeValue;
    const trimmed = original.trim();
    if (
      node.parentElement?.tagName === "OPTION" &&
      !node.parentElement.hasAttribute("value")
    )
      node.parentElement.value = trimmed;
    const translated = t(trimmed);
    const rendered = original.replace(trimmed, translated);
    originals.set(node, { original, rendered });
    if (node.nodeValue !== rendered) node.nodeValue = rendered;
  }
  document.documentElement.lang = current;
  document.querySelectorAll(".inline-controls").forEach((el) => {
    el.lang = current;
  });
  document.querySelectorAll("[data-translation-status]").forEach((el) => {
    el.hidden = current === "en" || el.dataset.ready === "true";
    const message = t(
      "Story translation is not available yet. Original story text is shown.",
    );
    if (el.textContent !== message) el.textContent = message;
  });
  document.querySelectorAll("#site-language").forEach((el) => {
    el.value = current;
  });
}
function savePreference() {
  try {
    if (choice === "language") localStorage.setItem(preferenceKey, current);
    else localStorage.removeItem(preferenceKey);
  } catch {
    /* Language still works for this visit. */
  }
}
export function setLanguage(code) {
  if (!Object.hasOwn(languages, code)) return;
  current = code;
  savePreference();
  translateInterface();
  document
    .querySelectorAll(".language-origin")
    .forEach(
      (el) =>
        (el.textContent = `${t("Browser language")}: ${browserLanguages[0]}`),
    );
  document
    .querySelectorAll(".language-picker label")
    .forEach((el) => (el.textContent = t("Language")));
  window.dispatchEvent(
    new CustomEvent("polygraphic:language", { detail: current }),
  );
}
function declareCookies() {
  document.querySelector("#cookie-declaration")?.remove();
  const panel = document.createElement("section");
  panel.id = "cookie-declaration";
  panel.className = "cookie-declaration";
  panel.setAttribute("aria-label", t("Cookie declaration"));
  panel.innerHTML = `<div><span class="eyebrow">POLYGRAPHIC / ${escape(t("Cookie declaration"))}</span><h2>${t("Your language, your choice.")}</h2><p>${t("We use essential cookies for sign-in and saved drafts. We read your browser’s language preference to choose the interface language. No advertising or analytics cookies are used.")}</p><p>${t("Choose whether to remember your selected language on this device. You can change this at any time in Cookie settings.")}</p><details><summary>${t("Cookie declaration")}</summary><div class="cookie-details"><p><strong>story_workspace</strong> — browser draft workspace, up to 365 days. <strong>polygraphic_session</strong> — signed-in session, up to 7 days. Both are essential, secure on HTTPS and inaccessible to page scripts.</p><p><strong>polygraphic_cookie_choice</strong> — your cookie choice, 180 days. <strong>polygraphic_language</strong> — optional language preference in local storage; removed when you choose Necessary only or when your choice expires. No advertising, analytics or social tracking scripts are installed. Social platforms receive your selected story link only when you follow a share link.</p><p>Browser language comes from the browser’s language setting, not another website’s cookies. Contact: <a href="mailto:studio@emgrafica.com">studio@emgrafica.com</a>.</p></div></details></div><div class="cookie-actions"><button class="button" data-cookies="necessary">${t("Necessary only")}</button><button class="button" data-cookies="language">${t("Remember my language")}</button></div>`;
  panel.querySelectorAll("[data-cookies]").forEach(
    (button) =>
      (button.onclick = () => {
        choice = button.dataset.cookies;
        document.cookie = `${cookieKey}=${choice}; Max-Age=15552000; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
        savePreference();
        panel.remove();
      }),
  );
  document.body.append(panel);
}
export function initPreferences() {
  savePreference();
  translateInterface();
  document.addEventListener("change", (event) => {
    if (event.target.id === "site-language") setLanguage(event.target.value);
  });
  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-cookie-settings]")) declareCookies();
  });
  const observer = new MutationObserver((records) => {
    const roots = new Set();
    for (const record of records) {
      const target =
        record.target.nodeType === Node.ELEMENT_NODE
          ? record.target
          : record.target.parentElement;
      if (target && !target.closest("#cookie-declaration")) roots.add(target);
    }
    for (const root of roots) translateInterface(root);
  });
  observer.observe(document.querySelector("#app") || document.body, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  const dialog = document.querySelector("#modal");
  if (dialog)
    observer.observe(dialog, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  if (!choice) declareCookies();
  window.addEventListener("polygraphic:language", () => {
    if (document.querySelector("#cookie-declaration")) declareCookies();
  });
}
