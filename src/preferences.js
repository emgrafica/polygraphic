import "./preferences.css";
import { escape } from "../shared/story.js";
import {
  languages,
  languageName,
  chooseLanguage,
  supportedLanguage,
  translateUI,
} from "../shared/language.js";
export { languages, languageName };
const preferenceKey = "polygraphic_language",
  cookieKey = "polygraphic_cookie_choice";
let choice = document.cookie
  .split(";")
  .map((v) => v.trim())
  .find((v) => v.startsWith(cookieKey + "="))
  ?.split("=")[1];
if (!["language", "necessary"].includes(choice)) choice = undefined;
let remembered;
try {
  if (choice === "language") remembered = localStorage.getItem(preferenceKey);
} catch {}
const browserLanguages = navigator.languages?.length
  ? navigator.languages
  : [navigator.language || "en"];
const requested = new URLSearchParams(location.search).get("lang");
let current = chooseLanguage({ requested, remembered, browserLanguages });
let explicit = Boolean(supportedLanguage(requested));
export const language = () => current;
export const hasExplicitLanguage = () => explicit;
export const t = (key, values) => translateUI(key, current, values);
export function languageOptions(selected = current) {
  return Object.entries(languages)
    .map(
      ([code, name]) =>
        `<option value="${code}"${code === selected ? " selected" : ""}>${name}</option>`,
    )
    .join("");
}
export function languageControls() {
  return `<div class="language-bar"><div class="language-picker"><label for="site-language" data-i18n="Language">Language</label><select id="site-language" aria-label="Language">${languageOptions()}</select><span class="language-origin" data-browser-language></span></div><button class="membership-price" data-action="membership">€10 / month <span>· <span>Free during testing. Payments are disabled.</span></span></button></div>`;
}
const originals = new WeakMap(),
  originalAttributes = new WeakMap();
const protectedContent =
  ".story-grid,.draft-row,.slide-preview,.slide-list,.editor-header h2,.slides,#deck-name,input,textarea,script,style,svg,[data-no-translate],[data-i18n],[data-browser-language]";
export function translateInterface(root = document.body) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (
      node.parentElement?.closest(protectedContent) &&
      !node.parentElement.closest(".inline-controls")
    )
      continue;
    const previous = originals.get(node),
      original =
        previous && node.nodeValue === previous.rendered
          ? previous.original
          : node.nodeValue;
    const trimmed = original.trim();
    if (!trimmed) continue;
    if (
      node.parentElement?.tagName === "OPTION" &&
      !node.parentElement.hasAttribute("value")
    )
      node.parentElement.value = trimmed;
    const rendered = original.replace(trimmed, t(trimmed));
    originals.set(node, { original, rendered });
    if (node.nodeValue !== rendered) node.nodeValue = rendered;
  }
  const elements = [
    ...(root.matches?.(
      "[data-i18n],[data-browser-language],[aria-label],[title],[placeholder]",
    )
      ? [root]
      : []),
    ...root.querySelectorAll(
      "[data-i18n],[data-browser-language],[aria-label],[title],[placeholder]",
    ),
  ];
  for (const el of elements) {
    if (el.hasAttribute("data-i18n")) {
      const value = t(el.dataset.i18n);
      if (el.textContent !== value) el.textContent = value;
    }
    if (el.hasAttribute("data-browser-language")) {
      const value = t("Browser language") + ": " + browserLanguages[0];
      if (el.textContent !== value) el.textContent = value;
    }
    const attributes = originalAttributes.get(el) || {};
    for (const name of ["aria-label", "title", "placeholder"]) {
      if (!el.hasAttribute(name)) continue;
      const value = el.getAttribute(name),
        previous = attributes[name],
        original =
          previous && value === previous.rendered ? previous.original : value;
      const rendered = t(original);
      attributes[name] = { original, rendered };
      if (value !== rendered) el.setAttribute(name, rendered);
    }
    originalAttributes.set(el, attributes);
  }
  document.documentElement.lang = current;
  document.querySelectorAll(".inline-controls").forEach((el) => {
    el.lang = current;
  });
  document.querySelectorAll("#site-language").forEach((el) => {
    el.value = current;
  });
}
function savePreference() {
  try {
    if (choice === "language") localStorage.setItem(preferenceKey, current);
    else localStorage.removeItem(preferenceKey);
  } catch {}
}
export function setLanguage(code, { updateUrl = true } = {}) {
  const next = supportedLanguage(code);
  if (!next) return;
  current = next;
  explicit = true;
  savePreference();
  if (updateUrl) {
    const url = new URL(location.href);
    url.searchParams.set("lang", current);
    history.replaceState(null, "", url);
  }
  document.querySelectorAll("a.wordmark,a.footer-brand").forEach((el) => {
    el.href = "/?lang=" + current;
  });
  translateInterface();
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
  panel.innerHTML = `<div><span class="eyebrow">POLYGRAPHIC / ${escape(t("Cookie declaration"))}</span><h2>${t("Your language, your choice.")}</h2><p>${t("We use essential cookies for sign-in and saved drafts. We read your browser’s language preference to choose the interface language. No advertising or analytics cookies are used.")}</p><p>${t("Choose whether to remember your selected language on this device. You can change this at any time in Cookie settings.")}</p><details><summary>${t("Cookie declaration")}</summary><div class="cookie-details"><p><strong>story_workspace</strong> — ${t("Draft access, up to 365 days.")} <strong>polygraphic_session</strong> — ${t("Sign-in, up to 7 days.")} ${t("Essential cookies, Secure on HTTPS and HttpOnly.")}</p><p><strong>polygraphic_cookie_choice</strong> — ${t("Your cookie choice, 180 days.")} <strong>polygraphic_language</strong> — ${t("Optional language preference in local storage. Removed when you choose Necessary only or when your choice expires.")}</p><p>${t("No advertising, analytics or social tracking scripts are installed. Social platforms receive your selected story link only when you follow a share link.")}</p><p>${t("Browser language comes from the browser’s language setting, not another website’s cookies.")} ${t("Contact")}: <a href="mailto:studio@emgrafica.com">studio@emgrafica.com</a>.</p></div></details></div><div class="cookie-actions"><button class="button" data-cookies="necessary">${t("Necessary only")}</button><button class="button" data-cookies="language">${t("Remember my language")}</button></div>`;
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
