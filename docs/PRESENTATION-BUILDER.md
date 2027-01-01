# Presentation builder and reveal.js licensing

## Licensing findings

POLYGRAPHIC uses reveal.js **5.2.1**. The reveal.js core and its six official bundled plugins (Notes, Zoom, Search, Markdown, Highlight and Math) are available for commercial self-hosting under the [MIT licence](https://github.com/hakimel/reveal.js/blob/5.2.1/LICENSE). There are no reveal.js licence fees, paid feature tiers, licence keys or vendor entitlement checks. Preserve the copyright and permission notice in redistributed copies. The paid Slides.com hosting/editor service and training courses are separate products, not requirements for self-hosting.

“Everything is MIT” is not an accurate description of the entire dependency tree: Highlight.js is BSD-3-Clause, Marked and KaTeX are MIT, the bundled theme fonts use SIL OFL, and DOMPurify offers Apache-2.0/MPL-2.0 licensing. These are free/open-source licences with their own notice requirements. Downloaded projects include the reveal.js, KaTeX, DOMPurify, theme-font, Highlight.js and Marked notices. External media and customer content retain their own rights and availability requirements. Hosting, email and translation providers can charge independently.

The [official plugin list](https://revealjs.com/plugins/) lists six plugins. [Multiplex](https://revealjs.com/multiplex/) moved to a separate repository in reveal.js 4; that [project is MIT](https://github.com/reveal/multiplex/blob/master/LICENSE), but requires its own Socket.io service. This release provides equivalent audience-follow behaviour using POLYGRAPHIC's authenticated Worker and D1 sessions, not the external Socket.io plugin. This avoids embedding a master secret in audience pages. The public audience polls at 1.5-second intervals; this is eventual synchronisation, not a low-latency broadcast guarantee. Socket.io compatibility is not claimed.

## Author workflow

1. Create a blank story or use a library template.
2. The presentation step offers essentials first: theme, transitions, navigation, zoom, search, speaker view and RTL. Open Advanced settings for timing, plugins, canvas, parallax and custom keyboard actions.
3. Review the setup and choose Start writing. Settings save with the story and its revision.
4. Open **Presentation settings · Studio** in the story editor to revise settings later. Choose Save changes before previewing; Launch and Preview also save first.
5. Each slide has **Slide layout, content & effects**. Select plain text, Markdown or sanitised HTML. Import a local `.md`, `.markdown`, `.html` or `.txt` file (up to 3,000 characters), or paste content. Set vertical nesting, fragments, layout, state, links and backgrounds there.
6. Launch the presentation. Presentation tools offers search, speaker view, overview, pause and PDF print layout. Alt-click zooms; Ctrl-click is used on Linux. Browser popup permissions may be needed for speaker view.

All settings are stored as data in the existing story JSON, so accounts, cross-device saves, revision conflict protection, public links and translations retain them. Legacy stories receive recommended defaults at launch without a database backfill. Translation changes narrative strings and preserves settings and canonical metadata. Language selection does not turn on Stripe.

## Feature map

| Requested feature | POLYGRAPHIC control / behaviour |
| --- | --- |
| HTML & Markdown | Per-slide format; local file import; safe inline HTML and Markdown. External Markdown files are imported as text instead of fetched silently at presentation time. |
| Horizontal & vertical slides | Horizontal by default. Toggle “Nest below previous horizontal slide”; consecutive nested slides join the same stack. The first slide remains horizontal. |
| Internal linking & states | Slide link `#/2/1`; named `data-state` values and stable `slide-N` IDs. Custom CSS/JS responding to states can be added to an independently hosted export. Hosted stories do not execute arbitrary author scripts or styles. |
| RTL | Presentation settings switch. Independent of story translation. |
| Themes & CSS variables | POLYGRAPHIC plus 14 bundled reveal.js themes. Font, accent, canvas and margin controls. Theme font imports are removed and your chosen system font is applied, so themes do not call Google Fonts. Exported CSS can be customised further. |
| Layout helpers | Per-slide layout selector plus safe HTML classes: `r-stack`, `r-hstack`, `r-vstack`, `r-fit-text`, `r-stretch`. Layer/stack children in HTML for the desired composition. |
| Rich backgrounds | Colour, validated gradient, HTTPS/site image, repeat tiling, video and sandboxed iframe fields. GIF images work through the image field. |
| Parallax | Advanced settings: image URL and dimensions, e.g. `2400px 1200px`. |
| Media & lazy loading | Per-slide image/audio/video/iframe URL and type. Uses `data-src`; audio/video require user playback. External media remains dependent on its provider and browser policies. |
| Slide/background transitions | Separate global selectors, speed, per-slide override. |
| Fragments | Global switch/effect; per-slide paragraph reveal; safe HTML supports `.fragment` and `data-fragment-index`. |
| Auto-Animate | Global switch; generated headings/body have matching IDs. HTML supports custom `data-id`. |
| Speaker view | Official Notes plugin; S or Presentation tools. Serve over HTTP(S) and allow the popup. Notes excluded from audience-session responses. |
| Overview & pause | Independent switches; Esc/O and B/period; toolbar buttons. |
| Navigation controls | Arrows, progress, slide-number formats, touch, keyboard, direct hash links, order and control placement. F/fullscreen remains browser controlled. |
| Auto-slide & looping | Timer in milliseconds (0 off), stop on interaction, loop switch. Reduced motion disables auto-advance and transitions at runtime. |
| Custom keyboard bindings | Keycode-to-action JSON map. Only documented Reveal actions are accepted. Arbitrary JS functions are available in your independently hosted export, not executed from customer story data. |
| PDF export | Presentation tools → Print / Save PDF. This first loads `print-pdf`; choose the same command again or the browser's Print command to open the print dialogue. Fragment-per-page switch is saved. |
| Code highlighting | Official Highlight plugin; HTML `<pre><code class="language-javascript" data-line-numbers="1|2-4">…</code></pre>` or Markdown fenced code with line ranges. |
| Maths | Official KaTeX variant of RevealMath, with pinned local KaTeX assets and fonts. Use `\\(x^2\\)` or `$$...$$`; safe MathML markup also passes through for native browser rendering. MathJax 2/3 are free alternatives but are not bundled in this release. |
| Search & zoom | Both enabled by default; optional per story; Ctrl+Shift+F and Alt-click/Ctrl-click. |
| JS API & events | The deck instance is exposed as `window.Reveal`. Standard events and Reveal postMessage API remain enabled; author-provided JS is not evaluated on the shared service. |
| Multiplex / audience follow | Start audience session in editor, explicitly confirm sharing; open the presenter and send the audience URL. Session lasts 24 hours, one active session per story, can be stopped earlier. Only the story owner can control it. Sessions are hosted features; independent exports do not include a live server. |
| Scroll view | Essentials → Presentation style → scroll. |

## Paid product boundary

These are POLYGRAPHIC Studio features, planned at **€10/month**. This charges for the authoring, storage and hosted service, not for reveal.js licences. **Stripe remains hard-disabled** on the hosted Worker; the testing edition unlocks creation, settings, full launch, publishing and downloads. The public library and live demo remain anonymous and public. Real subscription enforcement must be enabled server-side with the billing launch, not merely by hiding UI controls. This change does not activate billing.

## Export and hosting

Downloaded ZIPs contain the same compiled player used by the hosted site, the saved settings and slide data, bundled official plugins, themes, local maths assets/fonts, and story illustrations. Extract and serve over HTTP (e.g. `npx serve .`). ES modules and speaker view are not supported over `file://`. Hosted external media links remain external. Keep the licence notices with redistributed projects.

Live sessions use additive migration `0015_live_presentations.sql`. It creates an empty table with a cascading story reference; no existing story rows are modified. Both a new local database and the previous local schema were tested. Rolling back application code can leave this unused table safely in place.

Run `npm run build:hosted` before local legacy-server export tests because the shared compiled player is a build artefact. The compiled Worker is the production runtime; the older Node server does not provide audience-session endpoints.
