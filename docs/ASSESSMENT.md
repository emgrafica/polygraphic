# Digital Stories modernization assessment

Assessed 9 December 2026 from the local `DS/Digital-Stories` project. This repository is a clean successor; the source archive is preserved.

## Findings

| Source area             | Finding                                                                                                                                   | Change in this build                                                                                                                                                                     |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Presentation runtime    | The package declared reveal.js `^5.0.4`, but the live template loaded a separate vendored `3.7.0` runtime.                                | Single npm-installed reveal.js 5 runtime, imported as an ES module and bundled by Vite.                                                                                                  |
| Template initialization | Presentation HTML used `head.min.js`, the old `dependencies` plugin loader, legacy print styles and old plugin paths.                     | Instance initialization, explicit notes plugin import, current reveal styles, and print support.                                                                                         |
| Source layout           | `docs/assets` and `local_material/assets` duplicated the presentation runtime and styles.                                                 | One content module, one deck stylesheet and one runtime dependency.                                                                                                                      |
| Build scripts           | The package had development and static deploy scripts but no complete production build.                                                   | Reproducible lockfile, build/check/test scripts, production server and Docker packaging.                                                                                                 |
| Site configuration      | Navigation, branding, email, calendar integration, asset URLs and deployment configuration were tied to a previous corporate environment. | New emgrafica identity, studio@emgrafica.com, local asset paths and environment-based hosting configuration. Former identity, customer content and enterprise integrations are excluded. |
| Dependencies            | Legacy diagram tooling and unrelated 3D packages were mixed into the presentation shell.                                                  | Focused dependencies: reveal.js, Stripe, ZIP packaging and Vite.                                                                                                                         |
| Browser access          | The template disabled user scaling.                                                                                                       | Responsive viewport, accessible focus and reduced-motion behavior.                                                                                                                       |
| Commercial service      | No customer accounts, persisted story editing or subscription authorization were present.                                                 | SQLite-backed accounts and drafts, Stripe integration and server-enforced publishing/download entitlements.                                                                              |

## Product and design

The library is the primary entry point. Its type tabs, category selector, live keyword filtering, result count and navigable grid follow the supplied index reference, with original story content. A list view, URL-preserved filters and draft workspace support a growing library. Swiss typography, clear rules, negative space and geometric motifs carry the Raster direction.

The card palette uses actual swatches from the existing IISA Atthis example: amber `#FFA408`, blue `#045AE6`, cyan `#00CDE6`, orange `#E63600`, deep blue `#003F70`, and bright cyan `#00B9FF`. Their assignment to story types is an authored UI choice. Black/white foreground roles were checked separately for text contrast. Cards use a 24px corner radius. This is not a full spectral response implementation or a newly sampled IISA profile.

## Content boundary

The new example library is written for emgrafica. Broad ideas such as workplace experience and digital transformation were retained as topic inspiration. Corporate decks, logos, diagrams, employee email addresses, calendar code, intranet links and unrelated archives have not been copied. Existing customer-specific material should be reviewed and cleared before any later migration. The source archive was not modified.

## Payment and hosting boundary

Checkout, webhook handling and paid authorization are implemented. They require the owner’s Stripe price, keys and webhook signing secret. Until configured, membership shows an enquiry path and protected endpoints reject unpaid access. There is no client-side “paid” switch. Full-page presentation sharing checks the owner’s current entitlement each time it retrieves content.

The app is ready to run as a Node service with persistent SQLite storage. It needs a production HTTPS host, backup policy, payment configuration and owner-supplied legal/commercial pages before accepting real subscriptions. Email verification and automated account recovery remain separate production additions.
