import { t } from "./preferences.js";
import { escape } from "../shared/story.js";

// Public library links stay independent of filters, layout and browser workspace state.
export function storyShareUrl(id) {
  const url = new URL("https://polygraphic.app/");
  url.searchParams.set("story", id);
  return url.href;
}
const icons = {
  linkedin:
    '<text x="3" y="18" fill="currentColor" stroke="none" font-family="Arial,sans-serif" font-size="18" font-weight="700">in</text>',
  x: '<path d="M4 4l16 16M20 4 4 20M4 4h5l11 16h-5Z"/>',
  facebook:
    '<path d="M14 21v-8h3l.5-4H14V7c0-1 .4-1.5 1.7-1.5H18V2h-3c-3 0-5 1.8-5 5v2H7v4h3v8Z" fill="currentColor" stroke="none"/>',
  whatsapp:
    '<path d="M20 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.7-4.7A8.5 8.5 0 1 1 20 11.5Z"/><path d="M8 7c-1 1 0 4 2 6s5 3 6 2l-2-3-2 1-2-2 1-2Z"/>',
  email:
    '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V3H3v13h5"/>',
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;

export function storySharing(story) {
  const url = storyShareUrl(story.id);
  const encoded = encodeURIComponent(url),
    title = encodeURIComponent(story.title);
  const links = [
    [
      "linkedin",
      "LinkedIn",
      `https://www.linkedin.com/sharing/share-offsite/?url=${encoded}`,
    ],
    ["x", "X", `https://twitter.com/intent/tweet?url=${encoded}&text=${title}`],
    [
      "facebook",
      "Facebook",
      `https://www.facebook.com/sharer/sharer.php?u=${encoded}`,
    ],
    [
      "whatsapp",
      "WhatsApp",
      `https://wa.me/?text=${encodeURIComponent(`${story.title}\n${url}`)}`,
    ],
    [
      "email",
      "email",
      `mailto:?subject=${title}&body=${encodeURIComponent(`${story.title}\n\n${url}`)}`,
    ],
  ];
  return `<nav class="story-share" aria-label="${escape(t("Share this story"))}">${links.map(([name, label, href]) => `<a class="story-share-control" href="${escape(href)}"${name !== "email" ? ' target="_blank" rel="noopener noreferrer"' : ""} title="${escape(name === "email" ? t("Share via email") : t("Share via {network}", { network: label }))}" aria-label="${escape(name === "email" ? t("Share via email") : t("Share via {network}", { network: label }) + " (" + t("opens in a new tab") + ")")}">${icon(name)}</a>`).join("")}<button type="button" class="story-share-control" data-inline-copy data-share-url="${escape(url)}" title="${escape(t("Copy story link"))}" aria-label="${escape(t("Copy story link"))}">${icon("copy")}</button></nav>`;
}

export async function copyStoryLink(url) {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    // Preserve a direct user-initiated copy when the async clipboard is unavailable.
    const previous = document.activeElement;
    const field = document.createElement("textarea");
    field.value = url;
    field.readOnly = true;
    field.tabIndex = -1;
    field.style.cssText = "position:fixed;left:-9999px;top:0;";
    document.body.append(field);
    try {
      field.focus({ preventScroll: true });
      field.select();
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      field.remove();
      previous?.focus({ preventScroll: true });
    }
  }
}
