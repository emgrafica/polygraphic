# Deployment and operations

## Live configuration

- Product domain: `https://polygraphic.app`.
- Platform origin: `https://emgrafica-digital-stories.emgrafica-0364.chatgpt.site`.
- Existing Sites project: `appgprj_6b197b944a5081918d95fb9ec3bf9b73`.
- Worker entry: `dist/server/index.js`.
- Durable D1 binding: `DB`, declared in `.openai/hosting.json`.
- Account sender: `POLYGRAPHIC <accounts@polygraphic.app>` through Resend.
- Library/demo audience: public. Stripe: hard disabled by the hosted API.

The hosting project and database already contain customer workspaces. Retain the existing project identity and binding when publishing updates. A new project would not automatically contain existing customers' data.

## Release the hosted edition

1. Install from the lockfile with `npm ci`.
2. Run `npm run check`, `npm test` and the required builds.
3. Run `npm run build:hosted` last so `dist/` contains the correct application.
4. Use the existing Sites source workflow to synchronize source, build/package the matching commit and save a version for the existing project.
5. Deploy that saved version to the existing public audience.
6. Confirm the deployment succeeds and check the product domain, anonymous library/demo, email readiness and disabled billing.
7. Push the corresponding source and documentation to `emgrafica/polygraphic` and retain the commit/deployment relationship in the release record.

GitHub Actions verifies the repository; it does not deploy the site. `dist/` is generated and ignored by Git. GitHub Pages cannot host the complete Worker/API product. A static preview is a separate read-only mode.

Sites publication uses its configured source repository in addition to the product's GitHub repository. These repositories can have different commit hashes for the same application files. A live deployment must use the archive built from the matching Sites source commit.

## Runtime environment

| Name              | Treatment                                             | Purpose                   |
| ----------------- | ----------------------------------------------------- | ------------------------- |
| `RESEND_API_KEY`  | Secret; restricted to sending for polygraphic.app     | Account email delivery.   |
| `AUTH_EMAIL_FROM` | Runtime value                                         | Verified sender identity. |
| `DB`              | Managed D1 binding, not a string environment variable | Persistent data.          |

Set values through hosting environment settings and deploy afterward; changes take effect on the next deployment. Never commit secrets, copy them into the browser build or put them in the hosting manifest. `.env.example` contains names only. `STRIPE_*` values are unnecessary for this hosted edition and do not enable its billing endpoints.

## Domain and email DNS

GoDaddy hosts the domain DNS. The website uses the A/TXT records supplied by Sites. Resend uses its own DKIM and sending-domain records. Keep these records separate and preserve the existing website and mail configuration when making changes.

Check current values in the relevant dashboards instead of copying old verification values from screenshots or chat logs. At the tested release, Resend verified `polygraphic.app` in its Ireland region and account-email delivery was exercised using its designated test recipient.

## Migrations and data safety

The hosting workflow applies SQL files from `drizzle/` in order. Append one-statement migrations using the next available numeric prefix. Never rename or edit applied migrations. Test schema changes against both a fresh database and an existing schema.

Before a material schema or data migration, arrange a provider-supported database backup/export and verify the recovery procedure. No scheduled production backup job is configured by this repository. Local SQLite files are not backups of production D1.

A previous application version can be republished for a code rollback. D1 changes are not automatically reversed by rolling back code. Check compatibility with all applied migrations and preserve customer records before choosing a rollback.

## Operational checks

- `/api/config` should show `emailReady: true`, `billingReady: false` and `testing: true`.
- `/api/library` and `/api/demo` should work without an account.
- `/api/stories` without a workspace/account should reject access.
- Billing requests should return 403 with the disabled-testing message.
- In Resend, inspect account-email acceptance and delivery events when investigating missing mail. Never copy bearer links into public issues.
- If mail fails, check the domain's verified status, sender spelling, key permissions and hosting secret deployment. Request flows intentionally avoid revealing whether an email belongs to an account.

Changing hostnames does not move browser cookies. Customers with drafts on the platform origin should sign in there to claim their drafts, then sign in with the same account on polygraphic.app.
