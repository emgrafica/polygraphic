# POLYGRAPHIC

The public library includes **114 illustrated Ideas, Theories & Wisdom lessons**, **124 illustrated world stories** (including **16 featured presentation examples**) and 12 studio templates: **250 stories** in total. Every knowledge lesson and world story has three original, transparent pen-and-ink SVGs and a six-slide reveal.js presentation. Knowledge illustrations use period-appropriate figures and objects from documented formative settings. Held research remains unpublished. See the [knowledge artwork guide](docs/KNOWLEDGE-ILLUSTRATIONS.md) and [world-story documentation](docs/world-stories/README.md).

A story library and online presentation studio by emgrafica.

**Live product:** [polygraphic.app](https://polygraphic.app) · **Source:** [emgrafica/polygraphic](https://github.com/emgrafica/polygraphic) · **Support:** [studio@emgrafica.com](mailto:studio@emgrafica.com)

## Presentation builder

New stories use a guided Story → Presentation → Review setup. Every story has editable presentation settings, all six official reveal.js plugins, themes, motion, vertical slides, safe HTML/Markdown, speaker tools and independent exports. Hosted audience sessions let viewers follow a presenter across devices. See [settings and licensing](docs/PRESENTATION-BUILDER.md) or the [public feature reference](https://polygraphic.app/reveal-features.html). Studio tools remain free during testing; Stripe is disabled.

## What this version does

- Public, searchable story library with category/type filters, sorting, grid/list views and animated in-place expansion. Responsive layout A is the default; fixed-tile layout B remains available at `?layout=b` (see [layout options](docs/LAYOUT-OPTIONS.md)).
- Twelve editable starting templates with bright story-type colours, Swiss typography and 24px card corners.
- Public reveal.js 5 live demo, available without signing in.
- Email/password accounts, email verification, password reset and saved stories across devices.
- Private drafts, slide editing/reordering, speaker notes, full presentation launches and standalone ZIP downloads.
- Optional public presentation links, created explicitly by the author.

**Stripe is disabled.** The hosted testing edition allows story tools without a subscription. The library and demo remain public. Unverified customers can keep editing their own private drafts while confirming their email.

## Run the current product locally

Requires Node.js 24+ and npm.

```sh
git clone https://github.com/emgrafica/polygraphic.git
cd polygraphic
npm ci
npm run dev:hosted
```

Open [http://127.0.0.1:4318](http://127.0.0.1:4318). This runs the actual compiled hosted application with a separate local SQLite database. It does not use customer data or production credentials. Stripe and email delivery are disabled locally. Restart the command after changing source files.

The older `npm run dev` / `npm start` commands run the separate Node service, which has different membership rules. Use `dev:hosted` when working on the live product. See [development](docs/DEVELOPMENT.md) for all modes.

## Check and build

```sh
npm run check
npm test
npm run build
npm run build:hosted
```

`build:hosted` creates the deployed Worker and browser assets in `dist/`. GitHub Actions runs checks, tests and both builds on pushes to `main` and pull requests. Publishing to GitHub does not automatically publish the live site.

## Documentation

| Guide                                                   | Purpose                                                              |
| ------------------------------------------------------- | -------------------------------------------------------------------- |
| [Documentation index](docs/README.md)                   | Find the appropriate guide.                                          |
| [Development](docs/DEVELOPMENT.md)                      | Installation, local preview, build modes and troubleshooting.        |
| [Architecture](docs/ARCHITECTURE.md)                    | Source map, data ownership, storage and request flow.                |
| [Deployment and operations](docs/DEPLOYMENT.md)         | Hosting, domain, Resend, migrations and rollback considerations.     |
| [Accounts and security](docs/ACCOUNTS.md)               | Sign-in, draft linking, verification, reset and recovery safeguards. |
| [Content guide](docs/CONTENT.md)                        | Templates, slide limits, colour roles and presentation behaviour.    |
| [Testing](docs/TESTING.md)                              | Automated checks and repeatable browser QA.                          |
| [Customer journey results](docs/CUSTOMER-JOURNEY-QA.md) | Completed live sign-up-to-presentation test and correction.          |
| [Original assessment](docs/ASSESSMENT.md)               | Historical Digital Stories migration findings.                       |
| [Separate Node service](server/README.md)               | Retained alternative backend and its different behaviour.            |

## Current hosting

The live product uses a Cloudflare Worker and durable D1 storage managed by Sites. The tracked `.openai/hosting.json` identifies the existing project and its `DB` binding. The production domain is `polygraphic.app`; the platform address remains available for earlier browser workspaces.

Resend sends account emails as `POLYGRAPHIC <accounts@polygraphic.app>`. Its restricted sending key is stored in hosting secrets. No API keys, passwords, customer databases or email tokens belong in Git.

Verification links last 24 hours; reset links last 30 minutes. Password reset invalidates existing email sessions. Customers signing in from the browser containing anonymous drafts can link those drafts to their account. Browser cookies do not transfer between the old platform hostname and the custom domain; sign in on the original hostname first to claim any drafts saved there.

## Scope and next work

This version supports plain-text slides and a fixed library of starter templates. It does not include image uploads, a library administration dashboard, organisation/team workspaces or active subscriptions. Commercial policies and paid-launch requirements remain product work. Do not enable billing by adding Stripe values to hosting settings: the hosted API rejects billing requests regardless.

reveal.js and other dependencies retain their respective licences. Exported decks include the reveal.js MIT licence.

The illustrated world-story library uses 372 freestanding, transparent SVG illustrations (three per story), with complete silhouettes and natural edges, with first-party R2 delivery and SVG files bundled into offline reveal.js exports. See [content and artwork documentation](docs/world-stories/README.md) for publication gates, provenance, tracing and deployment.

Expanded library cards include Expo-style LinkedIn, X, Facebook, WhatsApp, email and copy-link controls. Each action shares the public story permalink on `polygraphic.app`, independent of the current search, filters or layout.

POLYGRAPHIC's planned membership is €10/month; payments remain disabled during testing. The visible language selector detects the browser preference and provides six core interface locales. The on-brand cookie declaration offers necessary-only storage or optional language persistence. DeepL story/presentation translation is activated through a server-side secret. Draft translations can be reviewed before saving; the presentation language selector follows the saved story language. See [Language, cookies and membership](docs/LANGUAGE-AND-COOKIES.md).

## Ideas, Theories & Wisdom

The knowledge collection adds **114 original six-slide introductions** with subject, knowledge-form, evidence/perspective, thinker, region, period and theme facets. The research edition records **139 reviewed candidates, 25 holds, 141 consulted source URLs and 684 new slides**. All 250 public library entries remain available without signing in. Filters combine OR within a group and AND across groups, with live counts, removable chips and shareable URLs.

See the [research and reuse decisions](research/knowledge/README.md), [queryable SQLite compendium](research/knowledge/compendium.sqlite3), and [approved publication manifest](content/knowledge/publication-manifest.json). Source references retain their own rights; the published lessons are original explanations and invented illustrations, not copies of protected books, translations, films or media. Held research is excluded from all public app endpoints. Stripe remains disabled.
