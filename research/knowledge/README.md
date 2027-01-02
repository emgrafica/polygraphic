# Ideas, Theories & Wisdom — research edition 1

Reviewed **139 candidates**, approved **114 original introductions** (684 slides), held **25**. Review date: **2 January 2027**. The live library contains the approved collection alongside 136 existing entries, for 250 stories total.

## What the approval means

Each approval is an automated editorial assessment of the specific new explanation and invented example in the record. It does not declare the referenced book, website, film, translation, diagram or cultural collection public domain. The approved text is newly authored for this product and uses sources for attribution and checking ideas; source prose and media are not imported. No poems, film narration, scripture translations, quotations, portraits, covers or music are reproduced. The work does not claim independent legal certification, complete book/film verification or community endorsement.

The ledger records source URLs, findings, access/review dates and exclusions. Verification methods distinguish returned page extracts from indexed-result inspection; inaccessible material is not labelled as fully read. Rights in ideas are distinguished from rights in expression, following the [U.S. Copyright Office's Circular 33](https://www.copyright.gov/circs/circ33.pdf); this is not a worldwide clearance opinion. Customers can use the site's existing template-copy workflow, while linked publications retain their own separate rights. No CC0 or other new outbound licence dedication has been invented for the owner's material.

Some broad seeds are narrowed into specific lessons. For example, the African philosophy seed becomes an introduction to Kwame Gyekye's published interpretation of Akan ethics; it is not presented as the voice of every African society. The Minoan seed concerns the limits of interpreting undeciphered writing. The neutrino lesson concerns peaceful reactor monitoring and uncertainty, without weapon-interference instructions or research.

## Holds

Holds have explicit reasons in `review-ledger.json`. They include unresolved hunter's-dilemma and Jameson naming, insufficiently verified Hitchens attribution, broad film/political causal claims, research headings requiring a narrower lesson, and unresolved community-specific material. Te Ara's selected Māori text explicitly carries a non-commercial licence; no source adaptation was approved for the paid product. Traditional-knowledge rights and community protocols are considered separately from copyright, with [Local Contexts](https://localcontexts.org/labels/traditional-knowledge-labels/) as a reference.

The full research ledger and database contain held headings for editorial tracking in this source repository. They are **not shipped as live site assets**, imported into the public catalogue, exposed through public search, or launchable by demo/template ID. Existing held world-story research also remains excluded.

## Files

- `candidate-registry.json`: current mapping of the 139 research candidates to their editorial headings/domains.
- `review-ledger.json`: all dispositions, explicit scopes, references and original approved slide texts.
- `compendium.sqlite3`: queryable research database with 139 candidates, sources, facets, full-text search and 684 slides. No customer data.
- `illustration-contexts.json`: 114 selected historical settings, source references, origin/reception limits and descriptions of the three original scenes per approved lesson. These artwork references supplement the conceptual research ledger.
- `EDITORIAL-SPECIFICATION.md`: the maintained editorial brief. Read together with this completed disposition report.
- `proposed-taxonomy.json`: initial proposal; live facets are implemented in `shared/library-facets.js` with canonical values from the reviewed records.
- `../../content/knowledge/publication-manifest.json`: approved ID allowlist and release counts.
- `../../src/knowledge-stories.js`: generated public module, containing only approved original stories.

Rebuild the database with `node scripts/build-knowledge-database.mjs`. It replaces only this task-owned research artefact, not the production D1 database. Rebuild public content with `node scripts/build-knowledge-stories.mjs` (also run during hosted builds). Publication fails for missing decisions, missing sources, missing approved rights scope, bad slide counts or held IDs in the generated collection.

Example database queries:

```sql
SELECT title, domain FROM approved_candidates ORDER BY domain, title;
SELECT title, reason FROM held_candidates ORDER BY title;
SELECT c.title, s.source_url, s.verification
FROM candidates c JOIN candidate_sources s ON s.candidate_id=c.id
WHERE c.id='knowledge-game-theory';
SELECT c.title, c.decision
FROM candidate_search f JOIN candidates c ON c.id=f.id
WHERE candidate_search MATCH 'cooperation';
```

The SQLite file is an offline research artefact. The app serves its generated allowlisted module; no production database migration, customer account change or payment activation is needed for this release.

The illustrated edition adds 342 original, transparent pen-and-ink SVGs only to approved lessons. It preserves the conceptual source notes and 25 holds. The separate [illustration guide](../../docs/KNOWLEDGE-ILLUSTRATIONS.md) explains period choices, accessibility languages and the managed-storage rollout.
