# Story and presentation content

## Customer editing

Choose **Create a story** for a blank two-slide draft, or expand a library card and choose **Use this template**. Edit slide headings, body text and speaker notes. Reorder/add/remove slides as needed, then choose **Save changes**.

**Launch presentation** saves before opening the full player. **Back to editing** returns to the story editor. A draft remains private unless the owner explicitly chooses **Publish public link**. **Download project** produces a standalone reveal.js project; downloaded files are independent copies.

## Maintainer library source

Edit `src/content.js` to add or change a starter story. Follow an existing row's structure:

- Unique, stable URL-friendly `id`.
- `title`, `description`, `type`, `category` and duration metadata.
- Any existing featured/demo metadata needed for library ordering and demo selection.
- A `slides` array of plain-text `title`, `body` and `notes` objects.

The 12 starter entries are example templates, not customer case studies. Update their copy as product content evolves. Changing a template does not overwrite customer drafts already created from it; draft content is stored separately in D1.

Story types and category choices come from `src/theme.js`. Type colours stay consistent while browsing. The palette uses swatches from the IISA Atthis reference; this interface is not a complete IISA material/response renderer. Keep readable foreground/background contrast when changing palette roles.

## Input limits

| Field              | Limit                           |
| ------------------ | ------------------------------- |
| Story title        | 120 characters, nonempty        |
| Description        | 500 characters, nonempty        |
| Slides             | 2–40 per story                  |
| Slide heading      | 180 characters, nonempty        |
| Slide body         | 3000 characters                 |
| Speaker notes      | 5000 characters                 |
| Story request body | 256 KB maximum                  |
| Stories            | 100 per account/workspace scope |

Use a recognised type/category. Validation lives in `shared/story.js`; the Worker also enforces request-size and workspace limits. User text is escaped and line breaks are preserved in slide bodies. HTML formatting, uploaded imagery and arbitrary embedded scripts are not supported.

## Presentation styling and controls

`src/deck.css` styles live and exported presentations. `src/present.js` loads owner previews, explicit public shares or the public demo. reveal.js is installed through npm and bundled with the app; do not reintroduce a separately vendored runtime.

Arrow keys navigate, Esc opens the overview, F enables full screen and S opens speaker notes when browser conditions permit. The standard reveal.js print layout supports browser printing/export. Live presentation and exported content use the same validated slide markup.

Keep the POLYGRAPHIC wordmark and emgrafica attribution consistent. The PG symbol was removed intentionally. Product contact is `studio@emgrafica.com`.
