# Architecture

## Active product

The browser is a vanilla JavaScript/Vite application. A bundled Cloudflare Worker serves its assets and APIs. D1 stores account records and stories. Resend sends account verification and recovery emails. Sites manages publication, the D1 binding and custom-domain routing.

```text
Browser → Worker → D1
             └──→ Resend (account emails)
Browser → reveal.js player → same-origin story API
```

## Source map

| Location               | Responsibility                                                          |
| ---------------------- | ----------------------------------------------------------------------- |
| `src/main.js`          | Library controls, account dialogs, email-link forms and story editor.   |
| `src/style.css`        | Product layout, typography, responsive rules and card styling.          |
| `src/content.js`       | Starter library content.                                                |
| `src/theme.js`         | Story types, colours, contrast roles and categories.                    |
| `src/present.js`       | reveal.js initialization, deck loading and presentation controls.       |
| `src/deck.css`         | Presentation and exported-project styling.                              |
| `shared/story.js`      | Input validation, plain-text escaping and slide markup.                 |
| `worker/index.js`      | Asset delivery, API dispatch and security headers.                      |
| `worker/service.js`    | Public APIs, workspace ownership, drafts, publishing and ZIP downloads. |
| `worker/email-auth.js` | Email credentials, sessions, rate limits and single-use account links.  |
| `worker/mail.js`       | Resend transport and account email templates.                           |
| `worker/identity.js`   | Optional legacy identity supplied by trusted Sites dispatch.            |
| `drizzle/*.sql`        | Ordered, additive D1 migrations.                                        |
| `scripts/`             | Builds and local hosted preview adapter.                                |
| `server/`              | Separate Node/SQLite implementation; not the live backend.              |

## Ownership and persistence

An anonymous visitor receives an opaque workspace cookie. D1 stores its hash, not the usable cookie. A workspace can later be claimed by an authenticated account if it is still unclaimed and that browser proves possession of the workspace key.

Stories remain in their original workspaces. Claiming preserves story IDs, revisions and public links; an account may own multiple workspaces. Authenticated queries cover all workspaces owned by that account. Anonymous queries explicitly exclude claimed workspaces. An old guest cookie cannot access claimed drafts after sign-out.

`story_drafts` stores validated story content as JSON with separate publication state, revision and update time. Revisions reject stale saves with a conflict instead of silently overwriting another tab's changes. Launching from the editor saves before opening the player.

Email account IDs are stable random identifiers, not email strings. Email account records contain salted password hashes and credential/verification versions. Sessions and account links store only token hashes. Version changes atomically invalidate stale sessions and links after a reset.

## API groups

| Routes                                          | Access and purpose                                                                |
| ----------------------------------------------- | --------------------------------------------------------------------------------- |
| `GET /api/config`                               | Public feature flags; hosted billing is always false.                             |
| `GET /api/library`, `/api/demo`                 | Anonymous starter library and full demonstration deck.                            |
| `GET /api/public/:id`                           | A story explicitly published by its author.                                       |
| `GET /api/me`                                   | Resolve an account or establish a browser workspace; claim eligible guest drafts. |
| `POST /api/auth/signup`, `/login`, `/logout`    | Email credentials and session lifecycle.                                          |
| `POST /api/auth/resend-verification`, `/verify` | Request and consume verification links.                                           |
| `POST /api/auth/forgot-password`, `/reset`      | Request and consume password-reset links.                                         |
| `/api/stories`, `/api/stories/:id`              | Owner-only draft creation, listing, reads, changes and deletion.                  |
| `GET /api/preview/:id`                          | Full private deck for an authorized owner.                                        |
| `POST /api/stories/:id/publish`                 | Explicit public-link creation by the owner.                                       |
| `GET /api/stories/:id/download`                 | Owner-only standalone reveal.js ZIP export.                                       |
| `/api/billing/*`                                | Always rejected in the hosted edition.                                            |

Mutations require the exact same request origin. Inputs are bounded and validated; story text is escaped when rendered. User HTML is not accepted. The Worker uses a restrictive content security policy, no-referrer policy and MIME-sniffing protection.

## Library motion

Cards expand in the grid and neighboring items reflow. The transition animates real width, height and position over 1100ms using `cubic-bezier(0.45,0,0.2,1)`. It avoids scaling the text and card corners. Filtering, sorting, grid/list switches and responsive width changes also reflow; reduced-motion preferences disable animations.
