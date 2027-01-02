# Ideas, Theories & Wisdom — illustrated edition

Each of the 114 approved lessons has three original illustrations: a frontispiece, a key scene and a reflection vignette. The library uses the frontispiece on its card and shows the other two in the expanded gallery. The same three assets appear on slides 1, 3 and 5, and survive template copying, saving, public presentation and offline project export.

## Historical direction

Figures are anonymous and dressed for a documented formative setting of the idea. Clothing, furniture, writing materials and scientific instruments belong to that setting. The contemporary lessons use contemporary or twentieth-century settings where appropriate; the entire collection is not dressed as nineteenth-century Europe.

`research/knowledge/illustration-contexts.json` records the selected period, place, sources and limits for every lesson. Some concepts have many origins or centuries of development. Their notes distinguish an early documented context, a precursor, a historical subject and a later reception; an image does not assign a single invention date to a whole tradition. Religious and cultural scenes use ordinary educational or community settings, with no reconstructed restricted ceremony or founder portrait. The Akan lesson follows the specific modern philosophical interpretation discussed in its text.

These are imagined new compositions, not historical photographs, quotations, source illustrations or likenesses copied from portraits. The full prompts and conversion provenance are in `content/knowledge/illustration-manifest.json`.

## Graphic format

The originals use irregular dip-pen linework, organic contours and cross-hatching in the existing storybook aesthetic. Publication files contain genuine black SVG paths, transparent negative space and a scalable viewBox. There are no raster images embedded in SVG, paper backings, rectangles, frames, masks or geometric crops. Complete figures and objects have transparent breathing room around their silhouettes. A dark card can invert the displayed ink for contrast; the underlying asset stays black ink.

The authoring conversion uses the existing isolated `sharp` and `@neplex/vectorizer` tools. It traces at up to 1024 pixels, preserves compound paths with even-odd fill and avoids geometry optimisation that can remove fine linework. Normal builds use the committed SVGs and do not call an image service or require these authoring tools. Full source PNGs remain in the task workspace; they are not shipped to browsers.

## Languages and translations

All artwork has English, French, German, Spanish, Portuguese and Italian accessibility text. These authored descriptions are localised separately from the DeepL story prose. Adding an image therefore preserves the existing catalogue and deck translation cache keys, avoiding a cold retranslation of unchanged stories. Customer-authored private content continues through the normal server-side translation path.

## Build and verification

```sh
node scripts/build-knowledge-stories.mjs
npm run build:hosted
npm test
npm run content:verify
npm run knowledge:verify
```

The knowledge build requires exactly three illustrations for every approved lesson and rejects artwork assigned to held or unknown records. Verification checks distinct hashes, restricted SVG markup, transparent-edge audit results, period sources, localised descriptions and slideshow references. The existing world-story artwork remains a separate collection and manifest.

Authoring receipts can be collected with `node scripts/finalize-knowledge-art.mjs` once all 342 illustrations are complete and reviewed. This optional authoring step needs the task workspace; ordinary source builds do not.

## Storage rollout

The committed SVGs are served through the existing first-party `STORY_ART` bucket route. They are excluded from the compiled Worker archive and included in offline exports only when that story uses them. New names end in `-era-1.svg`, `-era-2.svg` and `-era-3.svg`; existing world-story URLs and keys are unchanged.

During the initial upload, omit `KNOWLEDGE_ART_READY` or set it to `0`. The 250-story public library and all text demos remain available; the new illustrations are withheld until their objects are ready. Keep the existing `STORY_ART_READY=1` for the established world-story collection.

Set a temporary secret `POLY_STORY_ART_UPLOAD_TOKEN`, deploy the prepared source, and run `node scripts/upload-knowledge-art.mjs`. Supply its configuration through hidden stdin. The script uploads the approved SVGs and verifies both bucket and public-response hashes. It stores a result report without the credential. After all 342 pass, set `KNOWLEDGE_ART_READY=1`, remove the upload secret and redeploy the same saved version. The authenticated upload route then returns 404.

```sh
node scripts/check-knowledge-release.mjs https://polygraphic.app --artwork
node scripts/check-public-locales.mjs
```

No account migration or billing activation is part of this release. The library and demo remain public and Stripe remains disabled.
