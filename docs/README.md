# POLYGRAPHIC documentation

Start with the [project README](../README.md) for the live product, capabilities and quick start.

## Build and maintain

- [Development](DEVELOPMENT.md): run the current hosted edition locally and understand the alternative builds.
- [Architecture](ARCHITECTURE.md): frontend, Worker, data model and API responsibilities.
- [Deployment](DEPLOYMENT.md): existing hosting project, D1 migrations, domain, email delivery and operational checks.
- [Accounts](ACCOUNTS.md): ownership, verification, reset and session rules.
- [Content](CONTENT.md): edit library templates and presentation styling.
- [Testing](TESTING.md): automated checks and live customer-journey procedure.
- [Customer journey QA](CUSTOMER-JOURNEY-QA.md): observed results from the deployed version.

## Historical and alternative implementations

[ASSESSMENT.md](ASSESSMENT.md) records the original Digital Stories migration and intermediate implementation stages. Its browser-only and ChatGPT-first account sections describe earlier stages. The current product uses email accounts with Resend; existing platform accounts are retained.

The [Node service README](../server/README.md) describes the retained server option. Its membership and billing behaviour does not control polygraphic.app. [Build script notes](../scripts/README.md) explain the packaging commands.

Runtime secrets, database contents, bearer links and customer account information must stay outside these documents and Git.

- [Library layout options](LAYOUT-OPTIONS.md): selected A, retained B, selection rationale and illustration correction.

- [Presentation builder, full feature map and licensing](PRESENTATION-BUILDER.md)
- [Presentation builder QA](qa/PRESENTATION-BUILDER.md)
- [Knowledge research and reuse decisions](../research/knowledge/README.md)
- [Knowledge collection QA](qa/KNOWLEDGE-COLLECTION.md)
- [Knowledge illustrations and historical settings](KNOWLEDGE-ILLUSTRATIONS.md)
- [Knowledge illustration release checks](qa/KNOWLEDGE-ILLUSTRATIONS.md)
