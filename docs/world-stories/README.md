# World stories and original ink illustrations

This release publishes the **124 baseline text candidates** from the POLYGRAPHIC world-story research edition, including the **16 prepared presentation examples**. The 57 held profiles, ceremonial content, and unreviewed anthology headings are excluded from the product content pipeline. Existing studio templates remain available.

Each public world story has six reveal.js slides and three original black-and-white illustrations: an opening frontispiece, a key scene, and a closing vignette. The library expands into an overview with story-specific context, an interpretive question, historical source attribution, and the illustrations. Every story can be played publicly without signing in. Visitors can make an editable copy through the existing browser workspace/account flow.

## Data and rebuild

- `content/world-stories/reusable-profiles.json`: screened publication input only.
- `content/world-stories/presentation-examples.json`: sixteen original presentation outlines.
- `content/world-stories/source-editions.json`: only editions referenced by the published pool.
- `content/world-stories/publication-manifest.json`: IDs and inclusion counts.
- `content/world-stories/illustration-manifest.json`: exact generation briefs and saved-asset provenance.
- `public/story-art/`: original generated web illustrations, three per story.
- `src/world-stories.js`: generated public library module, including complete slide payloads.

Run `node scripts/build-world-stories.mjs` after editing the curated inputs. Run `node scripts/verify-world-stories.mjs` to verify all required images and the hosted size budget. Image generation is a separate editorial process: a rebuild does not call an image API or silently replace artwork.

The new narrative types use existing project palette swatches. Layout A remains the default; layout B remains available through `?layout=b`. The reserved transparent illustration area participates in layout A's existing animation compensation to prevent decode-driven reflow and expansion shaking.

## Illustration direction

Generated using the built-in image-generation tool: original pen-and-ink compositions in the style of **Arthur Rackham**, with fine irregular nib lines, sinuous contours, cross-hatching, expressive natural forms, black ink, and a white background. No historical Rackham illustration was copied or represented as a new original by Rackham. Credits identify these as original illustrations for emgrafica. Each brief uses characters, scenes, or items associated with the selected story.

Full generation-size PNGs are preserved in the task workspace. All 372 publication files are genuine SVG paths, traced at up to 1024px from those originals with a 175 monochrome threshold, spline curves and two-decimal path precision. Each SVG has a viewBox, transparent breathing room and only ink paths: there is no paper backing, background shape, raster image, clipping mask or frame. Subjects have complete silhouettes or natural object boundaries. The replacement compositions were generated with genuine alpha transparency before vector tracing. The SVGs are committed under `public/story-art`, served from the managed `STORY_ART` object bucket at the same first-party URLs with `image/svg+xml`, and included verbatim in downloaded offline projects. No third-party image host is required. Fine tonal detail is simplified into solid black ink during tracing.

## Editing, sharing, and downloads

A slide's optional `illustration` object survives validation, copying, draft saving, account sync, publication, and project export. A customer can remove an illustration without deleting the text. Illustration URLs are restricted to local `/story-art/` asset paths: external URLs and traversal paths are rejected. Alt text and captions are escaped by the shared renderer. Exported projects use relative image paths and include only their own three images alongside reveal.js, its MIT licence, and the deck CSS.

Stripe remains hard-disabled in the production Worker, including when a Stripe secret is present. No account or payment settings are changed by this content release.

## Rights scope

The included text pool follows the research edition's U.S. and general Ireland/UK term screen. It is not labelled as unrestricted worldwide clearance. Original synopses and discussion questions are editorial adaptations, not copied modern translations; linked source texts, audio, illustrations, and later film material are not imported. The modern World English Bible provides explicitly public-domain translation text for the relevant biblical samples. The generated images are separate new assets, not a licence for protected modern adaptations.

Public-domain status is edition- and territory-specific. The publication inputs preserve the research decisions, contributor evidence, and unresolved global scope. Recheck intended territories when reusing the material outside the documented baseline. See the research edition for the held collection and broader repository directory; held research is intentionally absent from the shipped public catalogue.

New illustrations use versioned `-natural-` paths to bypass cached paper-backed files. Historical illustration URLs resolve to the corrected versions, including when a saved story is exported; existing drafts retain their text and ownership. The release checker verifies all 372 SVG hashes and vector markup and enforces a conservative compressed Worker size budget. Artwork is excluded from the Worker bundle and stored separately in R2; the committed files remain the deployment source of truth.


### SVG storage rollout

The hosting manifest preserves `DB` and adds the managed `STORY_ART` R2 binding. During initial provisioning, `STORY_ART_READY` must be absent or `0`: the existing 12 studio examples remain public while the new artwork is uploaded. Set a temporary secret `POLY_STORY_ART_UPLOAD_TOKEN`, deploy, and PUT each committed SVG to `/_studio/story-art/<filename>` with bearer authorization. The route accepts only the 372 screened asset names and restricted path-only SVG markup, capped at 4 MiB. Verify every uploaded file against the committed SHA-256 manifest. Set `STORY_ART_READY=1`, **remove the temporary upload secret**, then redeploy to activate the full library. With no upload secret the route returns 404. Subsequent code deployments preserve the bucket; do not remove or rename assets referenced by saved stories.

Local hosted preview uses the same SVG route with a read-only filesystem bucket adapter and no production services. To reproduce tracing, run `scripts/vectorize-story-art.mjs` with the original PNG directory and an isolated tools `node_modules` directory containing `sharp@0.35.6` and `@neplex/vectorizer@0.1.0` (MIT). These are authoring tools, not runtime dependencies. The committed SVG files are sufficient for normal builds.


### Transparent contour edition

The artwork has no image panels, rounded image corners or geometric masks. Black ink is displayed as light ink on dark cards for contrast, with the original SVG remaining black ink. The publication gate requires transparent assets, zero ink touching source or rendered canvas boundaries, unique hashes and genuine vector paths. Complete figures and objects must be reviewed visually; transparent padding cannot repair a cropped subject. Original source PNGs and superseded compositions remain in the task workspace; historical SVGs remain in Git history.


### Updating the illustrated edition without hiding the library

The transparent edition uses versioned public URLs while preserving the original R2 object keys. The shared `illustrationStorageKey` resolver maps both old and new story URLs to those stable keys. When replacing this edition, upload verified SVGs to the existing keys through the current release's temporary upload route, leaving `STORY_ART_READY=1`. Verify responses with a unique hash query to bypass cached artwork. Remove the upload secret and deploy the prepared new source version with its new public URLs. This keeps all public stories and demonstrations available throughout the update. The readiness gate remains useful only for initial empty-bucket provisioning.

The contour edition preserves native traced compound paths with the even-odd fill rule and uses only XML whitespace compaction. Aggressive geometry optimization was removed after visual checks found lost linework in complex scenes.

The temporary authenticated GET on the artwork upload route returns the stored object SHA-256 and length for independent verification. This avoids mistaking a previous release's static asset response for the current bucket object. The endpoint returns 404 when the upload secret is removed.

Hosted builds remove Vite's redundant `dist/client/story-art` copy after bundling. All source SVGs stay in Git under `public/story-art`, while deployed requests and exports read the managed bucket. This prevents a second static copy shadowing the Worker artwork route and keeps the expanded hosting archive below the platform limit.
