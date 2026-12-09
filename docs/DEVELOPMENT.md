# Development

## Requirements and installation

Use Node.js 24 or later and npm. The lockfile pins the dependency tree; use `npm ci` in a fresh checkout. Native SQLite support comes from Node, so no separate database installation is needed for local work.

```sh
npm ci
npm run dev:hosted
```

The current hosted edition opens at `http://127.0.0.1:4318`. The command builds first, then serves the compiled Worker through a local HTTP adapter. It is not a hot-reload server: stop and restart after source edits.

The adapter applies `.sql` migrations in filename order, records them in `_local_migrations`, and uses `data/hosted-local.sqlite`. This data is independent of production D1 and the alternative Node database. Existing local drafts survive restarts. Data files are ignored by Git.

Optional local settings:

```sh
LOCAL_PORT=4319 LOCAL_DATABASE_PATH=data/another-preview.sqlite npm run dev:hosted
```

Use the printed `127.0.0.1` address consistently. The local adapter intentionally omits production email secrets and strips incoming platform identity headers. Email sign-up, login, draft editing and presentation playback work locally. Email delivery, verification emails and password-reset requests require the configured hosted service; automated tests exercise those flows with a captured mail sender.

## Commands and modes

| Command                 | Result                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------- |
| `npm run dev:hosted`    | Current product with a local D1-compatible SQLite adapter.                              |
| `npm run build:hosted`  | Current Worker build: browser files in `dist/client`, Worker in `dist/server/index.js`. |
| `npm run build:preview` | Read-only static library/demo preview; no accounts or editing API.                      |
| `npm run dev`           | Alternative Node service with Vite development middleware, normally port 3000.          |
| `npm run build`         | Browser build for the alternative Node service.                                         |
| `npm start`             | Alternative Node service using the browser build.                                       |
| `npm run check`         | JavaScript syntax checks.                                                               |
| `npm test`              | Node test runner covering the two backends and mail integration.                        |
| `npm run format`        | Format project files with Prettier; review the resulting diff.                          |

Each build writes `dist/`; the hosted builder clears it first. Build the intended mode immediately before deploying or running it. Do not run conflicting builds in parallel.

## Changes and contributions

1. Read the relevant source and documentation before editing.
2. Keep the public library/demo and disabled hosted billing behaviour intact.
3. Append database migrations; never modify a migration already applied to production.
4. Check ownership on the server for every private operation.
5. Run checks appropriate to the change, then review the diff for secrets and runtime data.
6. Commit source and documentation together when they describe one change.

## Troubleshooting

- **Port already in use:** stop the old preview or choose another `LOCAL_PORT`.
- **Cannot import the hosted Worker:** run `npm run build:hosted`; `dev:hosted` does this automatically.
- **A local email action says delivery is being connected:** expected; the local adapter does not send real account emails.
- **Drafts seem missing:** verify the origin, account and local database path. Do not replace or clear a database to resolve an ownership question.
- **Local Node membership differs from the live site:** use `dev:hosted`. The Node service is a separate implementation.
- **Schema error after adding SQL:** check ordered migration names and validate against a new local database as well as an existing one. Preserve existing data before investigating.
