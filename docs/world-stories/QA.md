# World-story release validation

This file records checks for the illustrated content release. Production publication is recorded separately after deployment.

## Automated checks

The existing full account and backend suite passed: 34 tests, zero failures, including email verification/reset, cross-device ownership, private-draft protection, signed billing logic in the alternative Node backend, and the production Worker's hard-disabled Stripe routes. New content tests verify the 124-profile gate, all 16 public showcase endpoints, three image references per story, and rejection of external or traversing image paths.

An additional integration test exercises an illustrated draft through save, service re-creation, public sharing, and an SVG image ZIP export. Final release checks rerun the full suite after this addition.

## Browser workflow checked locally

- Opened the public reveal.js presentation for The Lion and the Mouse without signing in.
- Viewed the opening frontispiece and advanced using keyboard and the next-slide control.
- Confirmed the key-scene image loaded.
- Filtered the public library to that story and expanded its overview.
- Confirmed all three illustrations loaded in the overview and that historical source credit was present.
- Used the template to create a private browser-workspace draft without a ChatGPT account.
- Changed its title and slide text, saved, and observed “All changes saved”.
- Downloaded the project; independently inspected its ZIP to confirm three genuine path SVG files and relative `./story-art/` image paths.
- Launched the saved presentation and observed the edited text with its illustration still present.

Tests use an isolated local SQLite database. No customer account was created, customer story changed, real email sent, payment attempted, or payment setting enabled.

Further collection-filter, responsive-layout, complete-asset, production smoke and deployment checks are appended before the release is closed.

A source check against Gibran's original *The Madman* corrected “The Wise King” character metadata from a queen to the lord chamberlain. Its artwork was replaced before publication to match the actual well, golden goblet, king, chamberlain, and townspeople. Superseded unpublished artwork remains outside the repository as a working record.


## Final SVG and layout checks

- All 372 publication files are distinct, restricted SVG documents with viewBox, actual paths and no embedded raster, script, foreign object or external references. SHA-256 hashes match the manifest; total SVG source size is 148.86 MiB, delivered separately from the 0.23 MiB compressed Worker.
- Full suite: 34 passed, zero failures. This includes first-party R2 reads in standalone ZIP export, readiness gating, bearer-protected upload, a 4 MiB upload cap, rejection of held filenames and unsafe SVGs, and disabling uploads when the temporary secret is removed.
- Reviewed all four full-catalogue contact sheets and the final traced Lion illustration. Generation originals remain available separately for future refinements.
- Rebuilt and reloaded the local Worker preview. The Táin overview loaded all three SVGs; unaccented “Cu Chulainn” search found three matching entries. The showcase collection contains 16 six-slide examples.
- At 390px viewport width, document width remained 390px, expanded story width 350px, collection filter width 350px, and category/sort widths 171px each. Temporary viewport override was reset.
- Launched The Táin public demo, advanced through the reveal.js slides, created a new local draft from it, edited its title and saved successfully. The browser-downloaded ZIP contains its three SVGs with real paths and relative references, matching the first-party assets.

Production smoke-check results will be reported with the deployment; this document does not assert a live customer email transaction or worldwide copyright clearance.
