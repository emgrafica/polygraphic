import { worldStories } from "../src/world-stories.js";
import { knowledgeArtAlts } from "../src/knowledge-art-locales.js";
const canonicalPaths = [
  ...worldStories.flatMap((s) => s.illustrations.map((a) => a.src)),
  ...Object.keys(knowledgeArtAlts),
];
const aliases = new Map(
  canonicalPaths.flatMap((src) => [
    [src, src],
    [src.replace(/-natural-([123])\.svg$/, "-$1.svg"), src],
  ]),
);
export const illustrationPaths = new Set(aliases.keys());
export const canonicalIllustrationPath = (src) => aliases.get(src) || src;

// Keep bucket keys stable while public URLs change to bypass cached artwork.
export const illustrationStorageKey = (src) =>
  canonicalIllustrationPath(src)
    .replace(/-natural-([123])\.svg$/, "-$1.svg")
    .slice(1);
