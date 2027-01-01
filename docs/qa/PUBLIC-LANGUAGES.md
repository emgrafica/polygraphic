# Public library and live demo language validation

The live public catalogue and Lion and Mouse demo were exercised without account authentication in English, French, German, Spanish, Portuguese and Italian. Stripe remained disabled throughout.

| Language   | Public stories | Demo slides | Browser detection | Manual library/demo switching | Category / type / exact-title results |
| ---------- | -------------: | ----------: | ----------------- | ----------------------------- | ------------------------------------- |
| English    |            136 |           6 | en-GB passed      | Passed                        | 127 / 27 / 1                          |
| French     |            136 |           6 | fr-FR passed      | Passed                        | 127 / 27 / 1                          |
| German     |            136 |           6 | de-DE passed      | Passed                        | 127 / 27 / 1                          |
| Spanish    |            136 |           6 | es-ES passed      | Passed                        | 127 / 27 / 1                          |
| Portuguese |            136 |           6 | pt-BR passed      | Passed                        | 127 / 27 / 1                          |
| Italian    |            136 |           6 | it-IT passed      | Passed                        | 127 / 27 / 1                          |

Category filtering used the canonical Culture value; type filtering used Fables & wisdom. Labels and counts were displayed in the selected language. Exact-title searches used each translated Lion and Mouse title.

Additional browser checks covered next/previous demo navigation in every language, explicit-language URL retention after reload, localized expanded cards and sharing controls, and both retained grid engines. A remembered French preference overrode an Italian browser setting; withdrawing optional language storage restored Italian detection. An unsupported Japanese preference with Spanish second selected Spanish, while Japanese/Korean alone fell back to English.

At 320px, six sharing icons remain on one row. German exposed two overflow issues: the create-story header button and the large closing headline. The header now wraps and headings can hyphenate or break long words. The final deployed correction is checked again after publication.

Translation outages were tested against the actual local Worker without production secrets: originals stay readable, the interface still switches language, and the notice identifies the actual story language. Production live translations were tested through the public endpoints. All story IDs, canonical taxonomy values, source citations and illustration paths matched the English baseline; all three demo SVG illustrations returned successfully.

The daily application ceiling is 400,000 characters, within the unchanged 500,000-character monthly ceiling. A complete initial six-language catalogue cache needs more than the earlier 250,000-character daily ceiling, even after deduplication; the updated ceiling also keeps new story translations usable after validation. No billing or DeepL subscription plan was enabled or upgraded by these tests.

Run `node scripts/check-public-locales.mjs` for the repeatable unauthenticated catalogue/demo checks. The code regression suite passes 42 tests. Browser checks use temporary language and viewport overrides, restored after testing. Machine translation still needs editorial review before customer publication.
