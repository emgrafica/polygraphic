# Digital Stories / emgrafica

A story library and presentation studio. The front page follows the searchable, filterable index of anti-pattern.ai; the typography follows the Swiss grid approach of Raster. Story types have stable colours taken from the existing IISA Atthis reference and cards have 24px corners.

## Run

Requires Node.js 24 or later.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. The development server serves both the app and its API. SQLite is created automatically in `data/` and is ignored by Git.

```sh
npm run check
npm test
npm run build
npm start
```

## What works

- Public library: type and category filtering, live keyword search, featured/alphabetical/duration sorting, grid/list views, result counts, clear filters and URL-persisted search.
- Public reveal.js 5 live demo with keyboard navigation, overview, speaker notes, fullscreen and print layouts.
- Accounts with password hashing, opaque HttpOnly sessions, request origin checks, and sign-in rate limiting.
- Private, persistent story drafts; template duplication; slide creation, removal, reordering, content editing and speaker notes.
- Studio-only publishing, hosted presentation links, and standalone ZIP exports containing reveal.js and its MIT license. Published links stop serving content when the owner’s Studio subscription ends. Downloaded projects remain independent.
- Stripe subscription checkout, signed webhooks, idempotent event processing and customer billing portal. Access is verified on the server. A checkout return URL never grants membership.
- Responsive layout, keyboard focus, reduced-motion support and form feedback.

The initial 12 stories are original example templates, not customer case studies or claims of completed work. Their text and speaker prompts are designed to be replaced. The workplace template retains the old project’s broad storytelling theme without importing former customer or employer material.

## Content

`src/content.js` is the content source. Add or edit a story row, its slides, story type and category there. Card counts derive from content. Each row generates an editable reveal.js template. `src/theme.js` holds the shared `TYPES` colour roles; type colours stay fixed while browsing rather than changing randomly on every render. The IISA colours are used as display swatches, not represented as a conforming IISA material/response renderer.

`src/deck.css` controls presentations and exported projects. Content is rendered as escaped plain text, so user input cannot inject HTML or scripts. New accounts start on Explorer and can make private drafts with a two-slide presentation preview. Studio membership is required to publish links or download the presentation project.

## Activate billing

Copy `.env.example` to `.env`. Configure these values with your own Stripe account:

- `APP_URL`: the exact public HTTPS origin, without a trailing slash.
- `STRIPE_SECRET_KEY`: server secret; never put it in browser code.
- `STRIPE_PRICE_ID`: a recurring subscription price you set in Stripe. No invented price is displayed in this project; Stripe checkout shows your configured amount and terms.
- `STRIPE_WEBHOOK_SECRET`: the signing secret for `/api/billing/webhook`.

Subscribe the webhook to `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`. Enable the Stripe customer portal. Use test-mode keys and test payments before using live mode. Confirm active, failed-payment and cancellation events. Only `active` and `trialing` subscriptions containing the configured price grant Studio access; other statuses revoke it. Current subscription state is retrieved again when processing an event, avoiding stale event state restoring access.

With no billing configuration, the site deliberately displays “Opening soon” and links to studio@emgrafica.com. It does not collect card details or grant fake paid access. Do not mix test and live credentials.

## Deploy

This is a full Node service, not a static-only GitHub Pages site. Use an HTTPS Node host with Node 24+, a persistent disk for SQLite, and the environment values above. One application instance per database is the initial deployment model. Do not place SQLite on an ephemeral filesystem or share it across unrelated instances. Terminate HTTPS at your hosting proxy. The production server listens on `0.0.0.0`; set `HOST` or `PORT` as needed.

Container build: `docker build -t digital-stories .`. Run with your environment file and mount persistent storage at `/app/data`. Production requires an HTTPS `APP_URL`. Back up the database and preserve secret configuration in the host’s secret manager.

Before opening paid registrations, supply your commercial terms, privacy policy, cancellation/refund policy and support process. Automated email verification, password recovery, a transactional email provider, image uploads and a content administration UI are not included. Account recovery is currently handled through studio@emgrafica.com. Hosting and live payment credentials are intentionally not invented or committed.

## Assessment and migration

See `docs/ASSESSMENT.md` for source findings, migration decisions and the remaining production setup. The old project remains unchanged.

Contact: studio@emgrafica.com

## Hosted preview

`npm run build:preview` creates a read-only static edition of the same library and reveal.js player. It includes all 12 sample presentations, filtering, search, list/grid views and fullscreen presentation links. Accounts, story editing, Stripe, and paid publishing are not part of this preview deployment. The full Node service remains available through the normal build/start commands. The `.openai/hosting.json` manifest identifies the hosted preview.

Public preview: https://emgrafica-digital-stories.emgrafica-0364.chatgpt.site

The library and live presentation demo are public and require no ChatGPT sign-in. No Stripe environment values are configured or included in its build.

Library cards expand in place with animated grid reflow. Filtering and sorting animate card positions. Expanded stories have previous/next/close controls, keyboard navigation, and direct story links. The grid uses four square columns on larger screens, then adapts to three, two, or one column. Reduced-motion preferences disable animations.
