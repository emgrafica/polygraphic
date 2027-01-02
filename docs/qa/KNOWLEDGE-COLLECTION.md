# Knowledge collection — release QA

## Research and publication boundary

- 139 candidate IDs have explicit research, scope and reuse decisions, dated 2 January 2027.
- 114 original six-slide lessons are approved; 25 are held with reasons and no slides for publication.
- The research SQLite compendium matches the JSON ledger: 139 candidates, 114 approved, 25 held, 140 consulted source URLs and 684 slides. A hash links the database to the ledger. It contains no customer accounts or drafts.
- New source prose, modern translations, poems, quotations, source images/diagrams and film material are not imported. Approval is limited to the specific original explanation and invented example, not worldwide public-domain clearance of linked works.
- Held records and the research database are absent from live assets and catalogue endpoints. The public GitHub research directory retains their headings for editorial tracking.

## Automated release checks

The complete suite covers accounts, identity isolation, email flows, translation, exports, illustrations and the new knowledge collection. New checks validate every approved story against the story schema, verify all 25 held IDs return 404 from the demo API, test disjunctive facet counts and AND/OR selection rules, preserve Unicode filter URLs and thinker aliases, and check translated labels for all knowledge facet values in five non-English locales. The offline database is read-only validated against its source hash.

`node scripts/check-knowledge-release.mjs http://127.0.0.1:4318` passed against the compiled Worker with the separate local database:

```json
{"passed":true,"publicStories":250,"approvedDecks":114,"slides":684,"heldBlocked":25,"researchFilesPublic":false,"billingReady":false}
```

The same script defaults to polygraphic.app for post-deployment checks. It is unauthenticated and does not create user accounts, publish customer stories or call Stripe. `scripts/check-public-locales.mjs` verifies the six-language public catalogue and existing illustrated demo. It performs real cached/provider-backed translation requests within existing server-side limits; production secrets remain in the Worker.

## Browser QA of the compiled release

- The new collection shows 114 entries while the complete library has 250. Existing world/showcase/studio collections remain distinct.
- Subject selection returned nine strategy lessons; adding reasoning with OR returned 19; combining the strategic-game form with AND returned five. Three filter chips and the same result survived reload through the encoded URL.
- Expanded Game theory showed its question, form, evidence/perspective and two source links, with no runtime error.
- The public Game theory presentation launched and advanced to its second slide.
- Searching Hitchens returned zero published stories; searching unaccented `Kurt Godel` found the approved Gödel lesson.
- French, German, Spanish, Portuguese, Italian and English manual switches retained the knowledge collection and localised the facet controls/counts. Local testing intentionally had no DeepL secret; the fallback notice accurately identified original English story content there.
- An editable Nash equilibrium template copied through the builder wizard with six slides, accepted a changed title, saved, launched and retained source URLs in notes.
- At 390px, the expanded knowledge card and open facets had no document overflow. At 320px, the German interface also had document and scroll widths of 320px. Temporary viewport overrides were cleared.
- Existing layout A and layout B engines are unchanged. Existing illustration files and R2 bindings are unchanged.

## Translation and operations

The existing 136-entry narrative catalogue remains its own public translation cache group. The new knowledge summaries use a separate group, preserving the already warmed narrative cache rather than charging to translate it again. Concise authored card descriptions reduce preview text and translation costs; full explanations remain in the slides. Canonical facets and source citations are never overwritten by translation.

Stripe remains hard-disabled and both the library and demo remain public. No production D1 schema migration, account-policy change or new provider credential is required. Private story translations remain outside the shared public cache.

## Editorial reference cleanup

The current source tree and preparation research copies have been checked for the removed filmmaker/documentary references, including speaker notes, aliases, source URLs and the decoded SQLite data. The research database was rebuilt, rather than editing rows in place, to avoid retaining superseded content in unused pages. The revised institutional-ritual lesson retains the independently sourced anthropological concepts; general audiovisual analysis remains held and unpublished. The 139/114/25 candidate decisions and 684-slide publication count are unchanged; there are now 140 consulted source URLs.

All 57 tests pass, including cache carryover, removal of obsolete public cache rows, failed-replacement recovery and private-translation isolation. The compiled Worker passes the complete unauthenticated release check: 250 public entries, 114 knowledge decks, 25 blocked held IDs and billing disabled. The renamed expanded card, its single academic citation and advancing public presentation were also verified in the local browser preview.

`worker/public-cache-carryovers.json` stores only opaque cache hashes and mappings for exact unchanged English strings. A content-hash match is required before reusing a prior translation; modified fields are sent to DeepL. The previous row is removed only after the clean replacement is stored. The release warms the revised catalogue and lesson in all five translated locales to complete retirement of these obsolete public rows without retranslating the whole collection. Customer drafts and private accounts are not modified.
