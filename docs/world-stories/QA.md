# Transparent contour edition — release checks

## Artwork

The catalogue contains 124 world stories, including 16 presentation examples, with three distinct illustrations per story. All 372 publication files are restricted, ink-only SVG documents with viewBox, actual paths and no raster image, white backing geometry, rectangle, mask, clipping frame, script or external reference.

Every source composition has zero dark ink pixels touching its canvas boundary. Every final SVG has transparent breathing room and zero rendered ink pixels in its outer edge band. The release manifest records source and SVG SHA-256 hashes, actual dimensions, ink bounds, generation prompts and conversion settings. Native compound paths use even-odd fill; geometry optimization is disabled after review found that it could lose linework. SVG source size is 344.09 MiB, delivered from object storage rather than embedded in the Worker. The largest file is under 1.8 MiB and the upload limit is 4 MiB.

Seven full-catalogue contact sheets were reviewed for complete silhouettes and natural edges. Follow-up review checks corrected subject details for Gibran's king and chamberlain and the Antarctic voyage, and checks the formerly weak vector conversions. PNG originals and superseded compositions remain in the task workspace; historical SVGs remain in Git history.

## Automated checks

Full application suite: **35 tests passed, zero failures**. Coverage includes account ownership, verification/reset email logic, cross-device records, private drafts, public presentation access, disabled production Stripe routes, held-story exclusion, safe illustration paths, transparent SVG upload validation, storage readiness and compatibility with historical illustration URLs.

The illustrated integration test creates a draft, edits and saves it, recreates the service, publishes it and downloads a self-contained reveal.js ZIP. It verifies all three SVGs and relative image references. An alias test confirms old saved-story image URLs resolve to the corrected illustrations.

`npm run content:verify` is the release gate for all 372 distinct SVG hashes, transparent ink-only markup, zero edge pixels, minimum visible ink, retained compound paths and the compressed Worker size budget. The 57 held research profiles remain outside the publication pipeline.

## Browser workflow

The local library and reveal.js preview were checked with the new Lion and Mouse compositions. All three SVGs loaded on the cyan story background. Computed image backgrounds were transparent and image corner radii were zero. The frontispiece shows the complete lion, mouse, paws, mane and tail; the gallery and presentation use the same unframed artwork.

Earlier authoring checks verified template copying, private draft editing/saving, launch and standalone project download. The current backend integration tests exercise these flows with the transparent SVG references and stable storage keys. Existing responsive layout A, its artwork animation compensation, layout B, and the public library/demo access are retained.

Tests use isolated local databases and mocked email delivery. No customer account was created, customer story edited, real email sent or payment attempted. Production deployment and public smoke results are recorded separately after publication.
