# Retained Node service

This is an alternative Node/SQLite backend, retained from the initial implementation. **It is not the backend deployed at polygraphic.app.** For the active hosted edition, use `worker/`, `npm run dev:hosted` and the [main README](../README.md).

## Run

```sh
npm ci
npm run dev
```

The default address is `http://localhost:3000`. For its production browser build:

```sh
npm run build
npm start
```

The service loads `.env` when present. Its settings include `APP_URL`, `PORT`, `HOST`, `NODE_ENV` and `DATABASE_PATH`; see `.env.example`. The default database is `data/storytelling.sqlite`, independent of hosted D1 and `data/hosted-local.sqlite`.

## Behaviour differences

The Node backend uses its own user/session/story schema and Explorer/Studio membership rules. Full publishing and downloads are subscription-gated there. Its retained Stripe integration supports signed webhooks and a billing portal when configured. With billing unconfigured, it does not pretend a subscription exists.

Hosted Resend verification/reset and multi-workspace ownership live in `worker/` and are not implemented by this Node service. Adding `RESEND_API_KEY` to the Node environment does not enable them. Running this service is not a way to reproduce the current hosted account experience.

Keep Stripe settings empty during testing. The live Worker's hard-disabled billing rule is independent of this alternative service.

## Container option

`Dockerfile` packages this Node implementation, not the Worker. A deployment needs Node 24+, HTTPS termination, a persistent volume at `/app/data` and a production HTTPS `APP_URL`. Run one application instance per SQLite database; do not place its database on ephemeral storage or share it across unrelated instances.

No production Node deployment or data migration from hosted D1 is configured by this repository. Do not swap backends without planning account/data migration and testing the different membership rules.
