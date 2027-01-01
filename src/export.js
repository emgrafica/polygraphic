import { createDeck, addPresentationTools } from "./deck-runtime.js";
const story = JSON.parse(document.querySelector("#story-data").textContent);
document.title = story.title + " — POLYGRAPHIC";
const { deck, settings } = await createDeck(story, { standalone: true });
addPresentationTools(deck, settings);
document.querySelector("#fullscreen").onclick = () =>
  document.documentElement.requestFullscreen?.();
