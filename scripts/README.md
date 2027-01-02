# Build and local preview scripts

- `build-hosted.mjs`: builds the current public testing edition with `VITE_HOSTED_TEST=true`, bundles browser assets and export resources into the Worker, and copies the hosting manifest. Produces `dist/client`, `dist/server/index.js` and `dist/.openai/hosting.json`.
- `dev-hosted.mjs`: runs that compiled Worker on loopback with an isolated SQLite adapter for the D1 methods used by the app. Applies ordered `.sql` migrations locally. Does not pass production secrets or trust supplied platform identity headers. Start through `npm run dev:hosted` to build first.
- `build-preview.mjs`: produces a read-only static library/demo preview using `VITE_PREVIEW_ONLY=true` and static template JSON. It is not the live product.

All build output goes to ignored `dist/`. Rebuild the correct mode immediately before use. Local data belongs in ignored `data/`, never Git. Production database changes are managed by the hosting workflow; running the local adapter does not modify production D1.

- `check-presentation-builder.mjs`: with the compiled Worker running on localhost:4318, creates an isolated original story, verifies persisted settings, and extracts its independent presentation export to `/private/tmp/polygraphic-export-qa`. Uses no production credentials.
- `build-knowledge-stories.mjs`: generates only the explicitly approved original lessons; held or incomplete records cannot enter the public catalogue.
- `build-knowledge-database.mjs`: rebuilds the offline research compendium from the versioned ledger. It never connects to production D1.
- `check-knowledge-release.mjs [base-url]`: checks all 114 approved demos, all 25 held IDs, public research-file exclusions and Stripe-disabled config. Defaults to polygraphic.app.
