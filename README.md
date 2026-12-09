# POLYGRAPHIC

A public story library and reveal.js presentation studio by emgrafica. Intended product domain: https://polygraphic.app.

## Email accounts (hosted testing)

Customers can create an email/password account without ChatGPT. Signing in links unclaimed drafts in the current browser and makes them available across devices. Existing ChatGPT users can choose **Add email sign-in** from their account panel to keep their existing stories. Accounts are never merged by matching email alone.

Passwords use salted scrypt (N=16384, r=8, p=5). Only hashes of seven-day session tokens are stored. Sessions use HttpOnly, SameSite cookies; writes require the same origin. Persistent sign-in throttles apply per email and IP. Email verification and password-recovery delivery are not configured during testing; do not treat an email identifier as verified ownership. Before paid launch, configure verified email delivery and recovery. Stripe remains hard disabled in the hosted service.

When moving to the custom domain, first sign in on the existing site to link browser drafts, then sign in with the same email account at polygraphic.app. Browser cookies do not transfer between domains.

## Earlier project notes / emgrafica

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

## Full Node service features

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

## Billing for a future Node deployment

Copy `.env.example` to `.env`. Configure these values with your own Stripe account:

- `APP_URL`: the exact public HTTPS origin, without a trailing slash.
- `STRIPE_SECRET_KEY`: server secret; never put it in browser code.
- `STRIPE_PRICE_ID`: a recurring subscription price you set in Stripe. No invented price is displayed in this project; Stripe checkout shows your configured amount and terms.
- `STRIPE_WEBHOOK_SECRET`: the signing secret for `/api/billing/webhook`.

Subscribe the webhook to `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`. Enable the Stripe customer portal. Use test-mode keys and test payments before using live mode. Confirm active, failed-payment and cancellation events. Only `active` and `trialing` subscriptions containing the configured price grant Studio access; other statuses revoke it. Current subscription state is retrieved again when processing an event, avoiding stale event state restoring access.

With no billing configuration, the site deliberately displays “Opening soon” and links to studio@emgrafica.com. It does not collect card details or grant fake paid access. Do not mix test and live credentials.

## Deploy the separate Node service

This is a full Node service, not a static-only GitHub Pages site. Use an HTTPS Node host with Node 24+, a persistent disk for SQLite, and the environment values above. One application instance per database is the initial deployment model. Do not place SQLite on an ephemeral filesystem or share it across unrelated instances. Terminate HTTPS at your hosting proxy. The production server listens on `0.0.0.0`; set `HOST` or `PORT` as needed.

Container build: `docker build -t polygraphic .`. Run with your environment file and mount persistent storage at `/app/data`. Production requires an HTTPS `APP_URL`. Back up the database and preserve secret configuration in the host’s secret manager.

Before opening paid registrations, supply your commercial terms, privacy policy, cancellation/refund policy and support process. Automated email verification, password recovery, a transactional email provider, image uploads and a content administration UI are not included. Account recovery is currently handled through studio@emgrafica.com. Hosting and live payment credentials are intentionally not invented or committed.

## Assessment and migration

See `docs/ASSESSMENT.md` for source findings, migration decisions and the remaining production setup. The old project remains unchanged.

Contact: studio@emgrafica.com

## Hosted site: free testing mode

Public site: https://emgrafica-digital-stories.emgrafica-0364.chatgpt.site

`npm run build:hosted` builds the complete public library, animated cards, editor, presentation player and server API as a Cloudflare Worker. `.openai/hosting.json` binds durable D1 storage as `DB`. The ordered SQL files in `drizzle/` are applied by the hosting workflow. Do not edit applied migrations; append new ones.

The hosted test edition supports blank stories and template duplication, private saved drafts, slide editing/reordering, speaker notes, full presentation launches, project downloads and optional public share links. Stripe endpoints always reject requests and no payment credentials are included. The Node service described above remains a separate future subscription deployment; its account/billing rules do not control the hosted test edition.

Email/password accounts are the primary customer sign-in. Existing accounts created with the hosting platform’s Sign in with ChatGPT flow remain supported. The public library and live demo remain anonymous. Signed-in accounts use the stable, platform-verified user ID to authorize private draft access across browsers and devices. Identity is read only from the headers supplied by Sites dispatch, never from story URLs or request JSON.

When you sign in, existing unclaimed drafts in the current browser are linked to your account without copying stories or changing IDs, revisions or published links. Signing in on another device opens the same account-owned stories. Drafts from additional browsers can also be linked to that account, without duplication. The old browser key alone can no longer read or edit claimed stories after sign-out; switching to another account does not claim the previous account’s drafts.

Visitors may still create browser-only drafts without an account. Their opaque HttpOnly workspace cookie is stored only as a hash on the server. Sign in from the browser containing those drafts before clearing site cookies or moving to a new device. Publishing a public link remains an explicit author action. Stripe is hard disabled for both guest and signed-in testing accounts.

Draft operations check ownership on the server. Writes require a same-origin request and a workspace key. Saves include a revision to reject stale overwrites from another tab, and edits made while a save is in flight remain unsaved rather than being discarded. Launch presentation saves the current draft before opening the full player; Back to editing restores the editor.

`npm run build:preview` remains an optional read-only static build. It is not the active deployment. The live manifest now describes the Worker, not a static output directory.

Library cards expand in place with animated grid reflow. Filtering and sorting animate card positions. Expanded stories have previous/next/close controls, keyboard navigation, and direct story links. The grid uses four square columns on larger screens, then adapts to three, two, or one column. Reduced-motion preferences disable animations.
